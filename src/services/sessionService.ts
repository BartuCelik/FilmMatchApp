import {
  addDoc,
  doc,
  onSnapshot,
  updateDoc,
  arrayRemove,
  arrayUnion,
  serverTimestamp,
  query,
  where,
  getDocsFromServer,
  runTransaction,
  Timestamp,
} from 'firebase/firestore';
import type { DocumentReference, FirestoreError, WithFieldValue } from 'firebase/firestore';
import type { Session, SessionMode } from '../models/session';
import { isAiGenerationStopped, toMillis } from './curationService';
import { deviceRegion } from './deviceRegion';
import { AppError, isPermissionDenied } from './errors';
import { db } from './firebaseConfig';
import { rememberRoom } from './myDataService';
import { sessionRef, sessionsRef } from './sessionRef';
import { pageForRoom } from './tmdbService';

/** Room lifetime: after this the code stops working and Firestore TTL deletes the room (#25). */
export const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CODE_ATTEMPTS = 5;
/** Tickets show who is who by colour; the field stays for rooms shared with older versions. */
const AVATAR_ID = 'film';

const randomCode = () => Math.floor(100000 + Math.random() * 900000).toString();

const isExpired = (session: Session) => {
  const expiresAt = toMillis(session.expiresAt);
  return expiresAt != null && expiresAt <= Date.now();
};

/**
 * Expired rooms stay visible until TTL deletes them, so they are skipped here.
 * Fails without a connection; the cache would answer that there is no such room.
 */
const findWaitingSessions = async (code: string) => {
  const q = query(
    sessionsRef(),
    where('code', '==', code),
    where('sessionStatus', '==', 'waiting_for_partner'),
  );
  const snap = await getDocsFromServer(q);
  return snap.docs.filter((d) => !isExpired(d.data()));
};

const generateUniqueCode = async () => {
  for (let i = 0; i < MAX_CODE_ATTEMPTS; i += 1) {
    const code = randomCode();
    if ((await findWaitingSessions(code)).length === 0) return code;
  }
  throw new AppError('home_create_error');
};

const newRoom = (hostId: string, code: string): WithFieldValue<Session> => ({
  code,
  hostId,
  participants: [hostId],
  sessionStatus: 'waiting_for_partner',
  aiStatus: 'idle',
  createdAt: serverTimestamp(),
  expiresAt: Timestamp.fromMillis(Date.now() + SESSION_TTL_MS),
  avatars: { [hostId]: AVATAR_ID },
  // Decides which platforms and cinemas the shared list is for.
  region: deviceRegion(),
});

export const createMatchSession = async (hostId: string) => {
  const sessionCode = await generateUniqueCode();
  const docRef = await addDoc(sessionsRef(), newRoom(hostId, sessionCode));
  await rememberRoom(docRef.id);
  return { sessionId: docRef.id, sessionCode };
};

const joinRoom = async (sessionId: string, userId: string) => {
  await updateDoc(sessionRef(sessionId), {
    participants: arrayUnion(userId),
    sessionStatus: 'active',
    [`avatars.${userId}`]: AVATAR_ID,
  });
  await rememberRoom(sessionId);
};

export const joinMatchSession = async (userId: string, inputCode: string) => {
  const [sessionDoc] = await findWaitingSessions(inputCode);

  if (sessionDoc) {
    await joinRoom(sessionDoc.id, userId);
    return sessionDoc.id;
  }
  throw new AppError('join_not_found');
};

/** The popular films and series a room gets depend on its id, so the next round gets an id with others. */
const nextRoomRef = (sessionId: string): DocumentReference<Session> => {
  const ref = doc(sessionsRef());
  return pageForRoom(ref.id) === pageForRoom(sessionId) ? nextRoomRef(sessionId) : ref;
};

/**
 * Another round is a new room, so votes and answers start empty. Whoever asks first creates it and
 * the other one joins it. Returns what the next screen needs; only the creator gets a code. Returns
 * null without joining when `isStillHere` says that this person has gone home meanwhile.
 */
export const startNextRound = async (
  sessionId: string,
  userId: string,
  isStillHere = () => true,
): Promise<{ sessionId: string; code?: string } | null> => {
  const code = await generateUniqueCode();
  const ref = sessionRef(sessionId);
  const ownRef = nextRoomRef(sessionId);
  let closedId: string | null = null;
  for (;;) {
    const nextId = await runTransaction(db, async (tx) => {
      const nextSessionId = (await tx.get(ref)).data()?.nextSessionId;
      if (nextSessionId && nextSessionId !== closedId) return nextSessionId;
      tx.set(ownRef, newRoom(userId, code));
      tx.update(ref, { nextSessionId: ownRef.id });
      return ownRef.id;
    });
    if (nextId === ownRef.id) {
      await rememberRoom(nextId);
      return { sessionId: nextId, code };
    }
    if (!isStillHere()) return null;
    try {
      await joinRoom(nextId, userId);
      return { sessionId: nextId };
    } catch (error) {
      // The partner has already left the room they created, so this phone creates one instead.
      if (!isPermissionDenied(error)) throw error;
      closedId = nextId;
    }
  }
};

/**
 * Calls onData with the room, or null once the room no longer exists, and whether the server has
 * confirmed that.
 */
export const subscribeToSession = (
  sessionId: string,
  onData: (session: Session | null, synced: boolean) => void,
  onError: (error: FirestoreError) => void,
) =>
  onSnapshot(
    sessionRef(sessionId),
    // Without this, "missing from the cache" turning into "deleted on the server" sends no event.
    { includeMetadataChanges: true },
    (docSnap) => {
      const { fromCache, hasPendingWrites } = docSnap.metadata;
      if (docSnap.exists()) onData(docSnap.data(), !fromCache && !hasPendingWrites);
      else if (!fromCache) onData(null, true);
    },
    onError,
  );

const changeMode = (
  sessionId: string,
  selectedMode: SessionMode,
  isAllowed: (session: Session) => boolean,
) => {
  const ref = sessionRef(sessionId);
  return runTransaction(db, async (tx) => {
    const data = (await tx.get(ref)).data();
    if (!data) throw new Error('Session not found');
    if (isAllowed(data)) tx.update(ref, { selectedMode });
  });
};

/** The first choice wins, so both phones always end up in the same mode. */
export const setSessionSelectedMode = (sessionId: string, mode: SessionMode) =>
  changeMode(sessionId, mode, (session) => !session.selectedMode);

/** AI mode can be left before the films are generated (#37) or once that has stopped (#20). */
export const leaveAiMode = (sessionId: string, mode: SessionMode) =>
  changeMode(
    sessionId,
    mode,
    (session) =>
      session.selectedMode === 'ai' &&
      (session.aiStatus === 'idle' || isAiGenerationStopped(session)),
  );

/**
 * Both people edit one shared choice of platforms (TMDB provider ids). Once a mode is chosen the
 * list must not change any more; a transaction also fails offline instead of arriving later.
 */
export const setSessionPlatform = (sessionId: string, platformId: number, selected: boolean) => {
  const ref = sessionRef(sessionId);
  return runTransaction(db, async (tx) => {
    const data = (await tx.get(ref)).data();
    if (!data) throw new Error('Session not found');
    if (data.selectedMode) return;
    tx.update(ref, { platforms: selected ? arrayUnion(platformId) : arrayRemove(platformId) });
  });
};

/** Ends the room for both phones. */
export const disbandSession = async (sessionId: string) => {
  await updateDoc(sessionRef(sessionId), {
    isDisbanded: true,
    sessionStatus: 'completed',
  });
};

import {
  collection,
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
import { isAiGenerationStopped, toMillis } from './curationService';
import { AppError } from './errors';
import { db } from './firebaseConfig';

/** Room lifetime: after this the code stops working and Firestore TTL deletes the room (#25). */
export const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CODE_ATTEMPTS = 5;
/** Tickets show who is who by colour; the field stays for rooms shared with older versions. */
const AVATAR_ID = 'film';

const randomCode = () => Math.floor(100000 + Math.random() * 900000).toString();

const isExpired = (session) => {
  const expiresAt = toMillis(session.expiresAt);
  return expiresAt != null && expiresAt <= Date.now();
};

/**
 * Expired rooms stay visible until TTL deletes them, so they are skipped here.
 * Fails without a connection; the cache would answer that there is no such room.
 */
const findWaitingSessions = async (code) => {
  const q = query(
    collection(db, 'sessions'),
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

export const createMatchSession = async (hostId) => {
  const sessionCode = await generateUniqueCode();

  const sessionData = {
    code: sessionCode,
    hostId,
    participants: [hostId],
    sessionStatus: 'waiting_for_partner',
    aiStatus: 'idle',
    createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + SESSION_TTL_MS),
    avatars: { [hostId]: AVATAR_ID },
  };

  const docRef = await addDoc(collection(db, 'sessions'), sessionData);
  return { sessionId: docRef.id, sessionCode };
};

export const joinMatchSession = async (userId, inputCode) => {
  const [sessionDoc] = await findWaitingSessions(inputCode);

  if (sessionDoc) {
    await updateDoc(doc(db, 'sessions', sessionDoc.id), {
      participants: arrayUnion(userId),
      sessionStatus: 'active',
      [`avatars.${userId}`]: AVATAR_ID,
    });
    return sessionDoc.id;
  }
  throw new AppError('join_not_found');
};

/** Calls onData with the room, or null once the room no longer exists. */
export const subscribeToSession = (sessionId, onData, onError) =>
  onSnapshot(
    doc(db, 'sessions', sessionId),
    // Without this, "missing from the cache" turning into "deleted on the server" sends no event.
    { includeMetadataChanges: true },
    (docSnap) => {
      if (docSnap.exists()) onData(docSnap.data());
      else if (!docSnap.metadata.fromCache) onData(null);
    },
    onError,
  );

/**
 * The first choice wins, so both phones always end up in the same mode.
 * AI mode can only be left once its generation has stopped (#20).
 */
export const setSessionSelectedMode = (sessionId, selectedMode) => {
  const ref = doc(db, 'sessions', sessionId);
  return runTransaction(db, async (tx) => {
    const data = (await tx.get(ref)).data();
    if (!data) throw new Error('Session not found');
    const canLeaveAi = data.selectedMode === 'ai' && isAiGenerationStopped(data);
    if (data.selectedMode && !canLeaveAi) return;
    tx.update(ref, { selectedMode });
  });
};

/**
 * Both people edit one shared choice of platforms (TMDB provider ids). Once a mode is chosen the
 * list must not change any more; a transaction also fails offline instead of arriving later.
 */
export const setSessionPlatform = (sessionId, platformId, selected) => {
  const ref = doc(db, 'sessions', sessionId);
  return runTransaction(db, async (tx) => {
    const data = (await tx.get(ref)).data();
    if (!data) throw new Error('Session not found');
    if (data.selectedMode) return;
    tx.update(ref, { platforms: selected ? arrayUnion(platformId) : arrayRemove(platformId) });
  });
};

/** Ends the room for both phones. No screen calls it yet; #36 will. */
export const disbandSession = async (sessionId) => {
  await updateDoc(doc(db, 'sessions', sessionId), {
    isDisbanded: true,
    sessionStatus: 'completed',
  });
};

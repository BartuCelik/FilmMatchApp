import { collection, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { toMillis } from './curationService';
import { db } from './firebaseConfig';

/**
 * Calls onVotes with { [uid]: { [movieId]: 'like' | 'dislike' } }, whether the server has confirmed
 * them, when each person last gave a sign of life, and who has left. Without a connection Firestore
 * queues votes instead of failing (#50).
 */
export const subscribeToVotes = (sessionId, onVotes, onError) =>
  onSnapshot(
    collection(db, 'sessions', sessionId, 'votes'),
    { includeMetadataChanges: true },
    (snap) =>
      onVotes(
        Object.fromEntries(snap.docs.map((d) => [d.id, d.data().votes ?? {}])),
        !snap.metadata.fromCache && !snap.metadata.hasPendingWrites,
        Object.fromEntries(snap.docs.map((d) => [d.id, toMillis(d.data().updatedAt)])),
        Object.fromEntries(snap.docs.map((d) => [d.id, d.data().left === true])),
      ),
    onError,
  );

const updateOwnVotes = ({ sessionId, userId, expiresAt }, changes) =>
  setDoc(
    doc(db, 'sessions', sessionId, 'votes', userId),
    {
      ...changes,
      updatedAt: serverTimestamp(),
      // Same expiry as the session so the TTL policy removes votes too (#25).
      ...(expiresAt ? { expiresAt } : {}),
    },
    { merge: true },
  );

export const saveVote = ({ movieId, vote, ...room }) =>
  updateOwnVotes(room, { votes: { [String(movieId)]: vote } });

/** Only renews `updatedAt`, so the partner sees that this phone is still in the room. */
export const saveSignOfLife = (room) => updateOwnVotes(room);

/** Tells the partner that this person went home from a room that stays open. */
export const saveLeft = (room) => updateOwnVotes(room, { left: true });

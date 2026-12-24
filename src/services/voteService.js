import { collection, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebaseConfig';

/**
 * Calls onVotes with { [uid]: { [movieId]: 'like' | 'dislike' } } and whether the server has
 * confirmed them. Without a connection Firestore queues votes instead of failing (#50).
 */
export const subscribeToVotes = (sessionId, onVotes, onError) =>
  onSnapshot(
    collection(db, 'sessions', sessionId, 'votes'),
    { includeMetadataChanges: true },
    (snap) =>
      onVotes(
        Object.fromEntries(snap.docs.map((d) => [d.id, d.data().votes ?? {}])),
        !snap.metadata.fromCache && !snap.metadata.hasPendingWrites,
      ),
    onError,
  );

export const saveVote = ({ sessionId, userId, movieId, vote, expiresAt }) =>
  setDoc(
    doc(db, 'sessions', sessionId, 'votes', userId),
    {
      votes: { [String(movieId)]: vote },
      updatedAt: serverTimestamp(),
      // Same expiry as the session so the TTL policy removes votes too (#25).
      ...(expiresAt ? { expiresAt } : {}),
    },
    { merge: true },
  );

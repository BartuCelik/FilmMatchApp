import { collection, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import type { CollectionReference, FirestoreError, Timestamp } from 'firebase/firestore';
import type { Vote, VotesByUser } from '../models/vote';
import { toMillis } from './curationService';
import { db } from './firebaseConfig';

/** One person's votes, stored as sessions/{id}/votes/{userId}. */
interface VoteDocument {
  /** By film id; missing until the first vote. */
  votes?: Record<string, Vote>;
  /** Null until the server has confirmed the write. */
  updatedAt: Timestamp | null;
  left?: boolean;
  expiresAt?: Timestamp;
}

/** Whose votes, and until when the room lasts. */
interface Voter {
  sessionId: string;
  userId: string;
  expiresAt?: Timestamp;
}

export type VotesListener = (
  votesByUser: VotesByUser,
  synced: boolean,
  seenAtByUser: Record<string, number | null>,
  leftByUser: Record<string, boolean>,
) => void;

const votesRef = (sessionId: string) =>
  collection(db, 'sessions', sessionId, 'votes') as CollectionReference<VoteDocument>;

/**
 * Calls onVotes with { [uid]: { [movieId]: 'like' | 'dislike' } }, whether the server has confirmed
 * them, when each person last gave a sign of life, and who has left. Without a connection Firestore
 * queues votes instead of failing (#50).
 */
export const subscribeToVotes = (
  sessionId: string,
  onVotes: VotesListener,
  onError?: (error: FirestoreError) => void,
) =>
  onSnapshot(
    votesRef(sessionId),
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

const updateOwnVotes = (
  { sessionId, userId, expiresAt }: Voter,
  changes?: Pick<VoteDocument, 'votes' | 'left'>,
) =>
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

export const saveVote = ({ movieId, vote, ...room }: Voter & { movieId: string; vote: Vote }) =>
  updateOwnVotes(room, { votes: { [String(movieId)]: vote } });

/** Only renews `updatedAt`, so the partner sees that this phone is still in the room. */
export const saveSignOfLife = (room: Voter) => updateOwnVotes(room);

/** Tells the partner that this person went home from a room that stays open. */
export const saveLeft = (room: Voter) => updateOwnVotes(room, { left: true });

import { collection, doc } from 'firebase/firestore';
import type { CollectionReference, DocumentReference } from 'firebase/firestore';
import type { Session } from '../models/session';
import { db } from './firebaseConfig';

// Firestore data has no type of its own. These are the only places that say a room is a `Session`;
// nothing checks that at runtime.
export const sessionsRef = () => collection(db, 'sessions') as CollectionReference<Session>;
export const sessionRef = (sessionId: string) =>
  doc(db, 'sessions', sessionId) as DocumentReference<Session>;

import AsyncStorage from '@react-native-async-storage/async-storage';
import { deleteUser } from 'firebase/auth';
import { deleteField, doc, runTransaction, waitForPendingWrites } from 'firebase/firestore';
import { auth, db } from './firebaseConfig';

const STORAGE_ROOMS = '@filmmatch/rooms';

const knownRooms = async () => JSON.parse((await AsyncStorage.getItem(STORAGE_ROOMS)) ?? '[]');

/** The Firestore rules do not let anyone list past rooms, so this phone remembers its own. */
export const rememberRoom = async (sessionId) => {
  try {
    const rooms = await knownRooms();
    if (rooms.includes(sessionId)) return;
    await AsyncStorage.setItem(STORAGE_ROOMS, JSON.stringify([...rooms, sessionId]));
  } catch {
    // Choosing a film matters more than being able to delete the room's data later.
  }
};

/** Null for a room that is gone, or that belongs to an earlier user of this phone. */
const readOwnRoom = async (tx, ref) => {
  try {
    const snap = await tx.get(ref);
    return snap.exists() ? snap.data() : null;
  } catch (error) {
    if (error.code === 'permission-denied') return null;
    throw error;
  }
};

/** A transaction, because it fails without a connection instead of being sent some time later. */
const deleteFromRoom = (sessionId, userId) => {
  const ref = doc(db, 'sessions', sessionId);
  return runTransaction(db, async (tx) => {
    if (!(await readOwnRoom(tx, ref))) return;
    tx.update(ref, {
      [`curationResponses.${userId}`]: deleteField(),
      [`avatars.${userId}`]: deleteField(),
      // The films and the reasons for them come from the answers.
      moviePool: deleteField(),
      // Films the partner's phone is still waiting for are then no longer stored.
      aiStatus: 'idle',
      // A partner who is still in the room is told that it has ended.
      isDisbanded: true,
      sessionStatus: 'completed',
    });
    tx.delete(doc(ref, 'votes', userId));
  });
};

/**
 * Deletes this person's answers and votes, the anonymous user and everything stored on the phone.
 * Throws when a part fails; what is left can then be deleted by trying again. The user comes after
 * the rooms, because without it nobody may change them any more.
 */
export const deleteMyData = async () => {
  // Right after the app has started, the saved user may not have been read yet.
  await auth.authStateReady();
  const user = auth.currentUser;
  if (user) {
    const rooms = await knownRooms();
    const deleteFromRooms = () =>
      Promise.all(rooms.map((sessionId) => deleteFromRoom(sessionId, user.uid)));
    await deleteFromRooms();
    // A vote or answer that was still being sent could have arrived after that.
    await waitForPendingWrites(db);
    await deleteFromRooms();
    await AsyncStorage.removeItem(STORAGE_ROOMS);
    await deleteUser(user);
  }
  await AsyncStorage.clear();
};

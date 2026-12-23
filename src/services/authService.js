import { signInAnonymously } from 'firebase/auth';
import { auth } from './firebaseConfig';

export const ensureAnonymousUser = async () => {
  if (auth.currentUser) return auth.currentUser;
  const { user } = await signInAnonymously(auth);
  return user;
};

export const getCurrentUserId = () => auth.currentUser?.uid ?? null;

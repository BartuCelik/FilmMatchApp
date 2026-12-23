/** In-memory stand-in for `firebase/auth`: one device, one anonymous user. */
const auth = { currentUser: null };

export const getAuth = () => auth;
export const initializeAuth = () => auth;
export const getReactNativePersistence = () => ({});
export const browserLocalPersistence = {};

export const signInAnonymously = async () => {
  auth.currentUser = auth.currentUser ?? { uid: 'me' };
  return { user: auth.currentUser };
};

export const signInAs = (uid) => {
  auth.currentUser = uid ? { uid } : null;
};

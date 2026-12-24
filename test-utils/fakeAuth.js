/** In-memory stand-in for `firebase/auth`: one device, one anonymous user. */
const auth = { currentUser: null, authStateReady: async () => {} };

export const getAuth = () => auth;
export const initializeAuth = () => auth;
export const getReactNativePersistence = () => ({});

export const signInAnonymously = async () => {
  auth.currentUser = auth.currentUser ?? { uid: 'me' };
  return { user: auth.currentUser };
};

/** `mockRejectedValueOnce` makes a deletion fail. */
export const deleteUser = jest.fn(async () => {
  auth.currentUser = null;
});

export const signInAs = (uid) => {
  auth.currentUser = uid ? { uid } : null;
};

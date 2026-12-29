import { useSyncExternalStore } from 'react';

/** Stand-in for `expo-network`: the network this phone has, whatever Firestore knows of it. */
let state = { isConnected: true };
const listeners = new Set();

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useNetworkState = () => useSyncExternalStore(subscribe, () => state);

/** Test control. */
export const setConnected = (isConnected) => {
  state = { isConnected };
  listeners.forEach((listener) => listener());
};

import { useSyncExternalStore } from 'react';

// Replaced, never mutated: useSyncExternalStore compares snapshots by identity.
let params = {};
const listeners = new Set();

const replaceParams = (next) => {
  params = next;
  listeners.forEach((listener) => listener());
};

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const getSessionParams = () => params;
export const setSessionParams = (partial) => replaceParams({ ...params, ...partial });
export const clearSessionParams = () => replaceParams({});
export const useSessionParams = () =>
  useSyncExternalStore(subscribe, getSessionParams, getSessionParams);

import { useSyncExternalStore } from 'react';

/** What the screens share about the room this phone is in. */
interface SessionParams {
  username?: string;
  sessionId?: string;
  code?: string;
}

// Replaced, never mutated: useSyncExternalStore compares snapshots by identity.
let params: SessionParams = {};
const listeners = new Set<() => void>();

const replaceParams = (next: SessionParams) => {
  params = next;
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const getSessionParams = () => params;
export const setSessionParams = (partial: SessionParams) =>
  replaceParams({ ...params, ...partial });
export const clearSessionParams = () => replaceParams({});
export const useSessionParams = () =>
  useSyncExternalStore(subscribe, getSessionParams, getSessionParams);

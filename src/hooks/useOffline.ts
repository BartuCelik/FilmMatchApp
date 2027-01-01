import { useEffect, useState } from 'react';
import { useNetworkState } from 'expo-network';

/** Saving takes a moment, so only a longer wait counts as a lost connection. */
const OFFLINE_AFTER_MS = 8000;

/** Whether the server has been out of reach for a while. `synced`: it has confirmed what is shown. */
export function useOffline(synced: boolean) {
  const [offline, setOffline] = useState(false);
  // Firestore follows the network only in browsers. On a phone it keeps calling its data confirmed
  // until its open connection fails. Not known yet at first, hence the comparison with false.
  const disconnected = useNetworkState().isConnected === false;
  const reachable = synced && !disconnected;

  useEffect(() => {
    if (reachable) return undefined;
    const timer = setTimeout(() => setOffline(true), OFFLINE_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setOffline(false);
    };
  }, [reachable]);

  return offline;
}

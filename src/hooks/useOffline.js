import { useEffect, useState } from 'react';

/** Saving takes a moment, so only a longer wait counts as a lost connection. */
const OFFLINE_AFTER_MS = 8000;

/** Whether the server has been out of reach for a while. `synced`: it has confirmed what is shown. */
export function useOffline(synced) {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if (synced) return undefined;
    const timer = setTimeout(() => setOffline(true), OFFLINE_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setOffline(false);
    };
  }, [synced]);

  return offline;
}

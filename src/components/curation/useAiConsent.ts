import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_CONSENT = '@filmmatch/aiConsent';

/** Whether this person lets the AI service read the answers; null until that is known. */
export function useAiConsent() {
  const [consent, setConsent] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_CONSENT)
      .catch(() => null)
      .then((stored) => {
        if (!cancelled) setConsent(stored === 'yes');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const giveConsent = () => {
    setConsent(true);
    // If this fails, the question simply comes back next time.
    AsyncStorage.setItem(STORAGE_CONSENT, 'yes').catch(() => {});
  };

  return { consent, giveConsent };
}

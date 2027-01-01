import { useEffect, useEffectEvent } from 'react';
import { BackHandler } from 'react-native';

/** Android's back button runs `onBack`; of several mounted handlers the newest one wins. */
export function useBackButton(onBack: () => void) {
  const handleBack = useEffectEvent(onBack);
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      handleBack();
      return true;
    });
    return () => subscription.remove();
  }, []);
}

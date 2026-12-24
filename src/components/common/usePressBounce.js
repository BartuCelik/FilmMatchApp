import {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

const HALF_MS = 120;

/** A short dip in size that answers a tap. */
export function usePressBounce() {
  const scale = useSharedValue(1);
  const bounceStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const bounce = () =>
    scale.set(
      withSequence(withTiming(0.95, { duration: HALF_MS }), withTiming(1, { duration: HALF_MS })),
    );
  return { bounceStyle, bounce };
}

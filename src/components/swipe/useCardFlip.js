import { useState } from 'react';
import { Animated } from 'react-native';

const HALF_TURN_MS = 140;

/**
 * Turns the card to its side, swaps the face while it is edge-on, and turns it on. Only one face
 * exists at a time, so nothing depends on backfaceVisibility.
 */
export function useCardFlip() {
  const [turn] = useState(() => new Animated.Value(0));
  const [flipped, setFlipped] = useState(false);

  const turnTo = (toValue, onEnd) =>
    Animated.timing(turn, { toValue, duration: HALF_TURN_MS, useNativeDriver: true }).start(onEnd);

  const flip = () =>
    turnTo(1, ({ finished }) => {
      if (!finished) return;
      setFlipped((prev) => !prev);
      turn.setValue(-1);
      turnTo(0);
    });

  const rotateY = turn.interpolate({ inputRange: [-1, 1], outputRange: ['-90deg', '90deg'] });
  return { flipped, flip, rotateY };
}

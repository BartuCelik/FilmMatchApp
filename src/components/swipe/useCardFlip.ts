import { useState } from 'react';
import { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { Springs } from '../../constants/motion';

/** Turns a card over and back. `turnStyle` moves the card, the other two show one face at a time. */
export function useCardFlip() {
  const [flipped, setFlipped] = useState(false);
  // The back is drawn from the first turn on, so it does not vanish halfway through turning back.
  const [backDrawn, setBackDrawn] = useState(false);
  const turn = useSharedValue(0);

  const flip = () => {
    turn.set(withSpring(flipped ? 0 : 180, Springs.flip));
    setBackDrawn(true);
    setFlipped(!flipped);
  };

  const turnStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 1300 },
      { scale: 1 - 0.06 * Math.sin((turn.get() * Math.PI) / 180) },
      { rotateY: `${turn.get()}deg` },
    ],
  }));
  // Faces swap while the card is edge-on; Android does not hide back faces reliably.
  const frontStyle = useAnimatedStyle(() => ({ opacity: turn.get() < 90 ? 1 : 0 }));
  const backStyle = useAnimatedStyle(() => ({ opacity: turn.get() < 90 ? 0 : 1 }));

  return { flipped, backDrawn, flip, turnStyle, frontStyle, backStyle };
}

import { Easing, Keyframe } from 'react-native-reanimated';

/** Springs of the design, all with mass 1. The system's "reduce motion" setting skips them. */
export const Springs = {
  back: { mass: 1, stiffness: 230, damping: 27 },
  leave: { mass: 1, stiffness: 46, damping: 9 },
  next: { mass: 1, stiffness: 190, damping: 21 },
  flip: { mass: 1, stiffness: 130, damping: 17 },
  join: { mass: 1, stiffness: 70, damping: 11, overshootClamping: true },
};

const settle = Easing.bezier(0.2, 0.8, 0.2, 1);

/** Something appears from slightly below. */
export const riseIn = (delay: number, duration = 380, from = 24) =>
  new Keyframe({
    0: { opacity: 0, transform: [{ translateY: from }] },
    100: { opacity: 1, transform: [{ translateY: 0 }], easing: settle },
  })
    .duration(duration)
    .delay(delay);

/** One step replaces another on the same screen, moving like the change between two screens. */
export const stepIn = riseIn(130, 520, 26);
export const stepOut = new Keyframe({
  0: { opacity: 1, transform: [{ scale: 1 }] },
  100: { opacity: 0, transform: [{ scale: 1.03 }], easing: Easing.in(Easing.ease) },
}).duration(150);

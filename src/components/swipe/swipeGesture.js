import { Animated, PanResponder } from 'react-native';

export const SWIPE_THRESHOLD = 110;
const OFFSCREEN_X = 460;

/**
 * Moves the top card by drag or by button. Create it once per screen, so a render cannot replace
 * the responder in the middle of a drag.
 *
 * The onSwipe handler runs when a swipe starts. It returns what to do once the card has left, or
 * null to refuse the swipe.
 */
export function createSwipeGesture() {
  const pan = new Animated.Value(0);
  let animating = false;
  let dragging = false;
  let onSwipe = () => null;

  const springBack = () => {
    dragging = false;
    Animated.spring(pan, { toValue: 0, useNativeDriver: true }).start();
  };

  const swipe = (direction) => {
    if (animating) return;
    dragging = false;
    const onCardGone = onSwipe(direction);
    if (!onCardGone) {
      springBack();
      return;
    }
    animating = true;
    Animated.timing(pan, {
      toValue: direction === 'right' ? OFFSCREEN_X : -OFFSCREEN_X,
      duration: 220,
      useNativeDriver: true,
    }).start(() => {
      onCardGone();
      pan.setValue(0);
      animating = false;
    });
  };

  const { panHandlers } = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) =>
      !animating && Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderGrant: () => {
      dragging = true;
    },
    onPanResponderMove: (_, g) => {
      if (dragging) pan.setValue(g.dx);
    },
    onPanResponderRelease: (_, g) => {
      if (!dragging) return;
      if (Math.abs(g.dx) > SWIPE_THRESHOLD) swipe(g.dx > 0 ? 'right' : 'left');
      else springBack();
    },
    onPanResponderTerminate: () => {
      if (dragging) springBack();
    },
  });

  return {
    pan,
    panHandlers,
    swipe,
    setOnSwipe: (handler) => {
      onSwipe = handler;
    },
    /** For when the top card changes under the finger: the drag must not count for the new card. */
    cancelDrag: () => {
      dragging = false;
      pan.setValue(0);
    },
  };
}

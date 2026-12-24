import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { paletteOf } from '../../constants/filmPalette';
import { Springs } from '../../constants/motion';
import { CardBack } from './CardBack';
import { CardFront } from './CardFront';
import { useFilmDetails } from './useFilmDetails';

/** How far a card has to travel, counting the speed it is let go with, to be a vote. */
const VOTE_DISTANCE = 115;
const SPEED_WEIGHT = 0.16;
const MIN_LEAVE_SPEED = 500;
/** The next card has come up most of the way once the top one is dragged this far. */
const RISE_DISTANCE = 190;
const RISE = 0.8;

const tear = { duration: 420, easing: Easing.bezier(0.3, 0.1, 0.6, 1) };

/**
 * One film ticket of the deck. `deck` holds the values all cards share: `top` is the position of
 * the card on top, `depth` the same but animated, and `drag` how far that card is from its place.
 * `exit` ('left' or 'right') is set once the film has been voted on.
 */
export function DeckCard({ movie, position, isTop, exit, size, deck, ownSource, onSwipe }) {
  const { top, depth, drag } = deck;
  const { width, height } = size;
  const { width: windowWidth } = useWindowDimensions();
  // The tilt makes a card wider than it is.
  const hiddenX = (windowWidth + width) / 2 + 120;
  const goneX = hiddenX + 80;
  const { paper } = paletteOf(movie);
  const details = useFilmDetails(movie);
  const [flipped, setFlipped] = useState(false);
  // The back is drawn from the first turn on, so it does not vanish halfway through turning back.
  const [backDrawn, setBackDrawn] = useState(false);

  // Coming back from the list, a card that has left must not fly off again.
  const x = useSharedValue(exit ? goneX : 0);
  const y = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  // A card held by its lower half turns the other way.
  const side = useSharedValue(1);
  const held = useSharedValue(false);
  const leaving = useSharedValue(Boolean(exit));
  const torn = useSharedValue(0);
  const turn = useSharedValue(0);

  const leave = (direction, speed) => {
    'worklet';
    if (leaving.get()) return;
    const sign = direction === 'right' ? 1 : -1;
    const velocity = Math.abs(speed) > MIN_LEAVE_SPEED ? speed : sign * MIN_LEAVE_SPEED;
    leaving.set(true);
    x.set(withSpring(sign * goneX, { ...Springs.leave, velocity }));
    y.set(withSpring(y.get() + 45, Springs.leave));
    if (direction === 'right') torn.set(withTiming(1, tear));
    depth.set(withSpring(position + 1, Springs.next));
    drag.set(withTiming(0));
  };

  const settle = (velocity) => {
    'worklet';
    leaving.set(false);
    torn.set(0);
    x.set(withSpring(0, { ...Springs.back, velocity }));
    y.set(withSpring(0, Springs.back));
    drag.set(withSpring(0, Springs.back));
    depth.set(withSpring(top.get(), Springs.back));
  };

  const reportSwipe = (direction) => {
    if (!onSwipe(position, direction)) settle(0);
  };

  const pan = usePanGesture({
    minDistance: flipped ? undefined : 7,
    // On the back, up and down scrolls the text.
    activeOffsetX: flipped ? [-8, 8] : undefined,
    failOffsetY: flipped ? [-12, 12] : undefined,
    testID: `card-${movie.id}`,
    enabled: isTop,
    // A card that has been voted on ignores a finger that is still on it.
    onBegin: (e) => {
      if (leaving.get()) return;
      held.set(true);
      cancelAnimation(x);
      cancelAnimation(y);
      startX.set(x.get());
      startY.set(y.get());
      side.set(e.y < height / 2 ? 1 : -1);
    },
    onUpdate: (e) => {
      if (leaving.get()) return;
      const nextX = startX.get() + e.translationX;
      x.set(nextX);
      y.set(startY.get() + e.translationY * 0.4);
      drag.set(nextX);
      depth.set(position + Math.min(1, Math.abs(nextX) / RISE_DISTANCE) * RISE);
    },
    onDeactivate: (e) => {
      held.set(false);
      if (leaving.get()) return;
      const speed = e.velocityX;
      const aim = x.get() + speed * SPEED_WEIGHT;
      if (e.canceled || Math.abs(aim) <= VOTE_DISTANCE || aim * x.get() <= 0) {
        settle(speed);
        return;
      }
      const direction = aim > 0 ? 'right' : 'left';
      leave(direction, speed);
      scheduleOnRN(reportSwipe, direction);
    },
    // A touch that never became a drag can still have stopped a card on its way back.
    onFinalize: () => {
      if (!held.get()) return;
      held.set(false);
      if (!leaving.get()) settle(0);
    },
  });

  // A vote by button sends the card away; a vote that could not be saved brings it back.
  const previousExit = useRef(exit);
  useEffect(() => {
    if (exit === previousExit.current) return;
    previousExit.current = exit;
    if (exit) leave(exit, 0);
    else settle(0);
    // Only a change of `exit` moves the card; the two functions only use shared values.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exit]);

  const flip = () => {
    turn.set(withSpring(flipped ? 0 : 180, Springs.flip));
    setBackDrawn(true);
    setFlipped(!flipped);
  };

  const cardStyle = useAnimatedStyle(() => {
    const behind = Math.max(0, position - depth.get());
    const distance = Math.abs(x.get());
    const degrees = Math.min(distance, 130) * 0.04 + Math.max(0, distance - 130) * 0.012;
    return {
      opacity: distance >= hiddenX ? 0 : Math.min(1, Math.max(0, 2.6 - behind)),
      transform: [
        { translateX: x.get() },
        { translateY: y.get() - behind * 30 },
        { rotate: `${Math.sign(x.get()) * side.get() * degrees}deg` },
        { scale: 1 - behind * 0.05 },
      ],
    };
  });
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
  const stubStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: -60 * torn.get() },
      { translateY: 90 * torn.get() },
      { rotate: `${-16 * torn.get()}deg` },
    ],
  }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        style={[styles.card, { width, height, zIndex: -position }, cardStyle]}
        pointerEvents={isTop ? 'auto' : 'none'}
        aria-hidden={!isTop}
      >
        <Animated.View style={[StyleSheet.absoluteFill, turnStyle]}>
          <Animated.View
            style={[StyleSheet.absoluteFill, frontStyle]}
            pointerEvents={flipped ? 'none' : 'auto'}
            aria-hidden={flipped}
          >
            <CardFront
              movie={movie}
              meta={details.meta}
              paper={paper}
              width={width}
              height={height}
              stubStyle={stubStyle}
              onPress={flip}
            />
          </Animated.View>
          {backDrawn ? (
            <Animated.View
              style={[StyleSheet.absoluteFill, styles.back, backStyle]}
              pointerEvents={flipped ? 'auto' : 'none'}
              aria-hidden={!flipped}
            >
              <CardBack
                movie={movie}
                details={details}
                paper={paper}
                width={width}
                height={height}
                ownSource={ownSource}
                onPress={flip}
              />
            </Animated.View>
          ) : null}
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  card: { position: 'absolute', bottom: 0 },
  // Mirrored, so it reads the right way round once the card has turned.
  back: { transform: [{ scaleX: -1 }] },
});

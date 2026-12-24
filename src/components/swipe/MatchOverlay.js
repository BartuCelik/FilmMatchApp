import React, { useEffect, useState } from 'react';
import { BackHandler, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Colors } from '../../constants/Colors';
import { paletteOf } from '../../constants/filmPalette';
import { riseIn, Springs, stepOut } from '../../constants/motion';
import { useI18n } from '../../hooks/useI18n';
import { AppButton } from '../common/AppButton';
import { AppText } from '../common/AppText';
import { usePeople } from '../room/People';
import { TicketHalf } from '../ticket/TicketHalf';
import { useFilmDetails } from './useFilmDetails';

/** The voted card is still leaving when the match arrives. */
const START_MS = 330;
const HALVES_MS = START_MS + 360;
const BUTTONS_MS = START_MS + 870;
const TICKET = { width: 300, height: 420 };
/** Title, film name and buttons around the ticket. */
const WORDS_HEIGHT = 330;
const DOT_COLORS = [Colors.personA, Colors.personB, Colors.text];
const DOTS = Array.from({ length: 16 }, (_, n) => {
  const angle = (n / 16) * 2 * Math.PI + 0.2;
  const distance = 150 + (n % 4) * 34;
  return {
    x: Math.cos(angle) * distance,
    y: Math.sin(angle) * distance * 1.25,
    color: DOT_COLORS[n % 3],
    end: 0.82 + (n % 5) * 0.045,
  };
});

const tapTogether = () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

function Dot({ dot, burst }) {
  const style = useAnimatedStyle(() => {
    const p = Math.min(1, burst.get() / dot.end);
    return {
      opacity: burst.get() === 0 ? 0 : interpolate(p, [0, 0.55, 1], [1, 1, 0]),
      transform: [
        { translateX: interpolate(p, [0, 0.55, 1], [0, dot.x, dot.x * 1.1]) },
        { translateY: interpolate(p, [0, 0.55, 1], [0, dot.y, dot.y + 120]) },
        { scale: interpolate(p, [0, 0.55, 1], [1.3, 1, 0.7]) },
      ],
    };
  });
  return <Animated.View style={[styles.dot, { backgroundColor: dot.color }, style]} />;
}

/**
 * Two halves of one ticket meet. A plain view, not a Modal, so it can cover the deck at any time.
 */
export function MatchOverlay({ movie, isHost, onContinue, onWatch }) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const people = usePeople(isHost);
  const { meta } = useFilmDetails(movie);
  const palette = paletteOf(movie);

  const room = height - insets.top - insets.bottom - WORDS_HEIGHT;
  const ticketHeight = Math.min(TICKET.height, room);
  const half = {
    width: ((ticketHeight / TICKET.height) * TICKET.width) / 2,
    height: ticketHeight,
    poster: movie.image,
    fontSize: 32,
  };
  const floodSize = 2 * Math.hypot(width / 2, height / 2) * 1.05;

  const flood = useSharedValue(0);
  const together = useSharedValue(0);
  const shake = useSharedValue(0);
  const burst = useSharedValue(0);
  const halo = useSharedValue(0);

  useEffect(() => {
    flood.set(
      withDelay(START_MS, withTiming(1, { duration: 680, easing: Easing.bezier(0.3, 0, 0.2, 1) })),
    );
    together.set(
      withDelay(
        HALVES_MS,
        withSpring(1, Springs.join, (finished) => {
          if (!finished) return;
          scheduleOnRN(tapTogether);
          halo.set(
            withSequence(withTiming(1, { duration: 290 }), withTiming(0.55, { duration: 480 })),
          );
          if (reduceMotion) return;
          shake.set(withTiming(1, { duration: 460, easing: Easing.out(Easing.ease) }));
          burst.set(withTiming(1, { duration: 1180, easing: Easing.linear }));
        }),
      ),
    );
  }, [burst, flood, halo, reduceMotion, shake, together]);

  // The buttons appear where the vote buttons were, and Android lets invisible views be pressed.
  const [buttonsShown, setButtonsShown] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setButtonsShown(true), BUTTONS_MS);
    return () => clearTimeout(timer);
  }, []);

  // Android's back button closes the match instead of leaving the room.
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onContinue();
      return true;
    });
    return () => subscription.remove();
  }, [onContinue]);

  const floodStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, flood.get() * 5),
    transform: [{ scale: 0.08 + 0.92 * flood.get() }],
  }));
  const haloStyle = useAnimatedStyle(() => ({
    opacity: halo.get(),
    transform: [{ scale: interpolate(halo.get(), [0, 0.55, 1], [0.4, 1, 1.18]) }],
  }));
  const ticketStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: interpolate(shake.get(), [0, 0.33, 0.67, 1], [1, 1.07, 0.985, 1]) },
      { rotate: `${interpolate(shake.get(), [0, 0.33, 0.67, 1], [0, -1.5, 0.5, 0])}deg` },
    ],
  }));
  const leftStyle = useAnimatedStyle(() => {
    const apart = 1 - together.get();
    return {
      opacity: flood.get() > 0 ? 1 : 0,
      transform: [
        { translateX: -270 * apart },
        { translateY: 60 * apart },
        { rotate: `${-24 * apart}deg` },
      ],
    };
  });
  const rightStyle = useAnimatedStyle(() => {
    const apart = 1 - together.get();
    return {
      opacity: flood.get() > 0 ? 1 : 0,
      transform: [
        { translateX: 270 * apart },
        { translateY: -60 * apart },
        { rotate: `${24 * apart}deg` },
      ],
    };
  });

  return (
    <Animated.View style={styles.overlay} exiting={stepOut} accessibilityViewIsModal>
      <View style={styles.ground}>
        <Animated.View
          style={[
            { width: floodSize, height: floodSize, borderRadius: floodSize / 2 },
            { backgroundColor: palette.sat },
            floodStyle,
          ]}
        />
      </View>
      <View style={[styles.content, { paddingTop: insets.top, paddingBottom: insets.bottom + 12 }]}>
        <Animated.View entering={riseIn(START_MS + 620, 420, 40)}>
          <AppText variant="title" style={styles.title} accessibilityRole="header">
            {t('swipe_match_title')}
          </AppText>
        </Animated.View>

        <View style={styles.middle}>
          <Animated.View
            style={[
              styles.halo,
              {
                backgroundImage: `radial-gradient(circle closest-side at 50% 50%, ${palette.g2}, ${palette.g2}00)`,
              },
              haloStyle,
            ]}
          />
          <Animated.View style={[styles.ticket, ticketStyle]} aria-hidden>
            <Animated.View style={leftStyle}>
              <TicketHalf {...half} side="left" color={Colors.personA} label={people.host} />
            </Animated.View>
            <Animated.View style={rightStyle}>
              <TicketHalf {...half} side="right" color={Colors.personB} label={people.guest} />
            </Animated.View>
          </Animated.View>
          {DOTS.map((dot, n) => (
            <Dot key={n} dot={dot} burst={burst} />
          ))}
        </View>

        <Animated.View entering={riseIn(START_MS + 780)}>
          <AppText
            variant="ticket"
            style={styles.film}
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
          >
            {movie.title}
          </AppText>
          <AppText variant="strong" style={styles.meta}>
            {meta}
          </AppText>
        </Animated.View>
        <Animated.View
          style={styles.buttons}
          entering={riseIn(BUTTONS_MS)}
          pointerEvents={buttonsShown ? 'auto' : 'none'}
        >
          <AppButton
            title={t('swipe_keep_swiping')}
            variant="secondary"
            onPress={onContinue}
            style={styles.continue}
          />
          <AppButton title={t('swipe_watch')} onPress={onWatch} style={styles.watch} />
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, zIndex: 30, overflow: 'hidden' },
  ground: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  content: { flex: 1, paddingHorizontal: 22 },
  title: { marginTop: 18, textAlign: 'center' },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', width: 640, height: 640 },
  ticket: { flexDirection: 'row' },
  dot: { position: 'absolute', width: 12, height: 12, borderRadius: 6, pointerEvents: 'none' },
  film: { textAlign: 'center' },
  meta: { marginTop: 4, textAlign: 'center' },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 20 },
  continue: { flex: 1 },
  watch: { flex: 1.3 },
});

import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { LayoutRectangle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { Colors } from '../../constants/Colors';
import { AppText } from '../common/AppText';
import { usePressBounce } from '../common/usePressBounce';
import { ticketLength, ticketPath } from '../ticket/ticketPath';
import type { Size } from '../ticket/ticketPath';

const RADIUS = 18;
/** How far the glow reaches; less than the margin of the screen, which would cut it off. */
const GLOW = 18;
const GLOW_STROKES = [36, 32, 28, 24, 20, 16, 12, 8, 4];
const PULSE_MS = 1500;
const LAP_MS = 3600;
const SPARK = 70;

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** The paper in the colours of both people, a glow that breathes and a light that runs around it. */
function GlowingPaper({ width, height }: Size) {
  const reduceMotion = useReducedMotion();
  const pulse = useSharedValue(reduceMotion ? 1 : 0);
  const lap = useSharedValue(0);
  const shape = { width, height, radius: RADIUS, notchY: height / 2 };
  const path = ticketPath(shape);
  const length = ticketLength(shape);

  useEffect(() => {
    if (reduceMotion) return;
    const easing = Easing.inOut(Easing.ease);
    pulse.set(withRepeat(withTiming(1, { duration: PULSE_MS, easing }), -1, true));
    lap.set(withRepeat(withTiming(1, { duration: LAP_MS, easing: Easing.linear }), -1));
  }, [reduceMotion, pulse, lap]);

  const glowStyle = useAnimatedStyle(() => ({ opacity: 0.45 + 0.55 * pulse.get() }));
  const sparkProps = useAnimatedProps(() => ({ strokeDashoffset: -lap.get() * length }));

  const canvas = {
    width: width + 2 * GLOW,
    height: height + 2 * GLOW,
    viewBox: `${-GLOW} ${-GLOW} ${width + 2 * GLOW} ${height + 2 * GLOW}`,
  };
  return (
    <View style={styles.paper} testID="glowing-paper">
      <Animated.View style={glowStyle}>
        <Svg {...canvas}>
          {GLOW_STROKES.map((strokeWidth) => (
            <Path
              key={strokeWidth}
              d={path}
              fill="none"
              stroke={Colors.accent}
              strokeWidth={strokeWidth}
              strokeOpacity={0.07}
              strokeLinejoin="round"
            />
          ))}
        </Svg>
      </Animated.View>
      <Svg {...canvas} style={styles.front}>
        <Defs>
          <LinearGradient id="bothPeople" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0.35" stopColor={Colors.personA} />
            <Stop offset="1" stopColor={Colors.personB} />
          </LinearGradient>
        </Defs>
        <Path d={path} fill="url(#bothPeople)" />
        {reduceMotion ? null : (
          <AnimatedPath
            animatedProps={sparkProps}
            d={path}
            fill="none"
            stroke={Colors.text}
            strokeWidth={4}
            strokeLinecap="round"
            strokeDasharray={[SPARK, length - SPARK]}
          />
        )}
      </Svg>
    </View>
  );
}

interface Props {
  title: string;
  hint: string;
  selected: boolean;
  onPress: () => void;
}

/** The main choice of a screen, as a large ticket that glows. */
export function FeaturedTicket({ title, hint, selected, onPress }: Props) {
  const [size, setSize] = useState<LayoutRectangle | null>(null);
  const { bounceStyle, bounce } = usePressBounce();

  return (
    <Animated.View style={bounceStyle}>
      <Pressable
        onPress={() => {
          bounce();
          onPress();
        }}
        onLayout={(e) => setSize(e.nativeEvent.layout)}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        style={styles.ticket}
      >
        {size ? <GlowingPaper width={size.width} height={size.height} /> : null}
        <View style={styles.words}>
          <AppText variant="ticket" style={styles.title}>
            {title}
          </AppText>
          <AppText variant="strong" style={styles.hint}>
            {hint}
          </AppText>
        </View>
        <View style={styles.go}>
          <Ionicons
            name={selected ? 'checkmark-sharp' : 'arrow-forward'}
            size={26}
            color={Colors.text}
          />
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  ticket: {
    minHeight: 136,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 18,
    paddingHorizontal: 24,
  },
  paper: { position: 'absolute', left: -GLOW, top: -GLOW, pointerEvents: 'none' },
  front: { position: 'absolute', left: 0, top: 0 },
  words: { flex: 1 },
  title: { color: Colors.ink, fontSize: 46, lineHeight: 49 },
  hint: { marginTop: 4, color: Colors.ink },
  go: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.ink,
  },
});

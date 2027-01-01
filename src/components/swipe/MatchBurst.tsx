import React from 'react';
import { StyleSheet } from 'react-native';
import Animated, { interpolate, useAnimatedStyle } from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { Colors } from '../../constants/Colors';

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

interface DotProps {
  dot: (typeof DOTS)[number];
  burst: SharedValue<number>;
}

function Dot({ dot, burst }: DotProps) {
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

/** Dots that fly out of the ticket and fall while the shared value `burst` runs from 0 to 1. */
export function MatchBurst({ burst }: Pick<DotProps, 'burst'>) {
  return DOTS.map((dot, n) => <Dot key={n} dot={dot} burst={burst} />);
}

const styles = StyleSheet.create({
  dot: { position: 'absolute', width: 12, height: 12, borderRadius: 6, pointerEvents: 'none' },
});

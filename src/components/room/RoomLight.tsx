import React from 'react';
import { StyleSheet } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import type { AnimatedStyle } from 'react-native-reanimated';
import type { FilmPalette } from '../../constants/Colors';

interface Props {
  palette: FilmPalette;
  style?: StyleProp<AnimatedStyle<ViewStyle>>;
}

const lightOf = ({ g1, g2 }: FilmPalette) =>
  `radial-gradient(420px 380px at 12% 16%, ${g1} 0%, ${g1}00 100%), ` +
  `radial-gradient(460px 420px at 96% 78%, ${g2} 0%, ${g2}00 100%)`;

/** The light a film throws into the dark room. */
export function RoomLight({ palette, style }: Props) {
  return <Animated.View style={[styles.light, { backgroundImage: lightOf(palette) }, style]} />;
}

const styles = StyleSheet.create({
  light: { ...StyleSheet.absoluteFill, pointerEvents: 'none' },
});

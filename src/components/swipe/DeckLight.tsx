import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useAnimatedStyle } from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { paletteOf } from '../../constants/filmPalette';
import type { Film } from '../../models/film';
import { RoomLight } from '../room/RoomLight';

const BRIGHTNESS = 0.72;

interface FilmLightProps {
  movie: Film;
  position: number;
  last: number;
  depth: SharedValue<number>;
}

function FilmLight({ movie, position, last, depth }: FilmLightProps) {
  const style = useAnimatedStyle(() => ({
    opacity: BRIGHTNESS * Math.max(0, 1 - Math.abs(position - Math.min(depth.get(), last))),
  }));
  return <RoomLight palette={paletteOf(movie)} style={style} />;
}

interface Props {
  movies: Film[];
  currentIndex: number;
  depth: SharedValue<number>;
  dimmed: boolean;
}

/** The room takes the colours of the film on top and blends into the next one during a drag. */
export function DeckLight({ movies, currentIndex, depth, dimmed }: Props) {
  const last = movies.length - 1;
  const first = Math.max(0, Math.min(currentIndex, last) - 1);
  return (
    <View style={[styles.light, dimmed && styles.dimmed]}>
      {movies.slice(first, currentIndex + 2).map((movie, i) => (
        <FilmLight key={movie.id} movie={movie} position={first + i} last={last} depth={depth} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  light: { ...StyleSheet.absoluteFill, pointerEvents: 'none' },
  dimmed: { opacity: 0.4 },
});

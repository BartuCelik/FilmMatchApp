import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useAnimatedStyle } from 'react-native-reanimated';
import { paletteOf } from '../../constants/filmPalette';
import { RoomLight } from '../room/RoomLight';

const BRIGHTNESS = 0.72;

function FilmLight({ movie, position, last, depth }) {
  const style = useAnimatedStyle(() => ({
    opacity: BRIGHTNESS * Math.max(0, 1 - Math.abs(position - Math.min(depth.get(), last))),
  }));
  return <RoomLight palette={paletteOf(movie)} style={style} />;
}

/** The room takes the colours of the film on top and blends into the next one during a drag. */
export function DeckLight({ movies, currentIndex, depth, dimmed }) {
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

import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import type { ImageStyle, StyleProp } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../constants/Colors';
import type { Film } from '../../models/film';

interface Props {
  movie: Pick<Film, 'title' | 'image'>;
  style: StyleProp<ImageStyle>;
  iconSize?: number;
}

/** Film poster, or a neutral placeholder when TMDB has no image for the film. */
export function Poster({ movie, style, iconSize = 64 }: Props) {
  if (movie.image) return <Image source={{ uri: movie.image }} style={style} />;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={movie.title}
      style={[style, styles.placeholder]}
    >
      <Ionicons name="film-outline" size={iconSize} color={Colors.ink} />
    </View>
  );
}

const styles = StyleSheet.create({
  placeholder: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.posterEmpty,
  },
});

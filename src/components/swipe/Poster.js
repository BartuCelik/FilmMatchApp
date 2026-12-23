import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../constants/Colors';

/** Film poster, or a neutral placeholder when TMDB has no image for the film. */
export function Poster({ movie, style, iconSize = 64 }) {
  if (movie.image) return <Image source={{ uri: movie.image }} style={style} />;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={movie.title}
      style={[style, styles.placeholder]}
    >
      <Ionicons name="film-outline" size={iconSize} color={Colors.textSubtle} />
    </View>
  );
}

const styles = StyleSheet.create({
  placeholder: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface2,
  },
});

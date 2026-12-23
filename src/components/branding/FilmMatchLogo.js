import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Colors } from '../../constants/Colors';

const MARK = require('../../../assets/logo-mark.png');
const MARK_WIDTH = 120;
const MARK_HEIGHT = Math.round((MARK_WIDTH * 276) / 329); // source aspect ratio of logo-mark.png

/**
 * FilmMatch mark (heart + film reel, assets/logo-mark.png) + wordmark.
 */
export function FilmMatchLogo({
  accentSoft = Colors.gold,
  textColor = Colors.textPrimary,
  taglineColor = Colors.textMuted,
  tagline,
}) {
  return (
    <View style={styles.wrap} accessibilityRole="header" accessibilityLabel="Film Match">
      <Image source={MARK} style={styles.mark} resizeMode="contain" />
      <View style={styles.wordmark}>
        <Text style={[styles.film, { color: textColor }]}>FILM</Text>
        <Text style={[styles.match, { color: accentSoft }]}> MATCH</Text>
      </View>
      {tagline ? <Text style={[styles.tagline, { color: taglineColor }]}>{tagline}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    marginBottom: 8,
  },
  mark: {
    width: MARK_WIDTH,
    height: MARK_HEIGHT,
  },
  wordmark: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    marginTop: 10,
  },
  film: {
    fontSize: 32,
    fontWeight: '900',
    letterSpacing: 2,
  },
  match: {
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: 1,
  },
  tagline: {
    marginTop: 6,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.3,
    textAlign: 'center',
  },
});

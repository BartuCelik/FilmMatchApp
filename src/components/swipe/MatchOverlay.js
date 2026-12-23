import React, { useEffect } from 'react';
import { BackHandler, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Fonts } from '../../constants/Colors';
import { useI18n } from '../../hooks/useI18n';
import { Poster } from './Poster';

/** A plain view: iOS cannot open a Modal while the details or providers Modal is on screen. */
export function MatchOverlay({ movie, onClose }) {
  const { t } = useI18n();

  // Android's back button closes the match instead of leaving the room.
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [onClose]);

  return (
    <View style={styles.backdrop} accessibilityViewIsModal>
      <View style={styles.card}>
        <Poster movie={movie} style={StyleSheet.absoluteFill} />
        <LinearGradient
          colors={['rgba(23,14,16,0.15)', 'rgba(23,14,16,0.55)', 'rgba(23,14,16,0.97)']}
          style={styles.shade}
        >
          <Text style={styles.title}>{t('swipe_match_title')}</Text>
          <Text style={styles.subtitle}>{t('swipe_match_sub')}</Text>
          <Text style={styles.movieName} numberOfLines={2}>
            {movie.title}
          </Text>
          <TouchableOpacity
            onPress={onClose}
            activeOpacity={0.85}
            accessibilityRole="button"
            style={styles.button}
          >
            <Text style={styles.buttonText}>{t('swipe_keep_swiping')}</Text>
          </TouchableOpacity>
        </LinearGradient>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.8)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    aspectRatio: 2 / 3,
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: Colors.surface,
    borderWidth: 2,
    borderColor: Colors.gold,
  },
  shade: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  title: {
    color: Colors.gold,
    fontSize: 56,
    fontFamily: Fonts.display,
    textAlign: 'center',
    textShadowColor: Colors.shadow,
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 10,
  },
  subtitle: { color: Colors.textPrimary, fontSize: 16, fontWeight: '600', marginTop: 2 },
  movieName: {
    color: Colors.textSecondary,
    fontSize: 20,
    fontFamily: Fonts.display,
    textAlign: 'center',
    marginTop: 10,
  },
  button: {
    marginTop: 20,
    alignSelf: 'stretch',
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: 'center',
    backgroundColor: Colors.accent,
  },
  buttonText: { color: Colors.onAccent, fontSize: 16, fontWeight: '700' },
});

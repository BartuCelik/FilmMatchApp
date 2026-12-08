import React from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Colors } from '../../constants/Colors';
import { useI18n } from '../../hooks/useI18n';

// TMDB API terms require this exact notice wherever TMDB data is used.
const TMDB_NOTICE = 'This product uses the TMDB API but is not endorsed or certified by TMDB.';
const PRIVACY_URL =
  process.env.EXPO_PUBLIC_PRIVACY_URL ||
  'https://github.com/BartuCelik/FilmMatchApp/blob/master/docs/privacy-policy.md';

/** TMDB attribution + privacy policy link, shown on the home screen (#23). */
export function LegalFooter({ style }) {
  const { t } = useI18n();
  return (
    <View style={[styles.wrap, style]}>
      <AppText variant="caption" style={styles.notice}>
        {TMDB_NOTICE}
      </AppText>
      <Pressable
        onPress={() => Linking.openURL(PRIVACY_URL).catch(() => {})}
        accessibilityRole="link"
        hitSlop={8}
      >
        <AppText variant="caption" style={styles.link}>
          {t('legal_privacy_policy')}
        </AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 28,
    alignItems: 'center',
    gap: 6,
  },
  notice: {
    fontSize: 11,
    fontWeight: '500',
    textAlign: 'center',
    color: Colors.textMuted,
  },
  link: {
    fontSize: 12,
    color: Colors.gold,
    textDecorationLine: 'underline',
  },
});

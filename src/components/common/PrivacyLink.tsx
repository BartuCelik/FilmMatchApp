import React from 'react';
import { Linking, Pressable, StyleSheet } from 'react-native';
import { useI18n } from '../../hooks/useI18n';
import { AppText } from './AppText';

const PRIVACY_URL = 'https://github.com/BartuCelik/FilmMatchApp/blob/master/docs/privacy-policy.md';

export function PrivacyLink() {
  const { t } = useI18n();
  return (
    <Pressable
      onPress={() => Linking.openURL(PRIVACY_URL).catch(() => {})}
      accessibilityRole="link"
      hitSlop={12}
    >
      <AppText variant="caption" style={styles.link}>
        {t('legal_privacy_policy')}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({ link: { textDecorationLine: 'underline' } });

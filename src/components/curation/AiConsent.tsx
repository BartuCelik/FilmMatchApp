import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SCREEN_MARGIN } from '../../constants/layout';
import { useI18n } from '../../hooks/useI18n';
import { AppButton } from '../common/AppButton';
import { AppText } from '../common/AppText';
import { PrivacyLink } from '../common/PrivacyLink';
import { OtherModes } from './OtherModes';
import type { SwitchModeProps } from './types';

interface Props extends SwitchModeProps {
  onAccept: () => void;
}

/** Asked once per phone before the first question; the app stores require it (#37). */
export function AiConsent({ onAccept, switchingMode, onSwitchMode }: Props) {
  const { t } = useI18n();
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <AppText variant="title" accessibilityRole="header">
        {t('consent_title')}
      </AppText>
      <AppText style={styles.text}>{t('consent_body')}</AppText>
      <AppText style={styles.text}>{t('consent_private')}</AppText>
      <View style={styles.link}>
        <PrivacyLink />
      </View>
      <View style={styles.buttons}>
        <AppButton title={t('consent_accept')} onPress={onAccept} disabled={switchingMode} />
        <AppText style={styles.decline}>{t('consent_decline')}</AppText>
        <OtherModes disabled={switchingMode} onSwitchMode={onSwitchMode} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingHorizontal: SCREEN_MARGIN, paddingTop: 26, paddingBottom: 12 },
  text: { marginTop: 14 },
  link: { marginTop: 18, alignItems: 'flex-start' },
  buttons: { marginTop: 'auto', paddingTop: 28, gap: 10 },
  decline: { marginTop: 16, textAlign: 'center' },
});

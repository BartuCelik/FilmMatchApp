import React from 'react';
import { ScrollView, Share, StyleSheet, View } from 'react-native';
import { SCREEN_MARGIN } from '../../constants/layout';
import { useI18n } from '../../hooks/useI18n';
import { AppButton } from '../common/AppButton';
import { AppText } from '../common/AppText';
import { TornTicket } from '../room/TornTicket';

interface Props {
  code: string;
  nextRound?: boolean;
}

/** In a next round the partner has a button for it, so the code is only for one who went home. */
export function WaitingForPartner({ code, nextRound = false }: Props) {
  const { t } = useI18n();
  const shareCode = () => Share.share({ message: `${t('wait_message')} ${code}` }).catch(() => {});

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <AppText variant="title" accessibilityRole="header">
        {t(nextRound ? 'round_wait_title' : 'wait_title')}
      </AppText>
      <TornTicket isHost missing="guest" style={styles.ticket} />
      <View style={styles.code}>
        <AppText variant="strong">{t('wait_code')}</AppText>
        <AppText variant="ticket" style={styles.digits} selectable>
          {code.slice(0, 3)} {code.slice(3)}
        </AppText>
        <AppText style={styles.hint}>{t(nextRound ? 'round_wait_hint' : 'wait_hint')}</AppText>
      </View>
      <AppButton title={t('wait_share')} onPress={shareCode} style={styles.button} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingHorizontal: SCREEN_MARGIN, paddingTop: 22, paddingBottom: 16 },
  ticket: { marginTop: 34 },
  code: { alignItems: 'center', marginTop: 34 },
  digits: { fontSize: 88, lineHeight: 94, letterSpacing: 3 },
  hint: { marginTop: 6, textAlign: 'center' },
  button: { marginTop: 'auto', paddingTop: 24 },
});

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useI18n } from '../../hooks/useI18n';
import { AppButton } from '../common/AppButton';
import { AppText } from '../common/AppText';

interface Props {
  message: string;
  onRetry?: () => void;
}

/** Takes the place of the deck when there is nothing to swipe. */
export function MessageCard({ message, onRetry }: Props) {
  const { t } = useI18n();
  return (
    <View style={styles.card}>
      <AppText variant="question" style={styles.message}>
        {message}
      </AppText>
      {onRetry ? <AppButton title={t('common_retry')} onPress={onRetry} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, justifyContent: 'center', gap: 28, paddingBottom: 60 },
  message: { fontSize: 26, lineHeight: 32, textAlign: 'center' },
});

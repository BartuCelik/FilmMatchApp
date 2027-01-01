import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '../common/AppText';
import { TicketRow } from '../ticket/TicketRow';
import { useI18n } from '../../hooks/useI18n';
import type { Taste } from '../../models/curation';
import { curationStyles } from './curationStyles';
import type { StepProps } from './types';

const TASTES: Taste[] = ['popular', 'mixed', 'arthouse'];

export function TasteStep({ answers, onChange }: StepProps) {
  const { t } = useI18n();
  return (
    <View>
      <AppText variant="question" accessibilityRole="header">
        {t('curation_taste_question')}
      </AppText>
      <AppText style={curationStyles.hint}>{t('curation_taste_hint')}</AppText>
      <View style={styles.list}>
        {TASTES.map((taste) => (
          <TicketRow
            key={taste}
            title={t(`curation_taste_${taste}`)}
            hint={t(`curation_taste_${taste}_hint`)}
            role="radio"
            selected={answers.taste === taste}
            onPress={() => onChange({ taste })}
            minHeight={108}
            titleSize={26}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ list: { gap: 12, marginTop: 20 } });

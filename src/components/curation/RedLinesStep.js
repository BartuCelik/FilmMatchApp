import React from 'react';
import { View } from 'react-native';
import { AppText } from '../common/AppText';
import { TicketRow } from '../ticket/TicketRow';
import { useI18n } from '../../hooks/useI18n';
import { curationStyles } from './curationStyles';
import { NoteField } from './NoteField';

// `signal` is what the AI receives: the wording of the Worker prompt, whatever the app language.
const RED_LINES = [
  { signal: 'horror', labelKey: 'curation_red_horror' },
  { signal: 'violence', labelKey: 'curation_red_violence' },
  { signal: 'old films', labelKey: 'curation_red_old' },
  { signal: 'long films', labelKey: 'curation_red_long' },
];

export function RedLinesStep({ answers, onChange, onFieldFocus }) {
  const { t } = useI18n();
  const { redLines, redLinesText } = answers;

  const toggle = (signal) =>
    onChange({
      redLines: redLines.includes(signal)
        ? redLines.filter((v) => v !== signal)
        : [...redLines, signal],
    });

  return (
    <View>
      <AppText variant="question" accessibilityRole="header">
        {t('curation_red_title')}
      </AppText>
      <AppText style={curationStyles.hint}>{t('curation_red_hint')}</AppText>
      <View style={curationStyles.grid}>
        {RED_LINES.map(({ signal, labelKey }) => (
          <TicketRow
            key={signal}
            title={t(labelKey)}
            role="checkbox"
            selected={redLines.includes(signal)}
            onPress={() => toggle(signal)}
            minHeight={84}
            titleSize={26}
            style={curationStyles.gridItem}
          />
        ))}
      </View>
      <NoteField
        label={t('curation_red_note_label')}
        placeholder={t('curation_red_note_placeholder')}
        value={redLinesText}
        onChangeText={(text) => onChange({ redLinesText: text })}
        onFieldFocus={onFieldFocus}
      />
    </View>
  );
}

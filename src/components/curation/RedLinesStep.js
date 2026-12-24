import React, { useRef } from 'react';
import { TextInput, View } from 'react-native';
import { AppText } from '../common/AppText';
import { TicketRow } from '../ticket/TicketRow';
import { Colors } from '../../constants/Colors';
import { useI18n } from '../../hooks/useI18n';
import { curationStyles } from './curationStyles';

// `signal` is what the AI receives: the wording of the Worker prompt, whatever the app language.
const RED_LINES = [
  { signal: 'horror', labelKey: 'curation_red_horror' },
  { signal: 'violence', labelKey: 'curation_red_violence' },
  { signal: 'old films', labelKey: 'curation_red_old' },
  { signal: 'long films', labelKey: 'curation_red_long' },
];

export function RedLinesStep({ answers, onChange, onFieldFocus }) {
  const { t } = useI18n();
  const inputRef = useRef(null);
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
      <AppText variant="strong" style={curationStyles.fieldLabel}>
        {t('curation_red_note_label')}
      </AppText>
      <TextInput
        ref={inputRef}
        style={[curationStyles.field, curationStyles.textArea]}
        placeholder={t('curation_red_note_placeholder')}
        placeholderTextColor={Colors.placeholder}
        accessibilityLabel={t('curation_red_note_label')}
        value={redLinesText}
        onChangeText={(text) => onChange({ redLinesText: text })}
        onFocus={() => onFieldFocus(inputRef)}
        multiline
      />
    </View>
  );
}

import React, { useRef } from 'react';
import { StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import { AppText } from '../common/AppText';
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
    <View style={curationStyles.card}>
      <AppText variant="section">{t('curation_red_title')}</AppText>
      <AppText variant="body" style={curationStyles.cardSubtitle}>
        {t('curation_red_hint')}
      </AppText>
      <View style={styles.chipWrap}>
        {RED_LINES.map(({ signal, labelKey }) => {
          const active = redLines.includes(signal);
          return (
            <TouchableOpacity
              key={signal}
              style={[styles.chip, active && curationStyles.optionActive]}
              onPress={() => toggle(signal)}
              activeOpacity={0.85}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: active }}
            >
              <AppText
                variant="bodyStrong"
                style={[styles.chipText, active && curationStyles.optionLabelActive]}
              >
                {t(labelKey)}
              </AppText>
            </TouchableOpacity>
          );
        })}
      </View>
      <AppText variant="caption" style={curationStyles.fieldLabel}>
        {t('curation_red_note_label')}
      </AppText>
      <TextInput
        ref={inputRef}
        style={curationStyles.textArea}
        placeholder={t('curation_red_note_placeholder')}
        placeholderTextColor={Colors.textSubtle}
        value={redLinesText}
        onChangeText={(text) => onChange({ redLinesText: text })}
        onFocus={() => onFieldFocus(inputRef)}
        multiline
        textAlignVertical="top"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 14,
  },
  chip: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: Colors.surface2,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipText: {
    color: Colors.textSecondary,
    fontSize: 14,
  },
});

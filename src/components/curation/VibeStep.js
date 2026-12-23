import React, { useRef } from 'react';
import { StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import { AppText } from '../common/AppText';
import { Colors } from '../../constants/Colors';
import { useI18n } from '../../hooks/useI18n';
import { curationStyles } from './curationStyles';

const MAX_VIBES = 2;
// `signal` is what the AI receives: the wording of the Worker prompt, whatever the app language.
const VIBES = [
  { signal: 'laughter', emoji: '😂', labelKey: 'curation_vibe_laughter' },
  { signal: 'heartwarming', emoji: '🫶', labelKey: 'curation_vibe_heartwarming' },
  { signal: 'thrill', emoji: '😱', labelKey: 'curation_vibe_thrill' },
  { signal: 'mind-bending', emoji: '🤯', labelKey: 'curation_vibe_mind_bending' },
  { signal: 'romance', emoji: '💘', labelKey: 'curation_vibe_romance' },
  { signal: 'a good cry', emoji: '😢', labelKey: 'curation_vibe_cry' },
  { signal: 'switching off', emoji: '🛋️', labelKey: 'curation_vibe_switch_off' },
];

export function VibeStep({ answers, onChange, onFieldFocus }) {
  const { t } = useI18n();
  const inputRef = useRef(null);
  const { vibes, moodText } = answers;

  // Tapping a third vibe drops the oldest pick so the limit never blocks the user.
  const toggle = (signal) =>
    onChange({
      vibes: vibes.includes(signal)
        ? vibes.filter((v) => v !== signal)
        : [...vibes, signal].slice(-MAX_VIBES),
    });

  return (
    <View style={curationStyles.card}>
      <AppText variant="section">{t('curation_vibe_question')}</AppText>
      <AppText variant="body" style={curationStyles.cardSubtitle}>
        {t('curation_vibe_hint')}
      </AppText>
      <View style={styles.row}>
        {VIBES.map(({ signal, emoji, labelKey }) => {
          const active = vibes.includes(signal);
          return (
            <TouchableOpacity
              key={signal}
              style={[styles.chip, active && curationStyles.optionActive]}
              onPress={() => toggle(signal)}
              activeOpacity={0.85}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: active }}
            >
              <AppText variant="body" style={curationStyles.optionEmoji}>
                {emoji}
              </AppText>
              <AppText
                variant="caption"
                style={[
                  curationStyles.optionLabel,
                  styles.label,
                  active && curationStyles.optionLabelActive,
                ]}
              >
                {t(labelKey)}
              </AppText>
            </TouchableOpacity>
          );
        })}
      </View>
      <AppText variant="caption" style={curationStyles.fieldLabel}>
        {t('curation_mood_label')}
      </AppText>
      <TextInput
        ref={inputRef}
        style={curationStyles.textArea}
        placeholder={t('curation_mood_placeholder')}
        placeholderTextColor={Colors.textSubtle}
        value={moodText}
        onChangeText={(text) => onChange({ moodText: text })}
        onFocus={() => onFieldFocus(inputRef)}
        multiline
        textAlignVertical="top"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 16,
  },
  chip: {
    width: '30%',
    minWidth: 96,
    flexGrow: 1,
    backgroundColor: Colors.surface2,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  // Some translations need two lines.
  label: {
    textAlign: 'center',
  },
});

import React, { useRef } from 'react';
import { TextInput, View } from 'react-native';
import { AppText } from '../common/AppText';
import { TicketRow } from '../ticket/TicketRow';
import { Colors } from '../../constants/Colors';
import { useI18n } from '../../hooks/useI18n';
import { useSessionParams } from '../../store/sessionStore';
import { curationStyles } from './curationStyles';

const MAX_VIBES = 2;
// `signal` is what the AI receives: the wording of the Worker prompt, whatever the app language.
const VIBES = [
  { signal: 'laughter', labelKey: 'curation_vibe_laughter' },
  { signal: 'heartwarming', labelKey: 'curation_vibe_heartwarming' },
  { signal: 'thrill', labelKey: 'curation_vibe_thrill' },
  { signal: 'mind-bending', labelKey: 'curation_vibe_mind_bending' },
  { signal: 'romance', labelKey: 'curation_vibe_romance' },
  { signal: 'a good cry', labelKey: 'curation_vibe_cry' },
  { signal: 'switching off', labelKey: 'curation_vibe_switch_off' },
];

export function VibeStep({ answers, onChange, onFieldFocus }) {
  const { t } = useI18n();
  const { username } = useSessionParams();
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
    <View>
      {username ? (
        <AppText variant="strong" style={{ color: Colors.personA }}>
          {t('curation_title')}, {username}
        </AppText>
      ) : null}
      <AppText variant="question" accessibilityRole="header">
        {t('curation_vibe_question')}
      </AppText>
      <AppText style={curationStyles.hint}>{t('curation_vibe_hint')}</AppText>
      <View style={curationStyles.grid}>
        {VIBES.map(({ signal, labelKey }) => (
          <TicketRow
            key={signal}
            title={t(labelKey)}
            role="checkbox"
            selected={vibes.includes(signal)}
            onPress={() => toggle(signal)}
            style={curationStyles.gridItem}
          />
        ))}
      </View>
      <AppText variant="strong" style={curationStyles.fieldLabel}>
        {t('curation_mood_label')}
      </AppText>
      <TextInput
        ref={inputRef}
        style={[curationStyles.field, curationStyles.textArea]}
        placeholder={t('curation_mood_placeholder')}
        placeholderTextColor={Colors.placeholder}
        accessibilityLabel={t('curation_mood_label')}
        value={moodText}
        onChangeText={(text) => onChange({ moodText: text })}
        onFocus={() => onFieldFocus(inputRef)}
        multiline
      />
    </View>
  );
}

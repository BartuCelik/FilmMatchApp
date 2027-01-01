import React from 'react';
import { StyleSheet, TextInput } from 'react-native';
import type { TextInputProps } from 'react-native';
import { Colors } from '../../constants/Colors';
import { useI18n } from '../../hooks/useI18n';
import { AppText } from '../common/AppText';
import { curationStyles } from './curationStyles';

interface Props extends Pick<TextInputProps, 'placeholder' | 'value' | 'onChangeText'> {
  label: string;
}

/** An optional answer in the person's own words, below the tickets of a question. */
export function NoteField({ label, placeholder, value, onChangeText }: Props) {
  const { t } = useI18n();
  return (
    <>
      <AppText variant="strong" style={styles.label}>
        {label}
      </AppText>
      <TextInput
        style={[curationStyles.field, styles.input]}
        placeholder={placeholder}
        placeholderTextColor={Colors.placeholder}
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        multiline
      />
      <AppText variant="caption" style={styles.privacy}>
        {t('curation_note_privacy')}
      </AppText>
    </>
  );
}

const styles = StyleSheet.create({
  label: { marginTop: 24, marginBottom: 8 },
  input: { minHeight: 80, textAlignVertical: 'top' },
  privacy: { marginTop: 8 },
});

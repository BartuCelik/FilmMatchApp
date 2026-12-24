import React, { useRef } from 'react';
import { StyleSheet, TextInput } from 'react-native';
import { Colors } from '../../constants/Colors';
import { AppText } from '../common/AppText';
import { curationStyles } from './curationStyles';

/** An optional answer in the person's own words, below the tickets of a question. */
export function NoteField({ label, placeholder, value, onChangeText, onFieldFocus }) {
  const inputRef = useRef(null);
  return (
    <>
      <AppText variant="strong" style={styles.label}>
        {label}
      </AppText>
      <TextInput
        ref={inputRef}
        style={[curationStyles.field, styles.input]}
        placeholder={placeholder}
        placeholderTextColor={Colors.placeholder}
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        onFocus={() => onFieldFocus(inputRef)}
        multiline
      />
    </>
  );
}

const styles = StyleSheet.create({
  label: { marginTop: 24, marginBottom: 8 },
  input: { minHeight: 80, textAlignVertical: 'top' },
});

import React, { useRef } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { AppText } from '../common/AppText';
import { Colors } from '../../constants/Colors';
import { useI18n } from '../../hooks/useI18n';
import { curationStyles } from './curationStyles';

export function FavoriteFilmStep({ answers, onChange, onFieldFocus }) {
  const { t } = useI18n();
  const inputRef = useRef(null);
  return (
    <View style={curationStyles.card}>
      <AppText variant="section">{t('curation_favorite_question')}</AppText>
      <AppText variant="body" style={curationStyles.cardSubtitle}>
        {t('curation_favorite_hint')}
      </AppText>
      <TextInput
        ref={inputRef}
        style={styles.input}
        placeholder={t('curation_favorite_placeholder')}
        placeholderTextColor={Colors.textSubtle}
        value={answers.favoriteFilm}
        onChangeText={(text) => onChange({ favoriteFilm: text })}
        onFocus={() => onFieldFocus(inputRef)}
        maxLength={120}
        returnKeyType="done"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    marginTop: 14,
    backgroundColor: Colors.surface,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: Colors.textPrimary,
    fontSize: 15,
    borderWidth: 1,
    borderColor: Colors.border,
  },
});

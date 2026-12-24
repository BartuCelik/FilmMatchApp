import React, { useRef, useState } from 'react';
import { Keyboard, StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import { AppText } from '../common/AppText';
import { Colors } from '../../constants/Colors';
import { useI18n } from '../../hooks/useI18n';
import { Poster } from '../swipe/Poster';
import { curationStyles } from './curationStyles';
import { useFilmSearch } from './useFilmSearch';

/** The AI knows some films only by their original title, so both are kept. */
const answerFor = ({ title, originalTitle, year }) => {
  const details = [originalTitle === title ? null : originalTitle, year].filter(Boolean);
  return details.length > 0 ? `${title} (${details.join(', ')})` : title;
};

export function FavoriteFilmStep({ answers, onChange, onFieldFocus }) {
  const { t, locale } = useI18n();
  const fieldRef = useRef(null);
  // Only typing searches, not picking a film or coming back to this step.
  const [typedText, setTypedText] = useState('');
  const films = useFilmSearch(typedText, locale);

  const pick = (film) => {
    setTypedText('');
    onChange({ favoriteFilm: answerFor(film) });
  };

  return (
    <View style={curationStyles.card}>
      <AppText variant="section">{t('curation_favorite_question')}</AppText>
      <AppText variant="body" style={curationStyles.cardSubtitle}>
        {t('curation_favorite_hint')}
      </AppText>
      <View ref={fieldRef} collapsable={false}>
        <TextInput
          style={styles.input}
          placeholder={t('curation_favorite_placeholder')}
          placeholderTextColor={Colors.textSubtle}
          value={answers.favoriteFilm}
          onChangeText={(text) => {
            setTypedText(text);
            onChange({ favoriteFilm: text });
          }}
          onFocus={() => onFieldFocus(fieldRef)}
          maxLength={120}
          autoCorrect={false}
          returnKeyType="done"
        />
        {films.length > 0 ? (
          <View
            style={styles.results}
            onLayout={() => Keyboard.isVisible() && onFieldFocus(fieldRef)}
          >
            {films.map((film) => (
              <TouchableOpacity
                key={film.id}
                style={styles.result}
                onPress={() => pick(film)}
                accessibilityRole="button"
              >
                <Poster movie={film} style={styles.poster} iconSize={18} />
                <AppText variant="body" style={styles.resultText} numberOfLines={2}>
                  {film.year ? `${film.title} (${film.year})` : film.title}
                </AppText>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}
      </View>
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
  results: {
    marginTop: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    overflow: 'hidden',
  },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  poster: { width: 30, height: 45, borderRadius: 4 },
  resultText: { flex: 1, color: Colors.textPrimary },
});

import React, { useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from '../common/AppText';
import { Poster } from '../swipe/Poster';
import { Colors, Fonts } from '../../constants/Colors';
import { useI18n } from '../../hooks/useI18n';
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
    <View>
      <AppText variant="question" accessibilityRole="header">
        {t('curation_favorite_question')}
      </AppText>
      <AppText style={curationStyles.hint}>{t('curation_favorite_hint')}</AppText>
      <View ref={fieldRef} collapsable={false} style={styles.search}>
        <View>
          <TextInput
            style={[curationStyles.field, styles.input]}
            placeholder={t('curation_favorite_placeholder')}
            placeholderTextColor={Colors.placeholder}
            accessibilityLabel={t('curation_favorite_question')}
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
          <Ionicons name="search" size={22} color={Colors.text} style={styles.searchIcon} />
        </View>
        {films.length > 0 ? (
          <View
            style={styles.results}
            onLayout={() => Keyboard.isVisible() && onFieldFocus(fieldRef)}
          >
            {films.map((film) => (
              <Pressable
                key={film.id}
                style={({ pressed }) => [styles.result, pressed && styles.resultPressed]}
                onPress={() => pick(film)}
                accessibilityRole="button"
              >
                <Poster movie={film} style={styles.poster} iconSize={20} />
                <AppText style={styles.resultText} numberOfLines={2}>
                  {film.year ? `${film.title} (${film.year})` : film.title}
                </AppText>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  search: { marginTop: 20 },
  input: { minHeight: 58, paddingLeft: 50, fontSize: 18 },
  searchIcon: { position: 'absolute', left: 17, top: 18, pointerEvents: 'none' },
  results: { marginTop: 10 },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 76,
    padding: 7,
    borderRadius: 12,
  },
  resultPressed: { backgroundColor: Colors.glass },
  poster: { width: 44, height: 62, borderRadius: 6 },
  resultText: { flex: 1, fontFamily: Fonts.ticket, fontSize: 25, lineHeight: 28 },
});

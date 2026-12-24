import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Colors } from '../../constants/Colors';
import { paletteOf } from '../../constants/filmPalette';
import { useI18n } from '../../hooks/useI18n';
import { AppButton } from '../common/AppButton';
import { AppText } from '../common/AppText';
import { TicketPaper } from '../ticket/TicketPaper';
import { Poster } from './Poster';
import { useFilmDetails } from './useFilmDetails';

function MatchRow({ movie }) {
  const [size, setSize] = useState(null);
  const { meta } = useFilmDetails(movie);
  return (
    <View style={styles.row} onLayout={(e) => setSize(e.nativeEvent.layout)}>
      {size ? (
        <TicketPaper
          width={size.width}
          height={size.height}
          notchY={size.height / 2}
          color={paletteOf(movie).paper}
        />
      ) : null}
      <Poster movie={movie} style={styles.poster} iconSize={30} />
      <View style={styles.words}>
        <AppText variant="ticket" style={styles.name} numberOfLines={2}>
          {movie.title}
        </AppText>
        <AppText variant="strong" style={styles.meta}>
          {meta}
        </AppText>
      </View>
    </View>
  );
}

/** The films both people want to watch. `onContinue` is left out once the deck is finished. */
export function MatchList({ movies, partnerDone, onContinue, onLeave }) {
  const { t } = useI18n();
  return (
    <View style={styles.list}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <AppText variant="title" accessibilityRole="header">
          {t('swipe_results_title')}
        </AppText>
        {movies.length === 0 && partnerDone ? <AppText>{t('swipe_results_empty')}</AppText> : null}
        {!partnerDone ? <AppText>{t('swipe_partner_still')}</AppText> : null}
        {movies.map((movie) => (
          <MatchRow key={movie.id} movie={movie} />
        ))}
      </ScrollView>
      {onContinue ? (
        <AppButton title={t('swipe_keep_swiping')} onPress={onContinue} />
      ) : (
        <AppButton title={t('session_home')} onPress={onLeave} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1, paddingBottom: 12 },
  content: { gap: 14, paddingTop: 22, paddingBottom: 22 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingVertical: 12,
    paddingLeft: 26,
    paddingRight: 22,
  },
  poster: { width: 84, height: 116, borderRadius: 7 },
  words: { flex: 1 },
  name: { color: Colors.ink, fontSize: 32, lineHeight: 34 },
  meta: { marginTop: 6, color: Colors.ink },
});

import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { LayoutRectangle } from 'react-native';
import { Colors } from '../../constants/Colors';
import { paletteOf } from '../../constants/filmPalette';
import { useI18n } from '../../hooks/useI18n';
import type { Film } from '../../models/film';
import { AlertStrip } from '../common/AlertStrip';
import { AppButton } from '../common/AppButton';
import { AppText } from '../common/AppText';
import { TicketPaper } from '../ticket/TicketPaper';
import { Poster } from './Poster';
import { useFilmDetails } from './useFilmDetails';
import type { useNextRound } from './useNextRound';

function MatchRow({ movie }: { movie: Film }) {
  const [size, setSize] = useState<LayoutRectangle | null>(null);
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

interface Props {
  movies: Film[];
  partnerDone: boolean;
  partnerAway: boolean;
  partnerLeft: boolean;
  nextRound: ReturnType<typeof useNextRound>;
  /** Left out once the deck is finished. */
  onContinue?: () => void;
  onLeave: () => void;
}

/** The films both people want to watch. Another round can start when both have finished. */
export function MatchList({
  movies,
  partnerDone,
  partnerAway,
  partnerLeft,
  nextRound,
  onContinue,
  onLeave,
}: Props) {
  const { t } = useI18n();
  const partnerNews = () => {
    // A round they had started is closed or empty by now.
    if (partnerLeft) return 'session_ended_title';
    // Whoever starts a round goes quiet in this room, so this comes before being away.
    if (nextRound.partnerStarted) return 'round_partner_started';
    // On the way to the next round it no longer matters who is quiet in this one.
    if (nextRound.starting) return null;
    // While they still swipe, the screen itself says that they are away.
    return partnerDone && partnerAway ? 'swipe_partner_away' : null;
  };
  const newsKey = partnerNews();

  return (
    <View style={styles.list}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <AppText variant="title" accessibilityRole="header">
          {t('swipe_results_title')}
        </AppText>
        {movies.length === 0 && partnerDone ? <AppText>{t('swipe_results_empty')}</AppText> : null}
        {!partnerDone && !partnerAway ? <AppText>{t('swipe_partner_still')}</AppText> : null}
        {movies.map((movie) => (
          <MatchRow key={movie.id} movie={movie} />
        ))}
      </ScrollView>
      {onContinue ? (
        <AppButton title={t('swipe_keep_swiping')} onPress={onContinue} />
      ) : (
        <View style={styles.buttons}>
          {nextRound.error ? <AlertStrip message={t('round_failed')} /> : null}
          {newsKey ? (
            <AppText variant="question" style={styles.partnerNews} accessibilityLiveRegion="polite">
              {t(newsKey)}
            </AppText>
          ) : null}
          {partnerDone ? (
            <AppButton
              title={t('round_new')}
              onPress={nextRound.start}
              loading={nextRound.starting}
            />
          ) : null}
          <AppButton
            title={t('session_home')}
            variant={partnerDone ? 'secondary' : 'primary'}
            onPress={onLeave}
            disabled={nextRound.starting}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1, paddingBottom: 12 },
  content: { gap: 14, paddingTop: 22, paddingBottom: 22 },
  buttons: { gap: 10 },
  partnerNews: { color: Colors.accent, fontSize: 22, lineHeight: 28, textAlign: 'center' },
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

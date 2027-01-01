import React from 'react';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../constants/Colors';
import { useI18n } from '../../hooks/useI18n';
import type { Film, FilmSource, PersonSource } from '../../models/film';
import { AppText } from '../common/AppText';
import { TicketPaper } from '../ticket/TicketPaper';
import { cardStyles, STUB_HEIGHT } from './cardStyles';
import type { useFilmDetails } from './useFilmDetails';

/** More would not fit in one row without cutting the names off. */
const MAX_PROVIDERS = 2;

interface Props {
  movie: Film;
  details: ReturnType<typeof useFilmDetails>;
  paper: string;
  width: number;
  height: number;
  /** Which of the two people this phone belongs to. */
  ownSource: PersonSource;
  onPress: () => void;
}

/** Why this film is in the pool of "choose for us"; films of the other modes have no source. */
function sourceKey(source: FilmSource | undefined, ownSource: PersonSource) {
  if (source === 'common') return 'swipe_tag_common';
  if (source === 'userA' || source === 'userB') {
    return source === ownSource ? 'swipe_tag_mine' : 'swipe_tag_partner';
  }
  return null;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <AppText variant="ticket" style={styles.heading}>
        {title}
      </AppText>
      {children}
    </View>
  );
}

/** The other side of the ticket: story and cast, and where to watch on the stub. */
export function CardBack({ movie, details, paper, width, height, ownSource, onPress }: Props) {
  const { t } = useI18n();
  const tearY = height - STUB_HEIGHT;
  const { meta, cast, providers } = details;
  const tag = sourceKey(movie.source, ownSource);
  const line = [
    meta,
    movie.score != null && movie.score > 0 && `★ ${movie.score.toFixed(1)}`,
  ].filter(Boolean);
  const more = providers.length - MAX_PROVIDERS;

  return (
    <View style={StyleSheet.absoluteFill}>
      <TicketPaper width={width} height={height} color={paper} notchY={tearY} tearY={tearY} />
      <ScrollView style={{ height: tearY - 4, flexGrow: 0 }} showsVerticalScrollIndicator={false}>
        <Pressable
          style={[styles.content, { minHeight: tearY - 4 }]}
          onPress={onPress}
          accessibilityRole="button"
          accessibilityHint={t('swipe_flip_back_hint')}
        >
          <AppText variant="ticket" style={styles.title}>
            {movie.title}
          </AppText>
          <AppText variant="strong" style={styles.line}>
            {line.join(' · ')}
          </AppText>
          {movie.reason ? (
            <Section title={tag ? t(tag) : ''}>
              <AppText style={styles.text}>{movie.reason}</AppText>
            </Section>
          ) : null}
          <Section title={t('swipe_story')}>
            <AppText style={styles.text}>{movie.overview || t('swipe_no_overview')}</AppText>
          </Section>
          {cast.length > 0 ? (
            <Section title={t('swipe_cast')}>
              <AppText style={styles.text}>{cast.join('\n')}</AppText>
            </Section>
          ) : null}
        </Pressable>
      </ScrollView>
      <Pressable
        style={[cardStyles.flip, styles.flip]}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={t('swipe_flip')}
      >
        <Ionicons name="sync" size={22} color={Colors.text} />
      </Pressable>
      <View style={[styles.stub, { top: tearY }]}>
        {providers.length > 0 ? (
          <>
            <AppText variant="ticket" style={styles.heading}>
              {t('swipe_providers')}
            </AppText>
            <View style={styles.providers}>
              {providers.slice(0, MAX_PROVIDERS).map((name) => (
                <View key={name} style={styles.provider}>
                  <AppText
                    variant="strong"
                    style={styles.providerName}
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.3}
                  >
                    {name}
                  </AppText>
                </View>
              ))}
              {more > 0 ? (
                <AppText variant="strong" style={styles.text}>
                  +{more}
                </AppText>
              ) : null}
            </View>
            {/* TMDB requires naming JustWatch wherever its provider data is shown (#38). */}
            <AppText variant="caption" style={styles.source} maxFontSizeMultiplier={1.3}>
              {t('swipe_source')}
            </AppText>
          </>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 16 },
  title: { color: Colors.ink, paddingRight: 56 },
  line: { marginTop: 6, color: Colors.ink },
  section: { marginTop: 18 },
  heading: { color: Colors.ink, fontSize: 23, lineHeight: 27 },
  text: { marginTop: 2, color: Colors.ink },
  flip: { backgroundColor: Colors.ink },
  stub: { position: 'absolute', left: 24, right: 24, height: STUB_HEIGHT, paddingTop: 14 },
  providers: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  provider: {
    flexShrink: 1,
    borderRadius: 17,
    paddingHorizontal: 14,
    paddingVertical: 6,
    backgroundColor: Colors.ink,
  },
  providerName: { fontSize: 15 },
  source: { marginTop: 8, color: Colors.ink },
});

import React, { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Colors, Fonts } from '../../constants/Colors';
import { useI18n } from '../../hooks/useI18n';
import { fetchCast } from '../../services/tmdbService';

/** The other side of the film card: story, cast and where to watch. */
export function CardBack({ movie, providers, onPress }) {
  const { t } = useI18n();
  const [cast, setCast] = useState([]);
  const { type = 'movie', tmdbId } = movie;

  useEffect(() => {
    let cancelled = false;
    fetchCast(type, tmdbId).then((names) => {
      if (!cancelled) setCast(names);
    });
    return () => {
      cancelled = true;
    };
  }, [type, tmdbId]);

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
      <Pressable
        style={styles.content}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityHint={t('swipe_flip_back_hint')}
      >
        <Text style={styles.title}>{movie.title}</Text>
        {movie.reason ? <Text style={styles.reason}>{movie.reason}</Text> : null}
        <Text style={styles.body}>{movie.overview || t('swipe_no_overview')}</Text>

        {cast.length > 0 ? (
          <>
            <Text style={styles.heading}>{t('swipe_cast')}</Text>
            <Text style={styles.body}>{cast.join(', ')}</Text>
          </>
        ) : null}

        {providers.length > 0 ? (
          <>
            <Text style={styles.heading}>{t('swipe_providers')}</Text>
            <View style={styles.providers}>
              {providers.map((provider) => (
                <View key={provider.id} style={styles.provider}>
                  <Image source={{ uri: provider.logo }} style={styles.logo} />
                  <Text style={styles.providerName}>{provider.name}</Text>
                </View>
              ))}
            </View>
            {/* TMDB requires naming JustWatch wherever its provider data is shown (#38). */}
            <Text style={styles.source}>JustWatch</Text>
          </>
        ) : null}
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  content: { flexGrow: 1, padding: 20 },
  title: { color: Colors.textPrimary, fontSize: 26, fontFamily: Fonts.display },
  reason: { color: Colors.gold, fontSize: 15, lineHeight: 21, marginTop: 8 },
  heading: { color: Colors.textPrimary, fontSize: 14, fontWeight: '700', marginTop: 18 },
  body: { color: Colors.textSecondary, fontSize: 15, lineHeight: 22, marginTop: 8 },
  providers: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 },
  provider: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logo: { width: 26, height: 26, borderRadius: 6 },
  providerName: { color: Colors.textSecondary, fontSize: 13 },
  source: { color: Colors.textSubtle, fontSize: 11, marginTop: 10 },
});

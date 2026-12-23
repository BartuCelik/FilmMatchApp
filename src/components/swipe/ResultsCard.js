import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts } from '../../constants/Colors';
import { useI18n } from '../../hooks/useI18n';
import { Poster } from './Poster';

/** End of the deck: the films both people liked. */
export function ResultsCard({ movies, partnerDone, style }) {
  const { t } = useI18n();
  return (
    <View style={[style, styles.card]}>
      <Text style={styles.title}>{t('swipe_results_title')}</Text>
      <Text style={styles.summary}>
        {movies.length > 0 ? `${t('swipe_match_count')}${movies.length}` : t('swipe_results_empty')}
      </Text>
      {!partnerDone ? <Text style={styles.waiting}>{t('swipe_partner_still')}</Text> : null}
      <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
        {movies.map((movie) => (
          <View key={movie.id} style={styles.row}>
            <Poster movie={movie} style={styles.thumb} iconSize={24} />
            <View style={styles.meta}>
              <Text style={styles.name} numberOfLines={2}>
                {movie.title}
              </Text>
              {movie.score > 0 ? (
                <Text style={styles.score}>★ {movie.score.toFixed(1)}</Text>
              ) : null}
            </View>
            <Ionicons name="heart" size={20} color={Colors.accent} />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { paddingHorizontal: 18, paddingTop: 20, paddingBottom: 8 },
  title: { color: Colors.textPrimary, fontSize: 26, fontFamily: Fonts.display },
  summary: { color: Colors.gold, fontSize: 14, fontWeight: '700', marginTop: 4 },
  waiting: { color: Colors.textMuted, fontSize: 13, marginTop: 6, lineHeight: 18 },
  list: { flex: 1, marginTop: 14 },
  listContent: { gap: 10, paddingBottom: 12 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 8,
    borderRadius: 14,
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  thumb: { width: 54, height: 80, borderRadius: 8, backgroundColor: Colors.surface2 },
  meta: { flex: 1 },
  name: { color: Colors.textPrimary, fontSize: 17, fontFamily: Fonts.display },
  score: { color: Colors.gold, fontSize: 13, fontWeight: '700', marginTop: 4 },
});

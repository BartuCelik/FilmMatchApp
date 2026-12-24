import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts } from '../constants/Colors';
import { IconSquare } from '../components/common/IconSquare';
import { WedgeBackground } from '../components/common/WedgeBackground';
import { CardStack } from '../components/swipe/CardStack';
import { DetailModal, ProvidersModal } from '../components/swipe/InfoModals';
import { MatchOverlay } from '../components/swipe/MatchOverlay';
import { MessageCard } from '../components/swipe/MessageCard';
import { ResultsCard } from '../components/swipe/ResultsCard';
import { SwipeActions } from '../components/swipe/SwipeActions';
import { SwipeCard } from '../components/swipe/SwipeCard';
import { createSwipeGesture } from '../components/swipe/swipeGesture';
import { useDeck } from '../components/swipe/useDeck';
import { useMatches } from '../components/swipe/useMatches';
import { useStatusToast } from '../components/swipe/useStatusToast';
import { useWatchProviders } from '../components/swipe/useWatchProviders';
import { useI18n } from '../hooks/useI18n';
import { useLiveSession } from '../hooks/useLiveSession';
import { getCurrentUserId } from '../services/authService';
import { saveVote } from '../services/voteService';
import { useSessionParams } from '../store/sessionStore';

export default function SwipeScreen({ navigation }) {
  const { sessionId, mode } = useSessionParams();
  const userId = getCurrentUserId();
  const { t, locale } = useI18n();
  const { session, loading: loadingSession } = useLiveSession(navigation, sessionId);
  const participants = session?.participants ?? [];

  const deck = useDeck({
    sessionId,
    mode: session?.selectedMode ?? mode ?? 'movie',
    locale,
    moviePool: session?.moviePool,
  });
  const { movies } = deck;
  const [currentIndex, setCurrentIndex] = useState(0);
  const currentMovie = movies[currentIndex] ?? null;

  const providers = useWatchProviders(currentMovie, movies[currentIndex + 1]);
  const { matchedMovies, partnerDone, offline, newMatch, dismissNewMatch } = useMatches({
    sessionId,
    userId,
    partnerId: participants.find((uid) => uid !== userId),
    movies,
  });

  const [detailOpen, setDetailOpen] = useState(false);
  const [providersOpen, setProvidersOpen] = useState(false);
  const [toastText, showToast] = useStatusToast();
  const [gesture] = useState(createSwipeGesture);
  const lastSwipedIndexRef = useRef(null);

  const canVote = Boolean(sessionId && userId) && session?.sessionStatus === 'active';

  useEffect(() => {
    gesture.setOnSwipe((direction) => {
      // A second tap can arrive before the next film has been rendered.
      if (!currentMovie || lastSwipedIndexRef.current === currentIndex) return null;
      if (!canVote) {
        showToast(t('swipe_vote_blocked'));
        return null;
      }
      lastSwipedIndexRef.current = currentIndex;

      return () => {
        setCurrentIndex(currentIndex + 1);
        saveVote({
          sessionId,
          userId,
          movieId: currentMovie.id,
          vote: direction === 'right' ? 'like' : 'dislike',
          expiresAt: session.expiresAt,
        }).catch(() => {
          showToast(t('swipe_vote_failed'));
          if (lastSwipedIndexRef.current !== currentIndex) return;
          lastSwipedIndexRef.current = null;
          gesture.cancelDrag();
          setCurrentIndex(currentIndex);
        });
      };
    });
  }, [canVote, currentIndex, currentMovie, gesture, session, sessionId, showToast, t, userId]);

  if (loadingSession || deck.loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator color={Colors.accent} />
        </View>
      </SafeAreaView>
    );
  }

  const total = Math.max(movies.length, 1);
  const position = Math.min(currentIndex + 1, total);

  const renderTopCard = (cardStyle) => {
    if (deck.failed) {
      return (
        <MessageCard message={t('content_load_failed')} onRetry={deck.retry} style={cardStyle} />
      );
    }
    if (movies.length === 0) return <MessageCard message={t('swipe_empty')} style={cardStyle} />;
    if (!currentMovie) {
      return <ResultsCard movies={matchedMovies} partnerDone={partnerDone} style={cardStyle} />;
    }
    return (
      <SwipeCard
        movie={currentMovie}
        style={cardStyle}
        gesture={gesture}
        providers={providers}
        ownSource={participants[0] === userId ? 'userA' : 'userB'}
        onShowProviders={() => setProvidersOpen(true)}
      />
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.content}>
        <WedgeBackground shape="deck" />
        <View style={styles.topRow}>
          <IconSquare onPress={() => navigation.goBack()} accessibilityLabel={t('home_back')}>
            <Ionicons name="arrow-back" size={20} color={Colors.textPrimary} />
          </IconSquare>
          <Text style={styles.title}>{t('swipe_title')}</Text>
          <View style={styles.progress}>
            <Text style={styles.counter}>
              {position}/{total}
            </Text>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${(position / total) * 100}%` }]} />
            </View>
          </View>
        </View>

        {offline ? (
          <Text style={styles.offline} accessibilityRole="alert">
            {t('swipe_offline')}
          </Text>
        ) : null}

        <CardStack remaining={movies.length - currentIndex}>{renderTopCard}</CardStack>

        {currentMovie ? (
          <SwipeActions onSwipe={gesture.swipe} onShowDetails={() => setDetailOpen(true)} />
        ) : null}
        {toastText ? (
          <View style={styles.toast}>
            <Text style={styles.toastText}>{toastText}</Text>
          </View>
        ) : null}
      </View>

      {newMatch ? <MatchOverlay movie={newMatch} onClose={dismissNewMatch} /> : null}
      <DetailModal visible={detailOpen} movie={currentMovie} onClose={() => setDetailOpen(false)} />
      <ProvidersModal
        visible={providersOpen}
        providers={providers}
        onClose={() => setProvidersOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: {
    flex: 1,
    backgroundColor: Colors.background,
    paddingHorizontal: 18,
    paddingTop: 4,
    paddingBottom: 24,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  title: { color: Colors.textPrimary, fontSize: 20, fontFamily: Fonts.display },
  progress: { minWidth: 72, alignItems: 'flex-end' },
  counter: { color: Colors.textPrimary, fontSize: 16, fontWeight: '700' },
  progressTrack: {
    marginTop: 5,
    width: 72,
    height: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.18)',
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: 999, backgroundColor: Colors.gold },
  offline: {
    marginBottom: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: Colors.surface2,
    color: Colors.textPrimary,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  toast: { position: 'absolute', bottom: 112, left: 24, right: 24, alignItems: 'center' },
  toastText: {
    color: Colors.textPrimary,
    fontSize: 12,
    fontWeight: '600',
    backgroundColor: 'rgba(23,14,16,0.86)',
    borderColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    textAlign: 'center',
  },
});

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { collection, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from '../services/firebaseConfig';
import { getScreenRouteParams } from '../services/navigationService';
import { Colors, Fonts } from '../constants/Colors';
import { WedgeBackground } from '../components/common/WedgeBackground';
import { IconSquare } from '../components/common/IconSquare';
import { useSessionDisbandSync } from '../hooks/useSessionDisbandSync';
import { useI18n } from '../hooks/useI18n';
import { fetchContent, fetchContentDetails } from '../services/api';

const SWIPE_THRESHOLD = 110;
const OFFSCREEN_X = 460;
const CARD_MAX_HEIGHT = 560;
const GHOST_ROOM = 24; // top padding of stackWrap so the farthest ghost's peek fits

/** Movie / TV modes swipe TMDB lists; both devices fetch the same endpoint, votes match by id. */
async function loadTmdbItems(mode, locale) {
  if (mode === 'tv') {
    const [popular, topRated] = await Promise.all([
      fetchContent('tv', 'popular', locale),
      fetchContent('tv', 'top_rated', locale),
    ]);
    return [...new Map([...popular, ...topRated].map((item) => [item.id, item])).values()];
  }
  return fetchContent('movie', 'popular', locale);
}

export default function SwipeScreen({ navigation, route }) {
  const merged = getScreenRouteParams(route);
  const sessionId = merged.sessionId;
  const userId = auth.currentUser?.uid ?? null;
  const { t, locale } = useI18n();

  useSessionDisbandSync(navigation, sessionId);

  const [sessionData, setSessionData] = useState(null);
  const [loadingSession, setLoadingSession] = useState(Boolean(sessionId));
  const [tmdbItems, setTmdbItems] = useState(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [stackHeight, setStackHeight] = useState(0);
  const [detailOpen, setDetailOpen] = useState(false);
  const [matchIds, setMatchIds] = useState([]);
  const [providersByMovieId, setProvidersByMovieId] = useState({});
  const [providersModalOpen, setProvidersModalOpen] = useState(false);
  const [providersModalMovieId, setProvidersModalMovieId] = useState(null);
  const [matchMovie, setMatchMovie] = useState(null);
  const [partnerVoteCount, setPartnerVoteCount] = useState(0);
  const [statusToastText, setStatusToastText] = useState('');
  const previousMatchIdsRef = useRef([]);
  const statusToastTimerRef = useRef(null);

  const pan = useRef(new Animated.Value(0)).current;
  const animatingRef = useRef(false);

  const selectedMode = sessionData?.selectedMode ?? merged.mode ?? 'movie';
  const isAiMode = selectedMode === 'ai';
  const participants = Array.isArray(sessionData?.participants) ? sessionData.participants : [];
  const participantsKey = participants.join(',');

  const movies = useMemo(() => {
    if (isAiMode) return Array.isArray(sessionData?.moviePool) ? sessionData.moviePool : [];
    return tmdbItems ?? [];
  }, [isAiMode, sessionData?.moviePool, tmdbItems]);
  const loadingMovies = !isAiMode && tmdbItems === null;

  // Card adapts to the measured stack area; 0 until onLayout fires (deck not rendered yet).
  const cardHeight = stackHeight > 0 ? Math.min(CARD_MAX_HEIGHT, stackHeight - GHOST_ROOM) : 0;
  const ghostShift = (scale, peek) => -((cardHeight * (1 - scale)) / 2 + peek);

  const currentMovie = movies[currentIndex] || null;
  const nextMovie = movies[currentIndex + 1] || null;
  const thirdMovie = movies[currentIndex + 2] || null;
  const movieById = useMemo(
    () => new Map(movies.map((movie) => [String(movie.id), movie])),
    [movies],
  );
  const matchedMovies = matchIds.map((id) => movieById.get(id)).filter(Boolean);
  const partnerDone = movies.length > 0 && partnerVoteCount >= movies.length;
  const activeProviders = providersModalMovieId
    ? providersByMovieId[providersModalMovieId] || []
    : [];
  const totalMovies = Math.max(movies.length, 1);
  const progressValue = Math.min((currentIndex + 1) / totalMovies, 1);

  const movieTags = (movie) => {
    if (movie.source === 'common') return [t('swipe_tag_common')];
    if (movie.source === 'userA' || movie.source === 'userB') {
      const ownSource = participants[0] === userId ? 'userA' : 'userB';
      return [movie.source === ownSource ? t('swipe_tag_mine') : t('swipe_tag_partner')];
    }
    return typeof movie.score === 'number' && movie.score > 0
      ? [`★ ${movie.score.toFixed(1)}`]
      : [];
  };

  const showStatusToast = useCallback((text) => {
    setStatusToastText(text);
    if (statusToastTimerRef.current) clearTimeout(statusToastTimerRef.current);
    statusToastTimerRef.current = setTimeout(() => {
      setStatusToastText('');
      statusToastTimerRef.current = null;
    }, 1500);
  }, []);

  useEffect(() => {
    if (isAiMode) return undefined;
    let cancelled = false;
    setTmdbItems(null);
    loadTmdbItems(selectedMode, locale).then((items) => {
      if (!cancelled) setTmdbItems(items);
    });
    return () => {
      cancelled = true;
    };
  }, [isAiMode, selectedMode, locale]);

  useEffect(() => {
    let cancelled = false;
    const toPrefetch = [currentMovie, nextMovie].filter(Boolean);
    const missing = toPrefetch.filter(
      (movie) => providersByMovieId[String(movie.id)] === undefined,
    );
    if (missing.length === 0) return undefined;

    (async () => {
      for (const movie of missing) {
        if (!movie.tmdbId) continue;
        const details = await fetchContentDetails(movie.type || 'movie', movie.tmdbId, locale);
        if (cancelled) return;
        setProvidersByMovieId((prev) => ({
          ...prev,
          [String(movie.id)]: Array.isArray(details?.providers) ? details.providers : [],
        }));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [currentMovie, nextMovie, providersByMovieId, locale]);

  useEffect(() => {
    if (!sessionId) return undefined;
    const unsub = onSnapshot(doc(db, 'sessions', sessionId), (snap) => {
      setSessionData(snap.exists() ? snap.data() : null);
      setLoadingSession(false);
    });
    return unsub;
  }, [sessionId]);

  useEffect(() => {
    if (!sessionId || !userId) return undefined;
    const partnerId = participantsKey.split(',').find((uid) => uid && uid !== userId);
    if (!partnerId) return undefined;
    const votesRef = collection(db, 'sessions', sessionId, 'votes');
    return onSnapshot(votesRef, (snap) => {
      const votesByUser = {};
      snap.forEach((d) => {
        votesByUser[d.id] = d.data()?.votes || {};
      });
      const ownVotes = votesByUser[userId] || {};
      const partnerVotes = votesByUser[partnerId] || {};
      const ownLikes = Object.keys(ownVotes).filter((movieId) => ownVotes[movieId] === 'like');
      const intersection = ownLikes.filter((movieId) => partnerVotes[movieId] === 'like');
      setMatchIds(intersection);
      setPartnerVoteCount(Object.keys(partnerVotes).length);
      const previous = previousMatchIdsRef.current;
      const newMatches = intersection.filter((id) => !previous.includes(id));
      const newest =
        newMatches.length > 0 ? movieById.get(newMatches[newMatches.length - 1]) : null;
      if (newest) {
        setMatchMovie(newest);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
      previousMatchIdsRef.current = intersection;
    });
  }, [movieById, sessionId, userId, participantsKey]);

  useEffect(
    () => () => {
      if (statusToastTimerRef.current) clearTimeout(statusToastTimerRef.current);
    },
    [],
  );

  const canVote = Boolean(sessionId && userId) && sessionData?.sessionStatus === 'active';

  const finalizeSwipe = useCallback(
    (direction) => {
      const movie = movies[currentIndex];
      setCurrentIndex((prev) => prev + 1);
      pan.setValue(0);
      animatingRef.current = false;
      if (!movie) return;
      const voteRef = doc(db, 'sessions', sessionId, 'votes', userId);
      setDoc(
        voteRef,
        {
          votes: { [String(movie.id)]: direction === 'right' ? 'like' : 'dislike' },
          updatedAt: serverTimestamp(),
          // Same expiry as the session so the TTL policy removes votes too (#25).
          ...(sessionData?.expiresAt ? { expiresAt: sessionData.expiresAt } : {}),
        },
        { merge: true },
      ).catch(() => showStatusToast(t('swipe_vote_failed')));
    },
    [currentIndex, movies, pan, sessionData?.expiresAt, sessionId, showStatusToast, t, userId],
  );

  const springBack = useCallback(() => {
    Animated.spring(pan, { toValue: 0, useNativeDriver: true }).start();
  }, [pan]);

  const triggerSwipe = useCallback(
    (direction) => {
      if (!currentMovie || animatingRef.current) return;
      if (!canVote) {
        showStatusToast(t('swipe_vote_blocked'));
        springBack();
        return;
      }
      animatingRef.current = true;
      Animated.timing(pan, {
        toValue: direction === 'right' ? OFFSCREEN_X : -OFFSCREEN_X,
        duration: 220,
        useNativeDriver: true,
      }).start(() => finalizeSwipe(direction));
    },
    [canVote, currentMovie, finalizeSwipe, pan, showStatusToast, springBack, t],
  );

  // PanResponder is created once; read the latest callbacks through refs.
  const triggerSwipeRef = useRef(triggerSwipe);
  triggerSwipeRef.current = triggerSwipe;
  const springBackRef = useRef(springBack);
  springBackRef.current = springBack;

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) =>
        !animatingRef.current && Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderMove: (_, g) => pan.setValue(g.dx),
      onPanResponderRelease: (_, g) => {
        if (Math.abs(g.dx) > SWIPE_THRESHOLD) triggerSwipeRef.current(g.dx > 0 ? 'right' : 'left');
        else springBackRef.current();
      },
      onPanResponderTerminate: () => springBackRef.current(),
    }),
  ).current;

  const topCardStyle = {
    transform: [
      { translateX: pan },
      {
        rotateZ: pan.interpolate({
          inputRange: [-240, 0, 240],
          outputRange: ['-12deg', '0deg', '12deg'],
          extrapolate: 'clamp',
        }),
      },
    ],
  };
  const likeOverlay = {
    opacity: pan.interpolate({
      inputRange: [0, 80, 180],
      outputRange: [0, 0.2, 0.45],
      extrapolate: 'clamp',
    }),
  };
  const dislikeOverlay = {
    opacity: pan.interpolate({
      inputRange: [-180, -80, 0],
      outputRange: [0.45, 0.2, 0],
      extrapolate: 'clamp',
    }),
  };
  // Stamps fade in with the drag and are fully opaque by the swipe threshold.
  const likeStamp = {
    opacity: pan.interpolate({
      inputRange: [16, SWIPE_THRESHOLD],
      outputRange: [0, 1],
      extrapolate: 'clamp',
    }),
    transform: [
      { rotate: '-14deg' },
      {
        scale: pan.interpolate({
          inputRange: [0, SWIPE_THRESHOLD],
          outputRange: [1.25, 1],
          extrapolate: 'clamp',
        }),
      },
    ],
  };
  const nopeStamp = {
    opacity: pan.interpolate({
      inputRange: [-SWIPE_THRESHOLD, -16],
      outputRange: [1, 0],
      extrapolate: 'clamp',
    }),
    transform: [
      { rotate: '14deg' },
      {
        scale: pan.interpolate({
          inputRange: [-SWIPE_THRESHOLD, 0],
          outputRange: [1, 1.25],
          extrapolate: 'clamp',
        }),
      },
    ],
  };

  if (loadingSession || loadingMovies) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator color={Colors.accent} />
        </View>
      </SafeAreaView>
    );
  }

  const currentProviders = currentMovie ? providersByMovieId[String(currentMovie.id)] || [] : [];

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.bg}>
        <WedgeBackground shape="deck" />
        <View style={styles.topRow}>
          <IconSquare onPress={() => navigation.goBack()} accessibilityLabel={t('home_back')}>
            <Ionicons name="arrow-back" size={20} color={Colors.textPrimary} />
          </IconSquare>
          <Text style={styles.title}>{t('swipe_title')}</Text>
          <View style={styles.progressWrap}>
            <Text style={styles.counter}>
              {Math.min(currentIndex + 1, totalMovies)}/{totalMovies}
            </Text>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${progressValue * 100}%` }]} />
            </View>
          </View>
        </View>

        <View
          style={styles.stackWrap}
          onLayout={(e) => setStackHeight(Math.round(e.nativeEvent.layout.height))}
        >
          {cardHeight > 0 ? (
            <>
              {/* Ghosts: only when >=3 / >=2 cards remain (current included). */}
              {thirdMovie ? (
                <View
                  pointerEvents="none"
                  style={[
                    styles.card,
                    styles.ghost2,
                    {
                      height: cardHeight,
                      transform: [{ translateY: ghostShift(0.88, 24) }, { scale: 0.88 }],
                    },
                  ]}
                />
              ) : null}
              {nextMovie ? (
                <View
                  pointerEvents="none"
                  style={[
                    styles.card,
                    styles.ghost1,
                    {
                      height: cardHeight,
                      transform: [{ translateY: ghostShift(0.94, 12) }, { scale: 0.94 }],
                    },
                  ]}
                />
              ) : null}

              {currentMovie ? (
                <Animated.View
                  style={[styles.card, { height: cardHeight }, topCardStyle]}
                  {...panResponder.panHandlers}
                >
                  <Image source={{ uri: currentMovie.image || undefined }} style={styles.poster} />
                  <Animated.View
                    pointerEvents="none"
                    style={[styles.swipeOverlay, styles.likeGlow, likeOverlay]}
                  />
                  <Animated.View
                    pointerEvents="none"
                    style={[styles.swipeOverlay, styles.dislikeGlow, dislikeOverlay]}
                  />
                  <Animated.View
                    pointerEvents="none"
                    style={[styles.stamp, styles.stampLike, likeStamp]}
                  >
                    <Text style={[styles.stampText, styles.stampLikeText]}>
                      {t('swipe_stamp_like')}
                    </Text>
                  </Animated.View>
                  <Animated.View
                    pointerEvents="none"
                    style={[styles.stamp, styles.stampNope, nopeStamp]}
                  >
                    <Text style={[styles.stampText, styles.stampNopeText]}>
                      {t('swipe_stamp_nope')}
                    </Text>
                  </Animated.View>

                  <LinearGradient
                    colors={['transparent', 'rgba(23,14,16,0.95)']}
                    style={styles.metaWrap}
                  >
                    <Text style={styles.movieTitle} numberOfLines={1}>
                      {currentMovie.title}
                    </Text>
                    <Text style={styles.movieDesc} numberOfLines={2}>
                      {currentMovie.reason || currentMovie.overview || t('swipe_no_overview')}
                    </Text>
                    <View style={styles.tagRow}>
                      {movieTags(currentMovie).map((tag) => (
                        <View
                          key={`${currentMovie.id}-${tag}`}
                          style={[styles.tagPill, tag.startsWith('★') && styles.ratingPill]}
                        >
                          <Text style={[styles.tagText, tag.startsWith('★') && styles.ratingText]}>
                            {tag}
                          </Text>
                        </View>
                      ))}
                    </View>
                    <View style={styles.providersRow}>
                      {currentProviders.slice(0, 2).map((provider) => (
                        <View
                          key={`${currentMovie.id}-p-${provider.id}`}
                          style={styles.providerLogoBubble}
                        >
                          <Image
                            source={{ uri: provider.logo }}
                            style={styles.providerLogo}
                            resizeMode="cover"
                          />
                        </View>
                      ))}
                      {currentProviders.length > 2 ? (
                        <TouchableOpacity
                          style={styles.providerPlus}
                          activeOpacity={0.85}
                          onPress={() => {
                            setProvidersModalMovieId(String(currentMovie.id));
                            setProvidersModalOpen(true);
                          }}
                        >
                          <Text style={styles.providerPlusText}>
                            +{currentProviders.length - 2}
                          </Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  </LinearGradient>
                </Animated.View>
              ) : movies.length === 0 ? (
                <View style={[styles.card, styles.doneCard, { height: cardHeight }]}>
                  <Text style={styles.doneTitle}>{t('swipe_empty')}</Text>
                </View>
              ) : (
                <View style={[styles.card, styles.resultsCard, { height: cardHeight }]}>
                  <Text style={styles.resultsTitle}>{t('swipe_results_title')}</Text>
                  <Text style={styles.resultsSub}>
                    {matchedMovies.length > 0
                      ? `${t('swipe_match_count')}${matchedMovies.length}`
                      : t('swipe_results_empty')}
                  </Text>
                  {!partnerDone ? (
                    <Text style={styles.resultsWaiting}>{t('swipe_partner_still')}</Text>
                  ) : null}
                  <ScrollView
                    style={styles.resultsList}
                    contentContainerStyle={styles.resultsListContent}
                  >
                    {matchedMovies.map((movie) => (
                      <View key={`match-${movie.id}`} style={styles.resultRow}>
                        <Image
                          source={{ uri: movie.image || undefined }}
                          style={styles.resultThumb}
                        />
                        <View style={styles.resultMeta}>
                          <Text style={styles.resultName} numberOfLines={2}>
                            {movie.title}
                          </Text>
                          {typeof movie.score === 'number' && movie.score > 0 ? (
                            <Text style={styles.resultScore}>★ {movie.score.toFixed(1)}</Text>
                          ) : null}
                        </View>
                        <Ionicons name="heart" size={20} color={Colors.accent} />
                      </View>
                    ))}
                  </ScrollView>
                </View>
              )}
            </>
          ) : null}
        </View>

        {currentMovie ? (
          <View style={styles.actionsRow}>
            <Pressable
              onPress={() => triggerSwipe('left')}
              accessibilityRole="button"
              accessibilityLabel={t('swipe_dislike')}
              style={({ pressed }) => [
                styles.actionBtn,
                styles.actionSide,
                pressed && styles.actionPressed,
              ]}
            >
              <Ionicons name="close" size={28} color={Colors.textPrimary} />
            </Pressable>
            <Pressable
              onPress={() => setDetailOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={t('swipe_details')}
              style={({ pressed }) => [
                styles.actionBtn,
                styles.actionSide,
                pressed && styles.actionPressed,
              ]}
            >
              <Ionicons name="eye-outline" size={24} color={Colors.textPrimary} />
            </Pressable>
            <Pressable
              onPress={() => triggerSwipe('right')}
              accessibilityRole="button"
              accessibilityLabel={t('swipe_like')}
              style={({ pressed }) => [styles.actionBtnLike, pressed && styles.actionPressed]}
            >
              <LinearGradient
                colors={[Colors.accent, Colors.accentDeep]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.actionLikeFill}
              >
                <Ionicons name="heart" size={28} color={Colors.onAccent} />
              </LinearGradient>
            </Pressable>
          </View>
        ) : null}
        {statusToastText ? (
          <View style={styles.statusToast}>
            <Text style={styles.statusToastText}>{statusToastText}</Text>
          </View>
        ) : null}
      </View>

      <Modal
        visible={Boolean(matchMovie)}
        transparent
        animationType="fade"
        onRequestClose={() => setMatchMovie(null)}
      >
        <View style={styles.matchBackdrop}>
          <View style={styles.matchCard}>
            <Image source={{ uri: matchMovie?.image || undefined }} style={styles.matchPoster} />
            <LinearGradient
              colors={['rgba(23,14,16,0.15)', 'rgba(23,14,16,0.55)', 'rgba(23,14,16,0.97)']}
              style={styles.matchShade}
            >
              <Text style={styles.matchTitle}>{t('swipe_match_title')}</Text>
              <Text style={styles.matchSub}>{t('swipe_match_sub')}</Text>
              <Text style={styles.matchMovieName} numberOfLines={2}>
                {matchMovie?.title || ''}
              </Text>
              <TouchableOpacity
                onPress={() => setMatchMovie(null)}
                activeOpacity={0.85}
                accessibilityRole="button"
                style={styles.matchButton}
              >
                <Text style={styles.matchButtonText}>{t('swipe_keep_swiping')}</Text>
              </TouchableOpacity>
            </LinearGradient>
          </View>
        </View>
      </Modal>

      <Modal
        visible={detailOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setDetailOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{currentMovie?.title || ''}</Text>
            {currentMovie?.reason ? (
              <Text style={styles.modalBody}>{currentMovie.reason}</Text>
            ) : null}
            <Text style={styles.modalBody}>{currentMovie?.overview || t('swipe_no_overview')}</Text>
            <TouchableOpacity onPress={() => setDetailOpen(false)} style={styles.modalCloseBtn}>
              <Text style={styles.modalCloseText}>{t('swipe_close')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={providersModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setProvidersModalOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setProvidersModalOpen(false)}>
          <Pressable style={styles.providersModalCard} onPress={() => {}}>
            <Text style={styles.modalTitle}>{t('swipe_providers')}</Text>
            <View style={styles.providersGrid}>
              {activeProviders.map((provider) => (
                <View key={`provider-all-${provider.id}`} style={styles.providersGridItem}>
                  <View style={styles.providerLogoBubbleLarge}>
                    <Image source={{ uri: provider.logo }} style={styles.providerLogoLarge} />
                  </View>
                  <Text style={styles.providerName} numberOfLines={1}>
                    {provider.name}
                  </Text>
                </View>
              ))}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  bg: {
    flex: 1,
    backgroundColor: Colors.background,
    paddingHorizontal: 18,
    paddingTop: 4,
    paddingBottom: 24,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  title: { color: Colors.textPrimary, fontSize: 20, fontFamily: Fonts.display },
  progressWrap: { minWidth: 72, alignItems: 'flex-end' },
  counter: { color: Colors.textPrimary, fontSize: 16, fontWeight: '700' },
  progressTrack: {
    marginTop: 5,
    width: 72,
    height: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.18)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: Colors.gold,
  },
  stackWrap: {
    flex: 1,
    paddingTop: GHOST_ROOM,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 10,
  },
  ghost1: {
    position: 'absolute',
    backgroundColor: Colors.surface2,
    opacity: 0.55,
  },
  ghost2: {
    position: 'absolute',
    backgroundColor: Colors.surface2,
    opacity: 0.3,
  },
  poster: { width: '100%', flex: 1 },
  swipeOverlay: { ...StyleSheet.absoluteFillObject },
  likeGlow: { backgroundColor: 'rgba(34, 197, 94, 0.35)' },
  dislikeGlow: { backgroundColor: 'rgba(248, 113, 113, 0.35)' },
  metaWrap: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 14 },
  movieTitle: { color: Colors.textPrimary, fontSize: 30, fontFamily: Fonts.display },
  movieDesc: { color: Colors.textSecondary, fontSize: 15, lineHeight: 20, marginTop: 4 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  tagPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(23,14,16,0.6)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  tagText: { color: Colors.textPrimary, fontSize: 12, fontWeight: '600' },
  ratingPill: { backgroundColor: Colors.gold, borderColor: Colors.gold },
  ratingText: { color: Colors.background, fontWeight: '700' },
  providersRow: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  providerLogoBubble: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  providerLogo: {
    width: 20,
    height: 20,
    borderRadius: 10,
  },
  providerPlus: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.24)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  providerPlusText: {
    color: Colors.textPrimary,
    fontSize: 16,
    fontWeight: '700',
    marginTop: -1,
  },
  doneCard: { alignItems: 'center', justifyContent: 'center' },
  doneTitle: { color: Colors.textPrimary, fontSize: 24, fontFamily: Fonts.display },
  actionsRow: {
    marginTop: 20,
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    alignItems: 'center',
  },
  actionBtn: {
    width: 54,
    height: 54,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionPressed: { opacity: 0.85 },
  actionSide: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 1,
    shadowRadius: 10,
    elevation: 6,
  },
  actionBtnLike: {
    width: 62,
    height: 62,
    borderRadius: 18,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 12,
    elevation: 8,
  },
  actionLikeFill: {
    flex: 1,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stamp: {
    position: 'absolute',
    top: 34,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderWidth: 4,
    borderRadius: 10,
    backgroundColor: 'rgba(23,14,16,0.35)',
  },
  stampLike: { left: 22, borderColor: Colors.matchBright },
  stampNope: { right: 22, borderColor: Colors.accent },
  stampText: { fontSize: 34, fontWeight: '900', letterSpacing: 2 },
  stampLikeText: { color: Colors.matchBright },
  stampNopeText: { color: Colors.accent },
  resultsCard: { paddingHorizontal: 18, paddingTop: 20, paddingBottom: 8 },
  resultsTitle: { color: Colors.textPrimary, fontSize: 26, fontFamily: Fonts.display },
  resultsSub: { color: Colors.gold, fontSize: 14, fontWeight: '700', marginTop: 4 },
  resultsWaiting: { color: Colors.textMuted, fontSize: 13, marginTop: 6, lineHeight: 18 },
  resultsList: { flex: 1, marginTop: 14 },
  resultsListContent: { gap: 10, paddingBottom: 12 },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 8,
    borderRadius: 14,
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  resultThumb: { width: 54, height: 80, borderRadius: 8, backgroundColor: Colors.surface2 },
  resultMeta: { flex: 1 },
  resultName: { color: Colors.textPrimary, fontSize: 17, fontFamily: Fonts.display },
  resultScore: { color: Colors.gold, fontSize: 13, fontWeight: '700', marginTop: 4 },
  matchBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.8)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  matchCard: {
    width: '100%',
    maxWidth: 380,
    aspectRatio: 2 / 3,
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: Colors.surface,
    borderWidth: 2,
    borderColor: Colors.gold,
  },
  matchPoster: { ...StyleSheet.absoluteFillObject },
  matchShade: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  matchTitle: {
    color: Colors.gold,
    fontSize: 56,
    fontFamily: Fonts.display,
    textAlign: 'center',
    textShadowColor: Colors.shadow,
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 10,
  },
  matchSub: { color: Colors.textPrimary, fontSize: 16, fontWeight: '600', marginTop: 2 },
  matchMovieName: {
    color: Colors.textSecondary,
    fontSize: 20,
    fontFamily: Fonts.display,
    textAlign: 'center',
    marginTop: 10,
  },
  matchButton: {
    marginTop: 20,
    alignSelf: 'stretch',
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: 'center',
    backgroundColor: Colors.accent,
  },
  matchButtonText: { color: Colors.onAccent, fontSize: 16, fontWeight: '700' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: Colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  modalCard: {
    width: '100%',
    borderRadius: 18,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 18,
  },
  modalTitle: { color: Colors.textPrimary, fontSize: 22, fontFamily: Fonts.display },
  modalBody: { color: Colors.textSecondary, fontSize: 15, marginTop: 10, lineHeight: 22 },
  modalCloseBtn: {
    marginTop: 16,
    alignSelf: 'flex-end',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: Colors.surface2,
  },
  modalCloseText: { color: Colors.textPrimary, fontWeight: '600' },
  providersModalCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 18,
    backgroundColor: 'rgba(35,21,24,0.92)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    padding: 18,
  },
  providersGrid: {
    marginTop: 14,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  providersGridItem: {
    width: 72,
    alignItems: 'center',
  },
  providerLogoBubbleLarge: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  providerLogoLarge: {
    width: 30,
    height: 30,
    borderRadius: 15,
  },
  providerName: {
    marginTop: 6,
    color: Colors.textSecondary,
    fontSize: 11,
    textAlign: 'center',
  },
  statusToast: {
    position: 'absolute',
    bottom: 112,
    left: 24,
    right: 24,
    alignItems: 'center',
  },
  statusToastText: {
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

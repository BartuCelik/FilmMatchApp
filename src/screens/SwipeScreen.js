import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Animated, { useSharedValue, withSpring } from 'react-native-reanimated';
import { AlertStrip } from '../components/common/AlertStrip';
import { People } from '../components/room/People';
import { Room } from '../components/room/Room';
import { RoomHeader } from '../components/room/RoomHeader';
import { Deck } from '../components/swipe/Deck';
import { DeckLight } from '../components/swipe/DeckLight';
import { MatchList } from '../components/swipe/MatchList';
import { MatchOverlay } from '../components/swipe/MatchOverlay';
import { MessageCard } from '../components/swipe/MessageCard';
import { SwipeActions } from '../components/swipe/SwipeActions';
import { useDeck } from '../components/swipe/useDeck';
import { useMatches } from '../components/swipe/useMatches';
import { useStatusToast } from '../components/swipe/useStatusToast';
import { Colors } from '../constants/Colors';
import { Springs, stepIn } from '../constants/motion';
import { useI18n } from '../hooks/useI18n';
import { useLiveSession } from '../hooks/useLiveSession';
import { getCurrentUserId } from '../services/authService';
import { saveVote } from '../services/voteService';
import { useSessionParams } from '../store/sessionStore';

/** The last card flies off before the list takes the place of the deck. */
const LAST_CARD_MS = 420;

export default function SwipeScreen({ navigation }) {
  const { sessionId, mode } = useSessionParams();
  const userId = getCurrentUserId();
  const { t, locale } = useI18n();
  const { session, loading: loadingSession } = useLiveSession(navigation, sessionId);
  const participants = session?.participants ?? [];

  const { movies, loading, failed, retry } = useDeck({
    // The room decides the mode and the platforms, so nothing is fetched before it is known.
    ready: Boolean(session),
    sessionId,
    mode: session?.selectedMode ?? mode ?? 'movie',
    locale,
    platforms: session?.platforms,
    moviePool: session?.moviePool,
  });
  const { matchedMovies, partnerDone, offline, newMatch, dismissNewMatch } = useMatches({
    sessionId,
    userId,
    partnerId: participants.find((uid) => uid !== userId),
    movies,
  });
  const [toastText, showToast] = useStatusToast();

  const [currentIndex, setCurrentIndex] = useState(0);
  // Which way each card left, by its position in the deck.
  const [exits, setExits] = useState({});
  const [listOpen, setListOpen] = useState(false);
  const [deckLeft, setDeckLeft] = useState(false);
  // Changes at once, so a second swipe before the next film has been rendered is noticed.
  const topRef = useRef(0);
  const top = useSharedValue(0);
  const depth = useSharedValue(0);
  const drag = useSharedValue(0);

  const deckDone = movies.length > 0 && currentIndex >= movies.length;
  useEffect(() => {
    if (!deckDone) return undefined;
    const timer = setTimeout(() => setDeckLeft(true), LAST_CARD_MS);
    return () => {
      clearTimeout(timer);
      setDeckLeft(false);
    };
  }, [deckDone]);

  const goTo = (index, position, exit) => {
    topRef.current = index;
    top.set(index);
    depth.set(withSpring(index, Springs.next));
    setExits((prev) => ({ ...prev, [position]: exit }));
    setCurrentIndex(index);
  };

  /** Votes on the film at `position`; false when the vote does not count. */
  const swipe = (position, direction) => {
    if (position !== topRef.current || !movies[position]) return false;
    if (!sessionId || !userId || session?.sessionStatus !== 'active') {
      showToast(t('swipe_vote_blocked'));
      return false;
    }
    goTo(position + 1, position, direction);
    saveVote({
      sessionId,
      userId,
      movieId: movies[position].id,
      vote: direction === 'right' ? 'like' : 'dislike',
      expiresAt: session.expiresAt,
    }).catch(() => {
      showToast(t('swipe_vote_failed'));
      // Only the last vote can be taken back; later ones have moved on.
      if (topRef.current === position + 1) goTo(position, position, null);
    });
    return true;
  };

  const openList = useCallback(() => {
    dismissNewMatch();
    setListOpen(true);
  }, [dismissNewMatch]);

  const leave = () => navigation.popToTop();
  const isHost = session?.hostId === userId;
  const swiping = movies.length > 0 && !deckLeft && !listOpen;

  const renderContent = () => {
    if (loadingSession || loading) {
      return <ActivityIndicator color={Colors.text} style={styles.loading} />;
    }
    if (failed) return <MessageCard message={t('content_load_failed')} onRetry={retry} />;
    if (movies.length === 0) return <MessageCard message={t('swipe_empty')} />;
    if (!swiping) {
      return (
        <Animated.View style={styles.list} entering={stepIn}>
          <MatchList
            movies={matchedMovies}
            partnerDone={partnerDone}
            onContinue={deckDone ? undefined : () => setListOpen(false)}
            onLeave={leave}
          />
        </Animated.View>
      );
    }
    return (
      <>
        <Deck
          movies={movies}
          currentIndex={currentIndex}
          exits={exits}
          deck={{ top, depth, drag }}
          ownSource={participants[0] === userId ? 'userA' : 'userB'}
          onSwipe={swipe}
        />
        <SwipeActions drag={drag} onSwipe={(direction) => swipe(currentIndex, direction)} />
      </>
    );
  };

  return (
    <View style={styles.screen}>
      {/* Android's screen reader would otherwise still reach the deck behind the match. */}
      <View style={styles.screen} aria-hidden={Boolean(newMatch)}>
        <Room
          light={
            <DeckLight movies={movies} currentIndex={currentIndex} depth={depth} dimmed={offline} />
          }
        >
          <RoomHeader
            icon="close"
            backLabel={t('room_leave')}
            onBack={leave}
            title={swiping ? `${Math.min(currentIndex + 1, movies.length)} / ${movies.length}` : ''}
          >
            {session ? <People isHost={isHost} /> : null}
          </RoomHeader>
          <View style={styles.content}>
            {offline ? <AlertStrip message={t('swipe_offline')} style={styles.offline} /> : null}
            {renderContent()}
            {toastText ? <AlertStrip message={toastText} style={styles.toast} /> : null}
          </View>
        </Room>
      </View>
      {newMatch ? (
        <MatchOverlay
          key={newMatch.id}
          movie={newMatch}
          isHost={isHost}
          onContinue={dismissNewMatch}
          onWatch={openList}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flex: 1, paddingHorizontal: 22 },
  loading: { flex: 1 },
  list: { flex: 1 },
  offline: { marginTop: 8 },
  toast: { position: 'absolute', left: 22, right: 22, bottom: 92, zIndex: 20 },
});

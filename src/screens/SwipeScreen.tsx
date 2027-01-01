import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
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
import { useNextRound } from '../components/swipe/useNextRound';
import { usePartnerAway } from '../components/swipe/usePartnerAway';
import { useStatusToast } from '../components/swipe/useStatusToast';
import { useSwiping } from '../components/swipe/useSwiping';
import { Colors } from '../constants/Colors';
import { SCREEN_MARGIN } from '../constants/layout';
import { stepIn } from '../constants/motion';
import { useBackButton } from '../hooks/useBackButton';
import { useI18n } from '../hooks/useI18n';
import { useLiveSession } from '../hooks/useLiveSession';
import type { ScreenProps } from '../navigation/types';
import { getCurrentUserId } from '../services/authService';
import { saveLeft } from '../services/voteService';
import { getSessionParams } from '../store/sessionStore';

export default function SwipeScreen({ navigation }: ScreenProps<'Swipe'>) {
  // The next round changes the room of the app while this screen is still closing.
  const [{ sessionId }] = useState(getSessionParams);
  const userId = getCurrentUserId();
  const { t, locale } = useI18n();
  const { session, loading: loadingSession, leave } = useLiveSession(navigation, sessionId);
  const participants = session?.participants ?? [];

  const { movies, loading, failed, retry } = useDeck({
    // The room decides the mode, the platforms and the country, so nothing is fetched before it is known.
    ready: Boolean(session),
    sessionId,
    mode: session?.selectedMode ?? 'movie',
    locale,
    platforms: session?.platforms,
    region: session?.region,
    moviePool: session?.moviePool,
  });
  const {
    matchedMovies,
    partnerDone,
    partnerSeenAt,
    partnerLeft,
    synced,
    offline,
    newMatch,
    dismissNewMatch,
  } = useMatches({
    sessionId,
    userId,
    partnerId: participants.find((uid) => uid !== userId),
    movies,
  });
  const partnerAway = usePartnerAway({
    sessionId,
    userId,
    expiresAt: session?.expiresAt,
    partnerSeenAt,
    synced,
  });
  const [toastText, showToast] = useStatusToast();

  const { currentIndex, exits, deck, deckDone, deckLeft, swipe } = useSwiping({
    session,
    sessionId,
    userId,
    movies,
    onProblem: (key) => showToast(t(key)),
  });
  const nextRound = useNextRound({ session, sessionId, userId, navigation });
  const [listOpen, setListOpen] = useState(false);

  const openList = () => {
    dismissNewMatch();
    setListOpen(true);
  };

  // Once both have finished, the partner may still be reading the list.
  const goHome = () => {
    const endRoom = !(deckDone && partnerDone);
    if (!endRoom && sessionId && userId) {
      saveLeft({ sessionId, userId, expiresAt: session?.expiresAt }).catch(() => {});
    }
    leave({ endRoom });
  };
  useBackButton(goHome);
  const isHost = session?.hostId === userId;
  const swiping = movies.length > 0 && !deckLeft && !listOpen;

  // Whoever has finished the list may leave, so that is no problem.
  const partnerMissing = partnerAway && !partnerDone ? 'swipe_partner_away' : null;
  const connectionProblem = offline ? 'swipe_offline' : partnerMissing;

  const renderContent = () => {
    if (loadingSession || loading) {
      return <ActivityIndicator color={Colors.text} style={styles.fill} />;
    }
    if (failed) return <MessageCard message={t('content_load_failed')} onRetry={retry} />;
    if (movies.length === 0) return <MessageCard message={t('swipe_empty')} />;
    if (!swiping) {
      return (
        <Animated.View style={styles.fill} entering={stepIn}>
          <MatchList
            movies={matchedMovies}
            partnerDone={partnerDone}
            partnerAway={partnerAway}
            partnerLeft={partnerLeft}
            nextRound={nextRound}
            onContinue={deckDone ? undefined : () => setListOpen(false)}
            onLeave={goHome}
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
          deck={deck}
          ownSource={participants[0] === userId ? 'userA' : 'userB'}
          onSwipe={swipe}
        />
        <SwipeActions drag={deck.drag} onSwipe={(direction) => swipe(currentIndex, direction)} />
      </>
    );
  };

  return (
    <View style={styles.fill}>
      {/* Android's screen reader would otherwise still reach the deck behind the match. */}
      <View style={styles.fill} aria-hidden={Boolean(newMatch)}>
        <Room
          light={
            <DeckLight
              movies={movies}
              currentIndex={currentIndex}
              depth={deck.depth}
              dimmed={offline}
            />
          }
        >
          <RoomHeader
            leavesRoom
            onBack={goHome}
            title={swiping ? `${Math.min(currentIndex + 1, movies.length)} / ${movies.length}` : ''}
          >
            {session ? <People isHost={isHost} /> : null}
          </RoomHeader>
          <View style={styles.content}>
            {connectionProblem ? (
              <AlertStrip message={t(connectionProblem)} style={styles.offline} />
            ) : null}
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
  fill: { flex: 1 },
  content: { flex: 1, paddingHorizontal: SCREEN_MARGIN },
  offline: { marginTop: 8 },
  toast: {
    position: 'absolute',
    left: SCREEN_MARGIN,
    right: SCREEN_MARGIN,
    bottom: 92,
    zIndex: 20,
  },
});

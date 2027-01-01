import { useEffect, useRef, useState } from 'react';
import { useSharedValue, withSpring } from 'react-native-reanimated';
import { Springs } from '../../constants/motion';
import type { TranslationKey } from '../../i18n/strings';
import type { Film } from '../../models/film';
import type { Session } from '../../models/session';
import type { SwipeDirection } from '../../models/vote';
import { saveVote } from '../../services/voteService';

/** The last card flies off before the list takes the place of the deck. */
const LAST_CARD_MS = 420;

interface Options {
  session: Session | null;
  sessionId: string | undefined;
  userId: string | null;
  movies: Film[];
  onProblem: (key: TranslationKey) => void;
}

/** Moves through the deck and saves the votes. `onProblem` gets the translation key of a problem. */
export function useSwiping({ session, sessionId, userId, movies, onProblem }: Options) {
  const [currentIndex, setCurrentIndex] = useState(0);
  // Which way each card left, by its position in the deck.
  const [exits, setExits] = useState<Record<number, SwipeDirection | null>>({});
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

  const goTo = (index: number, position: number, exit: SwipeDirection | null) => {
    topRef.current = index;
    top.set(index);
    depth.set(withSpring(index, Springs.next));
    setExits((prev) => ({ ...prev, [position]: exit }));
    setCurrentIndex(index);
  };

  /** Votes on the film at `position`; false when the vote does not count. */
  const swipe = (position: number, direction: SwipeDirection) => {
    if (position !== topRef.current || !movies[position]) return false;
    if (!sessionId || !userId || session?.sessionStatus !== 'active') {
      onProblem('swipe_vote_blocked');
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
      onProblem('swipe_vote_failed');
      // Only the last vote can be taken back; later ones have moved on.
      if (topRef.current === position + 1) goTo(position, position, null);
    });
    return true;
  };

  return { currentIndex, exits, deck: { top, depth, drag }, deckDone, deckLeft, swipe };
}

export type Swiping = ReturnType<typeof useSwiping>;

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Haptics from 'expo-haptics';
import { subscribeToVotes } from '../../services/voteService';

/** Saving a vote takes a moment, so only a longer wait counts as a lost connection. */
const OFFLINE_AFTER_MS = 4000;

/** Follows both people's votes: the films both liked, and the newest match to celebrate. */
export function useMatches({ sessionId, userId, partnerId, movies }) {
  const [matchIds, setMatchIds] = useState([]);
  const [partnerVoteCount, setPartnerVoteCount] = useState(0);
  const [newMatch, setNewMatch] = useState(null);
  const [synced, setSynced] = useState(true);
  const [offline, setOffline] = useState(false);
  const previousMatchIdsRef = useRef([]);

  const movieById = useMemo(
    () => new Map(movies.map((movie) => [String(movie.id), movie])),
    [movies],
  );

  useEffect(() => {
    if (!sessionId || !userId || !partnerId) return undefined;
    return subscribeToVotes(sessionId, (votesByUser, isSynced) => {
      setSynced(isSynced);
      const ownVotes = votesByUser[userId] ?? {};
      const partnerVotes = votesByUser[partnerId] ?? {};
      const ids = Object.keys(ownVotes).filter(
        (id) => ownVotes[id] === 'like' && partnerVotes[id] === 'like',
      );
      const newIds = ids.filter((id) => !previousMatchIdsRef.current.includes(id));
      previousMatchIdsRef.current = ids;
      setMatchIds(ids);
      setPartnerVoteCount(Object.keys(partnerVotes).length);

      const newest = movieById.get(newIds.at(-1));
      if (newest) {
        setNewMatch(newest);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
    });
  }, [movieById, sessionId, userId, partnerId]);

  useEffect(() => {
    if (synced) return undefined;
    const timer = setTimeout(() => setOffline(true), OFFLINE_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setOffline(false);
    };
  }, [synced]);

  const dismissNewMatch = useCallback(() => setNewMatch(null), []);

  return {
    matchedMovies: matchIds.map((id) => movieById.get(id)).filter(Boolean),
    partnerDone: movies.length > 0 && partnerVoteCount >= movies.length,
    offline,
    newMatch,
    dismissNewMatch,
  };
}

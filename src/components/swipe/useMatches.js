import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { subscribeToVotes } from '../../services/voteService';

/** Saving a vote takes a moment, so only a longer wait counts as a lost connection. */
const OFFLINE_AFTER_MS = 8000;

/** Follows both people's votes: the films both liked, and the newest match to celebrate. */
export function useMatches({ sessionId, userId, partnerId, movies }) {
  const [matchIds, setMatchIds] = useState([]);
  const [partnerVoteCount, setPartnerVoteCount] = useState(0);
  const [newMatch, setNewMatch] = useState(null);
  const [partnerSeenAt, setPartnerSeenAt] = useState(null);
  const [partnerLeft, setPartnerLeft] = useState(false);
  const [synced, setSynced] = useState(true);
  const [offline, setOffline] = useState(false);
  const previousMatchIdsRef = useRef([]);

  const movieById = useMemo(
    () => new Map(movies.map((movie) => [String(movie.id), movie])),
    [movies],
  );

  // Room updates replace `movies`. Subscribing again would drop votes from Firestore's cache while
  // offline, and announce an old match once more on reconnecting.
  const handleVotes = useEffectEvent((votesByUser, isSynced, seenAtByUser, leftByUser) => {
    setSynced(isSynced);
    setPartnerSeenAt(seenAtByUser[partnerId] ?? null);
    setPartnerLeft(leftByUser[partnerId] ?? false);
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
    if (newest) setNewMatch(newest);
  });

  useEffect(() => {
    if (!sessionId || !userId || !partnerId) return undefined;
    return subscribeToVotes(sessionId, (...args) => handleVotes(...args));
  }, [sessionId, userId, partnerId]);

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
    // In the order of the deck, so both phones show the same list.
    matchedMovies: movies.filter((movie) => matchIds.includes(String(movie.id))),
    partnerDone: movies.length > 0 && partnerVoteCount >= movies.length,
    partnerSeenAt,
    partnerLeft,
    synced,
    offline,
    newMatch,
    dismissNewMatch,
  };
}

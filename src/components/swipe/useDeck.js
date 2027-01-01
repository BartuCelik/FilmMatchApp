import { useEffect, useMemo, useState } from 'react';
import { fetchDeck } from '../../services/tmdbService';

/** The films to swipe: the room's own pool in AI mode, a TMDB list in the other modes. */
export function useDeck({ ready, sessionId, mode, locale, platforms, region, moviePool }) {
  const isAiMode = mode === 'ai';
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  // Room updates replace the array; sorted, the same choice always gives the same request.
  const platformKey = [...(platforms ?? [])].sort().join();
  const requestKey = `${sessionId}-${mode}-${locale}-${region}-${platformKey}-${attempt}`;

  useEffect(() => {
    if (isAiMode || !ready) return undefined;
    let cancelled = false;
    const finish = (outcome) => {
      if (!cancelled) setResult({ requestKey, ...outcome });
    };
    fetchDeck(mode, locale, sessionId, {
      platforms: platformKey ? platformKey.split(',').map(Number) : [],
      region,
    }).then(
      (items) => finish({ items }),
      () => finish({ failed: true }),
    );
    return () => {
      cancelled = true;
    };
  }, [isAiMode, ready, mode, locale, sessionId, platformKey, region, requestKey]);

  // A result of an earlier request counts as still loading.
  const current = result?.requestKey === requestKey ? result : null;
  const source = isAiMode ? moviePool : current?.items;
  const movies = useMemo(() => (Array.isArray(source) ? source : []), [source]);

  return {
    movies,
    loading: !isAiMode && !current,
    failed: !isAiMode && Boolean(current?.failed),
    retry: () => setAttempt((prev) => prev + 1),
  };
}

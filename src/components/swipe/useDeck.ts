import { useEffect, useMemo, useState } from 'react';
import type { Locale } from '../../i18n/strings';
import type { Film } from '../../models/film';
import type { Session, SessionMode } from '../../models/session';
import { fetchDeck } from '../../services/tmdbService';

/** `requestKey` tells which request it answers. */
interface Result {
  requestKey: string;
  items?: Film[];
  failed?: boolean;
}

interface Options extends Pick<Session, 'platforms' | 'region' | 'moviePool'> {
  ready: boolean;
  sessionId: string | undefined;
  mode: SessionMode;
  locale: Locale;
}

/** The films to swipe: the room's own pool in AI mode, a TMDB list in the other modes. */
export function useDeck({ ready, sessionId, mode, locale, platforms, region, moviePool }: Options) {
  const isAiMode = mode === 'ai';
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  // Room updates replace the array; sorted, the same choice always gives the same request.
  const platformKey = [...(platforms ?? [])].sort().join();
  const requestKey = `${sessionId}-${mode}-${locale}-${region}-${platformKey}-${attempt}`;

  useEffect(() => {
    if (isAiMode || !ready || !sessionId) return undefined;
    let cancelled = false;
    const finish = (outcome: Omit<Result, 'requestKey'>) => {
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

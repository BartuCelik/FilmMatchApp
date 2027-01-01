import { useEffect, useState } from 'react';
import { useI18n } from '../../hooks/useI18n';
import type { Locale } from '../../i18n/strings';
import type { FilmDetails, FilmType } from '../../models/film';
import { fetchFilmDetails } from '../../services/tmdbService';

const NONE: FilmDetails = {
  year: null,
  genre: null,
  minutes: null,
  cast: [],
  providers: [],
};
// The deck, the match and the list show the same films, so each one is requested once.
const requests = new Map<string, Promise<FilmDetails | null>>();

const load = (key: string, type: FilmType, tmdbId: number, locale: Locale) => {
  const known = requests.get(key);
  if (known) return known;
  const request = fetchFilmDetails(type, tmdbId, locale).then((details) => {
    if (!details) requests.delete(key);
    return details;
  });
  requests.set(key, request);
  return request;
};

/** Details of a film, and its "2024 · Drama · 1 h 52 min" line with whatever is known so far. */
export function useFilmDetails({ type = 'movie', tmdbId }: { type?: FilmType; tmdbId: number }) {
  const { t, locale } = useI18n();
  const key = `${type}-${tmdbId}-${locale}`;
  const [result, setResult] = useState<{ key: string; details: FilmDetails | null } | null>(null);

  useEffect(() => {
    let cancelled = false;
    load(key, type, tmdbId, locale).then((details) => {
      if (!cancelled) setResult({ key, details });
    });
    return () => {
      cancelled = true;
    };
  }, [key, type, tmdbId, locale]);

  const details = (result?.key === key && result.details) || NONE;
  const { year, genre } = details;
  const minutes = details.minutes ?? 0;
  const hours = Math.floor(minutes / 60);
  const length = [
    hours > 0 && `${hours} ${t('swipe_hours')}`,
    minutes % 60 > 0 && `${minutes % 60} ${t('swipe_minutes')}`,
  ];
  const meta = [year, genre, length.filter(Boolean).join(' ')].filter(Boolean).join(' · ');
  return { ...details, meta };
}

export type ShownDetails = ReturnType<typeof useFilmDetails>;

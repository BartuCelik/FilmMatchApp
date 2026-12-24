import { useEffect, useState } from 'react';
import { useI18n } from '../../hooks/useI18n';
import { fetchFilmDetails } from '../../services/tmdbService';

const NONE = { cast: [], providers: [] };
// The deck, the match and the list show the same films, so each one is requested once.
const requests = new Map();

const load = (key, type, tmdbId, locale) => {
  if (!requests.has(key)) {
    const request = fetchFilmDetails(type, tmdbId, locale).then((details) => {
      if (!details) requests.delete(key);
      return details;
    });
    requests.set(key, request);
  }
  return requests.get(key);
};

/** Details of a film, and its "2024 · Drama · 1 h 52 min" line with whatever is known so far. */
export function useFilmDetails({ type = 'movie', tmdbId }) {
  const { t, locale } = useI18n();
  const key = `${type}-${tmdbId}-${locale}`;
  const [result, setResult] = useState(null);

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
  const { year, genre, minutes } = details;
  const hours = Math.floor((minutes ?? 0) / 60);
  const length = [
    hours > 0 && `${hours} ${t('swipe_hours')}`,
    minutes % 60 > 0 && `${minutes % 60} ${t('swipe_minutes')}`,
  ];
  const meta = [year, genre, length.filter(Boolean).join(' ')].filter(Boolean).join(' · ');
  return { ...details, meta };
}

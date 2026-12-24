import { useEffect, useState } from 'react';
import { searchFilms } from '../../services/tmdbService';

const TYPING_PAUSE_MS = 350;
const MIN_LENGTH = 2;

/** Films matching the text once typing pauses; empty while there is nothing to suggest. */
export function useFilmSearch(text, locale) {
  const query = text.trim();
  const [result, setResult] = useState({ query: '', films: [] });

  useEffect(() => {
    if (query.length < MIN_LENGTH) return undefined;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const films = await searchFilms(query, locale);
      if (!cancelled) setResult({ query, films });
    }, TYPING_PAUSE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, locale]);

  return query.length >= MIN_LENGTH && result.query === query ? result.films : [];
}

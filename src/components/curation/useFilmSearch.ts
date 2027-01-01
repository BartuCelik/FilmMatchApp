import { useEffect, useState } from 'react';
import type { Locale } from '../../i18n/strings';
import type { FilmSuggestion } from '../../models/film';
import { searchFilms } from '../../services/tmdbService';

const TYPING_PAUSE_MS = 350;
const MIN_LENGTH = 2;

/**
 * Films matching the text once typing pauses; empty while there is nothing to suggest. The earlier
 * films stay until the new ones are here, so the list does not jump with every letter.
 */
export function useFilmSearch(text: string, locale: Locale) {
  const query = text.trim();
  const [films, setFilms] = useState<FilmSuggestion[]>([]);

  useEffect(() => {
    if (query.length < MIN_LENGTH) return undefined;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const found = await searchFilms(query, locale);
      if (!cancelled) setFilms(found);
    }, TYPING_PAUSE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, locale]);

  return query.length >= MIN_LENGTH ? films : [];
}

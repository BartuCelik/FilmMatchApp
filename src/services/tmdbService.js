import axios from 'axios';
import { AppError } from './errors';

const API_KEY = process.env.EXPO_PUBLIC_TMDB_API_KEY;
const BASE_URL = process.env.EXPO_PUBLIC_TMDB_API_URL || 'https://api.themoviedb.org/3';
const IMAGE_BASE_URL =
  process.env.EXPO_PUBLIC_TMDB_IMAGE_BASE_URL || 'https://image.tmdb.org/t/p/w500';
const SMALL_IMAGE_BASE_URL =
  process.env.EXPO_PUBLIC_TMDB_PROVIDER_LOGO_BASE_URL || 'https://image.tmdb.org/t/p/w92';
const REQUEST_TIMEOUT_MS = 10000;
const WATCH_REGION = 'TR';
const FALLBACK_WATCH_REGION = 'US';
const MIN_VOTES = 200;
const DECK_PAGES = 5;
const PAGE_SIZE = 20;
const DAY_MS = 24 * 60 * 60 * 1000;
const CINEMA_RUN_DAYS = 45;
const NEW_FILM_DAYS = 365;
const MAX_SEARCH_RESULTS = 4;
const MAX_CAST = 4;
const TMDB_LANGUAGES = {
  tr: 'tr-TR',
  en: 'en-US',
  de: 'de-DE',
  es: 'es-ES',
  fr: 'fr-FR',
  it: 'it-IT',
};

const languageOf = (locale) => TMDB_LANGUAGES[locale] ?? TMDB_LANGUAGES.tr;

const request = async (path, params) => {
  const { data } = await axios.get(`${BASE_URL}${path}`, {
    params: { api_key: API_KEY, ...params },
    timeout: REQUEST_TIMEOUT_MS,
  });
  return data;
};

/** Films and series share one shape; the Worker's pool items match it (worker/src/curation.js). */
const toItem = (item, type) => {
  const imagePath = item.poster_path || item.backdrop_path;
  return {
    id: `${type}-${item.id}`,
    tmdbId: item.id,
    type,
    title: type === 'tv' ? item.name : item.title,
    score: item.vote_average,
    overview: item.overview,
    genreIds: item.genre_ids ?? [],
    image: imagePath ? `${IMAGE_BASE_URL}${imagePath}` : null,
  };
};

/** Rooms differ in which page of the most popular titles they get; both phones get the same one. */
const pageForRoom = (sessionId) =>
  1 + ([...sessionId].reduce((sum, char) => sum + char.charCodeAt(0), 0) % DECK_PAGES);

/** TMDB leaves the description empty when it has none in the language asked for (#49). */
const fillOverviews = async (results, fetchEnglish) => {
  if (results.every((item) => item.overview)) return results;
  try {
    const english = new Map((await fetchEnglish()).results.map((item) => [item.id, item.overview]));
    return results.map((item) => ({ ...item, overview: item.overview || english.get(item.id) }));
  } catch {
    return results;
  }
};

const isoDate = (daysAgo = 0) => new Date(Date.now() - daysAgo * DAY_MS).toISOString().slice(0, 10);

/** Released titles that can be watched at home, on one of the platforms if any are chosen. */
const homeFilters = (type, platforms) => ({
  'vote_count.gte': MIN_VOTES,
  watch_region: WATCH_REGION,
  with_watch_monetization_types: 'flatrate|free|ads|rent|buy',
  ...(platforms.length > 0 ? { with_watch_providers: platforms.join('|') } : {}),
  [type === 'tv' ? 'first_air_date.lte' : 'primary_release_date.lte']: isoDate(),
});

/** New films that opened in cinemas here lately; TMDB does not know when a run ends. */
const cinemaFilters = () => ({
  region: WATCH_REGION,
  with_release_type: '2|3',
  'release_date.gte': isoDate(CINEMA_RUN_DAYS),
  'release_date.lte': isoDate(),
  'primary_release_date.gte': isoDate(NEW_FILM_DAYS),
});

/** The titles to swipe. Both phones of a room get the same ones, so votes match. */
export const fetchDeck = async (mode, locale, sessionId, platforms = []) => {
  try {
    if (!API_KEY) throw new Error('EXPO_PUBLIC_TMDB_API_KEY is not set');
    const type = mode === 'tv' ? 'tv' : 'movie';
    const filters = mode === 'cinema' ? cinemaFilters() : homeFilters(type, platforms);
    const fetchPage = (page, language = languageOf(locale)) =>
      request(`/discover/${type}`, {
        language,
        page,
        sort_by: 'popularity.desc',
        ...filters,
      });

    let page = mode === 'cinema' ? 1 : pageForRoom(sessionId);
    let response = await fetchPage(page);
    // A small platform can have fewer full pages than the room's number.
    const fullPages = Math.max(1, Math.floor(response.total_results / PAGE_SIZE));
    if (page > fullPages) {
      page = ((page - 1) % fullPages) + 1;
      response = await fetchPage(page);
    }
    const items = await fillOverviews(response.results, () => fetchPage(page, TMDB_LANGUAGES.en));
    return items.map((item) => toItem(item, type));
  } catch (error) {
    throw new AppError('content_load_failed', error);
  }
};

/** Films for the search field, best match first. Optional help, so a failure is an empty list. */
export const searchFilms = async (query, locale) => {
  try {
    const { results } = await request('/search/movie', {
      query,
      language: languageOf(locale),
      include_adult: false,
    });
    return results.slice(0, MAX_SEARCH_RESULTS).map((film) => ({
      id: film.id,
      title: film.title,
      originalTitle: film.original_title,
      year: film.release_date?.slice(0, 4) || null,
      image: film.poster_path ? `${SMALL_IMAGE_BASE_URL}${film.poster_path}` : null,
    }));
  } catch {
    return [];
  }
};

/** Every provider once, with those of the subscription first. */
const providersOf = (results) => {
  const {
    flatrate = [],
    rent = [],
    buy = [],
  } = results?.[WATCH_REGION] || results?.[FALLBACK_WATCH_REGION] || {};
  return [...new Set([...flatrate, ...rent, ...buy].map((provider) => provider.provider_name))];
};

/** What a ticket shows beyond the list. Optional information, so a failure is null. */
export const fetchFilmDetails = async (type, tmdbId, locale) => {
  if (!tmdbId) return null;
  try {
    const film = await request(`/${type}/${tmdbId}`, {
      language: languageOf(locale),
      append_to_response: 'credits,watch/providers',
    });
    return {
      year: (film.release_date || film.first_air_date)?.slice(0, 4) || null,
      genre: film.genres?.[0]?.name ?? null,
      minutes: film.runtime || null,
      cast: (film.credits?.cast ?? []).slice(0, MAX_CAST).map((person) => person.name),
      providers: providersOf(film['watch/providers']?.results),
    };
  } catch {
    return null;
  }
};

import axios from 'axios';
import { AppError } from './errors';

const API_KEY = process.env.EXPO_PUBLIC_TMDB_API_KEY;
const BASE_URL = process.env.EXPO_PUBLIC_TMDB_API_URL || 'https://api.themoviedb.org/3';
const IMAGE_BASE_URL =
  process.env.EXPO_PUBLIC_TMDB_IMAGE_BASE_URL || 'https://image.tmdb.org/t/p/w500';
const SMALL_IMAGE_BASE_URL =
  process.env.EXPO_PUBLIC_TMDB_PROVIDER_LOGO_BASE_URL || 'https://image.tmdb.org/t/p/w92';
const WATCH_REGION = 'TR';
const MIN_VOTES = 200;
const DECK_PAGES = 5;
const MAX_SEARCH_RESULTS = 4;
const MAX_CAST = 6;
const TMDB_LANGUAGES = {
  tr: 'tr-TR',
  en: 'en-US',
  de: 'de-DE',
  es: 'es-ES',
  fr: 'fr-FR',
  it: 'it-IT',
};

const request = async (path, params) => {
  const { data } = await axios.get(`${BASE_URL}${path}`, {
    params: { api_key: API_KEY, ...params },
    timeout: 10000,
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

/** Released titles that can be watched at home. Both phones get the same ones, so votes match. */
export const fetchDeck = async (mode, locale, sessionId) => {
  try {
    if (!API_KEY) throw new Error('EXPO_PUBLIC_TMDB_API_KEY is not set');
    const type = mode === 'tv' ? 'tv' : 'movie';
    const language = TMDB_LANGUAGES[locale] ?? TMDB_LANGUAGES.tr;
    const fetchIn = (lang) =>
      request(`/discover/${type}`, {
        language: lang,
        page: pageForRoom(sessionId),
        sort_by: 'popularity.desc',
        'vote_count.gte': MIN_VOTES,
        watch_region: WATCH_REGION,
        with_watch_monetization_types: 'flatrate|free|ads|rent|buy',
        [type === 'tv' ? 'first_air_date.lte' : 'primary_release_date.lte']: new Date()
          .toISOString()
          .slice(0, 10),
      });
    const { results } = await fetchIn(language);
    const items = await fillOverviews(results, () => fetchIn(TMDB_LANGUAGES.en));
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
      language: TMDB_LANGUAGES[locale] ?? TMDB_LANGUAGES.tr,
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

/** Names of the leading actors. Optional information, so a failure is an empty list. */
export const fetchCast = async (type, tmdbId) => {
  if (!tmdbId) return [];
  try {
    const { cast } = await request(`/${type}/${tmdbId}/credits`);
    return cast.slice(0, MAX_CAST).map((person) => person.name);
  } catch {
    return [];
  }
};

/** Where to watch in Turkey, else the US. Optional information, so a failure is an empty list. */
export const fetchWatchProviders = async (type, tmdbId) => {
  if (!tmdbId) return [];
  try {
    const { results } = await request(`/${type}/${tmdbId}/watch/providers`);
    const { flatrate = [], rent = [], buy = [] } = results?.TR || results?.US || {};
    const providers = [...flatrate, ...rent, ...buy]
      .filter((provider) => provider.logo_path)
      .map((provider) => ({
        id: provider.provider_id,
        name: provider.provider_name,
        logo: `${SMALL_IMAGE_BASE_URL}${provider.logo_path}`,
      }));
    return [...new Map(providers.map((provider) => [provider.id, provider])).values()];
  } catch {
    return [];
  }
};

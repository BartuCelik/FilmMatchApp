import axios from 'axios';
import { providerFilter } from '../constants/platforms';
import { DEFAULT_REGION, deviceRegion } from './deviceRegion';
import { AppError } from './errors';

const API_KEY = process.env.EXPO_PUBLIC_TMDB_API_KEY;
const BASE_URL = 'https://api.themoviedb.org/3';
const IMAGE_BASE_URL = 'https://image.tmdb.org/t/p/w500';
const SMALL_IMAGE_BASE_URL = 'https://image.tmdb.org/t/p/w92';
const REQUEST_TIMEOUT_MS = 10000;
const MIN_VOTES = 200;
// Few people on TMDB rate films of smaller countries; below this, hardly anyone knows them.
const MIN_LOCAL_VOTES = 50;
const LOCAL_TITLES = 8;
const DECK_PAGES = 5;
const PAGE_SIZE = 20;
const DAY_MS = 24 * 60 * 60 * 1000;
const CINEMA_RUN_DAYS = 28;
// Short, to keep re-releases out. shortcut: misses films that open here later than this after their
// first release; check each film's own release dates if that matters.
const NEW_FILM_DAYS = 90;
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
export const pageForRoom = (sessionId) =>
  1 + ([...sessionId].reduce((sum, char) => sum + char.charCodeAt(0), 0) % DECK_PAGES);

const hasReadableTitle = (item) => /[a-z]/i.test(item.title ?? item.name);

/**
 * Where TMDB has no translation, the description is empty (#49) and the title is the original one,
 * which may be in another script, such as Hindi.
 */
const fillFromEnglish = async (results, fetchEnglish) => {
  if (results.every((item) => item.overview && hasReadableTitle(item))) return results;
  try {
    const english = new Map((await fetchEnglish()).results.map((item) => [item.id, item]));
    return results.map((item) => {
      const translation = english.get(item.id);
      if (!translation) return item;
      const { title, name } = hasReadableTitle(item) ? item : translation;
      return { ...item, title, name, overview: item.overview || translation.overview };
    });
  } catch {
    return results;
  }
};

const isoDate = (daysAgo = 0) => new Date(Date.now() - daysAgo * DAY_MS).toISOString().slice(0, 10);

/** Released titles that can be watched at home, on one of the platforms if any are chosen. */
const homeFilters = (type, region, platforms) => ({
  'vote_count.gte': MIN_VOTES,
  watch_region: region,
  with_watch_monetization_types: 'flatrate|free|ads|rent|buy',
  ...(platforms.length > 0 ? { with_watch_providers: providerFilter(platforms) } : {}),
  [type === 'tv' ? 'first_air_date.lte' : 'primary_release_date.lte']: isoDate(),
});

/** New films that opened in the country's cinemas lately; TMDB does not know when a run ends. */
const cinemaFilters = (region) => ({
  region,
  with_release_type: '2|3',
  'release_date.gte': isoDate(CINEMA_RUN_DAYS),
  'release_date.lte': isoDate(),
  'primary_release_date.gte': isoDate(NEW_FILM_DAYS),
});

/**
 * `count` titles of a page. A small country may fill only one, so the start differs with the room's
 * page number, which always changes with the next round.
 */
const pickForRoom = (titles, sessionId, count) => {
  const start = Math.floor(((pageForRoom(sessionId) - 1) * titles.length) / DECK_PAGES);
  return [...titles.slice(start), ...titles.slice(0, start)].slice(0, count);
};

/** Spreads the local titles evenly over a list of the usual size, without repeats. */
const mixIn = (local, popular) => {
  const localIds = new Set(local.map(({ id }) => id));
  const others = popular.filter(({ id }) => !localIds.has(id)).slice(0, PAGE_SIZE - local.length);
  const total = local.length + others.length;
  const localBefore = (position) => Math.floor((position * local.length) / total);
  return Array.from({ length: total }, (_, i) => {
    const used = localBefore(i);
    return localBefore(i + 1) > used ? local[used] : others[i - used];
  });
};

/**
 * The titles to swipe. Both phones of a room get the same ones, so votes match; that is why
 * `region` is the country of the room, not of the phone.
 */
export const fetchDeck = async (
  mode,
  locale,
  sessionId,
  { platforms = [], region = DEFAULT_REGION } = {},
) => {
  try {
    if (!API_KEY) throw new Error('EXPO_PUBLIC_TMDB_API_KEY is not set');
    const type = mode === 'tv' ? 'tv' : 'movie';
    const filters =
      mode === 'cinema' ? cinemaFilters(region) : homeFilters(type, region, platforms);
    const fetchTitles = async (extraFilters) => {
      const fetchPage = (page, language = languageOf(locale)) =>
        request(`/discover/${type}`, {
          language,
          page,
          sort_by: 'popularity.desc',
          ...filters,
          ...extraFilters,
        });

      let page = mode === 'cinema' ? 1 : pageForRoom(sessionId);
      let response = await fetchPage(page);
      // A small platform can have fewer full pages than the room's number.
      const fullPages = Math.max(1, Math.floor(response.total_results / PAGE_SIZE));
      if (page > fullPages) {
        page = ((page - 1) % fullPages) + 1;
        response = await fetchPage(page);
      }
      return fillFromEnglish(response.results, () => fetchPage(page, TMDB_LANGUAGES.en));
    };
    const fetchLocal = () =>
      fetchTitles({ with_origin_country: region, 'vote_count.gte': MIN_LOCAL_VOTES });

    const [popular, local] = await Promise.all([
      fetchTitles(),
      // Without them this phone would have another list than its partner, so a second failure counts.
      mode === 'cinema' ? [] : fetchLocal().catch(fetchLocal),
    ]);
    const items = mixIn(pickForRoom(local, sessionId, LOCAL_TITLES), popular);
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

/** Every provider in this phone's country once, with those of the subscription first. */
const providersOf = (results) => {
  const { flatrate = [], rent = [], buy = [] } = results?.[deviceRegion()] ?? {};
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

import axios from 'axios';
import { providerFilter } from '../constants/platforms';
import type { Locale } from '../i18n/strings';
import type { Film, FilmDetails, FilmSuggestion, FilmType } from '../models/film';
import type { SessionMode } from '../models/session';
import { DEFAULT_REGION, deviceRegion } from './deviceRegion';
import { AppError } from './errors';

const API_KEY = process.env.EXPO_PUBLIC_TMDB_API_KEY;
const BASE_URL = 'https://api.themoviedb.org/3';
const IMAGE_BASE_URL = 'https://image.tmdb.org/t/p/w500';
const SMALL_IMAGE_BASE_URL = 'https://image.tmdb.org/t/p/w92';
const REQUEST_TIMEOUT_MS = 10000;
/** The list can be shown in English, so nobody waits long for its translation. */
const TRANSLATION_TIMEOUT_MS = 4000;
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
const TMDB_LANGUAGES: Record<Locale, string> = {
  tr: 'tr-TR',
  en: 'en-US',
  de: 'de-DE',
  es: 'es-ES',
  fr: 'fr-FR',
  it: 'it-IT',
};

/** A film or series in a TMDB list. Films have a `title`, series a `name`. */
interface TmdbItem {
  id: number;
  title?: string;
  name?: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  vote_average: number;
  genre_ids?: number[];
}

interface TmdbPage {
  results: TmdbItem[];
  total_results: number;
}

interface TmdbSearchPage {
  results: {
    id: number;
    title: string;
    original_title: string;
    release_date?: string;
    poster_path: string | null;
  }[];
}

interface TmdbProvider {
  provider_name: string;
}

/** By country (ISO 3166). */
type TmdbProviders = Record<
  string,
  { flatrate?: TmdbProvider[]; rent?: TmdbProvider[]; buy?: TmdbProvider[] }
>;

interface TmdbDetails {
  release_date?: string;
  first_air_date?: string;
  genres?: { name: string }[];
  runtime?: number;
  credits?: { cast?: { name: string }[] };
  'watch/providers'?: { results?: TmdbProviders };
}

type Params = Record<string, string | number | boolean>;

const languageOf = (locale: Locale) => TMDB_LANGUAGES[locale] ?? TMDB_LANGUAGES.tr;

const request = async <T>(path: string, params: Params, timeout = REQUEST_TIMEOUT_MS) => {
  const { data } = await axios.get<T>(`${BASE_URL}${path}`, {
    params: { api_key: API_KEY, ...params },
    timeout,
  });
  return data;
};

/** Films and series share one shape; the Worker's pool items match it (worker/src/curation.js). */
const toItem = (item: TmdbItem, type: FilmType): Film => {
  const imagePath = item.poster_path || item.backdrop_path;
  return {
    id: `${type}-${item.id}`,
    tmdbId: item.id,
    type,
    title: (type === 'tv' ? item.name : item.title) ?? '',
    score: item.vote_average,
    overview: item.overview,
    genreIds: item.genre_ids ?? [],
    image: imagePath ? `${IMAGE_BASE_URL}${imagePath}` : null,
  };
};

/** Rooms differ in which page of the most popular titles they get; both phones get the same one. */
export const pageForRoom = (sessionId: string) =>
  1 + ([...sessionId].reduce((sum, char) => sum + char.charCodeAt(0), 0) % DECK_PAGES);

const hasReadableTitle = (item: TmdbItem) => /[a-z]/i.test(item.title ?? item.name ?? '');

/**
 * Puts a list in the language of `translated`, which may lack some of its films; those are asked
 * for one by one. The list itself stays as it is, and whatever cannot be loaded stays English.
 */
const translate = (
  titles: TmdbItem[],
  translated: TmdbItem[],
  fetchTitle: (id: number) => Promise<TmdbItem>,
) => {
  // For English phones, and where no page could be loaded: single films would fail as well.
  if (translated.length === 0) return titles;
  const found = new Map(translated.map((item) => [item.id, item]));
  return Promise.all(
    titles.map(async (english) => {
      const own = found.get(english.id) ?? (await fetchTitle(english.id).catch(() => english));
      // Without a translation the description is empty (#49) and the title is the original one,
      // which may be in another script, such as Hindi.
      const { title, name } = hasReadableTitle(own) ? own : english;
      return {
        ...english,
        title,
        name,
        overview: own.overview || english.overview,
        poster_path: own.poster_path ?? english.poster_path,
      };
    }),
  );
};

const isoDate = (daysAgo = 0) => new Date(Date.now() - daysAgo * DAY_MS).toISOString().slice(0, 10);

/** Released titles that can be watched at home, on one of the platforms if any are chosen. */
const homeFilters = (type: FilmType, region: string, platforms: number[]): Params => ({
  'vote_count.gte': MIN_VOTES,
  watch_region: region,
  with_watch_monetization_types: 'flatrate|free|ads|rent|buy',
  ...(platforms.length > 0 ? { with_watch_providers: providerFilter(platforms) } : {}),
  [type === 'tv' ? 'first_air_date.lte' : 'primary_release_date.lte']: isoDate(),
});

/** New films that opened in the country's cinemas lately; TMDB does not know when a run ends. */
const cinemaFilters = (region: string): Params => ({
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
const pickForRoom = (titles: TmdbItem[], sessionId: string, count: number) => {
  const start = Math.floor(((pageForRoom(sessionId) - 1) * titles.length) / DECK_PAGES);
  return [...titles.slice(start), ...titles.slice(0, start)].slice(0, count);
};

/** Spreads the local titles evenly over a list of the usual size, without repeats. */
const mixIn = (local: TmdbItem[], popular: TmdbItem[]) => {
  const localIds = new Set(local.map(({ id }) => id));
  const others = popular.filter(({ id }) => !localIds.has(id)).slice(0, PAGE_SIZE - local.length);
  const total = local.length + others.length;
  const localBefore = (position: number) => Math.floor((position * local.length) / total);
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
  mode: SessionMode,
  locale: Locale,
  sessionId: string,
  { platforms = [], region = DEFAULT_REGION }: { platforms?: number[]; region?: string } = {},
): Promise<Film[]> => {
  try {
    if (!API_KEY) throw new Error('EXPO_PUBLIC_TMDB_API_KEY is not set');
    const type: FilmType = mode === 'tv' ? 'tv' : 'movie';
    const filters =
      mode === 'cinema' ? cinemaFilters(region) : homeFilters(type, region, platforms);
    const language = languageOf(locale);
    const fetchList = async (extraFilters?: Params) => {
      // TMDB caches the pages of each language on their own while the popularity changes, so one
      // language decides for both phones which titles there are and in which order.
      const fetchPage = (page: number, pageLanguage = TMDB_LANGUAGES.en, timeout?: number) =>
        request<TmdbPage>(
          `/discover/${type}`,
          {
            language: pageLanguage,
            page,
            sort_by: 'popularity.desc',
            ...filters,
            ...extraFilters,
          },
          timeout,
        );

      let page = mode === 'cinema' ? 1 : pageForRoom(sessionId);
      let response = await fetchPage(page);
      // A small platform can have fewer full pages than the room's number.
      const fullPages = Math.max(1, Math.floor(response.total_results / PAGE_SIZE));
      if (page > fullPages) {
        page = ((page - 1) % fullPages) + 1;
        response = await fetchPage(page);
      }
      const translated =
        language === TMDB_LANGUAGES.en
          ? []
          : fetchPage(page, language, TRANSLATION_TIMEOUT_MS).then(
              ({ results }) => results,
              () => [],
            );
      return { titles: response.results, translated };
    };
    const fetchLocal = () =>
      fetchList({ with_origin_country: region, 'vote_count.gte': MIN_LOCAL_VOTES });

    const lists = await Promise.all([
      fetchList(),
      // Without them this phone would have another list than its partner, so a second failure counts.
      ...(mode === 'cinema' ? [] : [fetchLocal().catch(fetchLocal)]),
    ]);
    const [popular, local] = lists;
    const titles = mixIn(pickForRoom(local?.titles ?? [], sessionId, LOCAL_TITLES), popular.titles);
    const translated = await Promise.all(lists.map((list) => list.translated));
    const items = await translate(titles, translated.flat(), (id) =>
      request<TmdbItem>(`/${type}/${id}`, { language }, TRANSLATION_TIMEOUT_MS),
    );
    return items.map((item) => toItem(item, type));
  } catch (error) {
    throw new AppError('content_load_failed', error);
  }
};

/** Films for the search field, best match first. Optional help, so a failure is an empty list. */
export const searchFilms = async (query: string, locale: Locale): Promise<FilmSuggestion[]> => {
  try {
    const { results } = await request<TmdbSearchPage>('/search/movie', {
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
const providersOf = (results?: TmdbProviders) => {
  const { flatrate = [], rent = [], buy = [] } = results?.[deviceRegion()] ?? {};
  return [...new Set([...flatrate, ...rent, ...buy].map((provider) => provider.provider_name))];
};

/** What a ticket shows beyond the list. Optional information, so a failure is null. */
export const fetchFilmDetails = async (
  type: FilmType,
  tmdbId: number,
  locale: Locale,
): Promise<FilmDetails | null> => {
  if (!tmdbId) return null;
  try {
    const film = await request<TmdbDetails>(`/${type}/${tmdbId}`, {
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

import axios from 'axios';
import { getCalendars, getLocales } from 'expo-localization';

jest.mock('axios', () => ({ __esModule: true, default: { get: jest.fn() } }));

const originalKey = process.env.EXPO_PUBLIC_TMDB_API_KEY;

/** The module reads its API key on load, so each test loads a fresh copy. */
const loadService = (apiKey = 'test-key') => {
  process.env.EXPO_PUBLIC_TMDB_API_KEY = apiKey;
  let service;
  jest.isolateModules(() => {
    jest.doMock('axios', () => ({ __esModule: true, default: axios }));
    jest.doMock('expo-localization', () => ({ getCalendars, getLocales }));
    service = require('../src/services/tmdbService');
  });
  return service;
};

/** Answers each TMDB path (e.g. '/discover/tv'); an Error is thrown, an unknown path fails. */
const respondWith = (responses) =>
  axios.get.mockImplementation(async (url) => {
    const path = Object.keys(responses).find((key) => url.endsWith(key));
    if (!path) throw new Error(`Unexpected request: ${url}`);
    if (responses[path] instanceof Error) throw responses[path];
    return { data: responses[path] };
  });

beforeEach(() => {
  axios.get.mockReset();
});

afterAll(() => {
  if (originalKey === undefined) delete process.env.EXPO_PUBLIC_TMDB_API_KEY;
  else process.env.EXPO_PUBLIC_TMDB_API_KEY = originalKey;
});

describe('fetchDeck', () => {
  const pageOf = (results) => ({ total_results: 1000, results });
  const heat = {
    id: 1,
    title: 'Heat',
    vote_average: 8.2,
    overview: 'LA',
    poster_path: '/h.jpg',
    genre_ids: [80],
  };

  it('returns films in the shape the cards use', async () => {
    respondWith({ '/discover/movie': pageOf([heat]) });

    await expect(loadService().fetchDeck('movie', 'en', 'room')).resolves.toEqual([
      {
        id: 'movie-1',
        tmdbId: 1,
        type: 'movie',
        title: 'Heat',
        score: 8.2,
        overview: 'LA',
        genreIds: [80],
        image: 'https://image.tmdb.org/t/p/w500/h.jpg',
      },
    ]);
  });

  it.each([
    ['movie', 'primary_release_date.lte'],
    ['tv', 'first_air_date.lte'],
  ])('asks only for released %s titles that can be watched at home', async (mode, dateFilter) => {
    respondWith({ [`/discover/${mode}`]: pageOf([]) });
    await loadService().fetchDeck(mode, 'en', 'room');

    expect(axios.get.mock.calls[0][1].params).toMatchObject({
      [dateFilter]: new Date().toISOString().slice(0, 10),
      watch_region: 'TR',
      with_watch_monetization_types: expect.stringContaining('flatrate'),
    });
  });

  it('gives both phones of a room the same page, and other rooms other pages', async () => {
    respondWith({ '/discover/movie': pageOf([]) });
    const { fetchDeck } = loadService();
    for (const [locale, room] of [
      ['tr', 'a'],
      ['en', 'a'],
      ['tr', 'b'],
    ]) {
      await fetchDeck('movie', locale, room);
    }
    const [first, partner, otherRoom] = axios.get.mock.calls.map(([, { params }]) => params.page);

    expect(partner).toBe(first);
    expect(otherRoom).not.toBe(first);
  });

  it('filters by any of the chosen platforms', async () => {
    respondWith({ '/discover/movie': pageOf([]) });
    const { fetchDeck } = loadService();
    await fetchDeck('movie', 'en', 'room', { platforms: [8, 119], region: 'DE' });
    await fetchDeck('movie', 'en', 'room');
    const [chosen, none] = axios.get.mock.calls.map(([, { params }]) => params);

    // Prime Video has two ids; which one counts depends on the country.
    expect(chosen).toMatchObject({ with_watch_providers: '8|119|9', watch_region: 'DE' });
    expect(none.watch_region).toBe('TR');
    expect(none).not.toHaveProperty('with_watch_providers');
  });

  it('stays within the full pages a small platform has', async () => {
    axios.get.mockImplementation(async (_url, { params }) => ({
      data: {
        total_results: 21,
        // The second page holds a single film, too few for a room.
        results: Array.from({ length: params.page === 1 ? 20 : 1 }, (_, id) => ({
          id,
          title: 'Heat',
          overview: 'LA',
        })),
      },
    }));
    const { fetchDeck } = loadService();
    for (const room of ['a', 'b', 'c', 'd', 'e']) {
      await expect(fetchDeck('movie', 'en', room, { platforms: [11] })).resolves.toHaveLength(20);
    }
  });

  it('asks for new films in the cinemas of the country, whatever the platforms', async () => {
    respondWith({ '/discover/movie': pageOf([]) });
    await loadService().fetchDeck('cinema', 'en', 'room', { platforms: [8], region: 'DE' });
    const { params } = axios.get.mock.calls[0][1];

    expect(params).toMatchObject({ page: 1, region: 'DE', with_release_type: '2|3' });
    const daysAgo = (days) => new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
    expect(params['release_date.gte']).toBe(daysAgo(35));
    expect(params['release_date.lte']).toBe(daysAgo(0));
    expect(params['primary_release_date.gte']).toBe(daysAgo(90));
    expect(params).not.toHaveProperty('with_watch_providers');
  });

  it('uses the English description when there is none in the chosen language', async () => {
    axios.get.mockImplementation(async (_url, { params }) => ({
      data: pageOf([
        { id: 1, name: 'Dark', overview: params.language === 'en-US' ? 'English' : '' },
        { id: 2, name: 'Lost', overview: params.language },
      ]),
    }));
    const deck = await loadService().fetchDeck('tv', 'tr', 'room');

    expect(deck.map(({ overview }) => overview)).toEqual(['English', 'tr-TR']);
  });

  it('uses the English title when the original one is in another script', async () => {
    axios.get.mockImplementation(async (_url, { params }) => ({
      data: pageOf([
        { id: 1, title: params.language === 'en-US' ? 'King' : 'किंग', overview: 'x' },
        { id: 2, title: params.language === 'en-US' ? 'Shrek' : 'Şrek', overview: 'x' },
      ]),
    }));
    const deck = await loadService().fetchDeck('cinema', 'tr', 'room');

    expect(deck.map(({ title }) => title)).toEqual(['King', 'Şrek']);
  });

  it('still returns the titles when the English descriptions cannot be loaded', async () => {
    axios.get
      .mockResolvedValueOnce({ data: pageOf([{ id: 1, name: 'Dark', overview: '' }]) })
      .mockRejectedValueOnce(new Error('timeout'));
    const [series] = await loadService().fetchDeck('tv', 'tr', 'room');

    expect(series.title).toBe('Dark');
  });

  it('has no image for a title without a poster', async () => {
    respondWith({ '/discover/movie': pageOf([{ ...heat, poster_path: null }]) });
    const [film] = await loadService().fetchDeck('movie', 'en', 'room');

    expect(film.image).toBeNull();
  });

  it.each([
    ['en', 'en-US'],
    ['fr', 'fr-FR'],
    ['xx', 'tr-TR'],
  ])('requests TMDB content for locale %s in %s', async (locale, language) => {
    respondWith({ '/discover/movie': pageOf([]) });
    await loadService().fetchDeck('movie', locale, 'room');

    expect(axios.get.mock.calls[0][1].params).toMatchObject({ language });
  });

  it.each([
    ['TMDB cannot be reached', new Error('timeout')],
    ['the response is malformed', { status_message: 'Invalid key' }],
  ])('fails when %s', async (_case, response) => {
    respondWith({ '/discover/movie': response });

    await expect(loadService().fetchDeck('movie', 'en', 'room')).rejects.toMatchObject({
      code: 'content_load_failed',
    });
  });

  it('fails without calling TMDB when the API key is missing', async () => {
    await expect(loadService('').fetchDeck('movie', 'en', 'room')).rejects.toMatchObject({
      code: 'content_load_failed',
    });
    expect(axios.get).not.toHaveBeenCalled();
  });
});

describe('searchFilms', () => {
  it('returns the best matches with both titles and the year', async () => {
    const found = {
      id: 1,
      title: 'Yıldızlararası',
      original_title: 'Interstellar',
      release_date: '2014-11-05',
      poster_path: '/i.jpg',
    };
    respondWith({ '/search/movie': { results: Array(20).fill(found) } });
    const films = await loadService().searchFilms('yıldız', 'tr');

    expect(films).toHaveLength(4);
    expect(films[0]).toEqual({
      id: 1,
      title: 'Yıldızlararası',
      originalTitle: 'Interstellar',
      year: '2014',
      image: 'https://image.tmdb.org/t/p/w92/i.jpg',
    });
    expect(axios.get.mock.calls[0][1].params).toMatchObject({ query: 'yıldız', language: 'tr-TR' });
  });

  it('is empty when the search fails', async () => {
    respondWith({ '/search/movie': new Error('timeout') });
    await expect(loadService().searchFilms('heat', 'en')).resolves.toEqual([]);
  });
});

describe('fetchFilmDetails', () => {
  const provider = (name) => ({ provider_name: name });
  const heat = {
    release_date: '1995-12-15',
    genres: [{ name: 'Suç' }, { name: 'Dram' }],
    runtime: 170,
    credits: { cast: ['A', 'B', 'C', 'D', 'E'].map((name) => ({ name })) },
    'watch/providers': {
      results: { TR: { rent: [provider('B'), provider('C')], flatrate: [provider('B')] } },
    },
  };

  it('reads everything the ticket shows with one request', async () => {
    respondWith({ '/movie/7': heat });

    await expect(loadService().fetchFilmDetails('movie', 7, 'tr')).resolves.toEqual({
      year: '1995',
      genre: 'Suç',
      minutes: 170,
      cast: ['A', 'B', 'C', 'D'],
      providers: ['B', 'C'],
    });
    expect(axios.get).toHaveBeenCalledTimes(1);
  });

  it("shows the providers of the phone's country, and none when it has no data", async () => {
    respondWith({
      '/tv/7': { 'watch/providers': { results: { US: { flatrate: [provider('U')] } } } },
    });

    const inTurkey = await loadService().fetchFilmDetails('tv', 7, 'tr');
    expect(inTurkey).toMatchObject({ year: null, minutes: null, cast: [], providers: [] });

    getLocales.mockReturnValueOnce([{ languageCode: 'tr', regionCode: 'US' }]);
    const service = loadService();
    await expect(service.fetchFilmDetails('tv', 7, 'tr')).resolves.toMatchObject({
      providers: ['U'],
    });
  });

  it('is null when the request fails', async () => {
    respondWith({ '/movie/7': new Error('timeout') });
    await expect(loadService().fetchFilmDetails('movie', 7, 'tr')).resolves.toBeNull();
  });
});

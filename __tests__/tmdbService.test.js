import axios from 'axios';

jest.mock('axios', () => ({ __esModule: true, default: { get: jest.fn() } }));

const originalKey = process.env.EXPO_PUBLIC_TMDB_API_KEY;

/** The module reads its API key on load, so each test loads a fresh copy. */
const loadService = (apiKey = 'test-key') => {
  process.env.EXPO_PUBLIC_TMDB_API_KEY = apiKey;
  let service;
  jest.isolateModules(() => {
    jest.doMock('axios', () => ({ __esModule: true, default: axios }));
    service = require('../src/services/tmdbService');
  });
  return service;
};

/** Answers each TMDB path (e.g. '/tv/popular'); an Error is thrown, an unknown path fails. */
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
  const heat = { id: 1, title: 'Heat', vote_average: 8.2, overview: 'LA', poster_path: '/h.jpg' };

  it('returns films in the shape the cards use', async () => {
    respondWith({ '/discover/movie': { results: [heat] } });

    await expect(loadService().fetchDeck('movie', 'en', 'room')).resolves.toEqual([
      {
        id: 'movie-1',
        tmdbId: 1,
        type: 'movie',
        title: 'Heat',
        score: 8.2,
        overview: 'LA',
        image: 'https://image.tmdb.org/t/p/w500/h.jpg',
      },
    ]);
  });

  it.each([
    ['movie', 'primary_release_date.lte'],
    ['tv', 'first_air_date.lte'],
  ])('asks only for released %s titles that can be watched at home', async (mode, dateFilter) => {
    respondWith({ [`/discover/${mode}`]: { results: [] } });
    await loadService().fetchDeck(mode, 'en', 'room');

    expect(axios.get.mock.calls[0][1].params).toMatchObject({
      [dateFilter]: new Date().toISOString().slice(0, 10),
      watch_region: 'TR',
      with_watch_monetization_types: expect.stringContaining('flatrate'),
    });
  });

  it('gives both phones of a room the same page, and other rooms other pages', async () => {
    respondWith({ '/discover/movie': { results: [] } });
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
    respondWith({ '/discover/movie': { results: [] } });
    const { fetchDeck } = loadService();
    await fetchDeck('movie', 'en', 'room', [8, 337]);
    await fetchDeck('movie', 'en', 'room');
    const [chosen, none] = axios.get.mock.calls.map(([, { params }]) => params);

    expect(chosen.with_watch_providers).toBe('8|337');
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
      await expect(fetchDeck('movie', 'en', room, [11])).resolves.toHaveLength(20);
    }
  });

  it('asks for new films in Turkish cinemas, whatever the platforms', async () => {
    respondWith({ '/discover/movie': { results: [] } });
    await loadService().fetchDeck('cinema', 'en', 'room', [8]);
    const { params } = axios.get.mock.calls[0][1];

    expect(params).toMatchObject({ page: 1, region: 'TR', with_release_type: '2|3' });
    expect(params['release_date.lte']).toBe(new Date().toISOString().slice(0, 10));
    expect(params).not.toHaveProperty('with_watch_providers');
  });

  it('uses the English description when there is none in the chosen language', async () => {
    axios.get.mockImplementation(async (_url, { params }) => ({
      data: {
        results: [
          { id: 1, name: 'Dark', overview: params.language === 'en-US' ? 'English' : '' },
          { id: 2, name: 'Lost', overview: params.language },
        ],
      },
    }));
    const deck = await loadService().fetchDeck('tv', 'tr', 'room');

    expect(deck.map(({ overview }) => overview)).toEqual(['English', 'tr-TR']);
  });

  it('still returns the titles when the English descriptions cannot be loaded', async () => {
    axios.get
      .mockResolvedValueOnce({ data: { results: [{ id: 1, name: 'Dark', overview: '' }] } })
      .mockRejectedValueOnce(new Error('timeout'));
    const [series] = await loadService().fetchDeck('tv', 'tr', 'room');

    expect(series.title).toBe('Dark');
  });

  it('has no image for a title without a poster', async () => {
    respondWith({ '/discover/movie': { results: [{ ...heat, poster_path: null }] } });
    const [film] = await loadService().fetchDeck('movie', 'en', 'room');

    expect(film.image).toBeNull();
  });

  it.each([
    ['en', 'en-US'],
    ['fr', 'fr-FR'],
    ['xx', 'tr-TR'],
  ])('requests TMDB content for locale %s in %s', async (locale, language) => {
    respondWith({ '/discover/movie': { results: [] } });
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

describe('fetchWatchProviders', () => {
  const provider = (id) => ({ provider_id: id, provider_name: `P${id}`, logo_path: `/${id}.png` });

  it('lists each provider with a logo once', async () => {
    respondWith({
      '/movie/7/watch/providers': {
        results: {
          TR: {
            flatrate: [provider(1)],
            rent: [provider(1), provider(2)],
            buy: [{ provider_id: 3 }],
          },
        },
      },
    });

    await expect(loadService().fetchWatchProviders('movie', 7)).resolves.toEqual([
      { id: 1, name: 'P1', logo: 'https://image.tmdb.org/t/p/w92/1.png' },
      { id: 2, name: 'P2', logo: 'https://image.tmdb.org/t/p/w92/2.png' },
    ]);
  });

  it('falls back to US providers when Turkey has none', async () => {
    respondWith({ '/tv/7/watch/providers': { results: { US: { flatrate: [provider(9)] } } } });
    const providers = await loadService().fetchWatchProviders('tv', 7);

    expect(providers.map(({ name }) => name)).toEqual(['P9']);
  });

  it('is empty when the request fails or nothing is listed', async () => {
    const { fetchWatchProviders } = loadService();
    axios.get.mockRejectedValueOnce(new Error('timeout'));
    await expect(fetchWatchProviders('movie', 7)).resolves.toEqual([]);

    respondWith({ '/movie/7/watch/providers': { results: {} } });
    await expect(fetchWatchProviders('movie', 7)).resolves.toEqual([]);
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

describe('fetchCast', () => {
  it('names the leading actors', async () => {
    const cast = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((name) => ({ name }));
    respondWith({ '/tv/7/credits': { cast } });
    await expect(loadService().fetchCast('tv', 7)).resolves.toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
  });

  it('is empty when the request fails', async () => {
    respondWith({ '/movie/7/credits': new Error('timeout') });
    await expect(loadService().fetchCast('movie', 7)).resolves.toEqual([]);
  });
});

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
  it('returns the popular films', async () => {
    const heat = { id: 1, title: 'Heat', vote_average: 8.2, overview: 'LA', poster_path: '/h.jpg' };
    respondWith({ '/movie/popular': { results: [heat] } });

    await expect(loadService().fetchDeck('movie', 'en')).resolves.toEqual([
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

  it('returns popular and top rated series once each', async () => {
    respondWith({
      '/tv/popular': { results: [{ id: 1, name: 'Dark' }] },
      '/tv/top_rated': {
        results: [
          { id: 1, name: 'Dark' },
          { id: 2, name: 'Lost' },
        ],
      },
    });
    const deck = await loadService().fetchDeck('tv', 'en');

    expect(deck.map(({ id, title }) => [id, title])).toEqual([
      ['tv-1', 'Dark'],
      ['tv-2', 'Lost'],
    ]);
  });

  it('has no image for a title without a poster', async () => {
    respondWith({ '/movie/popular': { results: [{ id: 1, title: 'Heat', poster_path: null }] } });
    const [film] = await loadService().fetchDeck('movie', 'en');

    expect(film.image).toBeNull();
  });

  it.each([
    ['en', 'en-US'],
    ['fr', 'fr-FR'],
    ['xx', 'tr-TR'],
  ])('requests TMDB content for locale %s in %s', async (locale, language) => {
    respondWith({ '/movie/popular': { results: [] } });
    await loadService().fetchDeck('movie', locale);

    expect(axios.get.mock.calls[0][1].params).toMatchObject({ language });
  });

  it.each([
    ['TMDB cannot be reached', 'movie', { '/movie/popular': new Error('timeout') }],
    ['the response is malformed', 'movie', { '/movie/popular': { status_message: 'Invalid key' } }],
    ['one of the two series lists fails', 'tv', { '/tv/popular': { results: [] } }],
  ])('fails when %s', async (_case, mode, responses) => {
    respondWith(responses);

    await expect(loadService().fetchDeck(mode, 'en')).rejects.toMatchObject({
      code: 'content_load_failed',
    });
  });

  it('fails without calling TMDB when the API key is missing', async () => {
    await expect(loadService('').fetchDeck('movie', 'en')).rejects.toMatchObject({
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

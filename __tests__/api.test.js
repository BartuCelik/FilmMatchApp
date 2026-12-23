import axios from 'axios';

jest.mock('axios', () => ({ __esModule: true, default: { get: jest.fn() } }));

const originalKey = process.env.EXPO_PUBLIC_TMDB_API_KEY;

/** The module reads its API key on load, so each test loads a fresh copy. */
const loadApi = (apiKey = 'test-key') => {
  process.env.EXPO_PUBLIC_TMDB_API_KEY = apiKey;
  let api;
  jest.isolateModules(() => {
    jest.doMock('axios', () => ({ __esModule: true, default: axios }));
    api = require('../src/services/api');
  });
  return api;
};

beforeEach(() => {
  axios.get.mockReset();
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

afterAll(() => {
  if (originalKey === undefined) delete process.env.EXPO_PUBLIC_TMDB_API_KEY;
  else process.env.EXPO_PUBLIC_TMDB_API_KEY = originalKey;
});

describe('fetchContent', () => {
  it('gives films and series the same shape', async () => {
    axios.get
      .mockResolvedValueOnce({
        data: {
          results: [
            { id: 1, title: 'Heat', vote_average: 8.2, overview: 'LA', poster_path: '/heat.jpg' },
          ],
        },
      })
      .mockResolvedValueOnce({
        data: { results: [{ id: 1, name: 'Dark', vote_average: 8.4, overview: 'Winden' }] },
      });
    const { fetchContent } = loadApi();

    const [film] = await fetchContent('movie', 'popular', 'en');
    const [series] = await fetchContent('tv', 'top_rated', 'en');

    expect(film).toMatchObject({
      id: 'movie-1',
      tmdbId: 1,
      type: 'movie',
      title: 'Heat',
      score: 8.2,
    });
    expect(film.image).toMatch(/\/heat\.jpg$/);
    expect(series).toMatchObject({ id: 'tv-1', tmdbId: 1, type: 'tv', title: 'Dark' });
    expect(series.image).toBeTruthy();
  });

  it.each([
    ['en', 'en-US'],
    ['fr', 'fr-FR'],
    ['xx', 'tr-TR'],
  ])('requests TMDB content for locale %s in %s', async (locale, language) => {
    axios.get.mockResolvedValue({ data: { results: [] } });
    await loadApi().fetchContent('movie', 'popular', locale);

    expect(axios.get.mock.calls[0][1].params).toMatchObject({ language });
  });

  it('returns an empty list when the request fails or the response is malformed', async () => {
    const { fetchContent } = loadApi();
    axios.get.mockRejectedValueOnce(new Error('timeout'));
    await expect(fetchContent('movie')).resolves.toEqual([]);

    axios.get.mockResolvedValueOnce({ data: { status_message: 'Invalid key' } });
    await expect(fetchContent('movie')).resolves.toEqual([]);
  });

  it('does not call TMDB without an API key', async () => {
    await expect(loadApi('').fetchContent('movie')).resolves.toEqual([]);
    expect(axios.get).not.toHaveBeenCalled();
  });

  it('rejects unsupported types and categories', async () => {
    const { fetchContent } = loadApi();
    await expect(fetchContent('person')).rejects.toThrow();
    await expect(fetchContent('movie', 'upcoming')).rejects.toThrow();
  });
});

describe('fetchContentDetails', () => {
  const details = (overrides) => ({ data: { overview: 'Plot', ...overrides } });
  const provider = (id) => ({ provider_id: id, provider_name: `P${id}`, logo_path: `/${id}.png` });

  it('lists each streaming provider once', async () => {
    axios.get.mockResolvedValue(
      details({
        'watch/providers': {
          results: {
            TR: {
              flatrate: [provider(1)],
              rent: [provider(1), provider(2)],
              buy: [{ provider_id: 3 }],
            },
          },
        },
      }),
    );
    const { providers } = await loadApi().fetchContentDetails('movie', 7, 'tr');

    expect(providers.map(({ id }) => id)).toEqual([1, 2]);
  });

  it('falls back to US providers when Turkey has none', async () => {
    axios.get.mockResolvedValue(
      details({ 'watch/providers': { results: { US: { flatrate: [provider(9)] } } } }),
    );
    const { providers } = await loadApi().fetchContentDetails('tv', 7, 'tr');

    expect(providers.map(({ name }) => name)).toEqual(['P9']);
  });

  it('returns at most eight cast members', async () => {
    const cast = Array.from({ length: 12 }, (_, id) => ({ id, name: `Actor ${id}` }));
    axios.get.mockResolvedValue(details({ credits: { cast } }));
    const result = await loadApi().fetchContentDetails('movie', 7);

    expect(result.cast).toHaveLength(8);
    expect(result.providers).toEqual([]);
  });

  it('returns null when the request fails', async () => {
    axios.get.mockRejectedValue(new Error('timeout'));
    await expect(loadApi().fetchContentDetails('movie', 7)).resolves.toBeNull();
  });
});

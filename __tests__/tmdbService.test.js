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
  const requests = () => axios.get.mock.calls.map(([, { params }]) => params);
  const popularRequests = () =>
    requests().filter((params) => !params.with_origin_country && params.language === 'en-US');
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
    const [first, partner, otherRoom] = popularRequests().map(({ page }) => page);

    expect(partner).toBe(first);
    expect(otherRoom).not.toBe(first);
  });

  it('filters by any of the chosen platforms', async () => {
    respondWith({ '/discover/movie': pageOf([]) });
    const { fetchDeck } = loadService();
    await fetchDeck('movie', 'en', 'room', { platforms: [8, 119], region: 'DE' });
    await fetchDeck('movie', 'en', 'room');
    const [chosen, none] = popularRequests();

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
    expect(params['release_date.gte']).toBe(daysAgo(28));
    expect(params['release_date.lte']).toBe(daysAgo(0));
    expect(params['primary_release_date.gte']).toBe(daysAgo(90));
    expect(params).not.toHaveProperty('with_watch_providers');
  });

  describe('titles of the country of the room', () => {
    const titles = (firstId, count) =>
      Array.from({ length: count }, (_, i) => ({ id: firstId + i, title: 'x', overview: 'x' }));
    const isLocal = ({ tmdbId }) => tmdbId >= 100;

    /** Popular films have the ids 1 to 20; `local` answers the request for the country's films. */
    const respondWithLocal = (local) =>
      axios.get.mockImplementation(async (_url, { params }) => ({
        data: params.with_origin_country ? local(params) : pageOf(titles(1, 20)),
      }));

    it('are 8 of 20, spread over the list', async () => {
      respondWithLocal(() => pageOf(titles(100, 20)));
      const deck = await loadService().fetchDeck('movie', 'en', 'room', {
        platforms: [8],
        region: 'DE',
      });

      expect(deck).toHaveLength(20);
      for (const start of [0, 5, 10, 15]) {
        expect(deck.slice(start, start + 5).filter(isLocal)).toHaveLength(2);
      }
      const { with_origin_country: country, ...local } = requests().find(
        (params) => params.with_origin_country,
      );
      expect(country).toBe('DE');
      expect(local).toMatchObject({ watch_region: 'DE', with_watch_providers: '8' });
      expect(local['vote_count.gte']).toBeLessThan(popularRequests()[0]['vote_count.gte']);
    });

    it('are the same in every language, and others in another room', async () => {
      // A country with a single page of titles.
      respondWithLocal(() => ({ total_results: 20, results: titles(100, 20) }));
      const { fetchDeck } = loadService();
      const idsFor = async (locale, room) =>
        (await fetchDeck('movie', locale, room)).map(({ id }) => id);
      const first = await idsFor('tr', 'a');

      expect(await idsFor('de', 'a')).toEqual(first);
      expect(await idsFor('tr', 'b')).not.toEqual(first);
    });

    it('do not repeat a popular title', async () => {
      respondWithLocal(() => pageOf(titles(1, 20)));
      const deck = await loadService().fetchDeck('movie', 'en', 'room');

      expect(new Set(deck.map(({ id }) => id)).size).toBe(20);
    });

    it.each([0, 3])('can be only %i', async (count) => {
      respondWithLocal(() => ({ total_results: count, results: titles(100, count) }));
      const deck = await loadService().fetchDeck('movie', 'en', 'room');

      expect(deck).toHaveLength(20);
      expect(deck.filter(isLocal)).toHaveLength(count);
    });

    it('are asked for again after a failure', async () => {
      let failures = 1;
      respondWithLocal(() => {
        failures -= 1;
        if (failures >= 0) throw new Error('timeout');
        return pageOf(titles(100, 20));
      });
      const deck = await loadService().fetchDeck('movie', 'en', 'room');

      expect(deck.filter(isLocal)).toHaveLength(8);
    });

    it('fail the whole list when they cannot be loaded, so that both phones have the same', async () => {
      respondWithLocal(() => {
        throw new Error('timeout');
      });

      await expect(loadService().fetchDeck('movie', 'en', 'room')).rejects.toMatchObject({
        code: 'content_load_failed',
      });
    });

    it.each([
      [16, 5],
      [20, 4],
    ])('of %i in all, repeat at most %i in the next round', async (count, repeats) => {
      respondWithLocal(() => ({ total_results: count, results: titles(100, count) }));
      const { fetchDeck } = loadService();
      const rounds = [];
      // One room for each page of popular titles.
      for (const room of ['a', 'b', 'c', 'd', 'e']) {
        const deck = await fetchDeck('movie', 'en', room);
        rounds.push(deck.filter(isLocal).map(({ id }) => id));
      }
      for (const [i, round] of rounds.entries()) {
        for (const other of rounds.slice(i + 1)) {
          expect(round.filter((id) => other.includes(id)).length).toBeLessThanOrEqual(repeats);
        }
      }
    });

    it('are not added to the cinema list', async () => {
      respondWithLocal(() => pageOf(titles(100, 20)));
      const deck = await loadService().fetchDeck('cinema', 'en', 'room');

      expect(deck.filter(isLocal)).toEqual([]);
      expect(requests()).toHaveLength(1);
    });
  });

  it('uses the English description when there is none in the chosen language', async () => {
    axios.get.mockImplementation(async (_url, { params }) => ({
      data: params.with_origin_country
        ? pageOf([])
        : pageOf([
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

  describe('in another language than English', () => {
    const film = (id, language) => ({ id, title: `Film ${id}`, overview: language });
    const textsOf = (deck) => deck.map(({ tmdbId, overview }) => [tmdbId, overview]);

    const translateOne = (url, { language }) => film(Number(url.split('/').at(-1)), language);
    const singleRequests = () =>
      axios.get.mock.calls.map(([url]) => url.split('/3/')[1]).filter((path) => /\d$/.test(path));

    /**
     * Pages as TMDB caches them: each language has its own films in its own order. A language
     * without a page fails.
     */
    const respondWithPages = (pages, fetchTitle = translateOne, localPages = { 'en-US': [] }) =>
      axios.get.mockImplementation(async (url, { params }) => {
        if (!url.includes('/discover/')) return { data: fetchTitle(url, params) };
        const ids = (params.with_origin_country ? localPages : pages)[params.language];
        if (!ids) throw new Error('timeout');
        const results = ids.map((id) => film(id, params.language));
        return { data: { total_results: 20, results } };
      });

    it.each(['movie', 'cinema'])(
      'the %s list has the same films in the same order',
      async (mode) => {
        const pages = { 'en-US': [1, 2, 3, 4], 'tr-TR': [9, 3, 1], 'de-DE': [4, 2, 8] };
        respondWithPages(pages);
        const { fetchDeck } = loadService();

        expect(textsOf(await fetchDeck(mode, 'tr', 'room'))).toEqual(
          [1, 2, 3, 4].map((id) => [id, 'tr-TR']),
        );
        expect(singleRequests()).toEqual(['movie/2', 'movie/4']);
        expect(textsOf(await fetchDeck(mode, 'de', 'room'))).toEqual(
          [1, 2, 3, 4].map((id) => [id, 'de-DE']),
        );
      },
    );

    it('the titles of the country are the same too', async () => {
      const local = { 'en-US': [101, 102, 103], 'tr-TR': [103, 104, 101] };
      respondWithPages({ 'en-US': [1, 2], 'tr-TR': [2, 1] }, translateOne, local);
      const { fetchDeck } = loadService();
      const english = textsOf(await fetchDeck('movie', 'en', 'room'));

      expect(english).toHaveLength(5);
      expect(textsOf(await fetchDeck('movie', 'tr', 'room'))).toEqual(
        english.map(([id]) => [id, 'tr-TR']),
      );
    });

    it('a series missing from the page keeps its genres and gets its own poster', async () => {
      const series = (id, language, poster) => ({
        id,
        name: `${language} ${id}`,
        overview: language,
        poster_path: poster,
        ...(poster === '/single.jpg' ? { genres: [{ id: 18 }] } : { genre_ids: [18] }),
      });
      const pages = {
        'en-US': [1, 2, 3].map((id) => series(id, 'en', '/english.jpg')),
        'tr-TR': [series(1, 'tr', '/turkish.jpg'), series(2, 'tr', null)],
      };
      axios.get.mockImplementation(async (url, { params }) => {
        if (url.endsWith('/tv/3')) return { data: series(3, 'tr', '/single.jpg') };
        const results = params.with_origin_country ? [] : pages[params.language];
        return { data: { total_results: 20, results } };
      });
      const deck = await loadService().fetchDeck('tv', 'tr', 'room');

      expect(deck.map(({ title }) => title)).toEqual(['tr 1', 'tr 2', 'tr 3']);
      expect(deck.map(({ genreIds }) => genreIds)).toEqual([[18], [18], [18]]);
      expect(deck.map(({ image }) => image.split('/').at(-1))).toEqual([
        'turkish.jpg',
        'english.jpg',
        'single.jpg',
      ]);
    });

    it('waits less for the translations than for the list', async () => {
      respondWithPages({ 'en-US': [1, 2], 'tr-TR': [2] });
      await loadService().fetchDeck('movie', 'tr', 'room');
      const timeouts = (language) =>
        axios.get.mock.calls
          .filter(([, { params }]) => params.language === language)
          .map(([, { timeout }]) => timeout);

      expect(timeouts('tr-TR')).toHaveLength(3);
      expect(Math.max(...timeouts('tr-TR'))).toBeLessThan(Math.min(...timeouts('en-US')));
    });

    it('takes the number of pages from the English list', async () => {
      axios.get.mockImplementation(async (_url, { params }) => ({
        data: {
          total_results: params.language === 'en-US' ? 20 : 100,
          results: params.with_origin_country ? [] : [film(params.page, params.language)],
        },
      }));
      const deck = await loadService().fetchDeck('movie', 'tr', 'b');

      expect(textsOf(deck)).toEqual([[1, 'tr-TR']]);
    });

    it('a film that cannot be translated stays English', async () => {
      respondWithPages({ 'en-US': [1, 2], 'tr-TR': [2] }, () => {
        throw new Error('timeout');
      });
      const deck = await loadService().fetchDeck('movie', 'tr', 'room');

      expect(textsOf(deck)).toEqual([
        [1, 'en-US'],
        [2, 'tr-TR'],
      ]);
    });

    it('still uses one page when the other cannot be loaded', async () => {
      const local = { 'en-US': [101, 102], 'tr-TR': [101, 102] };
      respondWithPages({ 'en-US': [1] }, translateOne, local);
      const deck = await loadService().fetchDeck('movie', 'tr', 'room');

      expect(deck.map(({ overview }) => overview)).toEqual(['tr-TR', 'tr-TR', 'tr-TR']);
      expect(singleRequests()).toEqual(['movie/1']);
    });

    it('the whole list stays English when no page can be loaded', async () => {
      respondWithPages({ 'en-US': [1, 2] });
      const deck = await loadService().fetchDeck('movie', 'tr', 'room');

      expect(textsOf(deck)).toEqual([
        [1, 'en-US'],
        [2, 'en-US'],
      ]);
      expect(singleRequests()).toEqual([]);
    });

    it('fails without the English list, as the partner could have another one', async () => {
      respondWithPages({ 'tr-TR': [1, 2] });

      await expect(loadService().fetchDeck('movie', 'tr', 'room')).rejects.toMatchObject({
        code: 'content_load_failed',
      });
    });
  });

  it('needs no translations in English', async () => {
    respondWith({ '/discover/movie': pageOf([heat]) });
    await loadService().fetchDeck('movie', 'en', 'room');

    expect(requests()).toHaveLength(2);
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

    expect(requests().at(-1)).toMatchObject({ language });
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

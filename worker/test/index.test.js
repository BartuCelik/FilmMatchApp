import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import worker, { DailyLimit } from '../src/index.js';
import { DAILY_AI_CALLS } from '../src/dailyLimit.js';

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const picks = (n) => ({
  movies: Array.from({ length: n }, (_, i) => ({
    originalTitle: `Film ${i}`,
    year: 2000 + i,
    source: 'common',
    reason: 'r',
  })),
});
const stubTmdb = (resolve) => {
  globalThis.fetch = async (url) => {
    const q = new URL(url).searchParams.get('query');
    const movie = resolve(q);
    return Response.json({ results: movie ? [movie] : [] });
  };
};
const okTmdb = () =>
  stubTmdb((q) => ({
    id: Number(q.split(' ')[1]) + 1,
    title: q,
    poster_path: '/p.jpg',
    vote_count: 5000,
  }));
/** The Durable Object binding with the real counter behind it, over an in-memory storage. */
const dailyLimit = (saved) => {
  const data = new Map([['usage', saved]]);
  const counter = new DailyLimit({
    storage: { get: async (key) => data.get(key), put: async (key, value) => data.set(key, value) },
  });
  return { idFromName: (name) => name, get: () => counter };
};
const env = (over = {}) => ({
  AI: { run: async () => ({ response: JSON.stringify(picks(8)) }) },
  LIMITER: { limit: async () => ({ success: true }) },
  DAILY_LIMIT: dailyLimit(),
  TMDB_API_KEY: 'k',
  ...over,
});
const post = (body) =>
  new Request('https://x/curate', {
    method: 'POST',
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
const valid = { userA: { moodText: 'a' }, userB: { taste: 'arthouse' } };

test('200 returns moviePool of 4..8 items', async () => {
  okTmdb();
  const res = await worker.fetch(post(valid), env());
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /application\/json/);
  const { moviePool } = await res.json();
  assert.ok(moviePool.length >= 4 && moviePool.length <= 8);
});

test('200 when AI returns an object instead of a string', async () => {
  okTmdb();
  const res = await worker.fetch(
    post(valid),
    env({ AI: { run: async () => ({ response: picks(6) }) } }),
  );
  assert.equal(res.status, 200);
});

test('400 on missing userB', async () => {
  assert.equal((await worker.fetch(post({ userA: {} }), env())).status, 400);
});

test('400 on non-JSON body', async () => {
  assert.equal((await worker.fetch(post('nope'), env())).status, 400);
});

test('429 when limiter rejects', async () => {
  const res = await worker.fetch(
    post(valid),
    env({ LIMITER: { limit: async () => ({ success: false }) } }),
  );
  assert.equal(res.status, 429);
  assert.deepEqual(await res.json(), { error: 'rate_limited' });
});

test('502 when limiter throws', async () => {
  const res = await worker.fetch(
    post(valid),
    env({
      LIMITER: {
        limit: async () => {
          throw new Error('x');
        },
      },
    }),
  );
  assert.equal(res.status, 502);
});

test('200 when one TMDB lookup fails', async () => {
  globalThis.fetch = async (url) => {
    const q = new URL(url).searchParams.get('query');
    if (q === 'Film 0') return new Response('no', { status: 500 });
    return Response.json({
      results: [
        { id: 1 + Number(q.split(' ')[1]), title: q, overview: 'Plot', poster_path: '/p.jpg' },
      ],
    });
  };
  assert.equal((await worker.fetch(post(valid), env())).status, 200);
});

test('429 when AI throws quota error', async () => {
  const AI = {
    run: async () => {
      throw new Error('4006: you have used up your daily free allocation of 10,000 neurons');
    },
  };
  const res = await worker.fetch(post(valid), env({ AI }));
  assert.equal(res.status, 429);
  assert.deepEqual(await res.json(), { error: 'quota' });
});

test('502 when AI throws other error', async () => {
  const AI = {
    run: async () => {
      throw new Error('boom');
    },
  };
  assert.equal((await worker.fetch(post(valid), env({ AI }))).status, 502);
});

test('502 when fewer than 4 films resolve', async () => {
  stubTmdb((q) =>
    q === 'Film 0' || q === 'Film 1' ? { id: 1 + Number(q.split(' ')[1]), title: q } : null,
  );
  assert.equal((await worker.fetch(post(valid), env())).status, 502);
});

test('405 on GET', async () => {
  assert.equal((await worker.fetch(new Request('https://x/curate'), env())).status, 405);
});

const corsHeaders = (res) =>
  [...res.headers.keys()].filter((name) => name.startsWith('access-control-'));
const from = (origin, method, body) =>
  new Request('https://x/curate', { method, body, headers: { Origin: origin } });

test('the preflight of the local web build passes without using any quota', async () => {
  const unused = () => assert.fail('must not be called');
  for (const origin of ['http://localhost:8081', 'http://127.0.0.1:19006', 'http://localhost']) {
    const res = await worker.fetch(
      from(origin, 'OPTIONS'),
      env({ AI: { run: unused }, LIMITER: { limit: unused }, DAILY_LIMIT: { get: unused } }),
    );
    assert.equal(res.status, 204);
    assert.equal(res.headers.get('access-control-allow-origin'), origin);
    assert.equal(res.headers.get('access-control-allow-methods'), 'POST');
    assert.equal(res.headers.get('access-control-allow-headers'), 'Content-Type');
  }
});

test('the local web build can read results and errors', async () => {
  okTmdb();
  const origin = 'http://localhost:8081';
  const limited = env({ LIMITER: { limit: async () => ({ success: false }) } });
  for (const [body, environment, status] of [
    [JSON.stringify(valid), env(), 200],
    ['nope', env(), 400],
    [JSON.stringify(valid), limited, 429],
  ]) {
    const res = await worker.fetch(from(origin, 'POST', body), environment);
    assert.equal(res.status, status);
    assert.equal(res.headers.get('access-control-allow-origin'), origin);
  }
});

test('other origins and the phones get no CORS headers', async () => {
  okTmdb();
  for (const origin of [
    'https://example.com',
    'http://localhost.example.com',
    'http://localhost:8081.example.com',
    'https://localhost:8081',
    'null',
  ]) {
    const res = await worker.fetch(from(origin, 'OPTIONS'), env());
    assert.equal(res.status, 405);
    assert.deepEqual(corsHeaders(res), []);
  }
  const phone = await worker.fetch(post(valid), env());
  assert.equal(phone.status, 200);
  assert.deepEqual(corsHeaders(phone), []);
});

test('obscure films are dropped when enough popular ones resolve', async () => {
  stubTmdb((q) => ({
    id: 1 + Number(q.split(' ')[1]),
    title: q,
    vote_count: q === 'Film 0' ? 3 : 5000,
  }));
  const res = await worker.fetch(post(valid), env());
  const { moviePool } = await res.json();
  assert.equal(res.status, 200);
  assert.ok(!moviePool.some((m) => m.title === 'Film 0'));
});

test('prompt asks for 12 candidates and carries the taste signal', async () => {
  okTmdb();
  let seen;
  const AI = {
    run: async (_m, input) => {
      seen = input;
      return { response: JSON.stringify(picks(12)) };
    },
  };
  await worker.fetch(post({ userA: { taste: 'popular' }, userB: {} }), env({ AI }));
  assert.match(seen.messages[0].content, /exactly 12/);
  assert.equal(JSON.parse(seen.messages[1].content).userA.taste, 'popular');
});

test('locale picks the TMDB language and the reason language', async () => {
  const languages = [];
  globalThis.fetch = async (url) => {
    const u = new URL(url);
    languages.push(u.searchParams.get('language'));
    const q = u.searchParams.get('query');
    return Response.json({
      results: [
        { id: Number(q.split(' ')[1]) + 1, title: q, overview: 'Plot', poster_path: '/p.jpg' },
      ],
    });
  };
  let system = '';
  const ai = {
    run: async (_m, { messages }) => {
      system = messages[0].content;
      return { response: JSON.stringify(picks(8)) };
    },
  };
  const res = await worker.fetch(post({ ...valid, locale: 'de' }), env({ AI: ai }));
  assert.equal(res.status, 200);
  assert.ok(languages.length > 0 && languages.every((l) => l === 'de-DE'));
  assert.match(system, /reason in German/);
});

test('missing or unknown locale falls back to Turkish', async () => {
  const languages = [];
  globalThis.fetch = async (url) => {
    const u = new URL(url);
    languages.push(u.searchParams.get('language'));
    const q = u.searchParams.get('query');
    return Response.json({
      results: [
        { id: Number(q.split(' ')[1]) + 1, title: q, overview: 'Plot', poster_path: '/p.jpg' },
      ],
    });
  };
  const res = await worker.fetch(post({ ...valid, locale: 'xx' }), env());
  assert.equal(res.status, 200);
  assert.ok(languages.every((l) => l === 'tr-TR'));
});

test('unusable answers of the model are retried twice', async () => {
  okTmdb();
  const asking = async (emptyAnswers) => {
    let calls = 0;
    const AI = {
      run: async () => {
        calls += 1;
        return { response: calls <= emptyAnswers ? '{"movies":[]}' : JSON.stringify(picks(8)) };
      },
    };
    const { status } = await worker.fetch(post(valid), env({ AI }));
    return { status, calls };
  };
  assert.deepEqual(await asking(2), { status: 200, calls: 3 });
  assert.deepEqual(await asking(3), { status: 502, calls: 3 });
});

test('a used up quota is not retried', async () => {
  let calls = 0;
  const AI = {
    run: async () => {
      calls += 1;
      throw new Error('4006: you have used up your daily free allocation of 10,000 neurons');
    },
  };
  assert.equal((await worker.fetch(post(valid), env({ AI }))).status, 429);
  assert.equal(calls, 1);
});

test('the model is not asked again once the calls of the day are used up', async () => {
  okTmdb();
  let calls = 0;
  const AI = {
    run: async () => {
      calls += 1;
      return { response: JSON.stringify(picks(8)) };
    },
  };
  const day = new Date().toISOString().slice(0, 10);
  const shared = env({ AI, DAILY_LIMIT: dailyLimit({ day, calls: DAILY_AI_CALLS - 1 }) });
  assert.equal((await worker.fetch(post(valid), shared)).status, 200);
  const res = await worker.fetch(post(valid), shared);
  assert.equal(res.status, 429);
  assert.deepEqual(await res.json(), { error: 'quota' });
  assert.equal(calls, 1);
});

test('a retry counts as a second call', async () => {
  let calls = 0;
  const AI = {
    run: async () => {
      calls += 1;
      return { response: '{"movies":[]}' };
    },
  };
  const day = new Date().toISOString().slice(0, 10);
  const DAILY_LIMIT = dailyLimit({ day, calls: DAILY_AI_CALLS - 1 });
  assert.equal((await worker.fetch(post(valid), env({ AI, DAILY_LIMIT }))).status, 429);
  assert.equal(calls, 1);
});

test('the count starts again on a new day', async () => {
  okTmdb();
  const DAILY_LIMIT = dailyLimit({ day: '2026-01-01', calls: DAILY_AI_CALLS });
  assert.equal((await worker.fetch(post(valid), env({ DAILY_LIMIT }))).status, 200);
});

test('the model is not asked when the counter fails', async () => {
  const AI = { run: async () => assert.fail('asked the model') };
  const counter = {
    fetch: async () => {
      throw new Error('down');
    },
  };
  const DAILY_LIMIT = { idFromName: (name) => name, get: () => counter };
  assert.equal((await worker.fetch(post(valid), env({ AI, DAILY_LIMIT }))).status, 502);
});

test('a film without a description in the user language gets the English one', async () => {
  globalThis.fetch = async (url) => {
    const u = new URL(url);
    const q = u.searchParams.get('query');
    if (q) return Response.json({ results: [{ id: Number(q.split(' ')[1]) + 1, title: q }] });
    if (u.pathname.endsWith('/movie/1')) return new Response('', { status: 500 });
    return Response.json({ overview: `English ${u.searchParams.get('language')}` });
  };
  const res = await worker.fetch(post(valid), env());
  assert.equal(res.status, 200);
  const { moviePool } = await res.json();
  for (const film of moviePool) {
    assert.equal(film.overview, film.tmdbId === 1 ? '' : 'English en-US');
  }
});

test('a film is returned in the shape the app stores', async () => {
  const full = {
    id: 1,
    title: 'Büyük Hesaplaşma',
    overview: 'Plot',
    poster_path: null,
    backdrop_path: '/b.jpg',
    vote_average: 8.2,
    vote_count: 5000,
    genre_ids: [80],
  };
  stubTmdb((q) =>
    q === 'Film 0' ? full : { ...full, id: 1 + Number(q.split(' ')[1]), poster_path: '/p.jpg' },
  );
  const res = await worker.fetch(post(valid), env());
  const { moviePool } = await res.json();
  assert.deepEqual(
    moviePool.find((film) => film.tmdbId === 1),
    {
      id: 'movie-1',
      tmdbId: 1,
      type: 'movie',
      title: 'Büyük Hesaplaşma',
      overview: 'Plot',
      score: 8.2,
      genreIds: [80],
      image: 'https://image.tmdb.org/t/p/w500/b.jpg',
      source: 'common',
      reason: 'r',
    },
  );
});

test('a film is found without its year when the model got the year wrong', async () => {
  globalThis.fetch = async (url) => {
    const { searchParams } = new URL(url);
    const q = searchParams.get('query');
    if (q === 'Film 0' && searchParams.has('year')) return Response.json({ results: [] });
    return Response.json({
      results: [{ id: 1 + Number(q.split(' ')[1]), title: q, overview: 'Plot', vote_count: 5000 }],
    });
  };
  const res = await worker.fetch(post(valid), env());
  const { moviePool } = await res.json();
  assert.ok(moviePool.some((film) => film.title === 'Film 0'));
});

test('a failure of the model after more than 20 seconds is not retried', async (t) => {
  let now = 0;
  t.mock.method(Date, 'now', () => now);
  let calls = 0;
  const AI = {
    run: async () => {
      calls += 1;
      now += 20001;
      throw new Error('boom');
    },
  };
  assert.equal((await worker.fetch(post(valid), env({ AI }))).status, 502);
  assert.equal(calls, 1);
});

const onNetflix = { ...valid, platforms: '8', region: 'TR' };
/** TMDB with `total` films on the platform; each page holds 20. */
const stubCatalog = (total, requests = [], votes = 5000) => {
  globalThis.fetch = async (url) => {
    const { pathname, searchParams } = new URL(url);
    assert.ok(pathname.endsWith('/discover/movie'), `unexpected request ${pathname}`);
    requests.push(searchParams);
    const page = Number(searchParams.get('page'));
    const start = (page - 1) * 20;
    const length = Math.min(20, total - start);
    return Response.json({
      total_results: total,
      total_pages: Math.ceil(total / 20),
      results: Array.from({ length }, (_, i) => ({
        id: start + i + 1,
        title: `Yerel ${start + i}`,
        original_title: `Film ${start + i}`,
        release_date: `${2000 + i}-01-01`,
        overview: 'Plot',
        vote_count: votes,
      })),
    });
  };
};

test('with platforms the model picks from films on them, and others are dropped', async () => {
  const requests = [];
  stubCatalog(200, requests);
  let signals;
  const AI = {
    run: async (_m, { messages }) => {
      signals = JSON.parse(messages[1].content);
      const { movies } = picks(6);
      movies[0].originalTitle = 'Film 0 (2000)';
      movies.push({ ...movies[1], originalTitle: 'Not On Netflix' });
      return { response: JSON.stringify({ movies }) };
    },
  };
  const res = await worker.fetch(post(onNetflix), env({ AI }));
  const { moviePool } = await res.json();

  assert.equal(signals.availableFilms.length, 100);
  assert.equal(new Set(signals.availableFilms).size, 100);
  assert.equal(signals.availableFilms[0], 'Film 0 (2000)');
  assert.deepEqual(moviePool.map(({ tmdbId }) => tmdbId).sort(), [1, 2, 3, 4, 5, 6]);
  assert.equal(requests[0].get('with_watch_providers'), '8');
  assert.equal(requests[0].get('watch_region'), 'TR');
});

test('a platform with few well known films also offers lesser known ones', async () => {
  const requests = [];
  stubCatalog(30, requests, 60);
  const popular = { ...onNetflix, userA: { taste: 'popular' }, userB: { taste: 'popular' } };
  const res = await worker.fetch(post(popular), env());
  assert.equal(res.status, 200);
  assert.deepEqual(
    requests.map((params) => [params.get('page'), params.get('vote_count.gte')]),
    [
      ['1', '1500'],
      ['1', '50'],
      ['2', '50'],
    ],
  );
  assert.equal((await res.json()).moviePool.length, 8);
});

test('platforms or a country in another format are ignored', async () => {
  okTmdb();
  for (const wrong of [{ platforms: '8&x=1' }, { region: 'tr' }]) {
    const res = await worker.fetch(post({ ...onNetflix, ...wrong }), env());
    assert.equal(res.status, 200);
  }
});

test('one failed page of the platform does not lose the others', async () => {
  stubCatalog(200);
  const stubbed = globalThis.fetch;
  globalThis.fetch = (url) =>
    new URL(url).searchParams.get('page') === '1'
      ? stubbed(url)
      : new Response('', { status: 500 });
  assert.equal((await worker.fetch(post(onNetflix), env())).status, 200);
});

test('the model is not asked when the platform has too few films', async () => {
  stubCatalog(3);
  let calls = 0;
  const AI = { run: async () => (calls += 1) };
  assert.equal((await worker.fetch(post(onNetflix), env({ AI }))).status, 502);
  assert.equal(calls, 0);
});

test('a viewer who likes popular films gets no little known ones from the platform', async () => {
  stubCatalog(200, [], 60);
  const { movies } = picks(8);
  movies.slice(0, 2).forEach((movie) => (movie.source = 'userA'));
  const AI = { run: async () => ({ response: JSON.stringify({ movies }) }) };
  const body = { ...onNetflix, userA: { taste: 'popular' } };
  const { moviePool } = await (await worker.fetch(post(body), env({ AI }))).json();
  assert.equal(moviePool.length, 6);
  assert.ok(moviePool.every(({ source }) => source === 'common'));
});

const FAVORITE = 'Hababam Sınıfı Askerde (2005)';
const lovesIt = { taste: 'popular', favoriteFilm: FAVORITE };
const film = (id, over = {}) => ({
  id,
  title: `Yerli ${id}`,
  original_title: `Yerli ${id}`,
  original_language: 'tr',
  release_date: '2004-01-01',
  overview: 'Plot',
  vote_count: 90,
  ...over,
});
const favorite = film(500, { title: 'Hababam Sınıfı Askerde', release_date: '2005-01-01' });
favorite.original_title = favorite.title;
const foreign = film(900, { original_title: 'Foreign', original_language: 'en', vote_count: 9000 });
/** TMDB knowing the favourite and eight films like it; `respond` can answer a request itself. */
const stubFavorite = (requests = [], respond = () => null) => {
  globalThis.fetch = async (url) => {
    const { pathname, searchParams } = new URL(url);
    requests.push({ pathname, searchParams });
    const own = respond(pathname, searchParams);
    if (own) return own;
    if (pathname.endsWith('/movie/500')) {
      return Response.json({
        ...favorite,
        overview: '',
        origin_country: ['TR'],
        genres: [{ id: 35, name: 'Komedi' }],
        translations: { translations: [{ iso_639_1: 'en', data: { overview: 'In the army' } }] },
        recommendations: {
          results: [foreign, film(901, { original_title: 'Unknown', vote_count: 3 })],
        },
        similar: { results: [] },
      });
    }
    if (pathname.endsWith('/discover/movie')) {
      const local = [favorite, ...Array.from({ length: 8 }, (_, i) => film(i + 1))];
      const results = searchParams.has('with_original_language') ? local : [];
      return Response.json({ results, total_results: 100, total_pages: 1 });
    }
    const isFavoriteSearch = searchParams.get('query') === 'Hababam Sınıfı Askerde';
    return Response.json({ results: isFavoriteSearch ? [favorite] : [] });
  };
};
/** A model that picks the favourite itself and then the films with these titles. */
const pickingAi = (titles, seen = {}) => ({
  run: async (_m, { messages }) => {
    seen.system = messages[0].content;
    seen.request = JSON.parse(messages[1].content);
    const all = ['Hababam Sınıfı Askerde', ...titles];
    const movies = all.map((originalTitle, i) => ({
      originalTitle,
      year: i ? 2004 : 2005,
      source: 'common',
      reason: 'r',
    }));
    return { response: JSON.stringify({ movies }) };
  },
});
const localTitles = Array.from({ length: 8 }, (_, i) => `Yerli ${i + 1}`);
const bothLoveIt = { userA: lovesIt, userB: lovesIt };

test('the model gets the details of a favourite film and films like it', async () => {
  stubFavorite();
  const seen = {};
  const res = await worker.fetch(post(bothLoveIt), env({ AI: pickingAi(localTitles, seen) }));
  assert.equal(res.status, 200);
  assert.deepEqual(seen.request.userA.favoriteDetails, {
    title: FAVORITE,
    language: 'Turkish',
    countries: ['TR'],
    genres: ['Komedi'],
    plot: 'In the army',
    similarFilms: [...localTitles.map((title) => `${title} (2004)`), 'Foreign (2004)'],
  });
  assert.match(seen.system, /favoriteDetails/);
  const { moviePool } = await res.json();
  // 90 votes are enough for a Turkish film, and the favourite itself is left out.
  assert.deepEqual(moviePool.map(({ tmdbId }) => tmdbId).sort(), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(Object.keys(moviePool[0]).sort(), [
    'genreIds',
    'id',
    'image',
    'overview',
    'reason',
    'score',
    'source',
    'title',
    'tmdbId',
    'type',
  ]);
});

test('with platforms only films on them are offered as similar', async () => {
  const requests = [];
  stubFavorite(requests);
  const seen = {};
  const body = { ...bothLoveIt, platforms: '8', region: 'TR' };
  const AI = pickingAi([...localTitles, 'Foreign'], seen);
  const { moviePool } = await (await worker.fetch(post(body), env({ AI }))).json();
  const discovers = requests.filter(({ pathname }) => pathname.endsWith('/discover/movie'));
  assert.ok(
    discovers.every(({ searchParams }) => searchParams.get('with_watch_providers') === '8'),
  );
  assert.deepEqual(
    seen.request.availableFilms,
    localTitles.map((title) => `${title} (2004)`),
  );
  assert.deepEqual(seen.request.userA.favoriteDetails.similarFilms, seen.request.availableFilms);
  assert.ok(moviePool.every(({ tmdbId }) => tmdbId <= 8));
});

test('the pool still comes, without the favourite, when TMDB fails on it', async () => {
  const failing = [
    (pathname) => pathname.endsWith('/movie/500'),
    (pathname) => pathname.endsWith('/discover/movie'),
    (pathname, params) => params.get('query') === 'Hababam Sınıfı Askerde' && params.has('year'),
  ];
  for (const fails of failing) {
    stubFavorite([], (pathname, params) => {
      if (fails(pathname, params)) return new Response('', { status: 500 });
      const query = params.get('query');
      if (query?.startsWith('Yerli')) {
        return Response.json({ results: [film(Number(query.split(' ')[1]))] });
      }
      return null;
    });
    const res = await worker.fetch(post(bothLoveIt), env({ AI: pickingAi(localTitles) }));
    assert.equal(res.status, 200);
    const { moviePool } = await res.json();
    assert.equal(moviePool.length, 8);
    assert.ok(moviePool.every(({ tmdbId }) => tmdbId !== 500));
  }
});

test('a favourite film TMDB does not know changes nothing for the model', async () => {
  okTmdb();
  const stubbed = globalThis.fetch;
  globalThis.fetch = (url) =>
    new URL(url).searchParams.get('query') === 'asdf'
      ? Response.json({ results: [] })
      : stubbed(url);
  const seen = {};
  const run = async (_m, { messages }) => {
    seen.system = messages[0].content;
    seen.request = JSON.parse(messages[1].content);
    return { response: JSON.stringify(picks(8)) };
  };
  const body = { userA: { favoriteFilm: 'asdf' }, userB: {} };
  assert.equal((await worker.fetch(post(body), env({ AI: { run } }))).status, 200);
  assert.ok(!seen.system.includes('favoriteDetails'));
  assert.deepEqual(Object.keys(seen.request.userA).sort(), Object.keys(seen.request.userB).sort());
});

test('the first page of the platform gets a second try', async () => {
  stubCatalog(200);
  const stubbed = globalThis.fetch;
  let failed = false;
  globalThis.fetch = (url) => {
    if (failed) return stubbed(url);
    failed = true;
    return new Response('', { status: 500 });
  };
  assert.equal((await worker.fetch(post(onNetflix), env())).status, 200);
});

test('the slowest path stays within the 50 subrequests of the free plan', async () => {
  let subrequests = 1; // the rate limiter
  let answers = 0;
  globalThis.fetch = async (url) => {
    subrequests += 1;
    const { pathname, searchParams } = new URL(url);
    if (pathname.endsWith('/discover/movie')) return Response.json({ results: [] });
    if (pathname.includes('/3/movie/')) {
      return Response.json({ ...film(1), genres: [{ id: 35, name: 'Komedi' }], overview: '' });
    }
    if (searchParams.has('year')) return Response.json({ results: [] });
    const id = Number(searchParams.get('query').split(' ')[1]) + 1;
    return Response.json({ results: [film(id, { overview: '', vote_count: 5000 })] });
  };
  const AI = {
    run: async () => {
      subrequests += 2; // the daily counter and the model
      answers += 1;
      return { response: answers < 3 ? '{"movies":[]}' : JSON.stringify(picks(20)) };
    },
  };
  const body = {
    userA: { favoriteFilm: 'Sevilen 700 (2001)' },
    userB: { favoriteFilm: 'Sevilen 800 (2002)' },
  };
  const res = await worker.fetch(post(body), env({ AI }));
  assert.equal(res.status, 200);
  assert.equal((await res.json()).moviePool.length, 8);
  assert.equal(subrequests, 49);
});

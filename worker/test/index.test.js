import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';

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
const env = (over = {}) => ({
  AI: { run: async () => ({ response: JSON.stringify(picks(8)) }) },
  LIMITER: { limit: async () => ({ success: true }) },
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

test('a single unusable answer of the model is retried', async () => {
  okTmdb();
  let calls = 0;
  const AI = {
    run: async () => {
      calls += 1;
      if (calls === 1) return { response: '{"movies":[]}' };
      return { response: JSON.stringify(picks(8)) };
    },
  };
  assert.equal((await worker.fetch(post(valid), env({ AI }))).status, 200);
  assert.equal(calls, 2);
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

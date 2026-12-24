import {
  curatorSystem,
  LANGUAGES,
  resolveLocale,
  POOL_SCHEMA,
  pickSignals,
  parsePicks,
  toPoolItem,
  finalizePool,
  minVotesFor,
} from './curation.js';

const MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';

const RETRY_WINDOW_MS = 20000;

const messageOf = (error) => String(error?.message ?? error);

const isQuotaError = (error) => /4006|neuron|quota/i.test(messageOf(error));

const isObject = (value) => value && typeof value === 'object' && !Array.isArray(value);

const json = (body, status = 200) => Response.json(body, { status });

async function getFromTmdb(env, path, params) {
  const query = new URLSearchParams({ api_key: env.TMDB_API_KEY, ...params });
  const res = await fetch(`https://api.themoviedb.org/3${path}?${query}`);
  if (!res.ok) throw new Error(`TMDB request failed: ${res.status}`);
  return res.json();
}

async function searchTmdb(env, title, year, language) {
  const params = { query: title, language, include_adult: 'false' };
  if (year) params.year = String(year);
  return (await getFromTmdb(env, '/search/movie', params)).results?.[0] ?? null;
}

async function resolveOnTmdb(env, pick, language) {
  // Year from the model can be off by one; retry without it before giving up.
  const movie =
    (await searchTmdb(env, pick.originalTitle, pick.year, language)) ??
    (await searchTmdb(env, pick.originalTitle, null, language));
  return movie ? toPoolItem(pick, movie) : null;
}

/** One quick failure is usually a hiccup of the model; the app gives up after 60 s (#47). */
async function askForPicks(env, input) {
  const ask = async () => {
    const { response } = await env.AI.run(MODEL, input);
    const text = typeof response === 'string' ? response : JSON.stringify(response);
    const picks = parsePicks(text);
    if (picks.length === 0) throw new Error(`No usable picks: ${text.slice(0, 150)}`);
    return picks;
  };
  const startedAt = Date.now();
  try {
    return await ask();
  } catch (error) {
    if (isQuotaError(error) || Date.now() - startedAt > RETRY_WINDOW_MS) throw error;
    console.warn('retrying the model:', messageOf(error).slice(0, 200));
    return ask();
  }
}

/** Fills in the English description where TMDB has none in the user's language (#49). */
async function withOverview(env, item) {
  if (item.overview) return item;
  try {
    const { overview } = await getFromTmdb(env, `/movie/${item.tmdbId}`, { language: 'en-US' });
    return { ...item, overview: overview || '' };
  } catch {
    return item;
  }
}

/** The suggested films that exist on TMDB; one failed lookup does not lose the others. */
async function resolveAllOnTmdb(env, picks, language) {
  let tmdbError = null;
  const resolved = await Promise.all(
    picks.map((pick) =>
      resolveOnTmdb(env, pick, language).catch((error) => {
        tmdbError ??= messageOf(error);
        return null;
      }),
    ),
  );
  const found = resolved.filter(Boolean);
  if (found.length < picks.length) {
    const titles = picks.map((pick) => pick.originalTitle).join(' | ');
    console.warn(
      `tmdb matched ${found.length}/${picks.length}`,
      tmdbError ?? '',
      titles.slice(0, 300),
    );
  }
  return found;
}

async function buildPool(env, signals, locale) {
  const picks = await askForPicks(env, {
    messages: [
      { role: 'system', content: curatorSystem(locale) },
      { role: 'user', content: JSON.stringify(signals) },
    ],
    response_format: { type: 'json_schema', json_schema: POOL_SCHEMA },
    max_tokens: 2000,
  });
  const found = await resolveAllOnTmdb(env, picks, LANGUAGES[locale].tmdb);
  const popular = found.filter((item) => item.voteCount >= minVotesFor(item.source, signals));
  const obscure = found.filter((item) => !popular.includes(item));
  if (obscure.length) console.log(`dropped ${obscure.length} low-vote films`);
  const pool = finalizePool(popular, obscure).map(({ voteCount, ...item }) => item);
  return Promise.all(pool.map((item) => withOverview(env, item)));
}

export default {
  async fetch(request, env) {
    if (request.method !== 'POST') return json({ error: 'method not allowed' }, 405);

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: 'invalid JSON' }, 400);
    }
    if (!isObject(body) || !isObject(body.userA) || !isObject(body.userB)) {
      return json({ error: 'userA and userB required' }, 400);
    }

    try {
      const { success } = await env.LIMITER.limit({
        key: request.headers.get('CF-Connecting-IP') ?? 'unknown',
      });
      if (!success) return json({ error: 'rate_limited' }, 429);
      const signals = { userA: pickSignals(body.userA), userB: pickSignals(body.userB) };
      return json({ moviePool: await buildPool(env, signals, resolveLocale(body.locale)) });
    } catch (error) {
      console.error('curate failed:', messageOf(error).slice(0, 200));
      return isQuotaError(error)
        ? json({ error: 'quota' }, 429)
        : json({ error: 'curation failed' }, 502);
    }
  },
};

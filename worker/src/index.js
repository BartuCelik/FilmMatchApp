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

const isQuotaError = (error) => /4006|neuron|quota/i.test(String(error?.message ?? error));

const json = (body, status = 200) => Response.json(body, { status });

async function searchTmdb(env, title, year, language) {
  const params = new URLSearchParams({
    api_key: env.TMDB_API_KEY,
    query: title,
    language,
    include_adult: 'false',
  });
  if (year) params.set('year', String(year));
  const res = await fetch(`https://api.themoviedb.org/3/search/movie?${params}`);
  if (!res.ok) throw new Error(`TMDB search failed: ${res.status}`);
  return (await res.json()).results?.[0] ?? null;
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
    if (picks.length === 0) console.warn('model returned no usable picks:', text.slice(0, 300));
    return picks;
  };
  const startedAt = Date.now();
  try {
    return await ask();
  } catch (error) {
    if (isQuotaError(error) || Date.now() - startedAt > RETRY_WINDOW_MS) throw error;
    console.warn('retrying the model:', String(error?.message ?? error).slice(0, 200));
    return ask();
  }
}

/** Fills in the English description where TMDB has none in the user's language (#49). */
async function withOverview(env, item) {
  if (item.overview) return item;
  const params = new URLSearchParams({ api_key: env.TMDB_API_KEY, language: 'en-US' });
  try {
    const res = await fetch(`https://api.themoviedb.org/3/movie/${item.tmdbId}?${params}`);
    return res.ok ? { ...item, overview: (await res.json()).overview || '' } : item;
  } catch {
    return item;
  }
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
    const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
    if (!isObj(body) || !isObj(body.userA) || !isObj(body.userB)) {
      return json({ error: 'userA and userB required' }, 400);
    }

    try {
      const { success } = await env.LIMITER.limit({
        key: request.headers.get('CF-Connecting-IP') ?? 'unknown',
      });
      if (!success) return json({ error: 'rate_limited' }, 429);
      // Optional; unknown or missing locale falls back to Turkish.
      const locale = resolveLocale(body.locale);
      const signals = { userA: pickSignals(body.userA), userB: pickSignals(body.userB) };
      const picks = await askForPicks(env, {
        messages: [
          { role: 'system', content: curatorSystem(locale) },
          { role: 'user', content: JSON.stringify(signals) },
        ],
        response_format: { type: 'json_schema', json_schema: POOL_SCHEMA },
        max_tokens: 2000,
      });
      let tmdbError = null;
      const resolved = await Promise.all(
        picks.map((p) =>
          resolveOnTmdb(env, p, LANGUAGES[locale].tmdb).catch((e) => {
            tmdbError ??= String(e?.message ?? e);
            return null;
          }),
        ),
      );
      const found = resolved.filter(Boolean);
      const popular = found.filter((item) => item.voteCount >= minVotesFor(item.source, signals));
      const obscure = found.filter((item) => !popular.includes(item));
      if (obscure.length) console.log(`dropped ${obscure.length} low-vote films`);
      const matched = found.length;
      if (matched < picks.length) {
        console.warn(
          `tmdb matched ${matched}/${picks.length}`,
          tmdbError ?? '',
          picks
            .map((p) => p.originalTitle)
            .join(' | ')
            .slice(0, 300),
        );
      }
      const pool = finalizePool(popular, obscure).map(({ voteCount, ...item }) => item);
      return json({ moviePool: await Promise.all(pool.map((item) => withOverview(env, item))) });
    } catch (error) {
      const message = String(error?.message ?? error);
      console.error('curate failed:', message.slice(0, 200));
      const quota = isQuotaError(error);
      return json({ error: quota ? 'quota' : 'curation failed' }, quota ? 429 : 502);
    }
  },
};

import {
  shuffle,
  curatorSystem,
  LANGUAGES,
  resolveLocale,
  POOL_SCHEMA,
  pickSignals,
  parsePicks,
  toPoolItem,
  finalizePool,
  minVotesFor,
  MIN_POOL_SIZE,
  MIN_VOTES,
  pickAvailability,
  catalogEntry,
  findInCatalog,
} from './curation.js';

export { DailyLimit } from './dailyLimit.js';

const MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';

const MAX_ATTEMPTS = 3;
// The app gives up after 60 s.
const RETRY_WINDOW_MS = 20000;
const CATALOG_PAGES = 5;
const MIN_CATALOG_SIZE = 40;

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

/**
 * Films on the chosen platforms (`widened` if few are well known): the best known ones and some random pages, so that rooms differ.
 * The model picks from these, because few of the films it thinks of itself are on one platform.
 */
async function fetchCatalog(env, { platforms, region }, minVotes, language) {
  const fetchPage = (page, votes) =>
    getFromTmdb(env, '/discover/movie', {
      language,
      page,
      sort_by: 'vote_count.desc',
      'vote_count.gte': votes,
      watch_region: region,
      with_watch_monetization_types: 'flatrate|free|ads|rent|buy',
      with_watch_providers: platforms,
    });
  let votes = minVotes;
  let first = await fetchPage(1, votes);
  const widened = first.total_results < MIN_CATALOG_SIZE;
  if (widened) {
    votes = MIN_VOTES.arthouse;
    first = await fetchPage(1, votes);
  }
  const otherPages = shuffle(Array.from({ length: first.total_pages - 1 }, (_, i) => i + 2));
  const others = await Promise.all(
    otherPages
      .slice(0, CATALOG_PAGES - 1)
      .map((page) => fetchPage(page, votes).catch(() => ({ results: [] }))),
  );
  const films = [first, ...others].flatMap(({ results }) => results);
  // Asking the model would only waste quota.
  if (films.length < MIN_POOL_SIZE) throw new Error(`Only ${films.length} films on ${platforms}`);
  return { films, widened };
}

/** Throws once the day's calls are used up; the message makes it a quota error for the app. */
async function countAiCall(env) {
  const counter = env.DAILY_LIMIT.get(env.DAILY_LIMIT.idFromName('ai'));
  const allowed = await (await counter.fetch('https://daily-limit')).json();
  if (!allowed) throw new Error('own daily AI quota used up');
}

/** The model sometimes answers with an empty list, so quick failures are retried (#47). */
async function askForPicks(env, input) {
  const ask = async () => {
    await countAiCall(env);
    const { response } = await env.AI.run(MODEL, input);
    const text = typeof response === 'string' ? response : JSON.stringify(response);
    const picks = parsePicks(text);
    if (picks.length === 0) throw new Error(`No usable picks: ${text.slice(0, 150)}`);
    return picks;
  };
  const startedAt = Date.now();
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await ask();
    } catch (error) {
      const tooLate = Date.now() - startedAt > RETRY_WINDOW_MS;
      if (attempt === MAX_ATTEMPTS || tooLate || isQuotaError(error)) throw error;
      console.warn('retrying the model:', messageOf(error).slice(0, 200));
    }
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

/** The suggested films that `resolve` finds; one failed lookup does not lose the others. */
async function resolveAll(picks, resolve) {
  let tmdbError = null;
  const resolved = await Promise.all(
    picks.map((pick) =>
      resolve(pick).catch((error) => {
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

async function buildPool(env, signals, locale, availability) {
  const language = LANGUAGES[locale].tmdb;
  const catalog =
    availability &&
    (await fetchCatalog(env, availability, minVotesFor('common', signals), language));
  const request = catalog
    ? { ...signals, availableFilms: catalog.films.map(catalogEntry) }
    : signals;
  const picks = await askForPicks(env, {
    messages: [
      { role: 'system', content: curatorSystem(locale) },
      { role: 'user', content: JSON.stringify(request) },
    ],
    response_format: { type: 'json_schema', json_schema: POOL_SCHEMA },
    max_tokens: 2000,
  });
  const found = await resolveAll(picks, async (pick) => {
    if (!catalog) return resolveOnTmdb(env, pick, language);
    const movie = findInCatalog(catalog.films, pick);
    return movie && toPoolItem(pick, movie);
  });
  // A widened catalog has lesser known films on purpose.
  const popular = catalog?.widened
    ? found
    : found.filter((item) => item.voteCount >= minVotesFor(item.source, signals));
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
      const moviePool = await buildPool(
        env,
        signals,
        resolveLocale(body.locale),
        pickAvailability(body),
      );
      return json({ moviePool });
    } catch (error) {
      console.error('curate failed:', messageOf(error).slice(0, 200));
      return isQuotaError(error)
        ? json({ error: 'quota' }, 429)
        : json({ error: 'curation failed' }, 502);
    }
  },
};

// Pure helpers for the AI curation pipeline (no network) so they can be unit-tested.

const POOL_SIZE = 8;
export const MIN_POOL_SIZE = 4;
const QUOTA = { userA: 2, userB: 2, common: 4 };
// More than the quota, so the popularity filter still leaves a full pool.
const CANDIDATES = { userA: 3, userB: 3, common: 6 };
const CANDIDATE_COUNT = CANDIDATES.userA + CANDIDATES.userB + CANDIDATES.common;
const SOURCES = Object.keys(QUOTA);
const TASTES = ['popular', 'mixed', 'arthouse'];
// Minimum TMDB vote_count per taste: a cheap "has anyone actually seen this?" proxy.
export const MIN_VOTES = { popular: 1500, mixed: 300, arthouse: 50 };
const IMAGE_BASE_URL = 'https://image.tmdb.org/t/p/w500';

/** App locale → TMDB language code and the language the model writes reasons in. */
export const LANGUAGES = {
  tr: { tmdb: 'tr-TR', name: 'Turkish' },
  en: { tmdb: 'en-US', name: 'English' },
  de: { tmdb: 'de-DE', name: 'German' },
  es: { tmdb: 'es-ES', name: 'Spanish' },
  fr: { tmdb: 'fr-FR', name: 'French' },
  it: { tmdb: 'it-IT', name: 'Italian' },
};
const DEFAULT_LOCALE = 'tr';
/** Unknown and missing locales become Turkish. */
export const resolveLocale = (locale) =>
  Object.hasOwn(LANGUAGES, locale) ? locale : DEFAULT_LOCALE;

export const curatorSystem = (
  locale,
) => `You are the film curator of FilmMatch, an app where two people swipe on films to find one they will watch together tonight.

You receive two viewers' signals:
- vibes: what would feel good tonight (e.g. laughter, heartwarming, thrill, mind-bending, romance, a good cry, switching off).
- moodText: optional free text about what they want.
- taste: how well-known the films should be. "popular" = widely seen mainstream hits, "mixed" = well-known and well-liked but not the most obvious picks, "arthouse" = acclaimed festival / auteur cinema.
- favoriteFilm: optional film they loved recently. Use it as a taste anchor; never pick that film itself.
- redLines: themes they do not want (e.g. horror, violence, old films, long films).
- redLinesText: optional free text about anything else they do not want. Treat it as red lines too.
- availableFilms: optional list of the films they can watch at home. If it is given, pick only films from this list and copy their titles exactly.

Pick exactly ${CANDIDATE_COUNT} real feature films that exist on TMDB:
- ${CANDIDATES.userA} with source "userA": lean toward viewer A's taste, still acceptable for B.
- ${CANDIDATES.userB} with source "userB": lean toward viewer B's taste, still acceptable for A.
- ${CANDIDATES.common} with source "common": the overlap both are likely to enjoy.

Red lines from either viewer are hard constraints: never pick a film that violates one. Strongly prefer films that many people have actually seen and rated well; only go obscure if a viewer's taste is "arthouse". Unless the signals ask for older films, favour films from roughly the last 30 years. Avoid repeats of the same franchise.

For each film give its original title, release year, the source, and a one-sentence reason in ${LANGUAGES[locale].name} addressed to both viewers.

Respond with JSON only, no prose or markdown, matching this shape: {"movies":[{"originalTitle":string,"year":integer,"source":"userA"|"userB"|"common","reason":string}]}.`;

export const POOL_SCHEMA = {
  type: 'object',
  properties: {
    movies: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          originalTitle: { type: 'string' },
          year: { type: 'integer' },
          source: { type: 'string', enum: SOURCES },
          reason: { type: 'string' },
        },
        required: ['originalTitle', 'year', 'source', 'reason'],
        additionalProperties: false,
      },
    },
  },
  required: ['movies'],
  additionalProperties: false,
};

export function pickSignals(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  // The endpoint is open, so entries are capped too, not only their number (#27).
  const list = (v, max) =>
    Array.isArray(v)
      ? v
          .filter((x) => typeof x === 'string')
          .slice(0, max)
          .map((x) => text(x, 60))
      : [];
  return {
    vibes: list(r.vibes, 3),
    moodText: text(r.moodText, 500),
    taste: TASTES.includes(r.taste) ? r.taste : 'mixed',
    favoriteFilm: text(r.favoriteFilm, 120),
    redLines: list(r.redLines, 10),
    redLinesText: text(r.redLinesText, 500),
  };
}

/**
 * The platforms and country to pick films for, or null for any film. `platforms` is TMDB's own
 * filter format, provider ids separated by '|'.
 */
export function pickAvailability({ platforms, region }) {
  const valid = /^\d{1,5}(\|\d{1,5}){0,19}$/.test(platforms) && /^[A-Z]{2}$/.test(region);
  return valid ? { platforms, region } : null;
}

const yearOf = (movie) => Number(movie.release_date?.slice(0, 4)) || null;

export const catalogEntry = (movie) => `${movie.original_title} (${yearOf(movie) ?? '?'})`;

/** The film of the catalog that the model meant; it may copy the year into the title. */
export function findInCatalog(catalog, pick) {
  const title = pick.originalTitle.toLowerCase();
  const named = catalog.filter((movie) =>
    [movie.original_title, movie.title, catalogEntry(movie)].some(
      (name) => name?.toLowerCase() === title,
    ),
  );
  return named.find((movie) => yearOf(movie) === pick.year) ?? named[0] ?? null;
}

/** userA/userB picks use that viewer's threshold; common picks use the looser of the two. */
export function minVotesFor(source, signals) {
  const a = MIN_VOTES[signals.userA?.taste] ?? MIN_VOTES.mixed;
  const b = MIN_VOTES[signals.userB?.taste] ?? MIN_VOTES.mixed;
  if (source === 'userA') return a;
  if (source === 'userB') return b;
  return Math.min(a, b);
}

/** Parse and validate the model's JSON answer; drops malformed and duplicate entries. */
export function parsePicks(text) {
  if (!text.includes('{')) throw new Error('Model response contains no JSON');
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    // Llama often wraps JSON in prose or fences: retry on the outermost {...}.
    parsed = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
  }
  if (!Array.isArray(parsed?.movies)) throw new Error('Model response has no movies array');
  const seen = new Set();
  const picks = [];
  for (const m of parsed.movies) {
    const originalTitle = typeof m?.originalTitle === 'string' ? m.originalTitle.trim() : '';
    if (!originalTitle || !SOURCES.includes(m.source)) continue;
    const year = Number.isInteger(m.year) ? m.year : null;
    const key = `${originalTitle.toLowerCase()}|${year}`;
    if (seen.has(key)) continue;
    seen.add(key);
    picks.push({
      originalTitle,
      year,
      source: m.source,
      reason: typeof m.reason === 'string' ? m.reason.trim() : '',
    });
  }
  return picks;
}

/** Same shape as the client's TMDB items (src/services/tmdbService.js) plus source/reason. */
export function toPoolItem(pick, tmdbMovie) {
  const posterPath = tmdbMovie.poster_path || tmdbMovie.backdrop_path;
  return {
    id: `movie-${tmdbMovie.id}`,
    tmdbId: tmdbMovie.id,
    type: 'movie',
    title: tmdbMovie.title || pick.originalTitle,
    overview: tmdbMovie.overview || '',
    score: tmdbMovie.vote_average ?? null,
    genreIds: tmdbMovie.genre_ids ?? [],
    image: posterPath ? `${IMAGE_BASE_URL}${posterPath}` : null,
    source: pick.source,
    reason: pick.reason,
    voteCount: tmdbMovie.vote_count ?? 0,
  };
}

/** The films not in `seen` yet; they are added to it. */
const takeUnseen = (items, seen) =>
  items.filter(({ tmdbId }) => {
    if (seen.has(tmdbId)) return false;
    seen.add(tmdbId);
    return true;
  });

export const shuffle = (list) => {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
};

/**
 * Build the final pool: fill the 2/2/4 source quota from `items`, then any free slots from the
 * remaining items, then (only if still short) from `fallback` most-voted first. Shuffled at the end.
 */
export function finalizePool(items, fallback = []) {
  const seen = new Set();
  const pool = [];
  const rest = [];
  const taken = { userA: 0, userB: 0, common: 0 };
  for (const item of takeUnseen(items, seen)) {
    if (taken[item.source] < QUOTA[item.source]) {
      taken[item.source] += 1;
      pool.push(item);
    } else rest.push(item);
  }
  pool.push(...rest.slice(0, POOL_SIZE - pool.length));
  if (pool.length < MIN_POOL_SIZE) {
    const mostVoted = [...fallback].sort((x, y) => (y.voteCount ?? 0) - (x.voteCount ?? 0));
    pool.push(...takeUnseen(mostVoted, seen).slice(0, MIN_POOL_SIZE - pool.length));
  }
  if (pool.length < MIN_POOL_SIZE) {
    throw new Error(`Only ${pool.length} films could be matched on TMDB`);
  }
  return shuffle(pool);
}

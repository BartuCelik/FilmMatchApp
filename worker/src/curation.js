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
// TMDB's voters mostly watch English films: only one Turkish film has 1500 votes. So a hit in
// another language needs a fraction of them.
const VOTE_DIVISORS = { en: 1, fr: 5, es: 5, it: 5, de: 5, ja: 5, ko: 5 };
const OTHER_VOTE_DIVISOR = 20;
const LOWEST_MIN_VOTES = 20;
const MAX_SIMILAR_FILMS = 40;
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

/** Only sent along with details of a favourite film; without them the prompt has no such rules. */
const FAVORITE_RULES = `

favoriteDetails describes a viewer's favoriteFilm: its original language, countries, year, genres and plot, and similarFilms, a list of real films close to it. It is the strongest sign of that viewer's taste:
- Match its original language, its style of humour or tone, and its era. This outweighs the preference for the last 30 years.
- userA picks follow viewer A's favourite, userB picks follow viewer B's favourite, and common picks suit both.
- If both favourites have the same original language, at least 9 of the ${CANDIDATE_COUNT} picks, common ones included, must be in that language. If the languages differ, neither may take over: userA and userB picks each stay with that viewer's favourite, and common picks mix both.
- For a favourite that is not in English, take most picks from its similarFilms and copy their titles exactly. For an English one the list is only a hint: pick the films closest in spirit, on the list or not, unless availableFilms limits you. Skip listed films whose language, humour or era does not fit.
- "Widely seen" means in the film's own country: a local hit counts as popular.
- Red lines still come first: skip every similar film that violates one.`;

export const curatorSystem = (
  locale,
  hasFavoriteDetails = false,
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

Red lines from either viewer are hard constraints: never pick a film that violates one. Strongly prefer films that many people have actually seen and rated well; only go obscure if a viewer's taste is "arthouse". Unless the signals ask for older films, favour films from roughly the last 30 years. Avoid repeats of the same franchise.${hasFavoriteDetails ? FAVORITE_RULES : ''}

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

/** The favourite film as the app writes it: "Title (2005)", "Title (Original, 2005)" or typed text. */
export function parseFavorite(text) {
  const [, title, original, year] = text.match(/^(.+) \((?:(.+), )?(\d{4})\)$/) ?? [null, text];
  return { titles: [title, original].filter(Boolean), year: Number(year) || null };
}

/** `favorite` is what parseFavorite returns, with the TMDB `id` if the film was found. */
export function isFavorite(movie, { id, titles, year }) {
  if (movie.id === id) return true;
  const names = [movie.title, movie.original_title].map((name) => name?.toLowerCase());
  return (
    titles.some((title) => names.includes(title.toLowerCase())) && (!year || yearOf(movie) === year)
  );
}

/** The films without repeats, those in `language` first; the prompt has room for only so many. */
export function similarFilms(films, language) {
  const unique = [...new Map(films.map((movie) => [movie.id, movie])).values()];
  const isSame = (movie) => movie.original_language === language;
  return [...unique.filter(isSame), ...unique.filter((movie) => !isSame(movie))].slice(
    0,
    MAX_SIMILAR_FILMS,
  );
}

/** What the model gets to know about a favourite film; `movie` is TMDB's details response. */
export function favoriteDetails(movie, films) {
  const english = movie.translations?.translations?.find(({ iso_639_1: code }) => code === 'en');
  return {
    title: catalogEntry(movie),
    language: new Intl.DisplayNames(['en'], { type: 'language' }).of(movie.original_language),
    countries: movie.origin_country ?? [],
    genres: movie.genres.map(({ name }) => name),
    plot: (movie.overview || english?.data?.overview || '').slice(0, 400),
    similarFilms: films.map(catalogEntry),
  };
}

const votesNeeded = (taste, language) => {
  const votes = MIN_VOTES[taste] ?? MIN_VOTES.mixed;
  const divisor = VOTE_DIVISORS[language] ?? OTHER_VOTE_DIVISOR;
  return divisor === 1 ? votes : Math.max(votes / divisor, LOWEST_MIN_VOTES);
};

/**
 * userA/userB picks use that viewer's threshold; common picks use the looser of the two.
 * `language` is the film's original one.
 */
export function minVotesFor(source, signals, language = 'en') {
  const a = votesNeeded(signals.userA?.taste, language);
  const b = votesNeeded(signals.userB?.taste, language);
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
  // Every pick costs up to two TMDB requests, and Cloudflare allows 50 in total.
  return picks.slice(0, CANDIDATE_COUNT);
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
    language: tmdbMovie.original_language,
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

// Pure helpers for the AI curation pipeline (no network) so they can be unit-tested.

const POOL_SIZE = 8;
const MIN_POOL_SIZE = 4;
const SOURCES = ['userA', 'userB', 'common'];
const IMAGE_BASE_URL = 'https://image.tmdb.org/t/p/w500';

/** App locale → TMDB language code and the language the model writes reasons in. */
export const LANGUAGES = {
  tr: { tmdb: 'tr-TR', name: 'Turkish' },
  en: { tmdb: 'en-US', name: 'English' },
  de: { tmdb: 'de-DE', name: 'German' },
  es: { tmdb: 'es-ES', name: 'Spanish' },
  fr: { tmdb: 'fr-FR', name: 'French' },
  it: { tmdb: 'it-IT', name: 'Italian' },
  ru: { tmdb: 'ru-RU', name: 'Russian' },
};
export const DEFAULT_LOCALE = 'tr';
export const resolveLocale = (locale) => (Object.hasOwn(LANGUAGES, locale) ? locale : DEFAULT_LOCALE);

export const curatorSystem = (locale = DEFAULT_LOCALE) => `You are the film curator of FilmMatch, an app where two people swipe on films to find one they will watch together tonight.

You receive two viewers' signals: a mood preset, free text about what they want, an energy level from 0 (very calm) to 100 (very energetic), and red lines (themes they do not want, e.g. horror, violence, old films, long films).

Pick exactly ${POOL_SIZE} real feature films that exist on TMDB:
- 2 with source "userA": lean toward viewer A's taste, still acceptable for B.
- 2 with source "userB": lean toward viewer B's taste, still acceptable for A.
- 4 with source "common": the overlap both are likely to enjoy.

Red lines from either viewer are hard constraints: never pick a film that violates one. Match the energy level. Prefer variety in genre and era unless the signals say otherwise, and avoid obvious repeats of the same franchise.

For each film give its original title, release year, the source, and a one-sentence reason in ${LANGUAGES[resolveLocale(locale)].name} addressed to both viewers.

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
  const energy = Number(r.energy);
  return {
    moodPreset: typeof r.moodPreset === 'string' ? r.moodPreset : null,
    moodText: typeof r.moodText === 'string' ? r.moodText.trim().slice(0, 500) : '',
    energy: Number.isFinite(energy) ? Math.min(100, Math.max(0, Math.round(energy))) : 50,
    redLines: Array.isArray(r.redLines) ? r.redLines.filter((x) => typeof x === 'string').slice(0, 10) : [],
    redLinesText: typeof r.redLinesText === 'string' ? r.redLinesText.trim().slice(0, 500) : '',
  };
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
    picks.push({ originalTitle, year, source: m.source, reason: typeof m.reason === 'string' ? m.reason.trim() : '' });
  }
  return picks;
}

/** Same shape as the client's TMDB items (src/services/api.js) plus source/reason. */
export function toPoolItem(pick, tmdbMovie) {
  const posterPath = tmdbMovie.poster_path || tmdbMovie.backdrop_path;
  return {
    id: `movie-${tmdbMovie.id}`,
    tmdbId: tmdbMovie.id,
    type: 'movie',
    title: tmdbMovie.title || pick.originalTitle,
    overview: tmdbMovie.overview || '',
    score: tmdbMovie.vote_average ?? null,
    image: posterPath ? `${IMAGE_BASE_URL}${posterPath}` : null,
    source: pick.source,
    reason: pick.reason,
  };
}

/** Dedupe by TMDB id, cap at POOL_SIZE, shuffle so sources are not grouped. */
export function finalizePool(items) {
  const unique = [...new Map(items.map((item) => [item.tmdbId, item])).values()].slice(0, POOL_SIZE);
  if (unique.length < MIN_POOL_SIZE) {
    throw new Error(`Only ${unique.length} films could be matched on TMDB`);
  }
  for (let i = unique.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [unique[i], unique[j]] = [unique[j], unique[i]];
  }
  return unique;
}

export type FilmType = 'movie' | 'tv';

/** One of the two people of a room; A is the host. */
export type PersonSource = 'userA' | 'userB';

/** Whose taste a film of "Pick for Us" follows. */
export type FilmSource = PersonSource | 'common';

/** A film or series to swipe. */
export interface Film {
  /** Type and TMDB id, such as "movie-603": films and series share the numbers. */
  id: string;
  tmdbId: number;
  type: FilmType;
  title: string;
  overview: string;
  score: number | null;
  /** Missing in pools made before the Worker sent genres. */
  genreIds?: number[];
  image: string | null;
  /** Only in "Pick for Us", like `reason`. */
  source?: FilmSource;
  reason?: string;
}

/** A film of "Pick for Us", with what the Worker adds. */
export interface PoolFilm extends Film {
  source: FilmSource;
  reason: string;
}

/** What a ticket shows beyond the list. */
export interface FilmDetails {
  year: string | null;
  genre: string | null;
  minutes: number | null;
  cast: string[];
  providers: string[];
}

/** A result of the search for a favourite film. */
export interface FilmSuggestion {
  id: number;
  title: string;
  originalTitle: string;
  year: string | null;
  image: string | null;
}

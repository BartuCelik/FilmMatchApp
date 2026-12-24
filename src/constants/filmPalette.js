import { FilmPalettes } from './Colors';

// TMDB genre ids of films and series. Genres not listed look like a drama.
const GENRES = {
  mystery: [9648, 80, 53, 27],
  comedy: [35, 16, 10751, 10762, 10402],
  scifi: [878, 14, 12, 28, 10759, 10765],
  romance: [10749, 10766],
  drama: [18],
};
const ALL = Object.values(FilmPalettes);

/** The colours of a film come from its first genre with a palette of its own. */
export function paletteOf({ genreIds, tmdbId }) {
  // Pools made before the Worker sent genres: vary by film, the same on both phones.
  if (!genreIds) return ALL[tmdbId % ALL.length] ?? FilmPalettes.drama;
  for (const id of genreIds) {
    const name = Object.keys(GENRES).find((key) => GENRES[key].includes(id));
    if (name) return FilmPalettes[name];
  }
  return FilmPalettes.drama;
}

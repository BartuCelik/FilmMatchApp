/**
 * TMDB provider ids of the services worth filtering by. `region` marks those of one country; the
 * others are in most countries.
 */
export const PLATFORMS = [
  { id: 8, name: 'Netflix' },
  { id: 119, name: 'Prime Video' },
  { id: 337, name: 'Disney+' },
  { id: 1899, name: 'HBO Max' },
  { id: 1904, name: 'TV+', region: 'TR' },
  { id: 1826, name: 'TOD', region: 'TR' },
  { id: 11, name: 'MUBI' },
  { id: 283, name: 'Crunchyroll' },
];

/** Prime Video has another id in some countries, such as the US and Germany. */
export const ALL_TMDB_IDS = { 119: '119|9' };

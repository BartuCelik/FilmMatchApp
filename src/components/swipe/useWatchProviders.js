import { useEffect, useRef, useState } from 'react';
import { fetchWatchProviders } from '../../services/tmdbService';

/** Where to watch the current film. The next film is fetched ahead, so its logos are ready. */
export function useWatchProviders(currentMovie, nextMovie, locale) {
  const [providersById, setProvidersById] = useState({});
  const requestedIdsRef = useRef(new Set());

  useEffect(() => {
    [currentMovie, nextMovie].forEach(async (movie) => {
      if (!movie?.tmdbId || requestedIdsRef.current.has(movie.id)) return;
      requestedIdsRef.current.add(movie.id);
      const providers = await fetchWatchProviders(movie.type || 'movie', movie.tmdbId, locale);
      setProvidersById((prev) => ({ ...prev, [movie.id]: providers }));
    });
  }, [currentMovie, nextMovie, locale]);

  return providersById[currentMovie?.id] ?? [];
}

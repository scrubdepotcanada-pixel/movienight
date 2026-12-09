import { conflictsWithAnimation, getRecommendedMovies, getSimilarMovies, lookupMovie, type Movie, type WatchProviders } from "./tmdb";
import { matchesProvider } from "./provider-label";
import type { RatedMovie } from "./openai";

export type RecommendationSource = "ai" | "related" | "catalog";
export type RankedMovie = Movie & { recommendationSource: RecommendationSource; providers: WatchProviders };

export interface MovieSeed extends RatedMovie {
  tmdbId?: number;
}

export function isReleased(date: string | undefined, today = new Date().toISOString().slice(0, 10)) {
  return typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today;
}

function recognizability(movie: Movie): number {
  return Math.log1p(movie.vote_count ?? 0) + 0.25 * Math.log1p(movie.popularity ?? 0);
}

export async function getSeedMatches(picks: readonly MovieSeed[], locale?: string): Promise<(Movie & { recommendationSource: "related" })[]> {
  const seeds = [...picks].sort((a, b) => b.rating - a.rating);
  const lists = await Promise.all(seeds.map(async (seed) => {
    try {
      const id = seed.tmdbId ?? (await lookupMovie(seed.title, undefined, locale))?.id;
      if (!id) return [];
      const [recommended, similar] = await Promise.all([
        getRecommendedMovies(id, locale),
        getSimilarMovies(id, locale),
      ]);
      const title = seed.title;
      return [
        ...recommended.slice(0, 12).map((movie) => ({ ...movie, reason: `Recommended for fans of ${title}` })),
        ...similar.sort((a, b) => recognizability(b) - recognizability(a)).slice(0, 8)
          .map((movie) => ({ ...movie, reason: `Listed as similar to ${title}` })),
      ];
    } catch {
      return [];
    }
  }));

  const related: (Movie & { recommendationSource: "related" })[] = [];
  const count = Math.max(0, ...lists.map((list) => list.length));
  for (let index = 0; index < count; index++) {
    for (const list of lists) {
      const movie = list[index];
      if (movie) related.push({ ...movie, recommendationSource: "related" });
    }
  }
  return related;
}

export function hasWatchOptions(providers: WatchProviders) {
  return Boolean(providers.flatrate?.length || providers.rent?.length || providers.buy?.length);
}

export function movieMatchesSelection(movie: Movie, minYear: number | null, genreId: number | null, today: string) {
  return Boolean(movie.poster_path && isReleased(movie.release_date, today)
    && (!minYear || Number(movie.release_date.slice(0, 4)) >= minYear)
    && (!genreId || (movie.genre_ids || []).includes(genreId))
    && !conflictsWithAnimation(movie.genre_ids, genreId));
}

export function rankMovieRecommendations(movies: RankedMovie[], preferredProviderIds: readonly number[] = []) {
  function score(movie: RankedMovie) {
    const personal = movie.recommendationSource !== "catalog";
    const available = movie.providers.flatrate?.length ? 6 : movie.providers.rent?.length || movie.providers.buy?.length ? 3 : 0;
    const preferred = movie.providers.flatrate?.some((provider) => preferredProviderIds.some((id) => matchesProvider(provider, id))) ? 15 : 0;
    const adultRating = movie.certification === "R" || movie.certification === "NC-17" ? 2 : movie.certification === "NR" ? 4 : 0;
    return (personal ? 100 : 0) + (movie.recommendationSource === "ai" ? 3 : 0) +
      preferred + available + recognizability(movie) - adultRating;
  }
  return [...movies].sort((a, b) => score(b) - score(a));
}

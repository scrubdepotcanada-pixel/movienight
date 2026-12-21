import { discoverMovies, enrichWithCertifications, getWatchProviders, type DiscoverFilters, type Movie } from "./tmdb";

import { matchesProvider, providerLabel } from "./provider-label";

export function uniqueProviderNames(providers: { provider_name: string }[] = []): string[] {
  const names = providers.map(({ provider_name }) => providerLabel(provider_name));
  return [...new Map(names.map((name) => [name.toLowerCase(), name])).values()];
}

export async function loadBrowseMovies(filters: DiscoverFilters, limit: number, familyOnly = false, locale = "en", includeUnrated = false) {
  const region = filters.watchRegion || "US";
  const discovered = await discoverMovies({
    watchRegion: region,
    monetizationTypes: "flatrate",
    minVoteCount: 100,
    sortBy: "popularity.desc",
    ...filters,
  }, locale);

  const today = new Date().toISOString().slice(0, 10);
  const released = discovered.filter((movie) =>
    (!filters.language || movie.original_language === filters.language) &&
    movie.poster_path && movie.release_date && movie.release_date <= today && movie.vote_average > 0
  );

  const rated = (await enrichWithCertifications(released, locale))
    .filter((movie) => familyOnly ? ["G", "PG"].includes(movie.certification) : includeUnrated || ["G", "PG", "PG-13", "R", "NC-17"].includes(movie.certification))
    .sort(compareRecognizability);

  const movies = await Promise.all(rated.map(async (movie) => ({
    ...movie,
    providers: uniqueProviderNames((await getWatchProviders(movie.id, region)).flatrate?.filter(
      (provider) => !filters.providerId || matchesProvider(provider, filters.providerId),
    )),
  })));

  return movies.filter((movie) => movie.providers.length > 0).slice(0, limit);
}

function compareRecognizability(a: Movie, b: Movie) {
  const score = (movie: Movie) => Math.log1p(movie.vote_count ?? 0) * 2 + Math.log1p(movie.popularity ?? 0);
  return score(b) - score(a);
}

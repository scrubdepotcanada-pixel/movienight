import { unstable_cache } from "next/cache";
import { discoverMovies, enrichWithCertifications, getWatchProviders, type DiscoverFilters, type Movie } from "./tmdb";

import { providersForRegion } from "./providers";
import { matchesProvider, providerLabel } from "./provider-label";

export function uniqueProviderNames(providers: { provider_name: string }[] = []): string[] {
  const names = providers.map(({ provider_name }) => providerLabel(provider_name));
  return [...new Map(names.map((name) => [name.toLowerCase(), name])).values()];
}

async function buildBrowseMovies(filters: DiscoverFilters, limit: number, familyOnly = false, locale = "en", includeUnrated = false) {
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

// Only public catalog data. Next includes every argument in the key, including
// watchRegion, locale, certification constraints and service. Never cache an
// empty response (TMDB can return one while rate limiting).
class EmptyCatalog extends Error {}

const cachedBrowseMovies = unstable_cache(
  async (...args: Parameters<typeof buildBrowseMovies>) => {
    const movies = await buildBrowseMovies(...args);
    if (!movies.length) throw new EmptyCatalog();
    return movies;
  },
  ["public-browse-v1"],
  { revalidate: 600 },
);

export async function loadBrowseMovies(...args: Parameters<typeof buildBrowseMovies>) {
  try {
    return await cachedBrowseMovies(...args);
  } catch (error) {
    if (error instanceof EmptyCatalog) return [];
    throw error;
  }
}

function compareRecognizability(a: Movie, b: Movie) {
  const score = (movie: Movie) => Math.log1p(movie.vote_count ?? 0) * 2 + Math.log1p(movie.popularity ?? 0);
  return score(b) - score(a);
}

// The US service determines which titles to look up. Only Canadian
// subscription listings can put a title on the Canadian results page.
export async function canadianWatchOptions(usProviderId: number) {
  const candidates = await loadBrowseMovies({ providerId: usProviderId, watchRegion: "US" }, 16);
  const local = providersForRegion("CA");
  const matches = await Promise.all(candidates.map(async movie => {
    const offers = (await getWatchProviders(movie.id, "CA")).flatrate ?? [];
    const providers = local.filter(service => offers.some(offer => matchesProvider(offer, service.id)))
      .map(service => service.name);
    return { ...movie, providers };
  }));
  return matches.filter(movie => movie.providers.length > 0);
}

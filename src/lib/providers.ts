import type { WatchRegion } from "./watch-region";

export interface StreamingProvider {
  name: string;
  slug: string;
  id: number;
  emoji: string;
  description: string;
}

// US streaming services, ordered Netflix, Disney+, Hulu, Max, Prime, Peacock,
// Paramount+, Apple TV+. TMDB provider IDs for the US watch-providers region.
export const US_PROVIDERS: StreamingProvider[] = [
  {
    name: "Netflix",
    slug: "netflix",
    id: 8,
    emoji: "🔴",
    description:
      "One of the biggest streaming catalogs in the US, from original series and films to licensed hits across every genre.",
  },
  {
    name: "Disney+",
    slug: "disney-plus",
    id: 337,
    emoji: "🔵",
    description:
      "Disney, Pixar, Marvel, Star Wars, and National Geographic — the go-to service for family movie night.",
  },
  {
    name: "Hulu",
    slug: "hulu",
    id: 15,
    emoji: "🟢",
    description:
      "A deep library of current-season TV and movies, with a strong lineup of comedies, dramas, and FX originals.",
  },
  {
    name: "Max",
    slug: "max",
    id: 1899,
    emoji: "🟣",
    description:
      "Home of HBO originals, Warner Bros. films, and DC movies, alongside a large catalog of prestige drama and comedy.",
  },
  {
    name: "Prime Video",
    slug: "prime-video",
    id: 9,
    emoji: "🟡",
    description:
      "Amazon's streaming service, included with Prime membership, with a mix of originals and licensed movies and shows.",
  },
  {
    name: "Peacock",
    slug: "peacock",
    id: 386,
    emoji: "🦚",
    description:
      "NBCUniversal's streaming home for Universal Pictures films, NBC shows, and live sports.",
  },
  {
    name: "Paramount+",
    slug: "paramount-plus",
    id: 531,
    emoji: "⭐",
    description:
      "Paramount Pictures films, CBS shows, and the Star Trek and Yellowstone universes.",
  },
  {
    name: "Apple TV+",
    slug: "apple-tv-plus",
    id: 350,
    emoji: "⚫",
    description:
      "Apple's original movies and series, including award-winning dramas and films.",
  },
];

const CRAVE: StreamingProvider = {
  name: "Crave",
  slug: "crave",
  id: 230,
  emoji: "🟤",
  description: "Canadian streaming service with HBO series, films, and originals.",
};

export function providersForRegion(region: WatchRegion): StreamingProvider[] {
  if (region === "US") return US_PROVIDERS;
  const common = US_PROVIDERS.filter(({ slug }) =>
    ["netflix", "disney-plus", "prime-video", "paramount-plus", "apple-tv-plus"].includes(slug)
  );
  return region === "CA" ? [...common, CRAVE] : common;
}

// These US catalogs are useful for looking up the same movies in Canada.
// Keep them separate from the services Canadians can select in the picker.
export const canadianLookupGuides = US_PROVIDERS.filter(({ slug }) =>
  ["hulu", "max", "peacock"].includes(slug)
);

export function getProviderBySlug(slug: string): StreamingProvider | undefined {
  return slug === CRAVE.slug ? CRAVE : US_PROVIDERS.find((provider) => provider.slug === slug);
}

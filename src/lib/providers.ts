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

export function getProviderBySlug(slug: string): StreamingProvider | undefined {
  return US_PROVIDERS.find((p) => p.slug === slug);
}

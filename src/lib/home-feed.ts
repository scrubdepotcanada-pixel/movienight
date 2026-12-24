import { getMovieCertification, getTVShowCertification } from "@/lib/tmdb";
import { isMovieAllowed, type MaxRating } from "@/lib/ageRating";

/** Home screen tabs: For you, Movies, TV shows, In theaters. */
export const HOME_TABS = ["for-you", "movies", "shows", "theaters"] as const;
export type HomeTab = typeof HOME_TABS[number];

export interface HomeTitle {
  id: number;
  kind: "movie" | "show";
  title: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_date: string;
  genre_ids: number[];
  vote_average: number;
  overview: string;
  certification: string;
}

export interface HomeFeed {
  tab: HomeTab;
  pick: HomeTitle | null;
  trending: HomeTitle[];
}

const TMDB = "https://api.themoviedb.org/3";
const LANGUAGES: Record<string, string> = { en: "en-US", fa: "fa-IR", es: "es-MX", fr: "fr-FR" };

async function tmdb(path: string, locale?: string): Promise<Record<string, unknown>[]> {
  const sep = path.includes("?") ? "&" : "?";
  const res = await fetch(`${TMDB}${path}${sep}language=${LANGUAGES[locale ?? ""] ?? "en-US"}&include_adult=false`, {
    headers: { Authorization: `Bearer ${process.env.TMDB_ACCESS_TOKEN}` },
    next: { revalidate: 3600 },
  });
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data.results) ? data.results : [];
}

function toTitle(raw: Record<string, unknown>, fallbackKind: "movie" | "show"): HomeTitle | null {
  const media = raw.media_type;
  if (media && media !== "movie" && media !== "tv") return null;
  const kind = media === "tv" ? "show" : media === "movie" ? "movie" : fallbackKind;
  const title = String((kind === "show" ? raw.name : raw.title) ?? raw.title ?? raw.name ?? "");
  if (!title || !raw.poster_path) return null;
  return {
    id: Number(raw.id),
    kind,
    title,
    poster_path: String(raw.poster_path),
    backdrop_path: raw.backdrop_path ? String(raw.backdrop_path) : null,
    release_date: String((kind === "show" ? raw.first_air_date : raw.release_date) ?? ""),
    genre_ids: Array.isArray(raw.genre_ids) ? raw.genre_ids.map(Number) : [],
    vote_average: Number(raw.vote_average ?? 0),
    overview: String(raw.overview ?? ""),
    certification: "",
  };
}

async function source(tab: HomeTab, region: string, seed: { id: number; kind: "movie" | "show" } | null, locale?: string) {
  switch (tab) {
    case "movies": return (await tmdb("/trending/movie/week", locale)).map((r) => toTitle(r, "movie"));
    case "shows": return (await tmdb("/trending/tv/week", locale)).map((r) => toTitle(r, "show"));
    case "theaters": return (await tmdb(`/movie/now_playing?region=${encodeURIComponent(region)}`, locale)).map((r) => toTitle(r, "movie"));
    case "for-you": {
      if (seed) {
        const path = seed.kind === "show" ? `/tv/${seed.id}/recommendations` : `/movie/${seed.id}/recommendations`;
        const recommended = (await tmdb(path, locale)).map((r) => toTitle(r, seed.kind));
        if (recommended.filter(Boolean).length >= 6) return recommended;
      }
      return (await tmdb("/trending/all/week", locale)).map((r) => toTitle(r, "movie"));
    }
  }
}

/** Tonight's pick (a title with a backdrop) plus a trending row, all within the age cap. */
export async function homeFeed(tab: HomeTab, options: {
  region: string; maxRating: MaxRating | null; seed: { id: number; kind: "movie" | "show" } | null; locale?: string;
}): Promise<HomeFeed> {
  const candidates = (await source(tab, options.region, options.seed, options.locale))
    .filter((title): title is HomeTitle => title !== null)
    .filter((title) => !(options.seed && title.id === options.seed.id && title.kind === options.seed.kind))
    .slice(0, 16);
  const rated = await Promise.all(candidates.map(async (title) => ({
    ...title,
    certification: await (title.kind === "show" ? getTVShowCertification(title.id) : getMovieCertification(title.id)).catch(() => ""),
  })));
  const allowed = rated.filter((title) => isMovieAllowed(title.certification, options.maxRating));
  const pick = allowed.find((title) => title.backdrop_path) ?? null;
  return { tab, pick, trending: allowed.filter((title) => title !== pick).slice(0, 12) };
}

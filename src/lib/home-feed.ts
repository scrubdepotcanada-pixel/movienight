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
  /** In theaters only: true when the country had too few listings and the list is new releases worldwide. */
  worldwide?: boolean;
  /** In theaters only: whether nearby theaters and showtimes can be looked up for this country. */
  showtimes?: boolean;
}

/**
 * Countries where Google reliably lists nearby theaters and showtimes. Elsewhere In theaters shows
 * only what's playing, without a showtimes button. Adjust as coverage is confirmed.
 */
const SHOWTIMES_COUNTRIES = new Set((
  "US CA MX BR AR CL CO PE UY EC CR PA DO PR GT " +
  "GB IE FR DE ES IT PT NL BE LU CH AT SE NO DK FI IS PL CZ SK HU RO BG GR HR SI RS EE LV LT CY MT TR UA " +
  "AU NZ JP KR TW HK SG MY PH ID TH VN IN " +
  "AE SA QA KW BH OM IL ZA EG MA NG KE"
).split(" "));

export function hasShowtimes(region: string) {
  return SHOWTIMES_COUNTRIES.has(region.toUpperCase());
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

async function pages(path: string, kind: "movie" | "show", locale?: string, count = 2) {
  const sep = path.includes("?") ? "&" : "?";
  const results = await Promise.all(Array.from({ length: count }, (_, i) => i + 1).map((page) => tmdb(`${path}${sep}page=${page}`, locale)));
  return results.flat().map((r) => toTitle(r, kind));
}

/** Popular titles already rated within the cap, to fill rows when trending is mostly PG-13/R. */
function familyTopUp(tab: HomeTab, maxRating: MaxRating | null, region: string, locale?: string) {
  if (!maxRating || ["R", "NC-17", "ALL"].includes(maxRating)) return Promise.resolve([] as (HomeTitle | null)[]);
  if (tab === "shows") return pages("/discover/tv?with_genres=10751|16&sort_by=popularity.desc&vote_count.gte=50", "show", locale);
  const theaters = tab === "theaters"
    ? `&with_release_type=3|2&release_date.gte=${new Date(Date.now() - 45 * 864e5).toISOString().slice(0, 10)}&region=${encodeURIComponent(region)}`
    : "";
  return pages(`/discover/movie?certification_country=US&certification.lte=${encodeURIComponent(maxRating)}&sort_by=popularity.desc&vote_count.gte=${theaters ? 0 : 100}${theaters}`, "movie", locale);
}

async function source(tab: HomeTab, region: string, seed: { id: number; kind: "movie" | "show" } | null, locale?: string) {
  switch (tab) {
    case "movies": return pages("/trending/movie/week", "movie", locale);
    case "shows": return pages("/trending/tv/week", "show", locale);
    // Every movie now playing in the viewer's country (up to three pages).
    case "theaters": return pages(`/movie/now_playing?region=${encodeURIComponent(region)}`, "movie", locale, 3);
    case "for-you": {
      if (seed) {
        const path = seed.kind === "show" ? `/tv/${seed.id}/recommendations` : `/movie/${seed.id}/recommendations`;
        const recommended = (await tmdb(path, locale)).map((r) => toTitle(r, seed.kind));
        if (recommended.filter(Boolean).length >= 6) return recommended;
      }
      return pages("/trending/all/week", "movie", locale);
    }
  }
}

/** Tonight's pick (a title with a backdrop) plus a trending row, all within the age cap. */
export async function homeFeed(tab: HomeTab, options: {
  region: string; maxRating: MaxRating | null; seed: { id: number; kind: "movie" | "show" } | null; locale?: string;
}): Promise<HomeFeed> {
  const seen = new Set<string>();
  const usable = (titles: (HomeTitle | null)[]) => titles
    .filter((title): title is HomeTitle => title !== null)
    .filter((title) => !(options.seed && title.id === options.seed.id && title.kind === options.seed.kind))
    .filter((title) => { const key = `${title.kind}-${title.id}`; if (seen.has(key)) return false; seen.add(key); return true; });
  const rate = (titles: HomeTitle[]) => Promise.all(titles.map(async (title) => ({
    ...title,
    certification: await (title.kind === "show" ? getTVShowCertification(title.id) : getMovieCertification(title.id)).catch(() => ""),
  })));

  const limit = tab === "theaters" ? 40 : 12;
  let candidates = usable(await source(tab, options.region, options.seed, options.locale));
  // Some countries (for example Iran) have few or no theater listings on TMDB: use new releases worldwide.
  let worldwide = false;
  if (tab === "theaters" && candidates.length < 8) {
    worldwide = true;
    candidates = candidates.concat(usable(await pages("/movie/now_playing", "movie", options.locale, 3)));
  }
  // In theaters lists every current movie (like a cinema listing) with its rating shown;
  // the other tabs stay within the viewer's age cap.
  const cap = tab === "theaters" ? null : options.maxRating;
  let allowed = (await rate(candidates.slice(0, tab === "theaters" ? 60 : 30)))
    .filter((title) => isMovieAllowed(title.certification, cap));
  if (tab !== "theaters" && allowed.length < 10) {
    const extra = usable(await familyTopUp(tab, options.maxRating, options.region, options.locale)).slice(0, 24);
    allowed = allowed.concat((await rate(extra)).filter((title) => isMovieAllowed(title.certification, options.maxRating)));
  }
  const pick = allowed.find((title) => title.backdrop_path) ?? null;
  return { tab, pick, trending: allowed.filter((title) => title !== pick).slice(0, limit), ...(tab === "theaters" ? { worldwide, showtimes: hasShowtimes(options.region) } : {}) };
}

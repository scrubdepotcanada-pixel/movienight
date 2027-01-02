/**
 * The weekly Next Movie email (opt-in, sent Fridays). Built per subscriber from their country, their
 * family's streaming services and the strictest rating among their profiles.
 *
 * Data sources (never invented):
 * - New in theaters / coming soon / new on services: TMDB (release dates by country; streaming
 *   availability from JustWatch via TMDB, which must be credited).
 * - Leaving: Watchmode's /title-leaving-dates (source-reported leaving dates). Only shown when
 *   WATCHMODE_API_KEY is set; without it the section is left out, never guessed. The free Watchmode
 *   plan returns only the next 10 departures per request; paid plans return the full 90-day calendar.
 */
import { defaultMaxRatingForAge, type MaxRating } from "./ageRating";

const TMDB = "https://api.themoviedb.org/3";
const WATCHMODE = "https://api.watchmode.com/v1";
const POSTER = "https://image.tmdb.org/t/p/w154";

/** Rating ceiling for an email: G, PG, PG-13 or R (adult households). */
export type EmailCap = "G" | "PG" | "PG-13" | "R";
const CAP_ORDER: EmailCap[] = ["G", "PG", "PG-13", "R"];

export type Item = {
  id: number; kind: "movie" | "show"; title: string; date: string | null; poster: string | null;
  rating: string | null; services: string[];
};
export type WeeklyContent = {
  edition: string; region: string; cap: EmailCap; services: { id: number; name: string }[];
  theaters: Item[]; comingSoon: Item[]; newOnServices: Item[]; leaving: Item[] | null;
};

/** Default services when a family hasn't chosen any: Netflix, Prime Video, Disney+. */
export const DEFAULT_SERVICES = [8, 9, 337];
/** Leaving always covers Netflix and Prime Video, plus the family's other services. */
const ALWAYS_LEAVING = [8, 9];
/** TMDB lists Prime Video under two ids depending on the country. */
const ALIASES: Record<number, number[]> = { 9: [9, 119] };

/** The strictest rating among a family's profiles; PG when there are no profiles yet. */
export function familyCap(members: { age: number | null; maxRating: string | null }[]): EmailCap {
  if (!members.length) return "PG";
  let cap: EmailCap = "R";
  for (const m of members) {
    const rating = (m.maxRating as MaxRating | null) ?? defaultMaxRatingForAge(m.age);
    const c: EmailCap = rating === "ALL" || rating === "NC-17" ? "R" : (rating as EmailCap);
    if (CAP_ORDER.indexOf(c) >= 0 && CAP_ORDER.indexOf(c) < CAP_ORDER.indexOf(cap)) cap = c;
  }
  return cap;
}

/** The Friday an edition belongs to (yyyy-mm-dd, UTC). */
export function editionDate(now = new Date()) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 2) % 7)); // back to the latest Friday
  return d.toISOString().slice(0, 10);
}

const day = (base: string, offset: number) => {
  const d = new Date(base + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + offset); return d.toISOString().slice(0, 10);
};

async function tmdb<T>(path: string, params: Record<string, string | number | undefined> = {}): Promise<T | null> {
  const url = new URL(TMDB + path);
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
  const res = await fetch(url, { headers: { Authorization: `Bearer ${process.env.TMDB_ACCESS_TOKEN}` }, signal: AbortSignal.timeout(10_000) }).catch(() => null);
  return res?.ok ? ((await res.json()) as T) : null;
}

type TmdbMovie = { id: number; title: string; release_date?: string; poster_path?: string | null; vote_average?: number; vote_count?: number };
type TmdbShow = { id: number; name: string; first_air_date?: string; poster_path?: string | null };
type Providers = { results?: Record<string, { flatrate?: { provider_id: number; provider_name: string }[] }> };

const movieItem = (m: TmdbMovie, date: string | null, rating: string | null, services: string[] = []): Item => ({
  id: m.id, kind: "movie", title: m.title, date, poster: m.poster_path ? POSTER + m.poster_path : null, rating, services,
});

type ReleaseDates = { results?: { iso_3166_1: string; release_dates: { type: number; release_date: string; certification: string }[] }[] };

/** A movie's first theatrical and digital release dates in a country, and its US rating (TMDB). */
async function releaseFacts(id: number, region: string) {
  const data = await tmdb<ReleaseDates>(`/movie/${id}/release_dates`);
  const of = (code: string) => data?.results?.find((r) => r.iso_3166_1 === code)?.release_dates ?? [];
  const first = (types: number[]) => of(region).filter((d) => types.includes(d.type)).map((d) => d.release_date.slice(0, 10)).sort()[0] ?? null;
  const us = of("US");
  const rating = (us.find((d) => d.type === 3 && d.certification) ?? us.find((d) => d.certification))?.certification ?? null;
  return { theatrical: first([2, 3]), digital: first([4]), rating };
}

/** Family-safe for movies: a known US rating within the cap; unrated titles only for adult households. */
const movieAllowed = (rating: string | null, cap: EmailCap) =>
  rating ? CAP_ORDER.indexOf(rating as EmailCap) >= 0 && CAP_ORDER.indexOf(rating as EmailCap) <= CAP_ORDER.indexOf(cap) : cap === "R";

/**
 * Movies whose FIRST theatrical release in this country falls between two dates (so re-releases
 * don't count), within the rating cap, most popular first.
 */
async function theatrical(region: string, cap: EmailCap, from: string, to: string, count: number) {
  const data = await tmdb<{ results: TmdbMovie[] }>("/discover/movie", {
    region, with_release_type: "2|3", "release_date.gte": from, "release_date.lte": to, include_adult: "false", sort_by: "popularity.desc",
  });
  const checked = await Promise.all((data?.results ?? []).slice(0, 15).map(async (m) => ({ m, facts: await releaseFacts(m.id, region) })));
  return checked
    .filter(({ facts }) => facts.theatrical && facts.theatrical >= from && facts.theatrical <= to && movieAllowed(facts.rating, cap))
    .slice(0, count).map(({ m, facts }) => movieItem(m, facts.theatrical, facts.rating));
}

const expand = (ids: number[]) => [...new Set(ids.flatMap((id) => ALIASES[id] ?? [id]))];

/** Which of the family's services carry a title in this country (subscription only). */
async function onServices(kind: "movie" | "tv", id: number, region: string, services: number[]) {
  const data = await tmdb<Providers>(`/${kind}/${id}/watch/providers`);
  const wanted = new Set(expand(services));
  return [...new Set((data?.results?.[region]?.flatrate ?? []).filter((p) => wanted.has(p.provider_id)).map((p) => p.provider_name))];
}

const TV_ALLOWED: Record<EmailCap, string[]> = {
  G: ["TV-Y", "TV-Y7", "TV-G"], PG: ["TV-Y", "TV-Y7", "TV-G", "TV-PG"],
  "PG-13": ["TV-Y", "TV-Y7", "TV-G", "TV-PG", "TV-14"], R: ["TV-Y", "TV-Y7", "TV-G", "TV-PG", "TV-14", "TV-MA"],
};

/** New to stream on the family's services in the last 14 days: digital movie releases and new series. */
async function newOnServices(region: string, cap: EmailCap, services: number[], edition: string) {
  const providers = expand(services).join("|");
  const common = { watch_region: region, with_watch_providers: providers, with_watch_monetization_types: "flatrate", sort_by: "popularity.desc" };
  const [movies, shows] = await Promise.all([
    tmdb<{ results: TmdbMovie[] }>("/discover/movie", { ...common, region, with_release_type: "4",
      "release_date.gte": day(edition, -14), "release_date.lte": edition, include_adult: "false" }),
    tmdb<{ results: TmdbShow[] }>("/discover/tv", { ...common, "first_air_date.gte": day(edition, -14), "first_air_date.lte": edition, include_adult: "false" }),
  ]);
  // Movies: a digital release in this country in the last 14 days, within the rating cap.
  const candidates = await Promise.all((movies?.results ?? []).slice(0, 10).map(async (m) => ({ m, facts: await releaseFacts(m.id, region) })));
  const recent = candidates.filter(({ facts }) => facts.digital && facts.digital >= day(edition, -14) && facts.digital <= edition
    && movieAllowed(facts.rating, cap)).slice(0, 4);
  const movieItems = await Promise.all(recent.map(async ({ m, facts }) =>
    movieItem(m, facts.digital, facts.rating, await onServices("movie", m.id, region, services))));
  const showItems: Item[] = [];
  for (const s of (shows?.results ?? []).slice(0, 8)) {
    if (showItems.length >= 4) break;
    // Family-safe: a show needs a known US TV rating within the cap (unknown ratings are left out unless adults only).
    const ratings = await tmdb<{ results: { iso_3166_1: string; rating: string }[] }>(`/tv/${s.id}/content_ratings`);
    const rating = ratings?.results?.find((r) => r.iso_3166_1 === "US")?.rating ?? null;
    if (rating ? !TV_ALLOWED[cap].includes(rating) : cap !== "R") continue;
    showItems.push({ id: s.id, kind: "show", title: s.name, date: s.first_air_date ?? null, poster: s.poster_path ? POSTER + s.poster_path : null,
      rating, services: await onServices("tv", s.id, region, services) });
  }
  return [...movieItems, ...showItems].filter((i) => i.services.length);
}

// ── Leaving (Watchmode) ──
type WatchmodeLeaving = { leaving_dates?: { id: number; title: string; title_type: string; region: string; leaving_date: string; provider_id: number; season: number | null }[] };
type WatchmodeSource = { id: number; name: string };
type WatchmodeDetails = { us_rating?: string | null; tmdb_id?: number | null; tmdb_type?: string | null; poster?: string | null };

async function watchmode<T>(path: string, params: Record<string, string | number> = {}): Promise<T | null> {
  const key = process.env.WATCHMODE_API_KEY;
  if (!key) return null;
  const url = new URL(WATCHMODE + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const res = await fetch(url, { headers: { "X-API-Key": key }, signal: AbortSignal.timeout(10_000) }).catch(() => null);
  return res?.ok ? ((await res.json()) as T) : null;
}

const norm = (name: string) => name.toLowerCase().replace(/\+/g, "plus").replace(/amazon|hbo|[^a-z0-9]/g, "");

/**
 * Titles leaving the family's services (plus Netflix and Prime Video), from Watchmode. Watchmode's
 * services are matched to TMDB's by name. Returns null when no Watchmode key is configured.
 */
export async function leavingFromWatchmode(region: string, cap: EmailCap, services: { id: number; name: string }[]) {
  if (!process.env.WATCHMODE_API_KEY) return null;
  const [leaving, sources] = await Promise.all([
    watchmode<WatchmodeLeaving>("/title-leaving-dates", { regions: region, limit: 10 }), // the free plan's maximum
    watchmode<WatchmodeSource[]>("/sources", { regions: region, types: "sub" }),
  ]);
  if (!leaving || !sources) return null;
  const wanted = new Map(services.map((s) => [norm(s.name), s.name]));
  const sourceName = new Map(sources.map((s) => [s.id, wanted.get(norm(s.name))]));
  const items: Item[] = [];
  for (const row of leaving.leaving_dates ?? []) {
    const service = sourceName.get(row.provider_id);
    if (!service || row.region !== region) continue;
    const details = await watchmode<WatchmodeDetails>(`/title/${row.id}/details`);
    const rating = details?.us_rating ?? null;
    // Family-safe: movie ratings and US TV ratings within the cap; unknown ratings only for adult households.
    const movieOk = rating && CAP_ORDER.indexOf(rating as EmailCap) >= 0 && CAP_ORDER.indexOf(rating as EmailCap) <= CAP_ORDER.indexOf(cap);
    const tvOk = rating && TV_ALLOWED[cap].includes(rating);
    if (rating ? !(movieOk || tvOk) : cap !== "R") continue;
    const existing = items.find((i) => i.title === row.title && i.date === row.leaving_date);
    if (existing) { if (!existing.services.includes(service)) existing.services.push(service); continue; }
    items.push({ id: details?.tmdb_id ?? row.id, kind: row.title_type === "movie" ? "movie" : "show",
      title: row.season ? `${row.title} (season ${row.season})` : row.title, date: row.leaving_date,
      poster: details?.poster ?? null, rating, services: [service] });
  }
  return items.sort((a, b) => (a.date ?? "").localeCompare(b.date ?? "")).slice(0, 6);
}

/** Everything one subscriber's email needs (results are cached per country, cap and services by the caller). */
export async function buildWeekly(region: string, cap: EmailCap, services: { id: number; name: string }[], edition = editionDate(),
  options: { leaving?: boolean } = {}): Promise<WeeklyContent> {
  const ids = services.map((s) => s.id);
  const leavingServices = [...services];
  for (const id of ALWAYS_LEAVING) if (!ids.includes(id)) leavingServices.push({ id, name: id === 8 ? "Netflix" : "Prime Video" });
  const [theaters, comingSoon, fresh, leaving] = await Promise.all([
    theatrical(region, cap, day(edition, -14), edition, 4),
    theatrical(region, cap, day(edition, 1), day(edition, 28), 4),
    newOnServices(region, cap, ids, edition),
    options.leaving === false ? Promise.resolve(null) : leavingFromWatchmode(region, cap, leavingServices).catch(() => null),
  ]);
  return { edition, region, cap, services, theaters, comingSoon, newOnServices: fresh, leaving };
}

/** TMDB's names for the family's services in their country (JustWatch data via TMDB). */
export async function serviceNames(region: string, ids: number[]) {
  const data = await tmdb<{ results: { provider_id: number; provider_name: string }[] }>("/watch/providers/movie", { watch_region: region });
  const names = new Map((data?.results ?? []).map((p) => [p.provider_id, p.provider_name]));
  // Prime Video is listed as 9 or 119 depending on the country.
  return ids.flatMap((id) => { const name = names.get(id) ?? ALIASES[id]?.map((a) => names.get(a)).find(Boolean); return name ? [{ id, name }] : []; });
}

export type PersonalPick = Item & { because: string };

/**
 * "Your pick this week": one movie like the ones the family liked or saved, that they haven't watched,
 * rated, saved or been sent before, streaming on their services, within their rating cap. Uses TMDB's
 * recommendations for up to 3 of their most recent favorites. Returns null rather than padding.
 */
export async function personalPick(region: string, cap: EmailCap, services: number[],
  seeds: { id?: number; title: string }[], exclude: Set<number>): Promise<PersonalPick | null> {
  const resolved: { id: number; title: string }[] = [];
  for (const seed of seeds) {
    if (resolved.length >= 3) break;
    if (seed.id) { resolved.push({ id: seed.id, title: seed.title }); continue; }
    const found = await tmdb<{ results: TmdbMovie[] }>("/search/movie", { query: seed.title, include_adult: "false" });
    const hit = found?.results?.[0];
    if (hit) resolved.push({ id: hit.id, title: hit.title });
  }
  for (const s of resolved) exclude.add(s.id);
  // Candidates suggested by more of their favorites come first, then by popularity order.
  const votes = new Map<number, { m: TmdbMovie; because: string; score: number }>();
  const lists = await Promise.all(resolved.map((s) => tmdb<{ results: TmdbMovie[] }>(`/movie/${s.id}/recommendations`).then((r) => ({ s, r }))));
  for (const { s, r } of lists) (r?.results ?? []).slice(0, 20).forEach((m, rank) => {
    // Well-liked movies only: 6.5+ from at least 200 TMDB votes.
    if (exclude.has(m.id) || (m.vote_average ?? 0) < 6.5 || (m.vote_count ?? 0) < 200) return;
    const v = votes.get(m.id) ?? { m, because: s.title, score: 0 };
    v.score += 20 - rank;
    votes.set(m.id, v);
  });
  const ranked = [...votes.values()].sort((a, b) => b.score - a.score).slice(0, 10);
  for (const { m, because } of ranked) {
    const [facts, on] = await Promise.all([releaseFacts(m.id, region), onServices("movie", m.id, region, services)]);
    if (!on.length || !movieAllowed(facts.rating, cap)) continue;
    return { ...movieItem(m, m.release_date ?? null, facts.rating, on), because };
  }
  return null;
}

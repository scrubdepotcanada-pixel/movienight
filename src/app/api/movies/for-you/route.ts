import { auth } from "@/auth";
import { getFamilyPremiumStatus } from "@/lib/premium";
import { getSeedMatches, hasWatchOptions, movieMatchesSelection, rankMovieRecommendations, type MovieSeed, type RankedMovie, type RecommendationSource } from "@/lib/recommendation-ranking";
import { recommendationResponse } from "@/lib/recommendation-response";
import type { RecommendationStage } from "@/lib/recommendation-progress";
import { matchesProvider } from "@/lib/provider-label";
import { watchRegion as selectedWatchRegion, WATCH_REGION_COOKIE } from "@/lib/watch-region";
import { NextRequest, NextResponse } from "next/server";
import { resolveAISuggestions, getWatchProviders, discoverMovies, getMovieCertification, ANIMATION_GENRE_ID } from "@/lib/tmdb";
import { getForYouAI } from "@/lib/openai";
import { getMemberRestrictions } from "@/lib/member";
import { isMovieAllowed } from "@/lib/ageRating";
import db from "@/lib/db";

const DEFAULT_RATING = 5; // explicit picks with no star rating supplied are assumed loved
const VALID_RATINGS = new Set(["G", "PG", "PG-13", "R", "NC-17"]);

export function POST(req: NextRequest) {
  return recommendationResponse(req, (progress, canceled) => recommend(req, progress, canceled));
}

async function recommend(req: NextRequest, progress: (stage: RecommendationStage) => void, canceled: () => boolean) {
  const { movieTitles, moviePicks, memberId, category = "for-you", genreName, minDecade, guestMaxRating, providerId, preferredProviderIds, excludeIds: clientExcludeIds, excludeTitles: clientExcludeTitles } = await req.json();

  progress(0);
  const picks: MovieSeed[] = Array.isArray(moviePicks) && moviePicks.length > 0
    ? moviePicks.map((p: { title: string; rating?: number; tmdbId?: number }) => ({
        title: String(p.title),
        tmdbId: typeof p.tmdbId === "number" && Number.isSafeInteger(p.tmdbId) && p.tmdbId > 0 ? p.tmdbId : undefined,
        rating: Math.min(5, Math.max(1, Number(p.rating) || DEFAULT_RATING)),
      }))
    : Array.isArray(movieTitles)
      ? movieTitles.map((t: string) => ({ title: t, rating: DEFAULT_RATING }))
      : [];

  if (picks.length < 3) {
    return NextResponse.json({ error: "Need at least 3 movie titles" }, { status: 400 });
  }

  const identity = (await auth())?.user?.id;
  const account = identity ? await db.execute({
    sql: "SELECT id FROM families WHERE google_id = ?",
    args: [identity],
  }) : null;
  const familyId = account?.rows[0]?.id;
  if (memberId) {
    if (typeof familyId !== "string") return NextResponse.json({ error: "Sign in to use a profile" }, { status: 401 });
    const member = await db.execute({
      sql: "SELECT id FROM members WHERE id = ? AND family_id = ?",
      args: [memberId, familyId],
    });
    if (!member.rows.length) return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }
  const premium = typeof familyId === "string" ? await getFamilyPremiumStatus(familyId) : null;
  const locale = req.cookies.get("locale")?.value;

  let maxRating = VALID_RATINGS.has(guestMaxRating) ? guestMaxRating : null;
  let watchedTitles: string[] = [];
  // Guests have no DB — the client tracks their own session's dislikes/
  // already-watched titles and sends them here so this exclusion isn't
  // empty for every guest request the way it used to be.
  let dislikedTitles: string[] = Array.isArray(clientExcludeTitles) ? clientExcludeTitles.map(String) : [];
  let excludeIds = new Set<number>(Array.isArray(clientExcludeIds) ? clientExcludeIds.map(Number) : []);
  const allLikedMovies: MovieSeed[] = [...picks];

  if (memberId) {
    const [restrictions, watchedRows, dislikedRows, likedRows] = await Promise.all([
      getMemberRestrictions(memberId),
      db.execute({ sql: "SELECT tmdb_id, title FROM watched_movies WHERE member_id = ? AND content_type = 'movie'", args: [memberId] }),
      db.execute({ sql: "SELECT tmdb_id, title FROM disliked_movies WHERE member_id = ? AND content_type = 'movie'", args: [memberId] }),
      db.execute({ sql: "SELECT DISTINCT title, rating FROM liked_movies WHERE member_id = ? AND content_type = 'movie' ORDER BY created_at DESC", args: [memberId] }),
    ]);
    maxRating = restrictions.maxRating;
    watchedTitles = watchedRows.rows.map((r) => String(r.title));
    dislikedTitles = [...dislikedTitles, ...dislikedRows.rows.map((r) => String(r.title))];
    excludeIds = new Set([
      ...excludeIds,
      ...watchedRows.rows.map((r) => Number(r.tmdb_id)),
      ...dislikedRows.rows.map((r) => Number(r.tmdb_id)),
    ]);
    const seen = new Set(picks.map((p) => p.title.toLowerCase()));
    for (const row of likedRows.rows) {
      const title = String(row.title);
      if (seen.has(title.toLowerCase())) continue;
      seen.add(title.toLowerCase());
      allLikedMovies.push({ title, rating: row.rating != null ? Number(row.rating) : 4 });
    }
  }

  const serviceId = Number(providerId);
  const serviceFilter = Number.isSafeInteger(serviceId) && serviceId > 0;
  const preferred = Array.isArray(preferredProviderIds) ? preferredProviderIds.map(Number).filter(Number.isSafeInteger).slice(0, 25) : [];
  const region = selectedWatchRegion(req.cookies.get(WATCH_REGION_COOKIE)?.value);
  const minYear = minDecade ? Number(minDecade) : null;
  const genreId = /^\d+$/.test(category) ? Number(category) : null;
  const familySafe = maxRating === "G" || maxRating === "PG" || genreId === 10751;
  if (genreId === 10751 && !["G", "PG"].includes(maxRating ?? "")) maxRating = "PG";
  const today = new Date().toISOString().slice(0, 10);
  const currentPicks = picks.slice(0, 3);

  const relatedRequest = getSeedMatches(currentPicks, locale);
  const backfillRequest = discoverMovies({
    genre: genreId || undefined,
    ...(serviceFilter && { providerId: serviceId, watchRegion: region, monetizationTypes: "flatrate" }),
    excludeGenre: genreId && genreId !== ANIMATION_GENRE_ID ? ANIMATION_GENRE_ID : undefined,
    minYear: minYear || undefined,
    sortBy: "vote_count.desc",
    minVoteCount: 500,
    maxRating: maxRating || undefined,
  }, locale).catch(() => []);

  const aiStarted = performance.now();
  const suggestions = await getForYouAI(allLikedMovies, watchedTitles, dislikedTitles, maxRating, genreName, minDecade, req.signal, currentPicks);
  const tmdbStarted = performance.now();
  if (canceled()) return new Response(null, { status: 499 });
  progress(1);
  const [modelMovies, related, backfill] = await Promise.all([
    resolveAISuggestions(suggestions, locale),
    relatedRequest,
    backfillRequest,
  ]);
  const excludedTitles = new Set(
    [...allLikedMovies.map((m) => m.title), ...watchedTitles, ...dislikedTitles].map((title) => title.trim().toLowerCase())
  );
  const seen = new Set<number>([...excludeIds, ...currentPicks.flatMap((pick) => pick.tmdbId ? [pick.tmdbId] : [])]);
  const selectable = (movie: (typeof modelMovies)[number] | (typeof related)[number] | (typeof backfill)[number]) =>
    !seen.has(movie.id) && !excludedTitles.has(movie.title.trim().toLowerCase()) &&
    (movie.vote_count ?? 0) >= 100 && movieMatchesSelection(movie, minYear, genreId, today);
  const modelEligible = modelMovies.filter((movie) => selectable(movie) && isMovieAllowed(movie.certification, maxRating));

  function uniqueCandidates<T extends { id: number }>(items: T[], limit: number): T[] {
    const unique: T[] = [];
    for (const item of items) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      unique.push(item);
      if (unique.length === limit) break;
    }
    return unique;
  }

  const candidates = [
    ...uniqueCandidates(modelEligible, 10).map((movie) => ({ ...movie, recommendationSource: "ai" as const })),
    ...uniqueCandidates(related.filter(selectable), 40),
    ...uniqueCandidates(familySafe ? [] : backfill.filter(selectable), 20).map((movie) => ({ ...movie, recommendationSource: "catalog" as const })),
  ];
  const checked = await Promise.all(candidates.map(async (movie): Promise<RankedMovie | null> => {
    const certification = movie.certification ?? await getMovieCertification(movie.id, locale);
    if (!isMovieAllowed(certification, maxRating)) return null;
    const providers = await getWatchProviders(movie.id, region);
    if (!hasWatchOptions(providers)) return null;
    if (serviceFilter && !providers.flatrate?.some((provider) => matchesProvider(provider, serviceId))) return null;
    const reason = movie.reason || `Audience rating ${movie.vote_average.toFixed(1)}/10 from ${movie.vote_count?.toLocaleString("en-US")} votes`;
    return { ...movie, certification, reason, providers };
  }));
  const ranked = rankMovieRecommendations(checked.filter((movie): movie is RankedMovie => movie !== null), preferred).slice(0, 30);
  const movies = ranked.slice(0, premium?.isPremium ? 30 : 20);
  const extraPickCount = premium?.isPremium ? 0 : ranked.slice(20).filter((movie) => movie.recommendationSource !== "catalog").length;
  const counts: Record<RecommendationSource, number> = { ai: 0, related: 0, catalog: 0 };
  for (const movie of movies) counts[movie.recommendationSource]++;

  if (canceled()) return new Response(null, { status: 499 });
  progress(2);
  const dbStarted = performance.now();
  if (memberId && !canceled()) {
    await db.batch([
      ...picks.map((pick) => ({
        sql: "INSERT INTO liked_movies (member_id, title, category, rating, content_type) VALUES (?, ?, ?, ?, 'movie')",
        args: [memberId, pick.title, category, pick.rating],
      })),
      {
        sql: "UPDATE recommendations SET is_active = 0 WHERE member_id = ? AND category = ? AND content_type = 'movie'",
        args: [memberId, category],
      },
      ...movies.map((movie) => ({
        sql: `INSERT INTO recommendations (member_id, tmdb_id, title, poster_path, vote_average, certification, overview, release_date, category, content_type, reason)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'movie', ?)`,
        args: [memberId, movie.id, movie.title, movie.poster_path, movie.vote_average, movie.certification, movie.overview, movie.release_date || null, category, movie.reason || null],
      })),
    ], "write");
  }

  return NextResponse.json({
    movies,
    extraPickCount,
    region,
    selection: { ...counts, modelCandidates: suggestions.length, modelEligible: modelEligible.length },
  }, {
    headers: {
      "Server-Timing": `ai;dur=${Math.round(tmdbStarted - aiStarted)}, catalog;dur=${Math.round(dbStarted - tmdbStarted)}, save;dur=${Math.round(performance.now() - dbStarted)}`,
    },
  });
}

import { recommendationResponse } from "@/lib/recommendation-response";
import type { RecommendationStage } from "@/lib/recommendation-progress";
import { matchesProvider } from "@/lib/provider-label";
import { watchRegion as selectedWatchRegion, WATCH_REGION_COOKIE } from "@/lib/watch-region";
import { NextRequest, NextResponse } from "next/server";
import { resolveAISuggestions, getWatchProviders, discoverMovies, getMovieCertification, conflictsWithAnimation, ANIMATION_GENRE_ID, type WatchProviders } from "@/lib/tmdb";
import { getForYouAI, type RatedMovie } from "@/lib/openai";
import { getMemberRestrictions } from "@/lib/member";
import { isMovieAllowed } from "@/lib/ageRating";
import db from "@/lib/db";

const DEFAULT_RATING = 5; // explicit picks with no star rating supplied are assumed loved
const VALID_RATINGS = new Set(["G", "PG", "PG-13", "R", "NC-17"]);

export function POST(req: NextRequest) {
  return recommendationResponse(req, (progress, canceled) => recommend(req, progress, canceled));
}

async function recommend(req: NextRequest, progress: (stage: RecommendationStage) => void, canceled: () => boolean) {
  const { movieTitles, moviePicks, memberId, category = "for-you", genreName, minDecade, guestMaxRating, providerId, excludeIds: clientExcludeIds, excludeTitles: clientExcludeTitles } = await req.json();

  progress(0);
  const picks: RatedMovie[] = Array.isArray(moviePicks) && moviePicks.length > 0
    ? moviePicks.map((p: { title: string; rating?: number }) => ({
        title: String(p.title),
        rating: Math.min(5, Math.max(1, Number(p.rating) || DEFAULT_RATING)),
      }))
    : Array.isArray(movieTitles)
      ? movieTitles.map((t: string) => ({ title: t, rating: DEFAULT_RATING }))
      : [];

  if (picks.length < 3) {
    return NextResponse.json({ error: "Need at least 3 movie titles" }, { status: 400 });
  }

  const locale = req.cookies.get("locale")?.value;

  let maxRating = VALID_RATINGS.has(guestMaxRating) ? guestMaxRating : null;
  let watchedTitles: string[] = [];
  // Guests have no DB — the client tracks their own session's dislikes/
  // already-watched titles and sends them here so this exclusion isn't
  // empty for every guest request the way it used to be.
  let dislikedTitles: string[] = Array.isArray(clientExcludeTitles) ? clientExcludeTitles.map(String) : [];
  let excludeIds = new Set<number>(Array.isArray(clientExcludeIds) ? clientExcludeIds.map(Number) : []);
  const allLikedMovies: RatedMovie[] = [...picks];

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
  const region = selectedWatchRegion(req.cookies.get(WATCH_REGION_COOKIE)?.value);
  const aiStarted = performance.now();
  const minYear = minDecade ? Number(minDecade) : null;
  const genreId = /^\d+$/.test(category) ? Number(category) : null;

  const backfillRequest = discoverMovies(
      {
        genre: genreId || undefined,
        ...(serviceFilter && { providerId: serviceId, watchRegion: region, monetizationTypes: "flatrate" }),
        excludeGenre: genreId && genreId !== ANIMATION_GENRE_ID ? ANIMATION_GENRE_ID : undefined,
        minYear: minYear || undefined,
        sortBy: genreId || minYear ? "popularity.desc" : "vote_average.desc",
        minVoteCount: 500,
        maxRating: maxRating || undefined,
      },
      locale
  ).catch(() => []);
  const suggestions = await getForYouAI(allLikedMovies, watchedTitles, dislikedTitles, maxRating, genreName, minDecade, req.signal);
  const tmdbStarted = performance.now();
  if (canceled()) return new Response(null, { status: 499 });
  progress(1);
  const allMovies = await resolveAISuggestions(suggestions, locale);


  // Hard exclusion backstop — the AI prompt asks it not to repeat watched/
  // disliked/already-picked titles, but that's a soft instruction it can
  // (and over a long session, will) eventually ignore. Enforce it for real.
  const excludeTitles = new Set(
    [...allLikedMovies.map((m) => m.title), ...watchedTitles, ...dislikedTitles].map((t) => t.toLowerCase())
  );

  let movies = allMovies
    .filter((m) => !excludeIds.has(m.id) && !excludeTitles.has(m.title.toLowerCase()))
    .filter((m) => isMovieAllowed(m.certification, maxRating))
    .filter((m) => !minYear || (m.release_date && parseInt(m.release_date.slice(0, 4)) >= minYear))
    .filter((m) => !genreId || (m.genre_ids || []).includes(genreId))
    .filter((m) => !conflictsWithAnimation(m.genre_ids, genreId));

  // AI ignored the genre/decade instructions (or ran out of fresh ideas after
  // exclusion) and left us short — backfill from TMDB discover
  if (movies.length < 12 || serviceFilter) {
    const seenIds = new Set(movies.map((m) => m.id));
    const backfill = await backfillRequest;
    const candidates = backfill.filter((m) => m.poster_path && !seenIds.has(m.id) &&
      !excludeIds.has(m.id) && !excludeTitles.has(m.title.toLowerCase()));
    const checked = await Promise.all(candidates.map(async (m) => ({
      ...m,
      certification: await getMovieCertification(m.id, locale),
      reason: genreName ? `Popular ${genreName} pick` : "Popular and highly rated",
    })));
    movies.push(...checked.filter((m) => isMovieAllowed(m.certification, maxRating)));
  }

  if (!serviceFilter) movies = movies.slice(0, 20);

  const providers: Record<number, WatchProviders> = {};
  await Promise.all(
    movies.map(async (m) => {
      providers[m.id] = await getWatchProviders(m.id, region);
    })
  );

  if (serviceFilter) {
    movies = movies.filter((movie) => providers[movie.id]?.flatrate?.some((provider) => matchesProvider(provider, serviceId))).slice(0, 20);
  }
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
    movies: movies.map((m) => ({
      ...m,
      providers: providers[m.id] || {},
    })),
  }, {
    headers: {
      "Server-Timing": `ai;dur=${Math.round(tmdbStarted - aiStarted)}, catalog;dur=${Math.round(dbStarted - tmdbStarted)}, save;dur=${Math.round(performance.now() - dbStarted)}`,
    },
  });
}

import { getRequestWatchRegion } from "@/lib/server-watch-region";
import { NextRequest, NextResponse } from "next/server";
import { resolveAISuggestions, resolveAIShowSuggestions, getWatchProviders, getTVWatchProviders, discoverMovies, discoverTVShows, getMovieCertification, getTVShowCertification, type WatchProviders } from "@/lib/tmdb";
import { getMoodRecommendationsAI } from "@/lib/openai";
import { getMemberRestrictions } from "@/lib/member";
import { isOwnMember } from "@/lib/session";
import { isMovieAllowed, type MaxRating } from "@/lib/ageRating";
import db from "@/lib/db";

const VALID_RATINGS = new Set(["G", "PG", "PG-13", "R", "NC-17"]);

export async function POST(req: NextRequest) {
  const { memberId, mood, category = "mood", contentType = "movie", guestMaxRating, minDecade, excludeIds: priorExcludeIds, excludeTitles: priorExcludeTitles } = await req.json();

  if (!mood || typeof mood !== "string" || mood.trim().length === 0) {
    return NextResponse.json({ error: "Missing mood" }, { status: 400 });
  }
  // The profile's history is read and its saved recommendations are replaced below.
  if (memberId && !(await isOwnMember(memberId))) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const ct = contentType === "show" ? "show" : "movie";
  const region = await getRequestWatchRegion(req);
  const locale = req.cookies.get("locale")?.value;
  const minYear = minDecade ? Number(minDecade) : null;

  let maxRating: MaxRating | null = VALID_RATINGS.has(guestMaxRating) ? guestMaxRating : null;
  let watchedTitles: string[] = [];
  let recentLikes: string[] = [];
  // Guests have no DB — the client tracks their own session's dislikes/
  // already-watched titles and sends them here so this exclusion isn't
  // empty for every guest request the way it used to be.
  let dislikedTitles: string[] = Array.isArray(priorExcludeTitles) ? priorExcludeTitles.map(String) : [];
  let excludeIds = new Set<number>(Array.isArray(priorExcludeIds) ? priorExcludeIds.map(Number) : []);

  if (memberId) {
    const [restrictions, watchedRows, dislikedRows] = await Promise.all([
      getMemberRestrictions(memberId),
      db.execute({ sql: "SELECT tmdb_id, title, feedback_type FROM watched_movies WHERE member_id = ? AND content_type = ? ORDER BY watched_at DESC", args: [memberId, ct] }),
      db.execute({ sql: "SELECT tmdb_id, title FROM disliked_movies WHERE member_id = ? AND content_type = ?", args: [memberId, ct] }),
    ]);
    maxRating = restrictions.maxRating;
    recentLikes = watchedRows.rows.filter(row => row.feedback_type === "liked").slice(0, 5).map(row => String(row.title));
    watchedTitles = watchedRows.rows.map((r) => String(r.title));
    dislikedTitles = [...dislikedTitles, ...dislikedRows.rows.map((r) => String(r.title))];
    excludeIds = new Set([
      ...excludeIds,
      ...watchedRows.rows.map((r) => Number(r.tmdb_id)),
      ...dislikedRows.rows.map((r) => Number(r.tmdb_id)),
    ]);
  }

  const suggestions = await getMoodRecommendationsAI(mood, ct, watchedTitles, dislikedTitles, maxRating, recentLikes);

  const allResults = ct === "show"
    ? await resolveAIShowSuggestions(suggestions, locale)
    : await resolveAISuggestions(suggestions, locale);

  // Hard exclusion backstop, same pattern as /api/movies/for-you — the AI
  // prompt's "don't suggest these" instruction is soft and can be ignored.
  const excludeTitles = new Set([...watchedTitles, ...dislikedTitles].map((t) => t.toLowerCase()));

  const today = new Date().toISOString().slice(0,10);
  let results = allResults
    .filter(m=>m.vote_average>=6 && m.release_date && m.release_date<=today)
    .filter((m) => !excludeIds.has(m.id) && !excludeTitles.has(m.title.toLowerCase()))
    .filter((m) => isMovieAllowed(m.certification, maxRating))
    .filter((m) => !minYear || (m.release_date && parseInt(m.release_date.slice(0, 4)) >= minYear));

  // The AI mood suggestions aren't decade-aware (or ran out of fresh ideas
  // after exclusion/era filtering) — honest backfill from TMDB discover,
  // same pattern as /api/movies/for-you's backfill. These can't carry a
  // genuine mood-based reason, so they're labeled for what they are.
  if (results.length < 20) {
    const seenIds = new Set(results.map((m) => m.id));
    const backfill = ct === "show"
      ? await discoverTVShows({ minYear: minYear || undefined, sortBy: "popularity.desc", minVoteCount: 300 }, locale)
      : await discoverMovies({ minYear: minYear || undefined, sortBy: "popularity.desc", minVoteCount: 300 }, locale);
    for (const m of backfill) {
      if (results.length >= 20) break;
      if (!m.release_date || m.release_date>today || m.vote_average<6 || !m.poster_path || seenIds.has(m.id) || excludeIds.has(m.id) || excludeTitles.has(m.title.toLowerCase())) continue;
      const cert = ct === "show" ? await getTVShowCertification(m.id) : await getMovieCertification(m.id);
      if (!isMovieAllowed(cert, maxRating)) continue;
      seenIds.add(m.id);
      results.push({ ...m, certification: cert, reason: `More to explore · ${m.release_date.slice(0,4)} · ★ ${m.vote_average.toFixed(1)} from ${m.vote_count} votes` });
    }
  }

  results = results
    .slice(0, 20)
    .map((m) => ({ ...m, reason: m.reason || `Matches your mood: "${mood}"` }));

  const providers: Record<number, WatchProviders> = {};
  await Promise.all(
    results.map(async (m) => {
      providers[m.id] = ct === "show" ? await getTVWatchProviders(m.id, region) : await getWatchProviders(m.id, region);
    })
  );

  if (memberId) {
    await db.execute({
      sql: "UPDATE recommendations SET is_active = 0 WHERE member_id = ? AND category = ? AND content_type = ?",
      args: [memberId, category, ct],
    });

    for (const movie of results) {
      await db.execute({
        sql: `INSERT INTO recommendations (member_id, tmdb_id, title, poster_path, vote_average, certification, overview, release_date, category, content_type, reason)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [memberId, movie.id, movie.title, movie.poster_path, movie.vote_average, movie.certification, movie.overview, movie.release_date || null, category, ct, movie.reason || null],
      });
    }
  }

  return NextResponse.json({
    movies: results.map((m) => ({ ...m, providers: providers[m.id] || {} })),
  });
}

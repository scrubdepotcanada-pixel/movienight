import { NextRequest, NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import db from "@/lib/db";
import { getFamilySwipeMoviesAI } from "@/lib/openai";
import { resolveAISuggestions, resolveAIShowSuggestions } from "@/lib/tmdb";
import { isMovieAllowed, defaultMaxRatingForAge, type MaxRating } from "@/lib/ageRating";
import { getGenreBySlug } from "@/lib/genres";
import { MIN_SWIPE_MEMBERS, requireSwipeFamily } from "@/lib/swipe";

const RATING_STRICTNESS = ["G", "PG", "PG-13", "R", "NC-17"] as const;

function getStrictestRating(members: { max_rating: unknown; age: unknown }[]): MaxRating | null {
  let strictestIdx: number | null = null;

  for (const m of members) {
    const explicit = m.max_rating ? (String(m.max_rating) as MaxRating) : null;
    const age = typeof m.age === "number" ? m.age : m.age ? Number(m.age) : null;
    const rating = explicit || (age != null ? defaultMaxRatingForAge(age) : null);

    if (!rating || rating === "ALL") continue;

    const idx = RATING_STRICTNESS.indexOf(rating as typeof RATING_STRICTNESS[number]);
    if (idx === -1) continue;

    if (strictestIdx === null || idx < strictestIdx) {
      strictestIdx = idx;
    }
  }

  if (strictestIdx === null) return null;
  return RATING_STRICTNESS[strictestIdx] as MaxRating;
}

export async function POST(req: NextRequest) {
  const access = await requireSwipeFamily();
  if ("error" in access) return access.error;
  const { familyId } = access;

  const body = await req.json().catch(() => ({}));
  const contentType: "movie" | "show" = body.contentType === "show" ? "show" : "movie";
  const genre = typeof body.category === "string" ? getGenreBySlug(body.category) : undefined;
  const requestedIds = Array.isArray(body.memberIds) ? body.memberIds.map(Number).filter(Number.isFinite) : [];

  try {
    const memberRows = await db.execute({
      sql: "SELECT * FROM members WHERE family_id = ? ORDER BY created_at ASC",
      args: [familyId],
    });

    const members = memberRows.rows.filter((m) => requestedIds.includes(Number(m.id)));
    if (members.length < MIN_SWIPE_MEMBERS) {
      return NextResponse.json(
        { error: `Pick at least ${MIN_SWIPE_MEMBERS} people from your family to swipe` },
        { status: 400 }
      );
    }

    const strictestRating = getStrictestRating(
      members.map((m) => ({ max_rating: m.max_rating, age: m.age }))
    );

    const watchedRows = await db.execute({
      sql: `SELECT DISTINCT title FROM watched_movies WHERE member_id IN (${members.map(() => "?").join(",")})`,
      args: members.map((m) => m.id),
    });
    const watchedTitles = watchedRows.rows.map((r) => String(r.title));

    const suggestions = await getFamilySwipeMoviesAI(
      genre ? genre.name : null,
      contentType,
      watchedTitles,
      strictestRating
    );

    const locale = req.cookies.get("locale")?.value;
    const resolved = contentType === "show"
      ? await resolveAIShowSuggestions(suggestions, locale)
      : await resolveAISuggestions(suggestions, locale);

    const seen = new Set<number>();
    const candidates = resolved
      .filter((m) => isMovieAllowed(m.certification, strictestRating))
      .filter((m) => !seen.has(m.id) && seen.add(m.id))
      .slice(0, 15);

    if (candidates.length === 0) {
      return NextResponse.json({ error: "Couldn't find titles for this group — try another genre" }, { status: 502 });
    }

    const sessionId = uuidv4();
    const memberIds = members.map((m) => Number(m.id));

    await db.batch([
      {
        sql: "INSERT INTO swipe_sessions (id, family_id, category, content_type, status, member_ids) VALUES (?, ?, ?, ?, 'active', ?)",
        args: [sessionId, familyId, genre?.slug ?? "general", contentType, JSON.stringify(memberIds)],
      },
      ...candidates.map((movie) => ({
        sql: `INSERT INTO swipe_candidates (session_id, tmdb_id, title, poster_path, vote_average, certification, overview, release_date)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          sessionId,
          movie.id,
          movie.title,
          movie.poster_path,
          movie.vote_average,
          movie.certification,
          movie.overview,
          movie.release_date || null,
        ],
      })),
    ], "write");

    return NextResponse.json({
      sessionId,
      candidates: candidates.map((m) => ({
        id: m.id,
        title: m.title,
        poster_path: m.poster_path,
        vote_average: m.vote_average,
        certification: m.certification,
        overview: m.overview,
        release_date: m.release_date,
      })),
      members: members.map((m) => ({
        id: Number(m.id),
        name: String(m.name),
        avatar: String(m.avatar ?? "🙂"),
      })),
    });
  } catch (err) {
    console.error("Swipe session creation error:", err);
    return NextResponse.json({ error: "Couldn't start Family Swipe — please try again" }, { status: 500 });
  }
}

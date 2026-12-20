import { isOwnMember } from "@/lib/session";
import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";

const VALID_FEEDBACK_TYPES = new Set(["disliked", "less_like_this"]);

// Mark a movie or show as not interested (swipe left on Your Next Watch),
// a softer "Less like this" (feedbackType: "less_like_this"), or "Already
// watched" (action: "already_watched") — all three exclude the title from
// future recommendations, but only the first two are negative taste signals.
// "Already watched" is neutral: it's recorded in watched_movies only, never
// in disliked_movies, so it's never treated as something the user disliked.
export async function POST(req: NextRequest) {
  const { memberId, movie, category = "general", contentType = "movie", feedbackType = "disliked", action = "dislike" } = await req.json();

  if (!memberId || !movie) {
    return NextResponse.json({ error: "Missing memberId or movie" }, { status: 400 });
  }
  if (!(await isOwnMember(memberId))) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const isAlreadyWatched = action === "already_watched";

  const changes = [];
  if (!isAlreadyWatched) {
    const ft = VALID_FEEDBACK_TYPES.has(feedbackType) ? feedbackType : "disliked";
    changes.push({
      sql: "INSERT OR IGNORE INTO disliked_movies (member_id, tmdb_id, title, category, content_type, feedback_type) VALUES (?, ?, ?, ?, ?, ?)",
      args: [memberId, movie.id, movie.title, category, contentType, ft],
    });
  }

  // Exclude from future recommendations either way
  changes.push({
    sql: `INSERT OR IGNORE INTO watched_movies (member_id, tmdb_id, title, poster_path, vote_average, certification, content_type, feedback_type)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [memberId, movie.id, movie.title, movie.poster_path ?? null, movie.vote_average ?? null, movie.certification || "NR", contentType, isAlreadyWatched ? "already_watched" : "watched"],
  });

  changes.push({
    sql: "UPDATE recommendations SET is_active = 0 WHERE member_id = ? AND tmdb_id = ? AND content_type = ?",
    args: [memberId, movie.id, contentType],
  });

  await db.batch(changes, "write");
  return NextResponse.json({ ok: true });
}

// Remove a dislike
export async function DELETE(req: NextRequest) {
  const { memberId, tmdbId, category = "general" } = await req.json();

  if (!memberId || !tmdbId) {
    return NextResponse.json({ error: "Missing memberId or tmdbId" }, { status: 400 });
  }

  await db.execute({
    sql: "DELETE FROM disliked_movies WHERE member_id = ? AND tmdb_id = ? AND category = ?",
    args: [memberId, tmdbId, category],
  });

  return NextResponse.json({ success: true });
}

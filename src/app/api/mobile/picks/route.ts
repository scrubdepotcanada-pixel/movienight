import { NextRequest, NextResponse } from "next/server";
import { isMovieAllowed } from "@/lib/ageRating";
import db from "@/lib/db";
import { getMemberRestrictions } from "@/lib/member";
import { getRequestWatchRegion } from "@/lib/server-watch-region";
import { isOwnMember } from "@/lib/session";
import { getTVWatchProviders, getWatchProviders } from "@/lib/tmdb";

// Older iOS builds used a single "for-you" category per media type.
// They stored seed titles with ratings, but no genre selection or seed IDs.
export async function GET(req: NextRequest) {
  const memberId = Number(req.nextUrl.searchParams.get("memberId"));
  if (!(await isOwnMember(memberId))) return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  const { maxRating } = await getMemberRestrictions(memberId);
  const region = await getRequestWatchRegion(req);
  const previous = await Promise.all((["movie", "show"] as const).map(async kind => {
    const rows = await db.execute({
      sql: `SELECT r.tmdb_id AS id, r.title, r.poster_path, r.release_date, r.certification,
                   r.vote_average, r.overview, r.reason, r.created_at
            FROM recommendations r
            WHERE r.member_id = ? AND r.content_type = ? AND r.category = 'for-you' AND r.is_active = 1
            AND NOT EXISTS (SELECT 1 FROM archived_picker_sessions a WHERE a.member_id = r.member_id
              AND a.category = r.category AND a.content_type = r.content_type)
            AND NOT EXISTS (SELECT 1 FROM watched_movies w WHERE w.member_id = r.member_id
              AND w.content_type = r.content_type AND w.tmdb_id = r.tmdb_id)
            ORDER BY r.id LIMIT 30`,
      args: [memberId, kind],
    });
    if (!rows.rows.length) return null;
    const likes = await db.execute({
      sql: `SELECT title FROM liked_movies WHERE member_id = ? AND content_type = ?
            AND category = 'for-you' AND rating IS NOT NULL ORDER BY id DESC LIMIT 5`,
      args: [memberId, kind],
    });
    const titles = [...new Set(likes.rows.map(row => String(row.title)))].reverse();
    if (titles.length < 3) return null;
    const providers = kind === "movie" ? getWatchProviders : getTVWatchProviders;
    const seen = new Set<number>();
    const eligible = rows.rows.filter(row => {
      const id = Number(row.id);
      if (seen.has(id) || !isMovieAllowed(String(row.certification || "NR"), maxRating)) return false;
      seen.add(id);
      return true;
    });
    const movies = await Promise.all(eligible.map(async row => ({
      ...row, providers: await providers(Number(row.id), region).catch(() => undefined),
    })));
    return { kind, titles, movies, updated: String(rows.rows.at(-1)?.created_at) };
  }));
  return NextResponse.json({ sessions: previous.filter(s => s !== null).sort((a, b) => b.updated.localeCompare(a.updated)) });
}

import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getOwnedSwipeSession, requireSwipeFamily } from "@/lib/swipe";

interface CandidateInfo {
  tmdb_id: number;
  title: string;
  poster_path: string | null;
  vote_average: number | null;
  certification: string | null;
  overview: string | null;
  release_date: string | null;
}

export async function GET(req: NextRequest) {
  const access = await requireSwipeFamily();
  if ("error" in access) return access.error;

  const sessionId = req.nextUrl.searchParams.get("sessionId");
  if (!sessionId) {
    return NextResponse.json({ error: "Missing sessionId" }, { status: 400 });
  }

  try {
    const session = await getOwnedSwipeSession(sessionId, access.familyId);
    if (!session) return NextResponse.json({ error: "Session not found" }, { status: 404 });

    const totalMembers = session.memberIds.length;

    const candidateRows = await db.execute({
      sql: "SELECT tmdb_id, title, poster_path, vote_average, certification, overview, release_date FROM swipe_candidates WHERE session_id = ?",
      args: [sessionId],
    });

    const candidateMap = new Map<number, CandidateInfo>();
    for (const row of candidateRows.rows) {
      candidateMap.set(Number(row.tmdb_id), {
        tmdb_id: Number(row.tmdb_id),
        title: String(row.title),
        poster_path: row.poster_path ? String(row.poster_path) : null,
        vote_average: row.vote_average != null ? Number(row.vote_average) : null,
        certification: row.certification ? String(row.certification) : null,
        overview: row.overview ? String(row.overview) : null,
        release_date: row.release_date ? String(row.release_date) : null,
      });
    }

    const voteRows = await db.execute({
      sql: `SELECT tmdb_id, COUNT(*) as yes_count
            FROM swipe_votes
            WHERE session_id = ? AND vote = 'yes'
              AND member_id IN (${session.memberIds.map(() => "?").join(",")})
            GROUP BY tmdb_id
            ORDER BY yes_count DESC`,
      args: [sessionId, ...session.memberIds],
    });

    const perfectMatches: CandidateInfo[] = [];
    const closeMatches: (CandidateInfo & { yesCount: number })[] = [];

    for (const row of voteRows.rows) {
      const candidate = candidateMap.get(Number(row.tmdb_id));
      if (!candidate) continue;
      const yesCount = Number(row.yes_count);
      if (yesCount >= totalMembers) {
        perfectMatches.push(candidate);
      } else {
        closeMatches.push({ ...candidate, yesCount });
      }
    }

    await db.execute({
      sql: "UPDATE swipe_sessions SET status = 'completed' WHERE id = ?",
      args: [sessionId],
    });

    return NextResponse.json({ perfectMatches, closeMatches, totalMembers });
  } catch (err) {
    console.error("Swipe results error:", err);
    return NextResponse.json({ error: "Couldn't tally the votes" }, { status: 500 });
  }
}

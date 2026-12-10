import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getOwnedSwipeSession, requireSwipeFamily } from "@/lib/swipe";

export async function POST(req: NextRequest) {
  const access = await requireSwipeFamily();
  if ("error" in access) return access.error;

  const { sessionId, memberId, tmdbId, vote } = await req.json().catch(() => ({}));

  if (typeof sessionId !== "string" || !memberId || !tmdbId || (vote !== "yes" && vote !== "no")) {
    return NextResponse.json({ error: "Missing or invalid fields" }, { status: 400 });
  }

  try {
    const session = await getOwnedSwipeSession(sessionId, access.familyId);
    if (!session) return NextResponse.json({ error: "Session not found" }, { status: 404 });
    if (!session.memberIds.includes(Number(memberId))) {
      return NextResponse.json({ error: "That person isn't in this swipe session" }, { status: 403 });
    }

    const candidate = await db.execute({
      sql: "SELECT 1 FROM swipe_candidates WHERE session_id = ? AND tmdb_id = ?",
      args: [sessionId, Number(tmdbId)],
    });
    if (candidate.rows.length === 0) {
      return NextResponse.json({ error: "That title isn't in this swipe session" }, { status: 400 });
    }

    await db.execute({
      sql: `INSERT OR REPLACE INTO swipe_votes (session_id, member_id, tmdb_id, vote)
            VALUES (?, ?, ?, ?)`,
      args: [sessionId, Number(memberId), Number(tmdbId), vote],
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Swipe vote error:", err);
    return NextResponse.json({ error: "Couldn't save that vote" }, { status: 500 });
  }
}

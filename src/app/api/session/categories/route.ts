import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getOrCreateFamily } from "@/lib/session";

async function ownedProfile(memberId: string) {
  const familyId = await getOrCreateFamily();
  if (!familyId) return false;
  const result = await db.execute({
    sql: "SELECT id FROM members WHERE id = ? AND family_id = ?",
    args: [memberId, familyId],
  });
  return result.rows.length > 0;
}

export async function GET(req: NextRequest) {
  const memberId = req.nextUrl.searchParams.get("memberId");
  if (!memberId || !/^\d+$/.test(memberId)) {
    return NextResponse.json({ error: "Invalid profile" }, { status: 400 });
  }
  if (!(await ownedProfile(memberId))) return NextResponse.json({ error: "Profile not found" }, { status: 404 });

  const rows = await db.execute({
    sql: `WITH activity AS (
            SELECT category, COALESCE(content_type, 'movie') AS content_type, created_at, 1 AS rated FROM liked_movies WHERE member_id = ?
            UNION ALL
            SELECT category, COALESCE(content_type, 'movie'), created_at, 1 FROM disliked_movies WHERE member_id = ?
            UNION ALL
            SELECT category, COALESCE(content_type, 'movie'), created_at, 0 FROM recommendations WHERE member_id = ? AND is_active = 1
          )
          SELECT a.category, a.content_type, SUM(a.rated) AS count, MAX(a.created_at) AS updated_at
          FROM activity a
          LEFT JOIN archived_picker_sessions s ON s.member_id = ? AND s.category = a.category AND s.content_type = a.content_type
          WHERE a.category != 'general' AND (s.archived_at IS NULL OR a.created_at > s.archived_at)
          GROUP BY a.category, a.content_type
          ORDER BY updated_at DESC`,
    args: [memberId, memberId, memberId, memberId],
  });

  return NextResponse.json(rows.rows);
}

export async function DELETE(req: NextRequest) {
  return updateArchive(req, true);
}

export async function PATCH(req: NextRequest) {
  return updateArchive(req, false);
}

async function updateArchive(req: NextRequest, archive: boolean) {
  const memberId = req.nextUrl.searchParams.get("memberId");
  const category = req.nextUrl.searchParams.get("category");
  const contentType = req.nextUrl.searchParams.get("contentType") === "show" ? "show" : "movie";
  if (!memberId || !/^\d+$/.test(memberId) || !category) {
    return NextResponse.json({ error: "Missing profile or session" }, { status: 400 });
  }
  if (!(await ownedProfile(memberId))) return NextResponse.json({ error: "Profile not found" }, { status: 404 });

  await db.execute({
    sql: archive
      ? `INSERT INTO archived_picker_sessions (member_id, category, content_type, archived_at)
         VALUES (?, ?, ?, datetime('now'))
         ON CONFLICT (member_id, category, content_type) DO UPDATE SET archived_at = excluded.archived_at`
      : "DELETE FROM archived_picker_sessions WHERE member_id = ? AND category = ? AND content_type = ?",
    args: [memberId, category, contentType],
  });
  return NextResponse.json({ ok: true });
}

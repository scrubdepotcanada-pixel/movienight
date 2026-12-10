import { NextResponse } from "next/server";
import db from "./db";
import { getOrCreateFamily } from "./session";
import { getFamilyPremiumStatus } from "./premium";

export const MIN_SWIPE_MEMBERS = 2;

type Access = { familyId: string } | { error: NextResponse };

export async function requireSwipeFamily(): Promise<Access> {
  const familyId = await getOrCreateFamily();
  if (!familyId) {
    return { error: NextResponse.json({ error: "Sign in to use Family Swipe" }, { status: 401 }) };
  }
  const { isPremium } = await getFamilyPremiumStatus(familyId);
  if (!isPremium) {
    return { error: NextResponse.json({ error: "Family Swipe is a Premium feature", premiumRequired: true }, { status: 403 }) };
  }
  return { familyId };
}

export interface SwipeSessionRow {
  memberIds: number[];
}

// Returns the session's voting member ids, or null when the session isn't this family's.
export async function getOwnedSwipeSession(sessionId: string, familyId: string): Promise<SwipeSessionRow | null> {
  const rows = await db.execute({
    sql: "SELECT member_ids FROM swipe_sessions WHERE id = ? AND family_id = ?",
    args: [sessionId, familyId],
  });
  if (rows.rows.length === 0) return null;

  const stored = rows.rows[0].member_ids;
  if (typeof stored === "string") {
    const parsed: unknown = JSON.parse(stored);
    if (Array.isArray(parsed)) return { memberIds: parsed.map(Number) };
  }

  const all = await db.execute({
    sql: "SELECT id FROM members WHERE family_id = ? ORDER BY created_at ASC",
    args: [familyId],
  });
  return { memberIds: all.rows.map((r) => Number(r.id)) };
}

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import db from "@/lib/db";
import { getFamilyPremiumStatus } from "@/lib/premium";
import { getOrCreateFamily } from "@/lib/session";
import { defaultMaxRatingForAge } from "@/lib/ageRating";

const features = new Set(["runtime", "rating", "language", "person"]);
const failure = (error: string, status: number) => NextResponse.json({ error }, { status });

// Test ads only. A claim unlocks a local result filter, never a billing entitlement.
// Use AdMob server-side verification for live reward claims before enabling paid inventory.
async function access(req: NextRequest, claim: boolean) {
  const account = await auth();
  if (!account?.user?.id) return failure("Sign in required.", 401);
  const body = claim ? await req.json().catch(() => null) : Object.fromEntries(req.nextUrl.searchParams);
  const memberId = Number(body?.memberId);
  const sessionId = body?.sessionId;
  if (body?.memberId == null || !Number.isSafeInteger(memberId) || memberId < 0 ||
      typeof sessionId !== "string" || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(sessionId) ||
      (claim && (!features.has(body.feature) || body.mode !== "test"))) {
    return failure("Invalid filter session.", 400);
  }
  const familyId = await getOrCreateFamily();
  if (!familyId) return failure("Account unavailable.", 403);
  if ((await getFamilyPremiumStatus(familyId)).isPremium) return failure("Premium already includes all filters.", 409);
  // Zero is the shared Whole Family screen, never an individual child profile.
  if (memberId !== 0) {
    const profile = (await db.execute({
      sql: "SELECT age, max_rating FROM members WHERE id = ? AND family_id = ?", args: [memberId, familyId],
    })).rows[0];
    if (!profile) return failure("Profile not found.", 404);
    const age = profile.age == null ? null : Number(profile.age);
    if ((age !== null && age < 18) || !["R","NC-17","ALL"].includes(String(profile.max_rating || defaultMaxRatingForAge(age)))) {
      return failure("Ads unavailable for this profile.", 403);
    }
  }
  const day = new Date().toISOString().slice(0, 10);
  if (claim) {
    // Each feature has its own daily slot shared across devices, profiles and sessions.
    await db.execute({
      sql: `INSERT INTO mobile_filter_rewards (family_id, feature, day, member_id, session_id)
            VALUES (?, ?, ?, ?, ?) ON CONFLICT(family_id, feature) DO UPDATE SET
            day = excluded.day, member_id = excluded.member_id, session_id = excluded.session_id
            WHERE mobile_filter_rewards.day < excluded.day`,
      args: [familyId, body.feature, day, memberId, sessionId],
    });
  }
  const rows = (await db.execute({
    sql: "SELECT feature, member_id, session_id FROM mobile_filter_rewards WHERE family_id = ? AND day = ?",
    args: [familyId, day],
  })).rows;
  const unlocked = rows.filter(r => Number(r.member_id) === memberId && r.session_id === sessionId).map(r => r.feature);
  const used = rows.filter(r => !unlocked.includes(r.feature)).map(r => r.feature);
  return NextResponse.json({ day, unlocked, used }, { headers: { "Cache-Control": "private, no-store" } });
}

export function GET(req: NextRequest) { return access(req, false); }
export function POST(req: NextRequest) { return access(req, true); }

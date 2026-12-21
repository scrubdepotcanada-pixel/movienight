import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import db from "@/lib/db";
import { getFamilyPremiumStatus } from "@/lib/premium";
import { getOrCreateFamily } from "@/lib/session";
import { defaultMaxRatingForAge } from "@/lib/ageRating";
import { grantSessionUnlock, sessionUnlocks } from "@/lib/web-rewards";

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
  // Each feature unlocks for one picker session only; a new session needs a new ad. No daily cap.
  const session = `ios:${memberId}:${sessionId.toLowerCase()}`;
  if (claim) await grantSessionUnlock(familyId, session, body.feature);
  const unlocked = [...await sessionUnlocks(familyId, session)].filter((feature) => features.has(feature));
  const used: string[] = [];
  return NextResponse.json({ day, unlocked, used }, { headers: { "Cache-Control": "private, no-store" } });
}

export function GET(req: NextRequest) { return access(req, false); }
export function POST(req: NextRequest) { return access(req, true); }

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import db from "@/lib/db";
import { getFamilyPremiumStatus } from "@/lib/premium";
import { getOrCreateFamily } from "@/lib/session";
import { defaultMaxRatingForAge } from "@/lib/ageRating";
import { claimDailyUnlock, dailyUnlocks, validRewardDay } from "@/lib/web-rewards";

const features = new Set(["runtime", "rating", "language", "person", "session"]);
const failure = (error: string, status: number) => NextResponse.json({ error }, { status });

// "live" claims come from the real AdMob unit in App Store builds, "test" from Google's test ads in
// Debug/simulator builds. A claim unlocks a feature for today, never a billing entitlement.
// Claims are trusted like the client's other choices; AdMob server-side verification could harden this.
async function access(req: NextRequest, claim: boolean) {
  const account = await auth();
  if (!account?.user?.id && !req.cookies.get("guest_family_id")?.value.startsWith("guest_")) return failure("Sign in required.", 401);
  const body = claim ? await req.json().catch(() => null) : Object.fromEntries(req.nextUrl.searchParams);
  const memberId = Number(body?.memberId);
  const sessionId = body?.sessionId;
  if (body?.memberId == null || !Number.isSafeInteger(memberId) || memberId < 0 ||
      typeof sessionId !== "string" || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(sessionId) ||
      (claim && (!features.has(body.feature) || !["test", "live"].includes(body.mode)))) {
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
  // One ad unlocks one feature for the rest of the viewer's local day, shared with the website.
  // Older builds without a local day fall back to the UTC date.
  const day = body.day == null ? new Date().toISOString().slice(0, 10) : body.day;
  if (!validRewardDay(day)) return failure("Invalid day.", 400);
  if (claim && !(await claimDailyUnlock(familyId, body.feature, day))) {
    return failure("DAILY_CAP", 409);
  }
  const unlocked = [...await dailyUnlocks(familyId, day)];
  const used: string[] = [];
  return NextResponse.json({ day, unlocked, used }, { headers: { "Cache-Control": "private, no-store" } });
}

export function GET(req: NextRequest) { return access(req, false); }
export function POST(req: NextRequest) { return access(req, true); }

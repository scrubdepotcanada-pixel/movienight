import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { defaultMaxRatingForAge } from "@/lib/ageRating";
import { getFamilyPremiumStatus } from "@/lib/premium";
import { getOrCreateFamily } from "@/lib/session";
import { REWARDED_ADS_ENABLED } from "@/lib/web-ads";
import { claimDailyUnlock, dailyUnlocks, REWARD_FEATURES, validRewardDay, type RewardFeature } from "@/lib/web-rewards";

const noStore = { "Cache-Control": "private, no-store" };
const failure = (error: string, status: number, extra: Record<string, unknown> = {}) =>
  NextResponse.json({ error, ...extra }, { status, headers: noStore });
const ADULT_RATINGS = ["R", "NC-17", "ALL"];

// Website rewarded ads: one ad unlocks one feature for the rest of the viewer's local day.
// Web rewarded ads have no server-side verification, so a claim is trusted like any other client choice.
async function access(req: NextRequest, claim: boolean) {
  const body = claim ? await req.json().catch(() => null) : Object.fromEntries(req.nextUrl.searchParams);
  const day = body?.day;
  if (!validRewardDay(day) || (claim && !REWARD_FEATURES.includes(body.feature))) {
    return failure("Invalid day.", 400);
  }
  const familyId = await getOrCreateFamily();
  if (!familyId) return failure("Session unavailable.", 403);
  if ((await getFamilyPremiumStatus(familyId)).isPremium) return failure("Premium already includes everything.", 409);

  if (claim) {
    // Sample ads never unlock anything: claims are refused until a real rewarded ad unit is configured.
    if (!REWARDED_ADS_ENABLED) return failure("Rewarded ads are not enabled.", 403);
    // Ads are never shown on a child's own profile. Guests and the Whole Family screen pick an adult or family audience.
    const memberId = body.memberId == null ? null : Number(body.memberId);
    if (memberId !== null) {
      if (!Number.isSafeInteger(memberId) || memberId < 0) return failure("Invalid profile.", 400);
      const profile = (await db.execute({
        sql: "SELECT age, max_rating FROM members WHERE id = ? AND family_id = ?", args: [memberId, familyId],
      })).rows[0];
      if (!profile) return failure("Profile not found.", 404);
      const age = profile.age == null ? null : Number(profile.age);
      if ((age !== null && age < 18) || !ADULT_RATINGS.includes(String(profile.max_rating || defaultMaxRatingForAge(age)))) {
        return failure("Ads unavailable for this profile.", 403);
      }
    } else if (body.audience !== "adult" && body.audience !== "family") {
      return failure("Ads unavailable for this audience.", 403);
    }
    if (!(await claimDailyUnlock(familyId, body.feature as RewardFeature, day))) {
      return failure("DAILY_CAP", 409, { unlocked: [...await dailyUnlocks(familyId, day)] });
    }
  }
  const unlocked = [...await dailyUnlocks(familyId, day)];
  return NextResponse.json({ day, unlocked }, { headers: noStore });
}

export function GET(req: NextRequest) { return access(req, false); }
export function POST(req: NextRequest) { return access(req, true); }

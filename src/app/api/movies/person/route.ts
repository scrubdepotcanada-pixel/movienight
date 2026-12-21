import { NextRequest, NextResponse } from "next/server";
import { getOrCreateFamily } from "@/lib/session";
import { getFamilyPremiumStatus } from "@/lib/premium";
import { sessionUnlocks } from "@/lib/web-rewards";
import { getPersonMovies, enrichWithCertifications } from "@/lib/tmdb";
import { getMemberRestrictions } from "@/lib/member";
import { isMovieAllowed } from "@/lib/ageRating";

export async function GET(req: NextRequest) {
  const familyId = await getOrCreateFamily();
  if (!familyId) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const premium = await getFamilyPremiumStatus(familyId);
  const unlocked = premium.isPremium ? null : await sessionUnlocks(familyId, req.nextUrl.searchParams.get("rewardSession"));
  if (unlocked && !unlocked.has("person")) {
    return NextResponse.json({ error: "PREMIUM_REQUIRED", message: "Upgrade to explore filmographies" }, { status: 403 });
  }

  const personId = req.nextUrl.searchParams.get("personId");
  if (!personId) return NextResponse.json({ error: "personId required" }, { status: 400 });

  const memberId = req.nextUrl.searchParams.get("memberId");
  const { maxRating } = memberId ? await getMemberRestrictions(memberId) : { maxRating: null };

  const locale = req.cookies.get("locale")?.value;
  const movies = await getPersonMovies(Number(personId), locale);
  const enriched = await enrichWithCertifications(movies.slice(0, 12), locale);
  const allowed = enriched.filter((m) => isMovieAllowed(m.certification, maxRating));

  return NextResponse.json(allowed);
}

import { NextRequest, NextResponse } from "next/server";
import { translated } from "@/lib/locales";
import { getRequestWatchRegion } from "@/lib/server-watch-region";
import { HOME_TABS, homeFeed, type HomeTab } from "@/lib/home-feed";
import type { MaxRating } from "@/lib/ageRating";

const RATINGS = new Set(["G", "PG", "PG-13", "R", "NC-17", "ALL"]);

/**
 * Home screen feed: GET /api/home?tab=for-you|movies|shows|theaters&maxRating=PG&seed=movie:27205
 * Without maxRating the feed is family-safe (PG). `seed` personalizes "For you".
 */
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const tab = (HOME_TABS as readonly string[]).includes(params.get("tab") ?? "") ? params.get("tab") as HomeTab : "for-you";
  const ratingParam = params.get("maxRating") ?? "PG";
  const maxRating = (RATINGS.has(ratingParam) ? ratingParam : "PG") as MaxRating;
  const seedMatch = /^(movie|show):(\d{1,9})$/.exec(params.get("seed") ?? "");
  const seed = seedMatch ? { kind: seedMatch[1] as "movie" | "show", id: Number(seedMatch[2]) } : null;
  const language = params.get("lang");
  const locale = translated(language) ? language : req.cookies.get("locale")?.value;
  const region = await getRequestWatchRegion(req);

  const feed = await homeFeed(tab, { region, maxRating, seed, locale });
  return NextResponse.json({ ...feed, region }, {
    // Region and age cap differ per viewer, so only the browser or app may cache it.
    headers: { "Cache-Control": "private, max-age=600", Vary: "Cookie" },
  });
}

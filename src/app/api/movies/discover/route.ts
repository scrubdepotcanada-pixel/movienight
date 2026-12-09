import { watchRegion as selectedWatchRegion, WATCH_REGION_COOKIE } from "@/lib/watch-region";
import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { isReleased, hasWatchOptions } from "@/lib/recommendation-ranking";
import { matchesProvider } from "@/lib/provider-label";
import { getOrCreateFamily } from "@/lib/session";
import { getFamilyPremiumStatus } from "@/lib/premium";
import { discoverMovies, enrichWithCertifications, getGenreId, getMovieDetails, getWatchProviders } from "@/lib/tmdb";
import { getMemberRestrictions } from "@/lib/member";
import { isMovieAllowed, type MaxRating } from "@/lib/ageRating";

const VALID_RATINGS = new Set(["G", "PG", "PG-13", "R", "NC-17"]);

export async function GET(req: NextRequest) {
  const familyId = await getOrCreateFamily();

  const locale = req.cookies.get("locale")?.value;
  const genreName = req.nextUrl.searchParams.get("genre") || undefined;
  const minYear = Number(req.nextUrl.searchParams.get("minYear"));
  const decade = req.nextUrl.searchParams.get("decade") || undefined;
  const minRating = req.nextUrl.searchParams.get("minRating");
  const maxRuntime = req.nextUrl.searchParams.get("maxRuntime");
  const providerId = req.nextUrl.searchParams.get("providerId");
  const providerName = req.nextUrl.searchParams.get("providerName") || undefined;
  const personId = req.nextUrl.searchParams.get("personId");
  const originCountry = req.nextUrl.searchParams.get("originCountry");
  if (originCountry && originCountry !== "IR") return NextResponse.json({ error: "Unsupported cinema filter" }, { status: 400 });
  const language = req.nextUrl.searchParams.get("language") || undefined;
  const languageName = req.nextUrl.searchParams.get("languageName") || undefined;
  const excludeIdsParam = req.nextUrl.searchParams.get("excludeIds");
  const excludeIds = new Set(
    excludeIdsParam ? excludeIdsParam.split(",").map(Number).filter((n) => Number.isFinite(n)) : []
  );

  // The one-service filter is available to guests and free accounts.
  const hasPremiumFilter = decade || minRating || maxRuntime || personId || language || originCountry;
  if (hasPremiumFilter && (!familyId || !(await getFamilyPremiumStatus(familyId)).isPremium)) {
    return NextResponse.json({ error: "PREMIUM_REQUIRED", message: "Upgrade to use advanced filters" }, { status: 403 });
  }
  const watchRegion = selectedWatchRegion(req.cookies.get(WATCH_REGION_COOKIE)?.value);

  // Rating caps win over every filter, same as every other recommendation
  // route — a filter can never surface a title above a member's cap.
  const memberId = req.nextUrl.searchParams.get("memberId");
  const guestMaxRatingParam = req.nextUrl.searchParams.get("guestMaxRating");
  let maxRating: MaxRating | null = VALID_RATINGS.has(guestMaxRatingParam || "") ? (guestMaxRatingParam as MaxRating) : null;
  if (memberId) {
    if (!familyId) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    const member = await db.execute({
      sql: "SELECT id FROM members WHERE id = ? AND family_id = ?",
      args: [memberId, familyId],
    });
    if (!member.rows.length) return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    const restrictions = await getMemberRestrictions(memberId);
    maxRating = restrictions.maxRating;
  }

  const filters = {
    genre: genreName ? getGenreId(genreName) : undefined,
    decade,
    minYear: Number.isInteger(minYear) && minYear > 1800 ? minYear : undefined,
    minRating: minRating ? Number(minRating) : undefined,
    maxRuntime: maxRuntime ? Number(maxRuntime) : undefined,
    providerId: providerId ? Number(providerId) : undefined,
    personId: personId ? Number(personId) : undefined,
    language,
    originCountry: originCountry === "IR" ? "IR" as const : undefined,
    watchRegion,
    minVoteCount: 100,
    monetizationTypes: providerId ? "flatrate" : undefined,
    sortBy: "vote_count.desc",
    maxRating: maxRating || undefined,
  };
  const pages = originCountry || language === "fa" ? [1, 2] : [1];
  const batches = await Promise.all(pages.map((page) => discoverMovies(filters, locale, page)));
  const movies = [...new Map(batches.flat().map((movie) => [movie.id, movie])).values()];

  const qualifying = movies.filter((movie) =>
    movie.poster_path && isReleased(movie.release_date) && (movie.vote_count ?? 0) >= 100 && !excludeIds.has(movie.id),
  );
  const rated = await enrichWithCertifications(qualifying, locale);
  const allowed = rated.filter((movie) => isMovieAllowed(movie.certification, maxRating));
  const matches = await Promise.all(allowed.map(async (movie) => {
    const [providers, details] = await Promise.all([
      getWatchProviders(movie.id, watchRegion),
      maxRuntime ? getMovieDetails(movie.id, locale) : null,
    ]);
    if (!hasWatchOptions(providers)) return null;
    if (providerId && !providers.flatrate?.some((provider) => matchesProvider(provider, Number(providerId)))) return null;
    if (maxRuntime && (!details?.runtime || details.runtime > Number(maxRuntime))) return null;

    const criteria = [
      originCountry === "IR" ? "Iranian cinema" : null,
      language === "fa" ? "Persian-language" : languageName ? `${languageName}-language` : null,
      minRating ? `rated ${minRating}+` : null,
      details?.runtime ? `${details.runtime} minutes` : null,
      genreName,
      decade ? `from the ${decade}s` : null,
    ].filter(Boolean);
    const reason = criteria.length ? `Matches your filters · ${criteria.join(" · ")}`
      : `Audience rating ${movie.vote_average.toFixed(1)}/10 from ${movie.vote_count?.toLocaleString("en-US")} votes${providerName ? ` · ${providerName}` : ""}`;
    return { ...movie, runtime: details?.runtime, reason, providers, recommendationSource: "catalog" };
  }));

  return NextResponse.json({ movies: matches.filter(Boolean).slice(0, 12) });
}

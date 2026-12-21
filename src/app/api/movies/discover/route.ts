import { isVerifiedMovieLanguage, MOVIE_LANGUAGES, normalizeMovieLanguage } from "@/lib/movie-languages";
import { getRequestWatchRegion } from "@/lib/server-watch-region";
import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { isReleased, hasWatchOptions } from "@/lib/recommendation-ranking";
import { matchesProvider } from "@/lib/provider-label";
import { getOrCreateFamily } from "@/lib/session";
import { getFamilyPremiumStatus } from "@/lib/premium";
import { sessionUnlocks } from "@/lib/web-rewards";
import { discoverMovies, enrichWithCertifications, getGenreId, getMovieDetails, getWatchProviders, type Movie } from "@/lib/tmdb";
import { getMemberRestrictions } from "@/lib/member";
import { isMovieAllowed, type MaxRating } from "@/lib/ageRating";

const RESULT_LIMIT = 12;
const MAX_LANGUAGE_PAGES = 6;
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
  const requestedLanguage = normalizeMovieLanguage(req.nextUrl.searchParams.get("language"));
  const language = MOVIE_LANGUAGES.find((entry) => entry.code === requestedLanguage);
  if (requestedLanguage && !language) return NextResponse.json({ error: "Unsupported language" }, { status: 400 });
  const excludeIdsParam = req.nextUrl.searchParams.get("excludeIds");
  const excludeIds = new Set(
    excludeIdsParam ? excludeIdsParam.split(",").map(Number).filter((n) => Number.isFinite(n)) : []
  );

  // The one-service filter is available to guests and free accounts.
  const hasPremiumFilter = decade || minRating || maxRuntime || personId || language || originCountry;
  if (hasPremiumFilter && (!familyId || !(await getFamilyPremiumStatus(familyId)).isPremium)) {
    // Free visitors can use a filter they unlocked for this picker session with a rewarded ad.
    const needed = [minRating && "rating", maxRuntime && "runtime", (language || originCountry) && "language", personId && "person", decade && "decade"]
      .filter((feature): feature is string => Boolean(feature));
    const unlocked = familyId ? await sessionUnlocks(familyId, req.nextUrl.searchParams.get("rewardSession")) : new Set<string>();
    if (!needed.every((feature) => unlocked.has(feature))) return NextResponse.json({ error: "PREMIUM_REQUIRED", message: "Upgrade to use advanced filters" }, { status: 403 });
  }
  const watchRegion = await getRequestWatchRegion(req);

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

  const minVoteCount = language ? 0 : 100;
  const filters = {
    genre: genreName ? getGenreId(genreName) : undefined,
    decade,
    minYear: Number.isInteger(minYear) && minYear > 1800 ? minYear : undefined,
    minRating: minRating ? Number(minRating) : undefined,
    maxRuntime: maxRuntime ? Number(maxRuntime) : undefined,
    providerId: providerId ? Number(providerId) : undefined,
    personId: personId ? Number(personId) : undefined,
    language: language?.code,
    originCountry: originCountry === "IR" ? "IR" as const : undefined,
    watchRegion,
    minVoteCount,
    monetizationTypes: providerId ? "flatrate" : undefined,
    sortBy: "vote_count.desc",
    maxRating: maxRating || undefined,
  };
  const searchSources = [{ filters, hasMore: true, optional: false }];
  if (language && !providerId) {
    searchSources.unshift({ filters: { ...filters, monetizationTypes: "flatrate" }, hasMore: true, optional: true });
  }

  const checkedIds = new Set<number>();
  async function verifyMovies(movies: Movie[]) {
    const qualifying = movies.filter((movie) =>
      !checkedIds.has(movie.id) && movie.poster_path && isReleased(movie.release_date) && (movie.vote_count ?? 0) >= minVoteCount && !excludeIds.has(movie.id)
      && (!language || normalizeMovieLanguage(movie.original_language) === language.code),
    );
    qualifying.forEach((movie) => checkedIds.add(movie.id));
    const candidates = language || maxRuntime ? qualifying : await enrichWithCertifications(qualifying, locale);
    const matches = await Promise.all(candidates.map(async (movie) => {
      const details = language || maxRuntime ? await getMovieDetails(movie.id, locale).catch(() => null) : null;
      if (language && (!details || !isVerifiedMovieLanguage(details, language.code))) return null;
      const certification = details?.certification ?? movie.certification;
      if (!isMovieAllowed(certification, maxRating)) return null;
      const providers = await getWatchProviders(movie.id, watchRegion);
      if (!hasWatchOptions(providers)) return null;
      if (providerId && !providers.flatrate?.some((provider) => matchesProvider(provider, Number(providerId)))) return null;
      if (maxRuntime && (!details?.runtime || details.runtime > Number(maxRuntime))) return null;

      const criteria = [
        originCountry === "IR" ? "Iranian cinema" : null,
        language ? `Original language: ${language.name}` : null,
        minRating ? `rated ${minRating}+` : null,
        details?.runtime ? `${details.runtime} minutes` : null,
        genreName,
        decade ? `from the ${decade}s` : null,
      ].filter(Boolean);
      const reason = criteria.length ? `Matches your filters · ${criteria.join(" · ")}`
        : `Audience rating ${movie.vote_average.toFixed(1)}/10 from ${movie.vote_count?.toLocaleString("en-US")} votes${providerName ? ` · ${providerName}` : ""}`;
      return {
        ...movie,
        certification,
        original_language: details?.original_language ?? movie.original_language,
        original_title: details?.original_title ?? movie.original_title,
        spoken_languages: details?.spoken_languages,
        runtime: details?.runtime,
        reason, providers, recommendationSource: "catalog",
      };
    }));

    return matches.filter((movie) => movie !== null);
  }

  const maxPages = originCountry || language ? MAX_LANGUAGE_PAGES : 1;
  const verified: Awaited<ReturnType<typeof verifyMovies>> = [];
  for (let page = 1; page <= maxPages && !req.signal.aborted; page += 2) {
    const sources = searchSources.filter((source) => source.hasMore);
    if (!sources.length) break;
    const pageNumbers = page + 1 <= maxPages ? [page, page + 1] : [page];
    const batches = await Promise.all(sources.map(async (source) => {
      const results = await Promise.all(pageNumbers.map(async (number) => {
        const request = discoverMovies(source.filters, locale, number);
        return source.optional ? request.catch(() => []) : request;
      }));
      source.hasMore = (results.at(-1)?.length ?? 0) === 20;
      return results.flat();
    }));
    const movies = [...new Map(batches.flat().map((movie) => [movie.id, movie])).values()];
    verified.push(...await verifyMovies(movies));
    const needsSubscriptionMatches = language && !providerId && searchSources[0].hasMore
      && verified.filter((movie) => movie.providers.flatrate?.length).length < RESULT_LIMIT;
    if (verified.length >= RESULT_LIMIT && !needsSubscriptionMatches) break;
  }

  if (language) {
    const countSpoken = (movie: (typeof verified)[number]) =>
      new Set(movie.spoken_languages?.map((entry) => normalizeMovieLanguage(entry.iso_639_1)).filter(Boolean)).size;
    verified.sort((a, b) => {
      const subscriptionOrder = Number(Boolean(b.providers.flatrate?.length)) - Number(Boolean(a.providers.flatrate?.length));
      return subscriptionOrder || Number(countSpoken(a) > 1) - Number(countSpoken(b) > 1);
    });
  }
  return NextResponse.json({ movies: verified.slice(0, RESULT_LIMIT) });
}

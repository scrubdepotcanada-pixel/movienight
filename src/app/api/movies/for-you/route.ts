import { GENRES } from "@/lib/genres";
import { auth } from "@/auth";
import { getFamilyPremiumStatus } from "@/lib/premium";
import { getSeedMatches, hasWatchOptions, movieMatchesSelection, rankMovieRecommendations, type MovieSeed, type RankedMovie, type RecommendationSource } from "@/lib/recommendation-ranking";
import { recommendationResponse } from "@/lib/recommendation-response";
import type { RecommendationStage } from "@/lib/recommendation-progress";
import { matchesProvider } from "@/lib/provider-label";
import { getRequestWatchRegion } from "@/lib/server-watch-region";
import { translated } from "@/lib/locales";
import { NextRequest, NextResponse } from "next/server";
import { seedDetails, resolveAISuggestions, getWatchProviders, discoverMovies, getMovieCertification, type Movie } from "@/lib/tmdb";
import { getForYouAI } from "@/lib/openai";
import { getMemberRestrictions } from "@/lib/member";
import { isMovieAllowed } from "@/lib/ageRating";
import db from "@/lib/db";

const DEFAULT_RATING = 5; // explicit picks with no star rating supplied are assumed loved
const VALID_RATINGS = new Set(["G", "PG", "PG-13", "R", "NC-17"]);

const HORROR_GENRE_ID = 27;

export function POST(req: NextRequest) {
  return recommendationResponse(req, (progress, canceled, partial) => recommend(req, progress, canceled, partial));
}

async function recommend(req: NextRequest, progress: (stage: RecommendationStage) => void, canceled: () => boolean, partial: (data: object) => void = () => {}) {
  const { refreshOnly = false, movieTitles, moviePicks, memberId, category = "for-you", genreName, minDecade, guestMaxRating, providerId, preferredProviderIds, excludeIds: clientExcludeIds, shownIds: clientShownIds, excludeTitles: clientExcludeTitles } = await req.json();

  progress(0);
  const picks: MovieSeed[] = Array.isArray(moviePicks) && moviePicks.length > 0
    ? moviePicks.map((p: { title: string; rating?: number; tmdbId?: number }) => ({
        title: String(p.title),
        tmdbId: typeof p.tmdbId === "number" && Number.isSafeInteger(p.tmdbId) && p.tmdbId > 0 ? p.tmdbId : undefined,
        rating: Math.min(5, Math.max(1, Number(p.rating) || DEFAULT_RATING)),
      }))
    : Array.isArray(movieTitles)
      ? movieTitles.map((t: string) => ({ title: t, rating: DEFAULT_RATING }))
      : [];

  if (picks.length < 3) {
    return NextResponse.json({ error: "Need at least 3 movie titles" }, { status: 400 });
  }

  const identity = (await auth())?.user?.id;
  const account = identity ? await db.execute({
    sql: "SELECT id FROM families WHERE google_id = ?",
    args: [identity],
  }) : null;
  const guest = !identity && memberId ? req.cookies.get("guest_family_id")?.value : null;
  const familyId = guest?.startsWith("guest_") ? (await db.execute({
    sql: "SELECT id FROM families WHERE id = ? AND google_id IS NULL", args: [guest],
  })).rows[0]?.id : account?.rows[0]?.id;
  if (memberId && typeof familyId !== "string") return NextResponse.json({ error: "Sign in to use a profile" }, { status: 401 });
  // Profile check and Premium status at the same time, so the AI request starts sooner.
  const [member, premium] = await Promise.all([
    memberId ? db.execute({ sql: "SELECT id FROM members WHERE id = ? AND family_id = ?", args: [memberId, familyId as string] }) : null,
    typeof familyId === "string" ? getFamilyPremiumStatus(familyId) : null,
  ]);
  if (member && !member.rows.length) return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  const language = req.nextUrl.searchParams.get("lang");
  const locale = translated(language) ? language : req.cookies.get("locale")?.value;

  let maxRating = VALID_RATINGS.has(guestMaxRating) ? guestMaxRating : null;
  let watchedTitles: string[] = [];
  // Guests have no DB — the client tracks their own session's dislikes/
  // already-watched titles and sends them here so this exclusion isn't
  // empty for every guest request the way it used to be.
  let dislikedTitles: string[] = Array.isArray(clientExcludeTitles) ? clientExcludeTitles.map(String) : [];
  let excludeIds = new Set<number>(Array.isArray(clientExcludeIds) ? clientExcludeIds.map(Number) : []);
  const shownIds = new Set<number>(Array.isArray(clientShownIds) ? clientShownIds.map(Number) : []);
  const allLikedMovies: MovieSeed[] = [...picks];

  if (memberId) {
    const [restrictions, watchedRows, dislikedRows, likedRows] = await Promise.all([
      getMemberRestrictions(memberId),
      db.execute({ sql: "SELECT tmdb_id, title FROM watched_movies WHERE member_id = ? AND content_type = 'movie'", args: [memberId] }),
      db.execute({ sql: "SELECT tmdb_id, title FROM disliked_movies WHERE member_id = ? AND content_type = 'movie'", args: [memberId] }),
      db.execute({ sql: "SELECT DISTINCT title, rating FROM liked_movies WHERE member_id = ? AND content_type = 'movie' ORDER BY created_at DESC", args: [memberId] }),
    ]);
    maxRating = restrictions.maxRating;
    watchedTitles = watchedRows.rows.map((r) => String(r.title));
    dislikedTitles = [...dislikedTitles, ...dislikedRows.rows.map((r) => String(r.title))];
    excludeIds = new Set([
      ...excludeIds,
      ...watchedRows.rows.map((r) => Number(r.tmdb_id)),
      ...dislikedRows.rows.map((r) => Number(r.tmdb_id)),
    ]);
    const seen = new Set(picks.map((p) => p.title.toLowerCase()));
    for (const row of likedRows.rows) {
      const title = String(row.title);
      if (seen.has(title.toLowerCase())) continue;
      seen.add(title.toLowerCase());
      allLikedMovies.push({ title, rating: row.rating != null ? Number(row.rating) : 4 });
    }
  }

  const serviceId = Number(providerId);
  const serviceFilter = Number.isSafeInteger(serviceId) && serviceId > 0;
  const preferred: number[] = Array.isArray(preferredProviderIds) ? preferredProviderIds.map(Number).filter(Number.isSafeInteger).slice(0, 25) : [];
  const region = await getRequestWatchRegion(req);
  const minYear = minDecade ? Number(minDecade) : null;
  const genreId = /^\d+$/.test(category) ? Number(category) : null;
  const familySafe = maxRating === "G" || maxRating === "PG" || genreId === 10751;
  if (genreId === 10751 && !["G", "PG"].includes(maxRating ?? "")) maxRating = "PG";
  const today = new Date().toISOString().slice(0, 10);
  const currentPicks = picks.slice(0, 5);

  const limit = premium?.isPremium ? 30 : 20;
  const detailsRequest = Promise.all(currentPicks.map(p=>p.tmdbId ? seedDetails(p.tmdbId).catch(()=>null) : null));
  const relatedRequest = getSeedMatches(currentPicks, locale);
  const aiStarted = performance.now();
  // The AI runs while related titles are checked, so those can go out first (streaming clients only).
  const aiRequest = getForYouAI(allLikedMovies, watchedTitles, dislikedTitles, maxRating, genreName, minDecade, req.signal, currentPicks)
    .then(async (suggestions) => ({ suggestions, finished: performance.now(), modelMovies: await resolveAISuggestions(suggestions, locale) }));
  const related = await relatedRequest;
  const excludedTitles = new Set(
    [...allLikedMovies.map((m) => m.title), ...watchedTitles, ...dislikedTitles].map((title) => title.trim().toLowerCase())
  );
  const seen = new Set<number>([...excludeIds, ...currentPicks.flatMap((pick) => pick.tmdbId ? [pick.tmdbId] : [])]);
  const selectable = (movie: Movie) =>
    !seen.has(movie.id) && !excludedTitles.has(movie.title.trim().toLowerCase()) &&
    movie.vote_average >= 6 && (movie.vote_count ?? 0) >= 100 && movieMatchesSelection(movie, minYear, null, today) &&
    // G/PG audiences: a PG certification alone lets horror through, so drop the genre for picks and locked previews alike.
    !(familySafe && movie.genre_ids?.includes(HORROR_GENRE_ID));
  const matchesGenre = (movie: RankedMovie) => !genreId || Boolean(movie.genre_ids?.includes(genreId));
  const fresh = (movie: RankedMovie) => !shownIds.has(movie.id);

  // Early picks: related titles that already pass the age cap and have watch options.
  // Nothing unchecked is ever sent. The AI picks follow in the final result.
  const quick = related.filter((movie) => !seen.has(movie.id) && !excludedTitles.has(movie.title.trim().toLowerCase()) &&
    movie.vote_average >= 6 && (movie.vote_count ?? 0) >= 100 && movieMatchesSelection(movie, minYear, null, today) &&
    !(familySafe && movie.genre_ids?.includes(HORROR_GENRE_ID)));
  const quickChecked = (await Promise.all(quick.map(async (movie): Promise<RankedMovie | null> => {
    const certification = movie.certification ?? await getMovieCertification(movie.id, locale);
    if (!isMovieAllowed(certification, maxRating)) return null;
    const providers = await getWatchProviders(movie.id, region);
    if (!hasWatchOptions(providers)) return null;
    if (serviceFilter && !providers.flatrate?.some((provider) => matchesProvider(provider, serviceId))) return null;
    return { ...movie, certification, providers, reason: movie.reason || `Rated ${certification}` };
  }))).filter((movie): movie is RankedMovie => movie !== null);
  // A related title can come from more than one pick; send each once (app lists need unique titles).
  const uniqueQuick = [...new Map(quickChecked.map((m) => [m.id, m])).values()];
  const early = rankMovieRecommendations(uniqueQuick.filter((m) => fresh(m) && matchesGenre(m)), preferred).slice(0, limit);
  if (early.length >= 6 && !canceled()) partial({ movies: early, region, limit });

  const { suggestions, finished: tmdbStarted, modelMovies } = await aiRequest;
  if (canceled()) return new Response(null, { status: 499 });
  progress(1);
  const modelEligible = modelMovies.filter((movie) => selectable(movie) && isMovieAllowed(movie.certification, maxRating));

  async function checkCandidates(candidates: (Movie & { recommendationSource: RecommendationSource })[]) {
    const unique = candidates.filter((movie) => {
      if (!selectable(movie)) return false;
      seen.add(movie.id);
      return true;
    });
    const checked = await Promise.all(unique.map(async (movie): Promise<RankedMovie | null> => {
      const certification = movie.certification ?? await getMovieCertification(movie.id, locale);
      if (!isMovieAllowed(certification, maxRating)) return null;
      const providers = await getWatchProviders(movie.id, region);
      if (!hasWatchOptions(providers)) return null;
      if (serviceFilter && !providers.flatrate?.some((provider) => matchesProvider(provider, serviceId))) return null;
      const reason = movie.reason || `Rated ${certification} · audience score ${movie.vote_average.toFixed(1)}/10 from ${movie.vote_count?.toLocaleString("en-US")} votes`;
      return { ...movie, certification, reason, providers };
    }));
    return checked.filter((movie): movie is RankedMovie => movie !== null);
  }

  let eligible = await checkCandidates([
    ...modelEligible.map((movie) => ({ ...movie, recommendationSource: "ai" as const })),
    ...related,
  ]);

  const onPreferred = (m:RankedMovie) => !preferred.length || serviceFilter ||
    Boolean(m.providers.flatrate?.some(p=>preferred.some(id=>matchesProvider(p,id))));
  if (eligible.filter((movie) => fresh(movie) && matchesGenre(movie) && onPreferred(movie)).length < 30 && !canceled()) {
    const catalogGenre = genreId || (familySafe ? 10751 : undefined);
    const filters = {
      ...(serviceFilter && { providerId: serviceId, watchRegion: region, monetizationTypes: "flatrate" }),
      minYear: minYear || undefined,
      minVoteCount: 100, minRating: 6,
      sortBy: "vote_count.desc",
      maxRating: maxRating || undefined,
    };
    const pages = await Promise.all([
      ...(!serviceFilter ? preferred.slice(0,5).flatMap(providerId=>[1,2].map(page=>discoverMovies({...filters,genre:catalogGenre,providerId,watchRegion:region,monetizationTypes:"flatrate"},locale,page).catch(()=>[]))) : []),
      discoverMovies({ ...filters, genre: catalogGenre }, locale, 1).catch(() => []),
      discoverMovies({ ...filters, genre: catalogGenre }, locale, 2).catch(() => []),
      ...(genreId && genreId !== 10751
        ? [discoverMovies({ ...filters, genre: familySafe ? 10751 : undefined }, locale).catch(() => [])]
        : []),
    ]);
    eligible = [...eligible, ...await checkCandidates(
      pages.flat().map((movie) => ({ ...movie, recommendationSource: "catalog" as const })),
    )];
  }

  const ordered = rankMovieRecommendations(eligible, preferred);
  const newExact = ordered.filter((movie) => fresh(movie) && matchesGenre(movie));

  const matched = newExact.filter(onPreferred).length >= limit ? newExact : ordered.filter(fresh);
  // Preserve the source of each match. Rotate among seeds within the same
  // availability tier instead of relabelling movies to manufacture variety.
  const pool = [...matched, ...ordered.filter(m=>!fresh(m))];
  const seedIndex = (m:RankedMovie) => currentPicks.findIndex(p=>
    m.reason?.startsWith("Like "+p.title+":") || m.reason==="Recommended for fans of "+p.title || m.reason==="Listed as similar to "+p.title);
  const details=await detailsRequest;
  const themes: [RegExp,string][] = [
    [/\b(music|musical|musician|song|singer|singing|guitar)\b/i,"music drives the story"],
    [/\b(friendship|friendships|friends|best friend)\b/i,"friendship is a central theme"],
    [/\b(rescue|rescues|rescuing|save the world)\b/i,"a rescue is at stake"],
    [/\b(spacecraft|astronaut|planet|outer space)\b/i,"the adventure reaches beyond Earth"],
    [/\b(superhero|superheroes|superpowers)\b/i,"extraordinary powers complicate everyday life"],
    [/\b(wizard|witch|magic|magical|spell)\b/i,"magic changes the rules"],
    [/\b(murder|detective|investigation)\b/i,"there’s a crime to unravel"],
    [/\b(parents|father|mother|daughter|son|family)\b/i,"family ties shape the story"],
  ];
  const commonTheme=(m:RankedMovie,i:number)=>themes.find(([pattern])=>pattern.test(details[i]?.overview || "") && pattern.test(m.overview || ""))?.[1];
  const matchStrength=(m:RankedMovie,i:number)=> (m.recommendationSource==="ai" ? 3 : 0)
    + (commonTheme(m,i) ? 2 : 0) + (details[i]?.genres.filter(g=>m.genre_ids?.includes(g)).length || 0)
    + m.vote_average;
  const balanced: RankedMovie[]=[];
  for (const available of [true,false]) {
    const tier=pool.filter(m=>onPreferred(m)===available);
    const queues=currentPicks.map((_,i)=>tier.filter(m=>seedIndex(m)===i).sort((a,b)=>matchStrength(b,i)-matchStrength(a,i)));
    // AI picks the model didn't tie to one pick still match the person, so they rotate in with the rest.
    queues.push(tier.filter(m=>seedIndex(m)<0 && m.recommendationSource==="ai"));
    // The AI picks (built from this person's picks, ratings and history) come first, one per pick in turn,
    // then the related titles in the same rotation.
    for (const ai of [true,false]) {
      const passes=queues.map(q=>q.filter(m=>(m.recommendationSource==="ai")===ai));
      while (passes.some(q=>q.length)) {
        for (const queue of passes) {
          const next=queue.shift();
          if (next) balanced.push(next);
        }
      }
    }
    balanced.push(...tier.filter(m=>seedIndex(m)<0 && m.recommendationSource!=="ai"));
  }

  const describe = (m:RankedMovie) => {
    if (translated(language) || m.recommendationSource==="ai") return m;
    const genres=GENRES.filter(g=>m.genre_ids?.includes(g.id)).slice(0,2).map(g=>g.name.toLowerCase()).join(" / ");
    const info=[genres, m.release_date.slice(0,4), "★ "+m.vote_average.toFixed(1)].filter(Boolean).join(" · ");
    const index=seedIndex(m);
    const seed=currentPicks[index];
    const shared=GENRES.filter(g=>m.genre_ids?.includes(g.id) && details[index]?.genres.includes(g.id));
    const sharedName=shared.slice(0,2).map(g=>g.name.toLowerCase()).join(" and ");
    const theme=commonTheme(m,index);
    const reason = !seed ? info+" from "+m.vote_count?.toLocaleString("en-US")+" votes" :
      theme ? "As in "+seed.title+", "+theme+"." :
      shared.some(g=>g.id===10751) ? "A family pick for fans of "+seed.title+" · "+genres :
      shared.length>1 ? "Like "+seed.title+", this blends "+sharedName+"." :
      sharedName ? "If you liked "+seed.title+", try this "+sharedName+" pick from "+m.release_date.slice(0,4)+"." :
      (m.reason?.startsWith("Listed") ? "Similar to " : "Recommended for fans of ")+seed.title+" · "+info;
    return {...m,reason};
  };
  const movies=balanced.slice(0,limit).map(describe);
  // When all top matches are on the selected subscriptions, widening should
  // still sample the rest of the catalog without increasing the visible limit.
  const alternatives=preferred.length && !serviceFilter && movies.every(onPreferred)
    ? balanced.slice(limit).filter(m=>!onPreferred(m) && fresh(m) && matchesGenre(m)).slice(0,5).map(describe) : [];
  const broadenedGenre = movies.some((movie) => !matchesGenre(movie));
  const reusedCount = movies.filter((movie) => !fresh(movie)).length;
  const previews = premium?.isPremium ? [] : balanced.slice(limit)
    .filter(m=>fresh(m) && onPreferred(m) && m.poster_path && (broadenedGenre || matchesGenre(m)))
    .slice(0,10).map((m)=>({poster:m.poster_path}));
  const extraPickCount = previews.length;
  const counts: Record<RecommendationSource, number> = { ai: 0, related: 0, catalog: 0 };
  for (const movie of movies) counts[movie.recommendationSource]++;

  if (canceled()) return new Response(null, { status: 499 });
  progress(2);
  const dbStarted = performance.now();
  if (memberId && !canceled()) {
    await db.batch([
      ...(refreshOnly ? [] : picks).map((pick) => ({
        sql: "INSERT INTO liked_movies (member_id, title, category, rating, content_type) VALUES (?, ?, ?, ?, 'movie')",
        args: [memberId, pick.title, category, pick.rating],
      })),
      {
        sql: "UPDATE recommendations SET is_active = 0 WHERE member_id = ? AND category = ? AND content_type = 'movie'",
        args: [memberId, category],
      },
      ...movies.map((movie) => ({
        sql: `INSERT INTO recommendations (member_id, tmdb_id, title, poster_path, vote_average, certification, overview, release_date, category, content_type, reason)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'movie', ?)`,
        args: [memberId, movie.id, movie.title, movie.poster_path, movie.vote_average, movie.certification, movie.overview, movie.release_date || null, category, movie.reason || null],
      })),
    ], "write");
  }

  return NextResponse.json({
    movies,
    extraPickCount, previews, alternatives,
    region,
    context: { limit, returnedCount: movies.length, region, maxRating, genreId, providerId: serviceFilter ? serviceId : null, broadenedGenre, reusedCount, catalogCount: counts.catalog },
    selection: { ...counts, modelCandidates: suggestions.length, modelEligible: modelEligible.length },
  }, {
    headers: {
      "Server-Timing": `ai;dur=${Math.round(tmdbStarted - aiStarted)}, catalog;dur=${Math.round(dbStarted - tmdbStarted)}, save;dur=${Math.round(performance.now() - dbStarted)}`,
    },
  });
}

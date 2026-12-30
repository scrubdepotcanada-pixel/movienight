import { youtubeTrailer } from "@/lib/trailer";
import { getMovieCertification } from "@/lib/tmdb";
import { NextRequest, NextResponse } from "next/server";
import { getRequestWatchRegion } from "@/lib/server-watch-region";

type ReleaseDates = { results?: Array<{ iso_3166_1: string; release_dates: Array<{ type: number; release_date: string }> }> };

/** Playing in theaters now: a theatrical release (types 2–3) in this country, or the US if none is listed, within the last 75 days. */
function inTheatersNow(dates: ReleaseDates | null, region: string, now = Date.now()) {
  const forRegion = (code: string) => dates?.results?.find((r) => r.iso_3166_1 === code)?.release_dates ?? [];
  const list = forRegion(region).length ? forRegion(region) : forRegion("US");
  return list.some((d) => {
    if (d.type !== 2 && d.type !== 3) return false;
    const age = now - Date.parse(d.release_date);
    return age >= 0 && age <= 75 * 86400_000;
  });
}

const TMDB_BASE = "https://api.themoviedb.org/3";

function headers() {
  return {
    Authorization: `Bearer ${process.env.TMDB_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };
}

export async function GET(req: NextRequest) {
  const movieId = req.nextUrl.searchParams.get("movieId");
  if (!movieId) return NextResponse.json({ error: "movieId required" }, { status: 400 });

  const [detailsRes, creditsRes, certification, region] = await Promise.all([
    fetch(`${TMDB_BASE}/movie/${movieId}?language=en-US&append_to_response=videos,release_dates`, { headers: headers() }),
    fetch(`${TMDB_BASE}/movie/${movieId}/credits`, { headers: headers() }),
    getMovieCertification(Number(movieId)),
    getRequestWatchRegion(req),
  ]);

  if (!detailsRes.ok) return NextResponse.json({ error: "Details unavailable" }, { status: 502 });
  const details = await detailsRes.json();
  const credits = await creditsRes.json();

  const director = (credits.crew || []).find((c: Record<string, unknown>) => c.job === "Director");
  const cast = (credits.cast || []).slice(0, 5).map((c: Record<string, unknown>) => ({
    name: String(c.name),
    character: String(c.character || ""),
  }));
  const genres = (details.genres || []).map((g: Record<string, unknown>) => String(g.name));

  return NextResponse.json({
    trailerKey: youtubeTrailer(details.videos?.results),
    id: details.id,
    title: details.title,
    original_language: details.original_language,
    original_title: details.original_title,
    spoken_languages: details.spoken_languages,
    certification,
    poster_path: details.poster_path || null,
    overview: details.overview,
    release_date: details.release_date,
    vote_average: details.vote_average,
    runtime: details.runtime || null,
    genres,
    // Genre ids too, for picking a title's category whatever language the names are in.
    genre_ids: (details.genres || []).map((g: Record<string, unknown>) => Number(g.id)),
    status: details.status ?? null,
    director: director ? String(director.name) : null,
    cast,
    tagline: details.tagline || null,
    // "Where to watch" offers nearby theaters for these.
    in_theaters: inTheatersNow(details.release_dates ?? null, region),
  });
}

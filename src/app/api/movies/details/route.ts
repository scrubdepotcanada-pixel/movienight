import { youtubeTrailer } from "@/lib/trailer";
import { getMovieCertification } from "@/lib/tmdb";
import { NextRequest, NextResponse } from "next/server";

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

  const [detailsRes, creditsRes, certification] = await Promise.all([
    fetch(`${TMDB_BASE}/movie/${movieId}?language=en-US&append_to_response=videos`, { headers: headers() }),
    fetch(`${TMDB_BASE}/movie/${movieId}/credits`, { headers: headers() }),
    getMovieCertification(Number(movieId)),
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
  });
}

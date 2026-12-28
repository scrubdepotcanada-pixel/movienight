import JustWatchCredit from "@/components/JustWatchCredit";
import { shortlists } from "@/lib/genre-shortlists";
import ContextPremium from "@/components/ContextPremium";
import { getWatchRegion } from "@/lib/server-watch-region";
import { WATCH_REGIONS } from "@/lib/watch-region";
import { pageMetadata, SITE_URL } from "@/lib/seo";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

import SiteFooter from "@/components/SiteFooter";
import AdSlot from "@/components/AdSlot";
import { ADSENSE_CONTENT_SLOT } from "@/lib/web-ads";
import { GENRES, getGenreBySlug } from "@/lib/genres";
import BrowseHeader from "@/components/BrowseHeader";
import { loadBrowseMovies } from "@/lib/browse-movies";
import { posterUrl } from "@/lib/tmdb";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ genre: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { genre: slug } = await params;
  const genre = getGenreBySlug(slug);
  if (!genre) return {};

  const title = `Best ${genre.name} Movies to Watch Right Now`;
  const description = `AI-picked ${genre.name.toLowerCase()} movies with streaming availability — see MPAA ratings and where to watch on Netflix, Disney+, Hulu, Max, Prime, and more.`;

  return pageMetadata({ path: `/genres/${genre.slug}`, title, description });
}

function certColor(c?: string): string {
  return c === "G" ? "bg-green-600" : c === "PG" ? "bg-blue-600" : c === "PG-13" ? "bg-yellow-600" : c === "R" ? "bg-red-600" : c === "NC-17" ? "bg-red-800" : "bg-gray-600";
}

export default async function GenreDetailPage({ params }: Props) {
  const { genre: slug } = await params;
  const genre = getGenreBySlug(slug);
  if (!genre) notFound();

  const region = await getWatchRegion();
  const withProviders = await loadBrowseMovies({ genre: genre.id, watchRegion: region }, 12, genre.slug === "family");
  const pickerHref = `/?genre=${genre.id}`;

  const itemListSchema = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: withProviders.map((m, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: `${SITE_URL}/movies/${m.id}`,
      item: {
        "@type": "Movie",
        url: `${SITE_URL}/movies/${m.id}`,
        name: m.title,
        image: posterUrl(m.poster_path, "w500"),
        contentRating: m.certification,
        datePublished: m.release_date,
      },
    })),
  };

  const shortlist = shortlists[slug];
  const otherGenres = GENRES.filter((g) => g.slug !== genre.slug);

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-950 via-gray-900 to-purple-950 text-white">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListSchema).replace(/</g, "\\u003c") }}
      />

      <BrowseHeader pickerHref={pickerHref} />

      <main className="max-w-5xl mx-auto px-4 py-12">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-gray-400 mb-8">
          <Link href="/genres" className="hover:text-gray-300 transition-colors">
            Genres
          </Link>
          <span>/</span>
          <span className="text-gray-400">{genre.name}</span>
        </div>

        {/* Heading */}
        <div className="mb-10">
          <div className="flex items-center gap-3 mb-3">
            <span className="text-4xl">{genre.emoji}</span>
            <h1 className="text-3xl sm:text-4xl font-bold text-white">
              Best {genre.name} Movies to Watch in {WATCH_REGIONS[region]}
            </h1>
          </div>
          <p className="text-gray-400 text-base leading-relaxed max-w-2xl">
            {genre.description} Ratings below are MPAA certifications and TMDB
            audience scores, with streaming availability in {WATCH_REGIONS[region]}.
          </p>
          <JustWatchCredit className="mt-2" />
        </div>

        {/* Picker CTA */}
        <Link
          href={pickerHref}
          className="inline-flex items-center justify-center bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white rounded-xl px-6 py-3 text-sm font-bold transition-all shadow-md shadow-purple-900/30 mb-10"
        >
          Get {genre.name} Picks
        </Link>

        {/* Movie grid */}
        {withProviders.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-5 mb-16">
            {withProviders.map((movie) => {
              const year = movie.release_date?.slice(0, 4);
              return (
                <Link
                  key={movie.id}
                  href={`/movies/${movie.id}`}
                  className="focus-visible:ring-2 focus-visible:ring-purple-400 hover:border-purple-500 bg-gray-800/40 border border-gray-700/40 rounded-2xl overflow-hidden flex flex-col"
                >
                  <div className="relative w-full aspect-[2/3] bg-gray-900">
                    <Image
                      src={posterUrl(movie.poster_path, "w342")}
                      alt={`${movie.title}${year ? ` (${year})` : ""} movie poster`}
                      fill
                      sizes="(max-width: 640px) 50vw, 240px"
                      className="object-cover"
                      unoptimized
                    />
                  </div>
                  <div className="p-3 flex-1 flex flex-col">
                    <h2 className="text-sm font-bold text-white leading-snug line-clamp-2">
                      {movie.title}
                    </h2>
                    <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                      {year && <span className="text-xs text-gray-400">{year}</span>}
                      <span className={`text-[10px] font-semibold text-white px-1.5 py-0.5 rounded ${certColor(movie.certification)}`}>
                        {movie.certification || "NR"}
                      </span>
                      {movie.vote_average > 0 && (
                        <span className="text-xs text-yellow-400">
                          {movie.vote_average.toFixed(1)}/10 · {(movie.vote_count ?? 0).toLocaleString("en-US")} votes
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-400 mt-2 flex-1">
                      {movie.providers.slice(0, 3).join(", ")}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <p className="text-gray-400 text-sm mb-16">
            We could not load live {genre.name.toLowerCase()} movie data right
            now. Try the picker above for AI-powered {genre.name.toLowerCase()} recommendations.
          </p>
        )}

        {shortlist && (
          <section className="mb-10" aria-labelledby="shortlist">
            <h2 id="shortlist" className="text-xl font-bold">{shortlist.question}</h2>
            <p className="mt-1 text-sm text-gray-300">Open a title to check availability in {WATCH_REGIONS[region]}.</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {shortlist.films.map(([id, title, reason]) => (
                <div key={id} className="rounded-xl border border-gray-800 bg-gray-900/60 p-5">
                  <Link href={`/movies/${id}`} className="font-semibold text-purple-300 underline">{title}</Link>
                  <p className="mt-2 text-sm leading-relaxed text-gray-300">{reason}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {["drama", "mystery", "thriller", "documentary"].includes(slug) && (
          <Link href="/iranian-movies" className="mb-8 block text-purple-300 underline">
            Explore Iranian cinema, from Close-Up to A Separation
          </Link>
        )}
        {/* Browse other genres */}
        <section className="border-t border-gray-800/50 pt-10">
          <h2 className="text-lg font-bold text-white mb-4">Browse other genres</h2>
          <div className="flex flex-wrap gap-2">
            {otherGenres.map((g) => (
              <Link
                key={g.slug}
                href={`/genres/${g.slug}`}
                className="text-xs bg-gray-800/40 border border-gray-700/40 hover:border-purple-600/40 text-gray-300 rounded-full px-3 py-1.5 transition-colors"
              >
                {g.emoji} {g.name}
              </Link>
            ))}
          </div>
        </section>
        {genre.slug === "family" && (
          <p className="my-6 leading-relaxed text-gray-200">
            For slapstick, try <Link className="text-purple-300 underline" href="/movies-like/home-alone">movies like Home Alone</Link>.
            For a musical about family, compare <Link className="text-purple-300 underline" href="/movies-like/coco">movies like Coco</Link>.
          </p>
        )}
        <ContextPremium placement="genre" message={genre.slug==="family" ? "Let everyone vote on the same shortlist with Family Swipe." : "Short on time? Narrow your picks by runtime, language or rating."} />
        <AdSlot slot={ADSENSE_CONTENT_SLOT} className="mx-auto my-8 max-w-3xl" />
      </main>

      <SiteFooter />
    </div>
  );
}

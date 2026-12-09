import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

import SiteFooter from "@/components/SiteFooter";
import { GENRES, getGenreBySlug } from "@/lib/genres";
import { discoverMovies, enrichWithCertifications, getWatchProviders, posterUrl } from "@/lib/tmdb";

export const revalidate = 86400; // refresh daily — movie availability changes

interface Props {
  params: Promise<{ genre: string }>;
}

export async function generateStaticParams() {
  // Generate on first request so a TMDB outage cannot block deployment.
  return [];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { genre: slug } = await params;
  const genre = getGenreBySlug(slug);
  if (!genre) return {};

  const title = `Best ${genre.name} Movies to Watch Right Now`;
  const description = `AI-picked ${genre.name.toLowerCase()} movies for US streaming — see MPAA ratings and where to watch on Netflix, Disney+, Hulu, Max, Prime, and more.`;

  return {
    title,
    description,
    alternates: {
      canonical: `https://www.nextmovie.app/genres/${genre.slug}`,
    },
    openGraph: {
      title,
      description,
      url: `https://www.nextmovie.app/genres/${genre.slug}`,
      siteName: "Next Movie",
      locale: "en_US",
      type: "website",
    },
  };
}

function certColor(c?: string): string {
  return c === "G" ? "bg-green-600" : c === "PG" ? "bg-blue-600" : c === "PG-13" ? "bg-yellow-600" : c === "R" ? "bg-red-600" : c === "NC-17" ? "bg-red-800" : "bg-gray-600";
}

export default async function GenreDetailPage({ params }: Props) {
  const { genre: slug } = await params;
  const genre = getGenreBySlug(slug);
  if (!genre) notFound();

  const discovered = await discoverMovies({ genre: genre.id, watchRegion: "US" }, "en");
  const movies = discovered.slice(0, 12);
  const enriched = await enrichWithCertifications(movies, "en");
  const withProviders = await Promise.all(
    enriched.map(async (m) => {
      const providers = await getWatchProviders(m.id, "US");
      return { ...m, flatrate: providers.flatrate || [] };
    })
  );

  const itemListSchema = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: withProviders.map((m, i) => ({
      "@type": "ListItem",
      position: i + 1,
      item: {
        "@type": "Movie",
        name: m.title,
        image: posterUrl(m.poster_path, "w500"),
        contentRating: m.certification,
        datePublished: m.release_date,
      },
    })),
  };

  const otherGenres = GENRES.filter((g) => g.slug !== genre.slug);

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-950 via-gray-900 to-purple-950 text-white">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListSchema) }}
      />

      {/* Header */}
      <header className="border-b border-gray-800/50 bg-gray-950/80 backdrop-blur-lg sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <span className="text-xl font-bold bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">
              Next Movie
            </span>
          </Link>
          <Link
            href="/"
            className="bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white rounded-xl px-5 py-2 text-sm font-bold transition-all"
          >
            Try It Free
          </Link>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-12">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-gray-500 mb-8">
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
              Best {genre.name} Movies to Watch Right Now
            </h1>
          </div>
          <p className="text-gray-400 text-base leading-relaxed max-w-2xl">
            {genre.description} Ratings below are MPAA certifications and TMDB
            audience scores, with current US streaming availability for each title.
          </p>
        </div>

        {/* Picker CTA */}
        <Link
          href={`/?genre=${genre.id}`}
          className="inline-flex items-center justify-center bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white rounded-xl px-6 py-3 text-sm font-bold transition-all shadow-md shadow-purple-900/30 mb-10"
        >
          Try the Picker — Get {genre.name} Picks for Your Family
        </Link>

        {/* Movie grid */}
        {withProviders.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-5 mb-16">
            {withProviders.map((movie) => {
              const year = movie.release_date?.slice(0, 4);
              return (
                <div
                  key={movie.id}
                  className="bg-gray-800/40 border border-gray-700/40 rounded-2xl overflow-hidden flex flex-col"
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
                      {year && <span className="text-xs text-gray-500">{year}</span>}
                      <span className={`text-[10px] font-semibold text-white px-1.5 py-0.5 rounded ${certColor(movie.certification)}`}>
                        {movie.certification || "NR"}
                      </span>
                      {movie.vote_average > 0 && (
                        <span className="text-xs text-yellow-400">
                          {movie.vote_average.toFixed(1)}/10 TMDB
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 mt-2 flex-1">
                      {movie.flatrate.length > 0
                        ? `Watch on ${movie.flatrate.slice(0, 3).map((p) => p.provider_name).join(", ")}`
                        : "Not currently on a US subscription service"}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-gray-500 text-sm mb-16">
            We could not load live {genre.name.toLowerCase()} movie data right
            now. Try the picker above for AI-powered {genre.name.toLowerCase()} recommendations.
          </p>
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
      </main>

      <SiteFooter />
    </div>
  );
}

import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

import SiteFooter from "@/components/SiteFooter";
import { US_PROVIDERS, getProviderBySlug } from "@/lib/providers";
import { discoverMovies, enrichWithCertifications, posterUrl } from "@/lib/tmdb";

export const revalidate = 86400; // refresh daily — streaming catalogs change

interface Props {
  params: Promise<{ provider: string }>;
}

export async function generateStaticParams() {
  // Generate on first request so a TMDB outage cannot block deployment.
  return [];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { provider: slug } = await params;
  const provider = getProviderBySlug(slug);
  if (!provider) return {};

  const title = `Best Movies on ${provider.name} Right Now (US)`;
  const description = `AI-picked movies streaming on ${provider.name} in the US right now, with MPAA ratings for every title. See what's actually in your subscription before you start scrolling.`;

  return {
    title,
    description,
    alternates: {
      canonical: `https://www.nextmovie.app/watch/${provider.slug}`,
    },
    openGraph: {
      title,
      description,
      url: `https://www.nextmovie.app/watch/${provider.slug}`,
      siteName: "Next Movie",
      locale: "en_US",
      type: "website",
    },
  };
}

function certColor(c?: string): string {
  return c === "G" ? "bg-green-600" : c === "PG" ? "bg-blue-600" : c === "PG-13" ? "bg-yellow-600" : c === "R" ? "bg-red-600" : c === "NC-17" ? "bg-red-800" : "bg-gray-600";
}

export default async function ProviderDetailPage({ params }: Props) {
  const { provider: slug } = await params;
  const provider = getProviderBySlug(slug);
  if (!provider) notFound();

  const discovered = await discoverMovies(
    { providerId: provider.id, watchRegion: "US", monetizationTypes: "flatrate" },
    "en"
  );
  const movies = discovered.slice(0, 16);
  const enriched = await enrichWithCertifications(movies, "en");

  const itemListSchema = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: enriched.map((m, i) => ({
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

  const otherProviders = US_PROVIDERS.filter((p) => p.slug !== provider.slug);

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
          <span className="text-gray-400">Where to Watch</span>
          <span>/</span>
          <span className="text-gray-400">{provider.name}</span>
        </div>

        {/* Heading */}
        <div className="mb-10">
          <div className="flex items-center gap-3 mb-3">
            <span className="text-4xl">{provider.emoji}</span>
            <h1 className="text-3xl sm:text-4xl font-bold text-white">
              Best Movies on {provider.name} Right Now (US)
            </h1>
          </div>
          <p className="text-gray-400 text-base leading-relaxed max-w-2xl">
            {provider.description} Every title below is currently included in
            the {provider.name} subscription in the US, with its real MPAA
            rating and TMDB audience score.
          </p>
        </div>

        {/* Picker CTA */}
        <Link
          href="/"
          className="inline-flex items-center justify-center bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white rounded-xl px-6 py-3 text-sm font-bold transition-all shadow-md shadow-purple-900/30 mb-10"
        >
          Try the Picker — AI Picks for {provider.name}
        </Link>

        {/* Movie grid */}
        {enriched.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-5 mb-16">
            {enriched.map((movie) => {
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
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-gray-500 text-sm mb-16">
            We could not load live {provider.name} catalog data right now.
            Try the picker above for AI-powered recommendations.
          </p>
        )}

        {/* Other services */}
        <section className="border-t border-gray-800/50 pt-10">
          <h2 className="text-lg font-bold text-white mb-4">Browse other streaming services</h2>
          <div className="flex flex-wrap gap-2">
            {otherProviders.map((p) => (
              <Link
                key={p.slug}
                href={`/watch/${p.slug}`}
                className="text-xs bg-gray-800/40 border border-gray-700/40 hover:border-purple-600/40 text-gray-300 rounded-full px-3 py-1.5 transition-colors"
              >
                {p.emoji} {p.name}
              </Link>
            ))}
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

import JustWatchCredit from "@/components/JustWatchCredit";
import ContextPremium from "@/components/ContextPremium";
import { guidePath, streamingGuides } from "@/lib/streaming-guides";
import { cache } from "react";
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
import { canadianLookupGuides, getProviderBySlug, providersForRegion } from "@/lib/providers";
import BrowseHeader from "@/components/BrowseHeader";
import { canadianWatchOptions, loadBrowseMovies } from "@/lib/browse-movies";
import { posterUrl } from "@/lib/tmdb";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ provider: string }>;
}

const loadCatalog = cache(async (slug: string) => {
  const provider = getProviderBySlug(slug);
  if (!provider) notFound();

  const region = await getWatchRegion();
  const market = WATCH_REGIONS[region];
  const regionalProviders = providersForRegion(region);
  const availableInRegion = regionalProviders.some((entry) => entry.id === provider.id);
  const lookup = region === "CA" && canadianLookupGuides.some(entry => entry.slug === slug);
  if (lookup) {
    const enriched = await canadianWatchOptions(provider.id);
    return {
      provider, regionalProviders, availableInRegion, lookup, enriched,
      title: `Where to watch ${provider.name} US movies in Canada`,
      description: enriched.length
        ? `These films are on ${provider.name} in the US. In Canada, look for them on the Canadian services listed under each title. Availability varies by plan.`
        : `We couldn’t confirm any Canadian subscriptions for these ${provider.name} US movies right now. Browse the Canadian services below.`,
    };
  }
  const enriched = availableInRegion ? await loadBrowseMovies({ providerId: provider.id, watchRegion: region }, 16) : [];
  const title = enriched.length
    ? `Best Movies on ${provider.name} Right Now in ${market}`
    : `${provider.name} streaming guide for ${market}`;
  const description = enriched.length
    ? `Browse movies included with a ${provider.name} subscription in ${market}. Compare ratings and audience scores, then open a movie for runtime and watch options.`
    : `We have no current movie listings for ${provider.name} in ${market}. Browse other streaming services or change your streaming country to check another catalog.`;

  return { provider, regionalProviders, availableInRegion, lookup, enriched, title, description };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { provider, title, description } = await loadCatalog((await params).provider);
  return pageMetadata({ path: `/watch/${provider.slug}`, title, description });
}

function certColor(c?: string): string {
  return c === "G" ? "bg-green-600" : c === "PG" ? "bg-blue-600" : c === "PG-13" ? "bg-yellow-600" : c === "R" ? "bg-red-600" : c === "NC-17" ? "bg-red-800" : "bg-gray-600";
}

export default async function ProviderDetailPage({ params }: Props) {
  const { provider, regionalProviders, availableInRegion, lookup, enriched, title, description } = await loadCatalog((await params).provider);
  const pickerHref = availableInRegion ? `/?provider=${provider.id}` : "/";

  const itemListSchema = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: title,
    itemListElement: enriched.map((m, i) => ({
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

  const guides = streamingGuides.filter((entry) => entry.provider === provider.slug);
  const otherProviders = regionalProviders.filter((p) => p.slug !== provider.slug);

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-950 via-gray-900 to-purple-950 text-white">
      {enriched.length > 0 && <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListSchema).replace(/</g, "\\u003c") }}
      />}

      <BrowseHeader pickerHref={pickerHref} />

      <main className="max-w-5xl mx-auto px-4 py-12">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-gray-400 mb-8">
          <Link href="/watch" className="text-gray-300 hover:text-white">Where to Watch</Link>
          <span>/</span>
          <span className="text-gray-400">{provider.name}</span>
        </div>

        {/* Heading */}
        <div className="mb-10">
          <div className="flex items-center gap-3 mb-3">
            <span className="text-4xl">{provider.emoji}</span>
            <h1 className="text-3xl sm:text-4xl font-bold text-white">
              {title}
            </h1>
          </div>
          <p className="text-gray-400 text-base leading-relaxed max-w-2xl">
            {description}
          </p>
          <JustWatchCredit className="mt-2" />
          {guides.map(guide => (
            <Link key={guide.slug} className="mt-3 block text-purple-300 underline" href={guidePath(guide)}>
              {guide.title}
            </Link>
          ))}
        </div>

        {/* Picker CTA */}
        <Link
          href={pickerHref}
          className="inline-flex items-center justify-center bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white rounded-xl px-6 py-3 text-sm font-bold transition-all shadow-md shadow-purple-900/30 mb-10"
        >
          {availableInRegion ? `Try the Picker — AI Picks for ${provider.name}` : "Open the movie picker"}
        </Link>

        {/* Movie grid */}
        {enriched.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-5 mb-16">
            {enriched.map((movie) => {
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
                    {lookup && (
                      <p className="mt-2 text-sm font-medium text-emerald-300">
                        In Canada · {movie.providers.join(" · ")}
                      </p>
                    )}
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
                  </div>
                </Link>
              );
            })}
          </div>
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
        <ContextPremium placement="service" message={lookup ? "Get an email when a saved movie reaches one of your Canadian services." : "Get an email when a saved movie reaches one of your services, including "+provider.name+"."} />
        <AdSlot slot={ADSENSE_CONTENT_SLOT} className="mx-auto my-8 max-w-3xl" />
      </main>

      <SiteFooter />
    </div>
  );
}

import { guidePath, streamingGuides } from "@/lib/streaming-guides";
import { getWatchRegion } from "@/lib/server-watch-region";
import { WATCH_REGIONS } from "@/lib/watch-region";
import Link from "next/link";
import BrowseHeader from "@/components/BrowseHeader";
import SiteFooter from "@/components/SiteFooter";
import { canadianLookupGuides, providersForRegion } from "@/lib/providers";
import { pageMetadata } from "@/lib/seo";
import WhereToWatchSearch from "@/components/WhereToWatchSearch";

export const dynamic = "force-dynamic";

export const metadata = pageMetadata({
  path: "/watch",
  title: "Where to Watch Movies",
  description: "Search any movie or show to see where it's streaming, or browse movies on Netflix, Disney+, Hulu, Max, Prime Video, and other streaming services. See MPAA ratings, runtimes, and watch options.",
});

export default async function WatchPage({ searchParams }: { searchParams: Promise<{ q?: string; type?: string }> }) {
  const region = await getWatchRegion();
  const { q, type } = await searchParams;
  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <BrowseHeader />
      <main className="mx-auto max-w-5xl px-4 py-12">
        <h1 className="text-3xl font-bold sm:text-4xl">Where to watch movies in {WATCH_REGIONS[region]}</h1>
        <p className="mt-3 max-w-2xl text-gray-300">
          Choose a streaming service to browse movies included with a subscription in {WATCH_REGIONS[region]}. Open a movie to see its rating,
          runtime, and other ways to watch. Catalogs change, so check the service before you press play.
        </p>
        <div className="mt-8"><WhereToWatchSearch countryName={WATCH_REGIONS[region]} initialQuery={q?.slice(0, 100)} initialKind={type === "show" ? "show" : "movie"} /></div>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2">
          {providersForRegion(region).map((provider) => (
            <li key={provider.slug}>
              <Link href={`/watch/${provider.slug}`} className="block h-full rounded-xl border border-gray-700 p-5 hover:border-purple-400">
                <h2 className="text-lg font-semibold">Movies on {provider.name}</h2>
                <p className="mt-1 text-sm text-gray-300">{provider.description.replace(" in the US", "")}</p>
              </Link>
            </li>
          ))}
        </ul>
        {region === "CA" && (
          <section className="mt-10">
            <h2 className="text-xl font-semibold">Where to watch US streaming picks in Canada</h2>
            <p className="mt-2 text-gray-300">Choose a US catalog to find the same movies on Canadian subscriptions.</p>
            <ul className="mt-3 flex flex-wrap gap-4">
              {canadianLookupGuides.map(service => (
                <li key={service.slug}>
                  <Link href={`/watch/${service.slug}`} className="text-purple-300 underline">
                    {service.name} movies in Canada
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        <h2 className="mt-10 text-xl font-semibold">US streaming guides</h2>
        <ul className="mt-3 space-y-2">
          {streamingGuides.map((guide) => (
            <li key={guide.slug}><Link className="text-purple-300 underline" href={guidePath(guide)}>{guide.title}</Link></li>
          ))}
        </ul>
      </main>
      <SiteFooter />
    </div>
  );
}

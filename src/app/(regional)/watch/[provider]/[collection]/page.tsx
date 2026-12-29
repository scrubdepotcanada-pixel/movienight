import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import BrowseHeader from "@/components/BrowseHeader";
import SiteFooter from "@/components/SiteFooter";
import { loadBrowseMovies } from "@/lib/browse-movies";
import { getProviderBySlug, providersForRegion } from "@/lib/providers";
import { SITE_URL, pageMetadata } from "@/lib/seo";
import { getWatchRegion } from "@/lib/server-watch-region";
import { guidePath, streamingGuides } from "@/lib/streaming-guides";
import { getMovieDetails, posterUrl } from "@/lib/tmdb";
import { WATCH_REGIONS } from "@/lib/watch-region";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ provider: string; collection: string }> };

async function resolveGuide({ params }: Props) {
  const { provider: slug, collection } = await params;
  const guide = streamingGuides.find((entry) => entry.provider === slug && entry.slug === collection);
  const provider = getProviderBySlug(slug);
  if (!guide || !provider) notFound();
  return { guide, provider };
}

export async function generateMetadata(props: Props) {
  const { guide } = await resolveGuide(props);
  return pageMetadata({ path: guidePath(guide), title: guide.title, description: guide.description });
}

async function loadPicks(guide: typeof streamingGuides[number], providerId: number) {
  const { genre, minRuntime, maxRuntime, maxRating, language } = guide;
  const candidates = await loadBrowseMovies({
    providerId, watchRegion: "US", genre, minRuntime, maxRuntime, maxRating, language,
  }, 12, maxRating === "PG", "en", Boolean(language));

  const movies = await Promise.all(candidates.map(async (movie) => {
    const { runtime } = await getMovieDetails(movie.id, "en");
    return { ...movie, runtime };
  }));
  return movies.filter(({ runtime }) =>
    runtime && runtime >= (minRuntime ?? 1) && (!maxRuntime || runtime <= maxRuntime)
  ).slice(0, 8);
}

export default async function StreamingGuide(props: Props) {
  const { guide, provider } = await resolveGuide(props);
  const [movies, region] = await Promise.all([loadPicks(guide, provider.id), getWatchRegion()]);
  const local = providersForRegion(region).some((entry) => entry.id === provider.id);
  const pickerHref = local ? `/?provider=${provider.id}` : "/";
  const schema = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: guide.title,
    itemListElement: movies.map((movie, index) => ({
      "@type": "ListItem",
      position: index + 1,
      item: {
        "@type": "Movie",
        name: movie.title,
        url: `${SITE_URL}/movies/${movie.id}`,
        image: posterUrl(movie.poster_path, "w500"),
        duration: `PT${movie.runtime}M`,
        contentRating: movie.certification,
        datePublished: movie.release_date,
      },
    })),
  };

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      {movies.length > 0 && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }} />
      )}
      <BrowseHeader pickerHref={pickerHref} />
      <main className="mx-auto max-w-3xl px-4 py-10">
        <Link href="/watch" className="text-sm text-purple-300 hover:underline">← Streaming guides</Link>
        <h1 className="mt-5 text-3xl font-bold sm:text-4xl">{guide.title}</h1>
        <p className="mt-3 leading-relaxed text-gray-300">
          {movies.length ? (
            <>Start with <strong className="text-white">{movies[0].title}</strong> ({movies[0].certification}, {movies[0].runtime} min). These picks have a US subscription listing on {provider.name} and at least 100 TMDB votes.</>
          ) : "We couldn’t confirm any matching US subscription listings. Check the service directly or browse other streaming guides."}
        </p>
        {region !== "US" && (
          <p className="mt-3 rounded-lg bg-gray-900 p-3 text-sm text-gray-200">
            This guide covers the United States. Movie links show availability in {WATCH_REGIONS[region]}.{" "}
            <Link href="/watch" className="text-purple-300 underline">Browse local services</Link>
          </p>
        )}
        <h2 className="mt-7 text-xl font-semibold">{guide.question}</h2>
        <p className="mt-2 leading-relaxed text-gray-300">{guide.answer}</p>
        {guide.provider === "netflix" && guide.slug === "family-movies-us" && (
          <Link href="/blog/netflix-movies-for-8-year-olds" className="mt-3 inline-block text-purple-200 underline">
            Compare 15 Netflix movies for 8-year-olds by runtime and scary scenes
          </Link>
        )}
        <ul className="mt-6 divide-y divide-gray-800">
          {movies.map((movie) => (
            <li key={movie.id} className="py-5">
              <Link href={`/movies/${movie.id}`} className="group flex items-start gap-4">
                <Image src={posterUrl(movie.poster_path)} alt="" width={120} height={180} unoptimized
                  className="w-20 shrink-0 rounded-lg sm:w-28" />
                <div className="min-w-0">
                  <h2 className="text-lg font-bold group-hover:underline">{movie.title}</h2>
                  <p className="mt-1 text-sm text-gray-300">{movie.release_date.slice(0, 4)} · {movie.certification} · {movie.runtime} min</p>
                  <p className="mt-1 text-sm text-amber-300">★ {movie.vote_average.toFixed(1)} · {movie.vote_count?.toLocaleString("en-US")} votes</p>
                  <p className="my-2 line-clamp-3 text-sm leading-relaxed text-gray-300">{movie.overview}</p>
                  <span className="text-sm font-semibold text-purple-300">Where to watch →</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-gray-400">Streaming data from JustWatch via TMDB. Availability varies by plan and can change.</p>
        <Link href={pickerHref} className="mt-5 inline-block rounded-xl bg-purple-700 px-5 py-3 font-semibold hover:bg-purple-600">
          {local ? `Get personalized ${provider.name} picks` : "Find personalized picks"}
        </Link>
        <h2 className="mt-10 text-xl font-semibold">More US streaming guides</h2>
        <ul className="mt-3 space-y-2">
          {streamingGuides.filter((entry) => entry !== guide).map((entry) => (
            <li key={entry.slug}><Link href={guidePath(entry)} className="text-purple-300 underline">{entry.title}</Link></li>
          ))}
        </ul>
      </main>
      <SiteFooter />
    </div>
  );
}

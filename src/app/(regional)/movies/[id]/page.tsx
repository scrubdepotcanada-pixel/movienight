import { longDate, upcomingNote } from "@/lib/upcoming";
import JustWatchCredit from "@/components/JustWatchCredit";
import { iranianFilms } from "@/lib/iranian-cinema";
import { BLOG_POSTS } from "@/lib/blog";
import { films, guides } from "@/lib/similar-movies";
import { getWatchRegion } from "@/lib/server-watch-region";
import { WATCH_REGIONS } from "@/lib/watch-region";
import Image from "next/image";
import Link from "next/link";
import { cache } from "react";
import { pageMetadata, SITE_URL } from "@/lib/seo";
import { notFound, permanentRedirect } from "next/navigation";
import BrowseHeader from "@/components/BrowseHeader";
import SiteFooter from "@/components/SiteFooter";
import AdSlot from "@/components/AdSlot";
import { ADSENSE_CONTENT_SLOT } from "@/lib/web-ads";
import { uniqueProviderNames } from "@/lib/browse-movies";
import { getMovieDetails, getWatchProviders, posterUrl, searchMovies } from "@/lib/tmdb";
import NearbyTheaters from "@/components/NearbyTheaters";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

function slugify(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

// Hand-typed or shared slug URLs (/movies/up, /movie/up) redirect only on an exact
// title match, so an ambiguous slug 404s instead of landing on the wrong film.
const movieIdForSlug = cache(async (slug: string) => {
  const wanted = slugify(decodeURIComponent(slug));
  if (!wanted || wanted.length > 120) return null;
  const results = await searchMovies(wanted.replace(/-/g, " "), "en");
  const exact = results
    .filter((m) => slugify(m.title) === wanted)
    .sort((a, b) => (b.vote_count ?? 0) - (a.vote_count ?? 0));
  return exact[0]?.id ?? null;
});

async function canonicalMovieId(id: string) {
  const numeric = /^(\d+)(?:-[^/]*)?$/.exec(id);
  if (!numeric) {
    const resolved = await movieIdForSlug(id);
    if (!resolved) notFound();
    permanentRedirect(`/movies/${resolved}`);
  }
  const movieId = Number(numeric[1]);
  if (!Number.isSafeInteger(movieId) || movieId < 1) notFound();
  if (String(movieId) !== id) permanentRedirect(`/movies/${movieId}`);
  return movieId;
}

const loadMovie = cache(async (movieId: number) => {
  const movie = await getMovieDetails(movieId, "en");
  if (movie.id !== movieId || !movie.title) notFound();
  return movie;
});

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  const movie = await loadMovie(await canonicalMovieId(id));
  const year = movie.release_date?.slice(0, 4);
  const name = `${movie.title}${year ? ` (${year})` : ""}`;
  const facts = [movie.certification && movie.certification !== "NR" ? movie.certification : null,
    movie.runtime ? `${movie.runtime} minutes` : null].filter(Boolean).join(", ");

  return pageMetadata({
    path: `/movies/${movie.id}`,
    title: `Where to Watch ${name}`,
    description: `Find streaming, rental, and purchase options for ${name}${facts ? ` (${facts})` : ""}. See the synopsis, runtime, and MPAA rating.`,
    image: movie.poster_path ? posterUrl(movie.poster_path, "w500") : undefined,
  });
}

export default async function MovieDetailsPage({ params }: Props) {
  const { id } = await params;
  const movieId = await canonicalMovieId(id);
  const guide = guides.find((entry) => entry.seed === movieId);
  const moviePath = `/movies/${movieId}`;
  const relatedReading = [
    ...(iranianFilms.some(film => film.id === movieId)
      ? [{ href: "/iranian-movies", title: "Five Iranian movies by mood and runtime" }] : []),
    ...guides.filter(({ picks }) => picks.some(({ id }) => id === movieId))
      .map(({ slug, seed }) => ({ href: `/movies-like/${slug}`, title: `Movies like ${films[seed].title}` })),
    ...BLOG_POSTS.filter(({ content }) => content.some(section =>
      section.type === "films" ? section.films.some(film => film.id === movieId)
        : section.href === moviePath || section.itemLinks?.includes(moviePath)
    )).map(({ slug, title }) => ({ href: `/blog/${slug}`, title })),
  ];
  const region = await getWatchRegion();
  const [movie, availability] = await Promise.all([
    loadMovie(movieId),
    getWatchProviders(movieId, region),
  ]);

  const url = `${SITE_URL}/movies/${movie.id}`;
  const schema = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Movie",
        "@id": `${url}#movie`,
        url,
        name: movie.title,
        description: movie.overview || undefined,
        image: movie.poster_path ? posterUrl(movie.poster_path, "w500") : undefined,
        datePublished: movie.release_date || undefined,
        duration: movie.runtime ? `PT${movie.runtime}M` : undefined,
        contentRating: movie.certification && movie.certification !== "NR" ? movie.certification : undefined,
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: `${WATCH_REGIONS[region]} streaming guide`, item: `${SITE_URL}/watch` },
          { "@type": "ListItem", position: 2, name: movie.title, item: url },
        ],
      },
    ],
  };

  const providers = [
    ["Included with subscription", uniqueProviderNames(availability.flatrate)],
    ["Rent", uniqueProviderNames(availability.rent)],
    ["Buy", uniqueProviderNames(availability.buy)],
  ] as const;

  // "More movies like this" opens Pick 3 in the movie's first genre that the picker offers.
  const PICKER_GENRES = [28, 35, 18, 27, 878, 10749, 53, 16, 14, 99, 10751, 9648];
  const likeGenre = ((movie as { genres?: { id: number }[] }).genres ?? []).map((genre) => genre.id)
    .find((genreId) => PICKER_GENRES.includes(genreId));

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }} />
      <BrowseHeader pickerHref={`/?movie=${movie.id}`} />
      <main className="mx-auto grid max-w-4xl gap-6 px-4 py-10 sm:grid-cols-[12rem_1fr]">
        <nav aria-label="Breadcrumb" className="text-sm text-gray-300 sm:col-span-2">
          <Link href="/watch" className="text-purple-300 underline">{WATCH_REGIONS[region]} streaming guide</Link>
          <span aria-hidden="true"> / </span>
          <span aria-current="page">{movie.title}</span>
        </nav>
        <Image src={posterUrl(movie.poster_path)} alt="" width={192} height={288} className="rounded-xl" unoptimized />
        <div>
          <h1 className="text-3xl font-bold sm:text-4xl">{movie.title}</h1>
          <p className="mt-2 text-gray-300">
            {[movie.release_date?.slice(0, 4), movie.certification, movie.runtime ? `${movie.runtime} min` : null,
              movie.vote_count ? `${movie.vote_average.toFixed(1)}/10 · ${movie.vote_count.toLocaleString("en-US")} votes` : null]
              .filter(Boolean).join(" · ")}
          </p>
          {movie.overview && <p className="mt-5 leading-relaxed text-gray-200">{movie.overview}</p>}
          <Link href={`/?movie=${movie.id}&like=1${likeGenre ? `&genre=${likeGenre}` : ""}`}
            className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-2xl bg-gradient-to-r from-purple-600 to-pink-600 px-6 font-bold text-white hover:from-purple-500 hover:to-pink-500">
            <span aria-hidden="true">✨</span> More movies like this
          </Link>
          <div className="mt-5 flex flex-wrap gap-4 text-sm text-purple-200">
            <Link href={`/?movie=${movie.id}`} className="underline">Use this movie as a pick</Link>
            {guide && <Link href={`/movies-like/${guide.slug}`} className="underline">Movies like {movie.title}</Link>}
            <Link href="/genres" className="underline">Browse genres</Link>
            <Link href="/watch" className="underline">Browse streaming services</Link>
          </div>
          <h2 className="mt-8 text-xl font-semibold">Where to watch in {WATCH_REGIONS[region]}</h2>
          {providers.some(([, names]) => names.length) ? (
            <dl className="mt-3 space-y-3 text-gray-300">
              {providers.filter(([, names]) => names.length).map(([label, names]) => (
                <div key={label}>
                  <dt className="font-semibold text-white">{label}</dt>
                  <dd>{names.join(", ")}</dd>
                </div>
              ))}
            </dl>
          ) : (() => {
            const note = upcomingNote({ release_date: movie.release_date });
            if (!note) return <p className="mt-3 text-gray-300">No streaming, rental, or purchase listings found for {WATCH_REGIONS[region]}.</p>;
            return note.kind === "coming-soon" ? (
              <p className="mt-3 text-gray-200"><span className="font-semibold text-amber-300">📅 Coming soon</span> · In theaters {longDate(note.date)}</p>
            ) : (
              <p className="mt-3 text-gray-200"><span className="font-semibold text-amber-300">✨ Just released</span> · {longDate(note.date)}.
                {" "}Where to watch in {WATCH_REGIONS[region]} isn&apos;t listed yet. Check back soon.</p>
            );
          })()}
          <JustWatchCredit className="mt-3" />
          <NearbyTheaters movieId={movie.id} title={movie.title} className="mt-5" />
          {availability.link?.startsWith("https://www.themoviedb.org/") && (
            <a href={availability.link} className="mt-4 inline-block text-purple-300 underline">See current options</a>
          )}
          {relatedReading.length > 0 && (
            <section className="mt-8">
              <h2 className="text-xl font-semibold">Guides featuring {movie.title}</h2>
              <ul className="mt-3 space-y-2 text-purple-300">
                {relatedReading.map(({ href, title }) => (
                  <li key={href}><Link className="underline" href={href}>{title}</Link></li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <AdSlot slot={ADSENSE_CONTENT_SLOT} className="mx-auto my-8 max-w-3xl" />
      </main>
      <SiteFooter />
    </div>
  );
}

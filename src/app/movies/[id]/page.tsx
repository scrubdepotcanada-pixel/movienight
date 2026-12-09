import Image from "next/image";
import { notFound } from "next/navigation";
import BrowseHeader from "@/components/BrowseHeader";
import SiteFooter from "@/components/SiteFooter";
import { uniqueProviderNames } from "@/lib/browse-movies";
import { getMovieDetails, getWatchProviders, posterUrl } from "@/lib/tmdb";

export const revalidate = 86400;

export default async function MovieDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const movieId = Number(id);
  if (!/^\d+$/.test(id) || !Number.isSafeInteger(movieId) || movieId < 1) notFound();

  const [movie, availability] = await Promise.all([
    getMovieDetails(movieId, "en"),
    getWatchProviders(movieId, "US"),
  ]);
  if (movie.id !== movieId || !movie.title) notFound();

  const providers = [
    ["Included with subscription", uniqueProviderNames(availability.flatrate)],
    ["Rent", uniqueProviderNames(availability.rent)],
    ["Buy", uniqueProviderNames(availability.buy)],
  ] as const;

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <BrowseHeader />
      <main className="mx-auto grid max-w-4xl gap-6 px-4 py-10 sm:grid-cols-[12rem_1fr]">
        <Image src={posterUrl(movie.poster_path)} alt="" width={192} height={288} className="rounded-xl" unoptimized />
        <div>
          <h1 className="text-3xl font-bold sm:text-4xl">{movie.title}</h1>
          <p className="mt-2 text-gray-300">
            {[movie.release_date?.slice(0, 4), movie.certification, movie.runtime ? `${movie.runtime} min` : null,
              movie.vote_count ? `${movie.vote_average.toFixed(1)}/10 · ${movie.vote_count.toLocaleString("en-US")} votes` : null]
              .filter(Boolean).join(" · ")}
          </p>
          {movie.overview && <p className="mt-5 leading-relaxed text-gray-200">{movie.overview}</p>}
          <h2 className="mt-8 text-xl font-semibold">Where to watch in the US</h2>
          {providers.some(([, names]) => names.length) ? (
            <dl className="mt-3 space-y-3 text-gray-300">
              {providers.filter(([, names]) => names.length).map(([label, names]) => (
                <div key={label}>
                  <dt className="font-semibold text-white">{label}</dt>
                  <dd>{names.join(", ")}</dd>
                </div>
              ))}
            </dl>
          ) : <p className="mt-3 text-gray-300">No US streaming, rental, or purchase listings found.</p>}
          {availability.link?.startsWith("https://www.themoviedb.org/") && (
            <a href={availability.link} className="mt-4 inline-block text-purple-300 underline">See current options</a>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

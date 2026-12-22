import Image from "next/image";
import Link from "next/link";
import BrowseHeader from "@/components/BrowseHeader";
import SiteFooter from "@/components/SiteFooter";
import { pageMetadata } from "@/lib/seo";
import { films, guides } from "@/lib/similar-movies";
import { posterUrl } from "@/lib/tmdb";

export const metadata = pageMetadata({
  path: "/movies-like",
  title: "Find Movies Like Your Favorites",
  description: "Choose a movie you loved to find similar films by story, mood and style. Compare US ratings and runtimes, then check where to stream each pick.",
});

export default function SimilarMovies() {
  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <BrowseHeader />
      <main className="mx-auto max-w-5xl px-4 py-10">
        <h1 className="text-3xl font-bold">Find movies like your favorites</h1>
        <p className="mt-3 max-w-xl text-gray-300">
          Choose a movie you loved. Each guide matches a different part of the story, from the family secrets in Coco to the time puzzles in Interstellar.
        </p>
        <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-4 lg:grid-cols-5">
          {guides.map(({ slug, seed }) => (
            <li key={slug}>
              <Link href={`/movies-like/${slug}`} className="group block hover:text-purple-300">
                <Image src={posterUrl(films[seed].poster)} alt="" width={342} height={513}
                  className="mb-2 w-full rounded-xl group-hover:ring-2 group-hover:ring-purple-400" unoptimized />
                <span className="font-semibold">{films[seed].title}</span>
                <span className="ml-2 text-sm text-gray-400">{films[seed].year}</span>
              </Link>
            </li>
          ))}
        </ul>
        <Link href="/blog/movies-like-inside-out" className="mt-8 inline-block text-purple-300 underline">
          More family picks like Inside Out
        </Link>
      </main>
      <SiteFooter />
    </div>
  );
}

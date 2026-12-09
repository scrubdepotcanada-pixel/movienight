import Link from "next/link";
import ClientPage from "./ClientPage";
import SiteFooter from "@/components/SiteFooter";
import { GENRES } from "@/lib/genres";
import { pageMetadata, SITE_URL } from "@/lib/seo";

const title = "Free AI Movie Picker for Family Movie Night";
const description = "Pick 3 movies you love and get free AI recommendations for family movie night. Set age caps, search by mood, and find where to stream in the United States and Canada.";

export const metadata = pageMetadata({ path: "/", title, description });

const homeSchema = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: "Next Movie",
      alternateName: "NextMovie",
      url: `${SITE_URL}/`,
      inLanguage: "en-US",
    },
    {
      "@type": "WebApplication",
      "@id": `${SITE_URL}/#app`,
      name: "Next Movie",
      url: `${SITE_URL}/`,
      description,
      applicationCategory: "EntertainmentApplication",
      operatingSystem: "Web browser",
      inLanguage: "en-US",
      offers: { "@type": "Offer", url: `${SITE_URL}/`, price: 0, priceCurrency: "USD" },
      creator: { "@type": "Organization", name: "The Web Guys", url: "https://thewebguys.ca" },
    },
  ],
};

const familyGuide = "/blog/age-appropriate-movies-for-kids";

export default function Home() {
  return (
    <>
      <ClientPage />

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(homeSchema) }} />

      <section aria-labelledby="movie-night-guide" className="border-t border-gray-800 bg-[#0a0a1a] text-white">
        <div className="mx-auto max-w-5xl space-y-10 px-6 py-10">
          <div className="max-w-2xl">
            <h2 id="movie-night-guide" className="text-2xl font-bold">How to find your next movie</h2>
            <ol className="mt-4 list-decimal space-y-2 pl-5 text-gray-300">
              <li>Pick three movies you already love, or describe what you’re in the mood for.</li>
              <li>Set an age cap. For a family movie night, use the youngest viewer’s rating limit.</li>
              <li>See why each movie was picked and check where it’s available to stream.</li>
            </ol>
            <p className="mt-4 text-gray-300">
              Start as a guest for free. Sign in to save family profiles and pick up where you left off.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-semibold">Browse movies by genre</h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {GENRES.map((genre) => (
                <li key={genre.slug}>
                  <Link href={`/genres/${genre.slug}`} className="block rounded-lg border border-gray-700 px-3 py-2 text-sm text-gray-200 hover:border-purple-400">
                    {genre.name} movies
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="text-xl font-semibold">Where to watch</h2>
            <p className="mt-2 max-w-2xl text-gray-300">
              Browse streaming services in your selected country, compare MPAA ratings, and open a movie to see its runtime and watch options.
            </p>
            <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
              <li><Link href="/watch" className="text-purple-300 underline">Browse all streaming services</Link></li>
              <li><Link href="/watch/netflix" className="text-purple-300 underline">Netflix movies</Link></li>
              <li><Link href="/watch/disney-plus" className="text-purple-300 underline">Disney+ movies</Link></li>
              <li><Link href={familyGuide} className="text-purple-300 underline">Age-appropriate movie guide</Link></li>
            </ul>
          </div>
        </div>
      </section>
      <SiteFooter />
    </>
  );
}

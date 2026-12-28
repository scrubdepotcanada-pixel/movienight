import { guidePath, streamingGuides } from "@/lib/streaming-guides";
import Link from "next/link";
import ClientPage from "../ClientPage";
import SiteFooter from "@/components/SiteFooter";
import { GENRES } from "@/lib/genres";
import { pageMetadata, SITE_URL } from "@/lib/seo";

const title = "Next Movie | Free AI Movie Picker for Family Movie Night";
const description = "What should you watch tonight? Pick three favorites or describe your mood. Get free movie recommendations with age ratings and streaming options. No signup needed.";

export const metadata = pageMetadata({ path: "/", title, description });

const homeSchema = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: "Next Movie",
      alternateName: ["NextMovie", "نکست مووی"],
      url: `${SITE_URL}/`,
      inLanguage: ["en-US", "fa-IR", "es", "fr"],
    },
    {
      "@type": "WebApplication",
      "@id": `${SITE_URL}/#app`,
      name: "Next Movie",
      url: `${SITE_URL}/`,
      description,
      isPartOf: { "@id": `${SITE_URL}/#website` },
      browserRequirements: "Requires JavaScript",
      applicationCategory: "EntertainmentApplication",
      operatingSystem: "Web browser",
      inLanguage: ["en-US", "fa-IR", "es", "fr"],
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
            <h2 id="movie-night-guide" className="text-2xl font-bold">How does the free AI movie recommendation generator work?</h2>
            <p className="mt-3 text-gray-300">
              Next Movie is a free AI movie picker for families. It runs in your browser on Windows, Mac, iPhone and Android. You can get recommendations without downloading an app or creating an account.
            </p>
            <ol className="mt-4 list-decimal space-y-2 pl-5 text-gray-300">
              <li>Pick three movies you love, add up to two more if you like, or describe your mood.</li>
              <li>Set an age cap. For a family movie night, use the youngest viewer’s rating limit.</li>
              <li>See why each movie was picked and check where it’s available to stream.</li>
            </ol>
            <p className="mt-4 text-gray-300">
              For US streaming options, select United States as your streaming country. Open a title to check subscription, rental and purchase options.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-semibold">What should we watch tonight?</h2>
            <p className="mt-3 max-w-2xl leading-relaxed text-gray-300">
              For a short family comedy, try <Link className="text-purple-300 underline" href="/movies/862">Toy Story</Link> (G, 81 minutes).
              For a gentler night, <Link className="text-purple-300 underline" href="/movies/8392">My Neighbor Totoro</Link> (G, 86 minutes)
              follows two sisters as they discover the forest spirits near their new home.
              For a mystery with an older crowd, try <Link className="text-purple-300 underline" href="/movies/546554">Knives Out</Link> (PG-13, 131 minutes).
            </p>
            <div className="my-5 grid gap-3 sm:grid-cols-2">
              {[
                ["home-alone", "Slapstick for the whole family", "Home Alone"],
                ["paddington", "A gentle comedy for younger kids", "Paddington"],
                ["parasite", "A tense evening for adults", "Parasite"],
                ["a-separation", "An Iranian drama to discuss afterward", "A Separation"],
              ].map(([key, mood, title]) => (
                <Link href={`/movies-like/${key}`} key={key} className="rounded-2xl border border-purple-300/15 bg-purple-950/20 p-4 hover:border-purple-300">
                  <span className="block text-sm text-gray-300">{mood}</span>
                  <span className="mt-1 block font-semibold text-purple-200">Movies like {title} →</span>
                </Link>
              ))}
            </div>
            <ul className="mt-3 space-y-2 text-purple-300 underline">
              <li><Link href="/iranian-movies">Iranian movies to watch by mood and runtime</Link></li>
              <li><Link href="/blog/what-to-watch-tonight">What to watch tonight by mood and time</Link></li>
              <li><Link href="/movies-like">Find movies like your favorites</Link></li>
              <li><Link href="/blog/movies-like-inside-out">Movies like Inside Out</Link></li>
              <li><Link href="/blog/family-movie-recommendations">Family movie recommendations by age</Link></li>
              <li><Link href="/blog/movies-under-90-minutes">Movies under 90 minutes</Link></li>
              <li><Link href="/blog/best-comedy-movies-for-family-movie-night">Family comedies by age rating and runtime</Link></li>
              <li><Link href="/blog/best-korean-movies-to-watch">Korean thrillers and horror movies to watch</Link></li>
              <li><Link href="/blog/justwatch-alternatives-ai-movie-finders">JustWatch alternatives for choosing a movie</Link></li>
            </ul>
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
              {streamingGuides.map((guide) => (
                <li key={guide.slug}><Link className="text-purple-300 underline" href={guidePath(guide)}>{guide.title}</Link></li>
              ))}
              <li><Link href={familyGuide} className="text-purple-300 underline">Age-appropriate movie guide</Link></li>
            </ul>
          </div>
        </div>
      </section>
      <SiteFooter />
    </>
  );
}

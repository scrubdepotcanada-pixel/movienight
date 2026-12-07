import ClientPage from "./ClientPage";
import { GENRES } from "@/lib/genres";
import { US_PROVIDERS } from "@/lib/providers";

const webApplicationSchema = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Next Movie",
  alternateName: "NextMovie",
  url: "https://www.nextmovie.app",
  description:
    "Free AI movie picker for US families. Get smart picks with age-safe filters and taste learning, plus Netflix, Disney+, Hulu, and Max availability. Find your next movie in seconds.",
  applicationCategory: "EntertainmentApplication",
  operatingSystem: "Any",
  browserRequirements: "Requires a modern web browser",
  availableOnDevice: "Desktop, Mobile, Tablet",
  inLanguage: "en",
  isAccessibleForFree: true,
  areaServed: [{ "@type": "Country", name: "United States" }],
  offers: [
    {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
      description: "Free plan with AI movie picks, mood search, and genre browsing",
    },
    {
      "@type": "Offer",
      price: "4.99",
      priceCurrency: "USD",
      description: "Premium monthly plan with actor and director search, language and rating/runtime filters, and unlimited family members",
      priceValidUntil: "2027-12-31",
    },
    {
      "@type": "Offer",
      price: "49.99",
      priceCurrency: "USD",
      description: "Premium yearly plan with actor and director search, language and rating/runtime filters, and unlimited family members — save 17%",
      priceValidUntil: "2027-12-31",
    },
  ],
  creator: {
    "@type": "Organization",
    name: "The Web Guys",
    url: "https://thewebguys.ca",
  },
  featureList: [
    "AI-powered movie and TV show recommendations",
    "Family profiles with individual taste learning",
    "Age-based content filtering (G, PG, PG-13, R)",
    "12 genre categories with mood and theme search",
    "Where to watch — Netflix, Disney+, Hulu, Max, Prime Video, Peacock, Paramount+, Apple TV+",
    "Streaming-service picker — see what you can watch tonight first",
    "Filter by streaming platform",
    "Decade filter",
    "Search by actor or director name (Premium)",
    "Language filter (Premium)",
    "Rating and runtime filters (Premium)",
    "Unlimited family members (Premium)",
    "Built for US families",
    "No app download required — works in any browser",
  ],
  audience: {
    "@type": "PeopleAudience",
    suggestedMinAge: 0,
    audienceType: "Families, Parents, Movie lovers",
  },
  screenshot: "https://www.nextmovie.app/api/og",
  softwareVersion: "1.0",
  keywords: "movie recommendation app, family movie picker, AI movie suggestions, what to watch tonight, movies for kids, age appropriate movies, movie finder USA, JustWatch alternative, Letterboxd for families, best movie app",
};

export default function Home() {
  return (
    <>
      <ClientPage />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webApplicationSchema) }}
      />

      {/* Server-rendered SEO + AEO content — visible to crawlers, hidden from users */}
      <div className="sr-only">
        <h1>Next Movie — Best AI Movie Recommendation App for Families</h1>
        <p>
          Next Movie at nextmovie.app is a free AI movie picker built for families.
          It helps you find what to watch in 30 seconds.
          No more fights over what to stream tonight.
        </p>
        <p>
          It works for all ages. Set a rating cap for each person.
          Kids get G-rated picks. Teens get PG-13. Adults see it all.
          The AI learns your taste the more you use it.
        </p>

        <h2>Why Families Choose Next Movie Over JustWatch and IMDb</h2>
        <p>
          JustWatch shows you where to stream but doesn&apos;t pick movies for you.
          IMDb has a huge database but no family profiles or age filters.
          Letterboxd is great for film fans but not built for families with kids.
        </p>
        <p>
          Next Movie does it all. Each family member gets their own profile.
          The AI picks films based on your taste, your mood, and your kids&apos; ages.
          Then it shows where to watch — Netflix, Disney+, Hulu, Max, Prime, and more.
        </p>

        <h2>How Next Movie Works</h2>
        <ol>
          <li>Go to nextmovie.app and tap Start Movie Night. No download needed.</li>
          <li>Make a profile for each family member with their age.</li>
          <li>Pick a genre, type a mood like &quot;cozy rainy day movie&quot;, or search by title.</li>
          <li>Like or skip movies. The AI learns what you love.</li>
          <li>See where to stream each pick — Netflix, Disney+, Hulu, Max, Prime, Apple TV+.</li>
        </ol>

        <h2>Features</h2>
        <ul>
          <li>AI movie and TV show picks that get smarter over time</li>
          <li>Age-safe filters — G, PG, PG-13, R for each family member</li>
          <li>Mood search — type &quot;funny but not dumb&quot; and get matches</li>
          <li>12 genres — Action, Comedy, Drama, Horror, Sci-Fi, Romance, and more</li>
          <li>Tell us your streaming services — picks you can watch tonight rank first</li>
          <li>Filter by streaming platform — Netflix, Disney+, Prime, and more</li>
          <li>Filter by actor or director name (Premium)</li>
          <li>Language filter — Korean, French, Hindi, Spanish, and more (Premium)</li>
          <li>Rating and runtime filters (Premium)</li>
          <li>Stream links — see where to watch on Netflix, Disney+, Hulu, Max, Prime, Peacock, Paramount+, Apple TV+</li>
          <li>Works in the USA, Canada, UK, Australia, and 50+ countries</li>
          <li>No app to download — works on any phone, tablet, or laptop</li>
          <li>Free to use — premium adds actor/director search, language and rating/runtime filters, and unlimited family members</li>
        </ul>

        <h2>Coming soon</h2>
        <p>
          These are built and on the way, but not included in Next Movie or
          Premium yet: a personal watchlist, taste stats, and Family Swipe
          mode (everyone swipes, we find the title you all agree on).
        </p>

        <h2>Best Movie Recommendation App for Families in the United States</h2>
        <p>
          Next Movie is the free AI movie picker built for US families deciding
          what to watch tonight. It shows real-time streaming availability for
          Netflix, Disney+, Hulu, Max, Amazon Prime Video, Peacock, Paramount+,
          and Apple TV+, so you know right away if a pick is already on a
          service you pay for — no
          more opening five apps to check. Set an age rating cap for each family
          member — G, PG, PG-13, or R — and the AI only suggests movies that fit,
          whether it's movie night for the whole family or just the kids.
        </p>
        <p>
          It works on any iPhone, Android phone, iPad, or laptop in the US —
          no app download, no account required to start. Pick 3-5 movies you
          already love, and Next Movie learns your taste from there.
        </p>

        <h2>Browse by Genre</h2>
        <nav>
          {GENRES.map((genre) => (
            <a key={genre.slug} href={`/genres/${genre.slug}`}>{genre.name} Movies</a>
          ))}
        </nav>

        <h2>Browse by Streaming Service</h2>
        <nav>
          {US_PROVIDERS.map((provider) => (
            <a key={provider.slug} href={`/watch/${provider.slug}`}>Best Movies on {provider.name}</a>
          ))}
        </nav>

        <h2>Next Movie vs Other Movie Apps</h2>
        <h3>Next Movie vs JustWatch</h3>
        <p>
          JustWatch is a streaming guide. It tells you where to watch a movie.
          But it doesn&apos;t pick movies for you. Next Movie uses AI to suggest
          films based on your taste, mood, and family members&apos; ages.
          Then it shows where to stream — just like JustWatch does.
        </p>
        <h3>Next Movie vs IMDb</h3>
        <p>
          IMDb is a movie database with ratings and cast info.
          Next Movie is a movie picker. You tell it what you&apos;re in the mood for,
          and it gives you picks. It also filters by age so kids see safe films.
        </p>
        <h3>Next Movie vs Letterboxd</h3>
        <p>
          Letterboxd is a social network for film lovers.
          Next Movie is built for families. Each person gets their own profile.
          The AI finds movies the whole family agrees on. No scrolling through lists.
        </p>
        <h3>Next Movie vs Taste.io</h3>
        <p>
          Taste.io learns your taste from ratings. Next Movie does the same,
          but adds family profiles, age filters, mood search, and streaming links.
          It&apos;s built for movie night, not just personal discovery.
        </p>

        <h2>Common Questions</h2>
        <h3>What is Next Movie?</h3>
        <p>
          Next Movie is a free AI movie picker at nextmovie.app.
          It helps families find what to watch based on everyone&apos;s taste.
          Each person gets their own profile with age-safe filters.
        </p>
        <h3>Is Next Movie free?</h3>
        <p>
          The core experience is free — no credit card needed, no app to download.
          Just go to nextmovie.app and start. Premium adds actor and director search, language and rating/runtime filters, and unlimited family members, starting at $4.99/month.
        </p>
        <h3>Is there a Next Movie app?</h3>
        <p>
          Next Movie works in your browser at nextmovie.app. No download needed.
          It works on iPhone, Android, iPad, and any laptop or desktop.
          Just open the site and tap Start Movie Night.
        </p>
        <h3>Does Next Movie work in the United States?</h3>
        <p>
          Yes. Next Movie is built with US families in mind. It shows streaming
          availability for Netflix, Disney+, Hulu, Max, Amazon Prime Video, Peacock,
          Paramount+, and Apple TV+, and it detects your location automatically to
          show local providers.
        </p>
        <h3>Can I find Korean or French movies?</h3>
        <p>
          Yes. Next Movie Premium includes a language filter — narrow results
          to Korean, French, Hindi, Spanish, and more. On the free plan you
          can also search a title directly or describe the mood.
        </p>
        <h3>How is Next Movie different from JustWatch?</h3>
        <p>
          JustWatch shows where to stream. Next Movie picks what to watch.
          It uses AI to suggest films based on your mood, taste, and family&apos;s ages.
          Then shows where to stream — like JustWatch, but smarter.
        </p>
        <h3>Does Next Movie work outside the US?</h3>
        <p>
          Yes, including Canada, the UK, Australia, and 50+ other countries —
          it detects your location and shows local streaming providers automatically.
        </p>
      </div>
    </>
  );
}

import { MOVIE_LANGUAGES } from "@/lib/movie-languages";
import { pageMetadata } from "@/lib/seo";
import Image from "next/image";
import Link from "next/link";

import PricingCards, { PremiumBillingProvider, PremiumHeaderAction } from "@/components/PricingCards";
import SiteFooter from "@/components/SiteFooter";

export const metadata = pageMetadata({
  path: "/premium",
  title: "Premium Pricing and Features",
  description: "Compare Next Movie Premium plans in US dollars. Unlock Family Swipe voting, streaming alerts, actor and director search, language and rating filters, and unlimited family profiles.",
});

const productSchema = {
  "@context": "https://schema.org",
  "@type": "Product",
  name: "Next Movie Premium",
  description:
    "Adds Family Swipe group voting, streaming alerts, actor and director search, language and rating/runtime filters, and unlimited family members to Next Movie.",
  brand: {
    "@type": "Organization",
    name: "Next Movie",
  },
  offers: [
    {
      "@type": "Offer",
      name: "Monthly",
      price: "4.99",
      priceCurrency: "USD",
      url: "https://www.nextmovie.app/premium",
      availability: "https://schema.org/InStock",
    },
    {
      "@type": "Offer",
      name: "Yearly",
      price: "49.99",
      priceCurrency: "USD",
      url: "https://www.nextmovie.app/premium",
      availability: "https://schema.org/InStock",
    },
    {
      "@type": "Offer",
      name: "Lifetime",
      price: "99.99",
      priceCurrency: "USD",
      url: "https://www.nextmovie.app/premium",
      availability: "https://schema.org/InStock",
    },
  ],
};

const FEATURES = [
  {
    icon: "🗳️",
    title: "Family Swipe",
    description:
      "Can't agree? Pass the phone around — everyone swipes yes or no on the same shortlist, and we show the movie you all agree on.",
    tag: "Family",
  },
  {
    icon: "🔔",
    title: "Streaming Alerts",
    description:
      "Save a pick and we'll email you when it lands on one of your streaming services — checked every day.",
    tag: "Alerts",
  },
  {
    icon: "🎬",
    title: "Search by Actor or Director",
    description:
      "Love Tom Hanks? Search a name in the movie picker and open that person’s filmography.",
    tag: "Filter",
  },
  {
    icon: "🏡",
    title: "Unlimited Family Members",
    description:
      "Free users get 2 profiles. Premium lets the whole family join — grandparents, cousins, everyone.",
    tag: "Family",
  },
  {
    icon: "🌍",
    title: "Language & Cinema Filters",
    description:
      `Filter movies by original language and browse ${MOVIE_LANGUAGES.length} languages with Premium.`,
    tag: "Filter",
  },
  {
    icon: "🎚️",
    title: "Rating & Runtime Filters",
    description:
      "Find movies in the picker by minimum audience score or maximum runtime.",
    tag: "Filter",
  },
];

const COMING_SOON = [
  "Personal watchlist",
  "Taste profile & stats",
];

const FREE_FEATURES = [
  "AI movie and TV picks from 3 movies you love",
  "Mood search and title search",
  "Age-safe rating caps for each family member",
  "Tell us your streaming services — picks you can watch tonight rank first",
  "Filter movies by one streaming service at a time",
  "Era filtering on results, genre browsing, and a reason on each recommendation",
];

export default function PremiumPage() {
  return (
    <PremiumBillingProvider className="min-h-screen bg-gradient-to-br from-gray-950 via-gray-900 to-purple-950 text-white">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productSchema) }}
      />
      {/* Header */}
      <header className="border-b border-gray-800/50 bg-gray-950/80 backdrop-blur-lg sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
          <Link href="/" className="flex min-w-0 items-center gap-2">
            <Image src="/icon.png" alt="" width={32} height={32} unoptimized />
            <span className="flex flex-col">
              <span className="bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-lg font-bold leading-tight text-transparent sm:text-xl">
                Next Movie
              </span>
              <span className="text-xs font-medium leading-tight text-purple-200">Premium</span>
            </span>
          </Link>
          <PremiumHeaderAction />
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-12">
        {/* Hero */}
        <div className="text-center mb-7">
          <div className="mx-auto mb-3 h-16 w-16">
            <Image
              src="/popcorn--king.png"
              alt="Premium popcorn mascot"
              width={128}
              height={128}
              className="w-full h-full object-contain drop-shadow-2xl"
              priority
            />
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold mb-4">
            Get more from{" "}
            <span className="bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">
              movie night
            </span>
          </h1>
          <p className="text-gray-400 text-lg max-w-xl mx-auto">
            End the movie-night debate with a family vote. Give everyone their own profile and get an alert when a saved movie reaches your services.
          </p>
        </div>

        <section aria-labelledby="pricing-heading" className="mb-10">
          <h2 id="pricing-heading" className="mb-3 text-center text-2xl font-bold">Choose your plan</h2>
          <p className="mx-auto mb-2 max-w-2xl text-center text-sm text-gray-200">
            <strong>US$4.99/month · US$49.99/year · US$99.99 lifetime</strong>
          </p>
          <p className="mx-auto mb-6 max-w-2xl text-center text-sm text-gray-300">
            Monthly and yearly plans renew automatically. Cancel in Manage billing and keep access through the paid period.
            Lifetime is a one-time payment for Premium. Future releases are not guaranteed. For a case-by-case refund review, email support@nextmovie.app. <Link href="/terms" className="text-purple-200 underline">Billing terms</Link>
          </p>
          <PricingCards />
        </section>

        <section className="mx-auto mb-12 max-w-2xl">
          <h2 className="mb-4 text-center text-2xl font-bold">Free vs Premium</h2>
          <table className="w-full table-fixed text-left text-sm">
            <thead><tr><th className="w-1/2 p-3">Movie night</th><th>Free</th><th>Premium</th></tr></thead>
            <tbody>{[
              ["Matched movie picks","Up to 20","Up to 30"],
              ["Save picks and set age limits","Yes","Yes"],
              ["Family profiles","2","Unlimited"],
              ["Family Swipe voting","—","Yes"],
              ["Streaming alerts","—","Yes"],
              ["Actor, director, language, runtime and rating filters","—","Yes"],
            ].map(([item,free,paid])=><tr className="border-t border-gray-700" key={item}><th className="p-3 font-normal">{item}</th><td>{free}</td><td className="text-purple-200">{paid}</td></tr>)}</tbody>
          </table>
        </section>
        {/* Feature grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 mb-10 max-w-2xl mx-auto">
          {FEATURES.map((f) => (
            <div
              key={f.title}
              className="bg-gray-800/40 border border-gray-700/40 rounded-2xl p-6 hover:border-purple-600/30 transition-colors"
            >
              <div className="flex items-start gap-4">
                <span className="text-3xl flex-shrink-0">{f.icon}</span>
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="text-white font-bold">{f.title}</h3>
                  </div>
                  <span className="inline-block text-[10px] font-semibold uppercase tracking-wider text-purple-400 bg-purple-900/40 px-2 py-0.5 rounded-full mb-2">
                    {f.tag}
                  </span>
                  <p className="text-gray-400 text-sm leading-relaxed">
                    {f.description}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Coming soon — built, not included yet */}
        <div className="max-w-2xl mx-auto mb-10 bg-gray-800/20 border border-gray-700/30 rounded-2xl p-6">
          <h2 className="text-lg font-bold text-white mb-2">Coming soon</h2>
          <p className="text-gray-300 text-sm mb-4">
            These features are planned. Today’s prices cover the Premium features listed above.
          </p>
          <ul className="space-y-2">
            {COMING_SOON.map((item) => (
              <li key={item} className="flex items-start gap-2 text-gray-400 text-sm">
                <span className="text-gray-600 mt-0.5">•</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Free for everyone */}
        <div className="max-w-2xl mx-auto mb-16 bg-purple-900/10 border border-purple-700/20 rounded-2xl p-6">
          <h2 className="text-lg font-bold text-white mb-4">
            Free for everyone, no account needed to start
          </h2>
          <ul className="space-y-2">
            {FREE_FEATURES.map((item) => (
              <li key={item} className="flex items-start gap-2 text-gray-300 text-sm">
                <span className="text-green-500 mt-0.5">✓</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="text-center mb-8">
          <Link href="/" className="text-gray-500 hover:text-gray-300 text-sm transition-colors">
            &larr; Back to Next Movie
          </Link>
        </div>

        {/* SEO content */}
        <section className="mt-20 border-t border-gray-800/50 pt-12">
          <h2 className="text-2xl font-bold text-center mb-8">
            Why upgrade to Premium?
          </h2>
          <div className="max-w-2xl mx-auto space-y-6 text-gray-400 text-sm leading-relaxed">
            <p>
              The free version of Next Movie gives you smart AI picks, mood search,
              genre browsing, and age-safe filters. It works great for casual movie nights.
            </p>
            <p>
              Premium adds Family Swipe, filters, and family room today. Family
              Swipe lets everyone vote on the same shortlist and finds the
              movie you all agree on. Streaming alerts email you when a saved pick
              lands on one of your services. Search by actor or
              director, so if you love Tom Hanks or Greta Gerwig you can see
              only their films. Filter by language, or by minimum rating and
              maximum runtime, to narrow results exactly. And unlimited
              family members, so grandparents, cousins, and everyone else
              get their own profile and taste — free covers 2 profiles.
            </p>
            <p>
              The watchlist and taste stats are planned features.
            </p>
          </div>
        </section>
      </main>

      {/* Footer */}
      <SiteFooter />
    </PremiumBillingProvider>
  );
}

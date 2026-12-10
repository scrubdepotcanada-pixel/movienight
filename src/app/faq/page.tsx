import { pageMetadata } from "@/lib/seo";
import Link from "next/link";
import SiteFooter from "@/components/SiteFooter";

export const metadata = pageMetadata({
  path: "/faq",
  title: "Movie Picker FAQ",
  description: "Learn how to get free movie picks, set age caps, find streaming options in your streaming country, and manage Next Movie Premium.",
});

const FAQS = [
  {
    question: "What is Next Movie and how does it work?",
    answer:
      "Next Movie is a free AI movie picker that helps you decide what to watch. You tell it your mood, pick a genre, and it suggests movies the whole family will enjoy. Each person gets their own taste profile, so the AI learns what you like over time. Visit nextmovie.app to try it right now.",
  },
  {
    question: "Is Next Movie really free?",
    answer:
      "The core experience is free — no credit card, no account required. Just open nextmovie.app, pick 3 movies you love, and get recommendations. Premium (US$4.99/month, US$49.99/year, or US$99.99 lifetime) adds actor and director search, language and rating/runtime filters, and unlimited family members, but everything you need to get a great recommendation is free.",
  },
  {
    question: "How is Next Movie different from JustWatch or IMDb?",
    answer:
      "JustWatch and IMDb are great for browsing catalogs, but they do not learn your taste. Next Movie uses AI to study what you like and dislike. It gets smarter every time you rate a movie. It also filters by age rating, which makes it ideal for families.",
  },
  {
    question: "Does Next Movie work for families in the United States?",
    answer:
      "Yes. Next Movie detects your streaming country and shows local availability. You can also select the United States or Canada, and Premium members can choose from the full country list. You can set each family member's age rating to G, PG, PG-13, or R, and the AI only suggests movies that fit each person's rating.",
  },
  {
    question: "How does the AI learn what movies I like?",
    answer:
      "For saved profiles, Next Movie uses your picks and feedback to personalize future recommendations. Marking a movie as watched helps keep it out of later picks.",
  },
  {
    question: "Can I filter movies by age rating for my kids?",
    answer:
      "Yes. Each family member gets their own profile with a content rating limit. Set it to G for young children, PG for the whole family, or PG-13 for teens. The AI respects these limits and only shows age-appropriate movies.",
  },
  {
    question: "What streaming services does Next Movie work with?",
    answer:
      "Next Movie shows where each movie is available across Netflix, Disney+, Hulu, Max, Amazon Prime Video, Peacock, Paramount+, and Apple TV+, and many more. Availability is shown by country, so you always know if you can watch it on a service you already pay for.",
  },
  {
    question: "Is there a Next Movie app I can download?",
    answer:
      "Next Movie is a web app, so there is nothing to download. Just open nextmovie.app in your phone or tablet browser and it works like a native app. You can add it to your home screen for quick access. It loads fast on any device.",
  },
  {
    question: "How does Next Movie compare to Letterboxd for families?",
    answer:
      "Letterboxd is great for movie logging and reviews. Next Movie focuses on finding your next watch as a family. It adds AI taste learning and age-based filters, so everyone in the family gets picks that fit them. Think of it as a family-first movie picker rather than a social film diary.",
  },
  {
    question: "Can I find movies in other languages like Korean or French?",
    answer:
      "Yes. Next Movie Premium includes a language filter — narrow results to Korean, French, Spanish, Hindi, and more. You can also search for a specific title or ask for one in mood search on the free plan, and the AI still learns your taste either way.",
  },
  {
    question: "What is Family Swipe mode?",
    answer:
      "Family Swipe is a Premium feature for nights when nobody can agree. Pick who is watching, pass one phone around, and everyone swipes yes or no on the same shortlist. Next Movie then shows the movies everyone said yes to, plus the closest runners-up. Picks respect the strictest age rating among the people watching.",
  },
  {
    question: "Can Next Movie tell me when a movie comes to my streaming service?",
    answer:
      "Yes, with Premium. Save a pick, turn on streaming alerts on your Saved Picks page, and Next Movie checks every day. When a saved movie or show lands on one of your family's streaming services, you get one email listing what's new. If you haven't chosen your services, it alerts on any subscription streaming service.",
  },
  {
    question: "Does Next Movie have a premium version?",
    answer:
      "Yes. Next Movie Premium adds Family Swipe group voting, streaming alerts for saved picks, actor and director search, language and rating/runtime filters, and unlimited family members. The free version gives you AI picks, mood and title search, a streaming-platform filter, genre browsing, and age-safe filters at no cost.",
  },
  {
    question: "Does Next Movie work outside the US?",
    answer:
      "Next Movie estimates your streaming country from your internet connection. Use the Streaming country selector to change it. Premium opens the full country list. Watch listings vary by country.",
  },
];

export default function FAQPage() {
  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQS.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-950 via-gray-900 to-purple-950 text-white">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />

      {/* Header */}
      <header className="border-b border-gray-800/50 bg-gray-950/80 backdrop-blur-lg sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <span className="text-xl font-bold bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">
              Next Movie
            </span>
          </Link>
          <Link
            href="/?fresh=1"
            className="bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white rounded-xl px-5 py-2 text-sm font-bold transition-all"
          >
            Try It Free
          </Link>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-12">
        {/* Page heading */}
        <div className="text-center mb-12">
          <h1 className="text-4xl sm:text-5xl font-bold mb-4">
            Frequently Asked{" "}
            <span className="bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">
              Questions
            </span>
          </h1>
          <p className="text-gray-400 text-lg max-w-xl mx-auto">
            Everything you want to know about Next Movie, the free AI movie
            picker for families.
          </p>
        </div>

        {/* FAQ list */}
        <div className="space-y-6">
          {FAQS.map((faq) => (
            <div
              key={faq.question}
              className="bg-gray-800/40 border border-gray-700/40 rounded-2xl p-6 hover:border-purple-600/30 transition-colors"
            >
              <h2 className="text-lg font-bold text-white mb-3">
                {faq.question}
              </h2>
              <p className="text-gray-400 text-sm leading-relaxed">
                {faq.answer}
              </p>
            </div>
          ))}
        </div>

        {/* CTA */}
        <div className="text-center mt-12">
          <p className="text-gray-400 mb-4">
            Still have questions? Try Next Movie for free and see for yourself.
          </p>
          <Link
            href="/?fresh=1"
            className="inline-block bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white rounded-xl px-8 py-3 font-bold transition-all shadow-md shadow-purple-900/30"
          >
            Start Movie Night
          </Link>
        </div>
      </main>

      {/* Footer */}
      <SiteFooter />
    </div>
  );
}

import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { SessionProvider } from "next-auth/react";
import Script from "next/script";
import "./globals.css";
import GoogleAnalytics from "@/components/GoogleAnalytics";
import { ADSENSE_CLIENT_ID } from "@/components/AdBanner";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Next Movie — AI Movie Picks for the Whole Family",
    template: "%s | Next Movie",
  },
  description:
    "Free AI movie picker for US families. Get smart picks for every age, see where to stream on Netflix, Disney+, Hulu, Max, and more, and stop fighting over what to watch.",
  metadataBase: new URL("https://nextmovie.app"),
  keywords: [
    "movie recommendations",
    "family movie night",
    "what to watch",
    "AI movie picker",
    "movie suggestions",
    "family movie app",
    "movie finder",
    "kids movie recommendations",
    "age appropriate movies",
    "movie night picker",
    "best movies to watch",
    "movie recommendation app",
    "what movie should I watch",
    "family friendly movies",
    "movie ideas for tonight",
    "what to watch tonight USA",
    "family movie app USA",
  ],
  authors: [{ name: "Next Movie", url: "https://nextmovie.app" }],
  creator: "thewebguys.ca",
  publisher: "Next Movie",
  alternates: {
    canonical: "https://nextmovie.app",
  },
  openGraph: {
    title: "Next Movie — AI Movie Picks for the Whole Family",
    description:
      "Stop scrolling, start watching. Smart movie picks for every US family member — filtered by age, free to use, with Netflix, Disney+, Hulu, and Max availability built in.",
    url: "https://nextmovie.app",
    siteName: "Next Movie",
    locale: "en_US",
    type: "website",
    images: [
      {
        url: "/api/og",
        width: 1200,
        height: 630,
        alt: "Next Movie — AI-powered family movie recommendations",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Next Movie — AI Movie Picks for the Whole Family",
    description:
      "Stop scrolling, start watching. Smart movie picks for every family member — free.",
    images: ["/api/og"],
  },
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon.ico", sizes: "32x32" },
    ],
    apple: "/favicon.svg",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  verification: {
    // Add your Google Search Console verification code here
    // google: "your-verification-code",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        {/* JSON-LD Structured Data for SEO + AEO */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebApplication",
              name: "Next Movie",
              alternateName: "NextMovie",
              url: "https://nextmovie.app",
              description:
                "Free AI movie picker for US families. Get smart picks with age-safe filters and taste learning, plus Netflix, Disney+, Hulu, and Max availability. Find your next movie in seconds.",
              applicationCategory: "EntertainmentApplication",
              operatingSystem: "Any",
              browserRequirements: "Requires a modern web browser",
              availableOnDevice: "Desktop, Mobile, Tablet",
              inLanguage: "en",
              isAccessibleForFree: true,
              areaServed: [
                { "@type": "Country", name: "United States" },
                { "@type": "Country", name: "Canada" },
                { "@type": "Country", name: "United Kingdom" },
                { "@type": "Country", name: "Australia" },
              ],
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
                "Where to watch — Netflix, Disney+, Prime Video, Apple TV+, Crave, Hulu",
                "Streaming-service picker — see what you can watch tonight first",
                "Filter by streaming platform",
                "Decade filter",
                "Search by actor or director name (Premium)",
                "Language filter (Premium)",
                "Rating and runtime filters (Premium)",
                "Unlimited family members (Premium)",
                "Works in the USA, Canada, UK, Australia, and 50+ countries",
                "No app download required — works in any browser",
              ],
              audience: {
                "@type": "PeopleAudience",
                suggestedMinAge: 0,
                audienceType: "Families, Parents, Movie lovers",
              },
              screenshot: "https://nextmovie.app/api/og",
              softwareVersion: "1.0",
              keywords: "movie recommendation app, family movie picker, AI movie suggestions, what to watch tonight, movies for kids, age appropriate movies, movie finder USA, movie finder Canada, JustWatch alternative, Letterboxd for families, best movie app",
            }),
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "FAQPage",
              mainEntity: [
                {
                  "@type": "Question",
                  name: "What is Next Movie?",
                  acceptedAnswer: {
                    "@type": "Answer",
                    text: "Next Movie is a free AI-powered movie recommendation app for families. It suggests movies based on your taste preferences, filters content by age rating (G, PG, PG-13, R), and shows you where to stream each movie.",
                  },
                },
                {
                  "@type": "Question",
                  name: "How does Next Movie recommend movies?",
                  acceptedAnswer: {
                    "@type": "Answer",
                    text: "Next Movie uses OpenAI to analyze your likes and dislikes across different genres. The more you interact (like, dislike, or pass on movies), the smarter the recommendations become. Each family member gets their own taste profile.",
                  },
                },
                {
                  "@type": "Question",
                  name: "Is Next Movie free?",
                  acceptedAnswer: {
                    "@type": "Answer",
                    text: "The core experience is free, with no credit card required — use it as a guest or sign in with Google to save your preferences across devices. An optional Premium plan ($4.99/month, $49.99/year, or $99.99 lifetime) adds actor and director search, language and rating/runtime filters, and unlimited family members.",
                  },
                },
                {
                  "@type": "Question",
                  name: "Can I filter movies by age rating for my kids?",
                  acceptedAnswer: {
                    "@type": "Answer",
                    text: "Yes. Each family member can have their own content rating limit — G for young kids, PG for family, PG-13 for teens, or R for adults. The AI only suggests age-appropriate movies for each profile.",
                  },
                },
                {
                  "@type": "Question",
                  name: "What streaming services does Next Movie support?",
                  acceptedAnswer: {
                    "@type": "Answer",
                    text: "Next Movie shows where each movie is available to stream, rent, or buy across Netflix, Disney+, Amazon Prime Video, Apple TV+, Hulu, Max, Peacock, Crave, and many more services. Availability is shown by country.",
                  },
                },
                {
                  "@type": "Question",
                  name: "Does Next Movie work in the United States?",
                  acceptedAnswer: {
                    "@type": "Answer",
                    text: "Yes. Next Movie is built for US families and shows streaming availability for Netflix, Disney+, Hulu, Max, Peacock, and Amazon Prime Video. It detects your location automatically and only suggests age-appropriate movies based on each family member's rating limit.",
                  },
                },
              ],
            }),
          }}
        />
      </head>
      <body className="min-h-full flex flex-col">
        <GoogleAnalytics />
        <Script
          async
          src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT_ID}`}
          crossOrigin="anonymous"
          strategy="afterInteractive"
        />
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  );
}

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
  metadataBase: new URL("https://www.nextmovie.app"),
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
  authors: [{ name: "Next Movie", url: "https://www.nextmovie.app" }],
  creator: "thewebguys.ca",
  publisher: "Next Movie",
  alternates: {
    canonical: "https://www.nextmovie.app",
  },
  openGraph: {
    title: "Next Movie — AI Movie Picks for the Whole Family",
    description:
      "Stop scrolling, start watching. Smart movie picks for every US family member — filtered by age, free to use, with Netflix, Disney+, Hulu, and Max availability built in.",
    url: "https://www.nextmovie.app",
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

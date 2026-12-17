import { cookies } from "next/headers";
import { WATCH_REGION_COOKIE } from "@/lib/watch-region";
import { resolveWatchRegion } from "@/lib/server-watch-region";
import { WatchRegionProvider } from "@/components/WatchRegionProvider";
import { headers } from "next/headers";
import { translated } from "@/lib/locales";
import { SITE_URL } from "@/lib/seo";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { SessionProvider } from "next-auth/react";
import "./globals.css";
import GoogleAnalytics from "@/components/GoogleAnalytics";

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
  metadataBase: new URL(SITE_URL),
  authors: [{ name: "Next Movie", url: SITE_URL }],
  creator: "The Web Guys",
  publisher: "Next Movie",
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
  verification: process.env.GOOGLE_SITE_VERIFICATION
    ? { google: process.env.GOOGLE_SITE_VERIFICATION }
    : undefined,
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [requestHeaders, jar] = await Promise.all([headers(), cookies()]);
  const settings = await resolveWatchRegion(requestHeaders, jar.get(WATCH_REGION_COOKIE)?.value);
  const locale = requestHeaders.get("x-nextmovie-language");
  return (
    <html
      lang={translated(locale) ? locale : "en-US"} dir={locale === "fa" ? "rtl" : "ltr"}
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <meta name="google-adsense-account" content="ca-pub-7449494514130870" />
      </head>
      <body className="min-h-full flex flex-col">
        <GoogleAnalytics />
        <SessionProvider>
          <WatchRegionProvider initial={settings}>{children}</WatchRegionProvider>
        </SessionProvider>
      </body>
    </html>
  );
}

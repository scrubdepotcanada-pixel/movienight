import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      // Applies when the apex host reaches Next.js. Domain redirects run upstream.
      // ads.txt and app-ads.txt answer directly on the apex: AdSense and AdMob check
      // https://nextmovie.app/ads.txt and may report "Not found" on a redirect.
      {
        source: "/:path((?!ads\\.txt$|app-ads\\.txt$).*)",
        has: [{ type: "host", value: "nextmovie\\.app" }],
        destination: "https://www.nextmovie.app/:path",
        permanent: true,
      },
      { source: "/movie/:id(\\d+)-:slug", destination: "/movies/:id", permanent: true },
      { source: "/movie/:id(\\d+)", destination: "/movies/:id", permanent: true },
      // Slug-only links (e.g. /movie/up) are resolved to the real id by /movies/[id].
      { source: "/movie/:slug", destination: "/movies/:slug", permanent: true },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "image.tmdb.org",
        pathname: "/t/p/**",
      },
    ],
  },
};

export default nextConfig;

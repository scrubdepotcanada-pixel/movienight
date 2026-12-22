import { persianGuides, guidePathFa } from "@/lib/persian-guides";
import { guidePath, streamingGuides } from "@/lib/streaming-guides";
import { guides } from "@/lib/similar-movies";
import type { MetadataRoute } from "next";
import { BLOG_POSTS } from "@/lib/blog";
import { GENRES } from "@/lib/genres";
import { US_PROVIDERS } from "@/lib/providers";
import { translations, pilot, localPath } from "@/lib/locales";
import { alternatives, SITE_URL } from "@/lib/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [
    ...persianGuides.map(g => guidePathFa(g.slug)),
    ...translations.flatMap(lang => pilot.map(path => localPath(lang, path))),
    "/", "/premium", "/faq", "/genres", "/watch", "/blog",
    "/movies-like", "/iranian-movies", "/fa/family-movie-night",
    ...streamingGuides.map(guidePath),
    ...guides.map((guide) => `/movies-like/${guide.slug}`),
    ...GENRES.map((genre) => `/genres/${genre.slug}`),
    ...US_PROVIDERS.map((provider) => `/watch/${provider.slug}`),
  ];

  // Only pages we want indexed, all on www. Thin templated pages (/movies/<id> detail pages)
  // and legal pages stay crawlable through links but are not submitted.
  return [
    ...[...new Set(paths)].map((path) => ({ url: SITE_URL + path, alternates: { languages: alternatives(path) } })),
    ...BLOG_POSTS.map((post) => ({
      url: `${SITE_URL}/blog/${post.slug}`,
      lastModified: post.updated ?? post.date,
    })),
  ];
}

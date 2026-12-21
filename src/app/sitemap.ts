import { guidePath, streamingGuides } from "@/lib/streaming-guides";
import { films, guides } from "@/lib/similar-movies";
import type { MetadataRoute } from "next";
import { BLOG_POSTS } from "@/lib/blog";
import { GENRES } from "@/lib/genres";
import { US_PROVIDERS } from "@/lib/providers";
import { translations, pilot, localPath } from "@/lib/locales";
import { alternatives, SITE_URL } from "@/lib/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [
    ...translations.flatMap(lang => pilot.map(path => localPath(lang, path))),
    "/", "/premium", "/faq", "/genres", "/watch", "/blog", "/terms", "/privacy", "/privacy/data-deletion",
    "/movies-like", "/fa/family-movie-night",
    ...streamingGuides.map(guidePath),
    ...guides.map((guide) => `/movies-like/${guide.slug}`),
    ...GENRES.map((genre) => `/genres/${genre.slug}`),
    ...US_PROVIDERS.map((provider) => `/watch/${provider.slug}`),
  ];

  const moviePaths = new Set(Object.keys(films).map((id) => `/movies/${id}`));
  for (const post of BLOG_POSTS) {
    for (const section of post.content) {
      for (const link of [section.href, ...(section.itemLinks ?? [])]) {
        if (link && /^\/movies\/\d+$/.test(link)) moviePaths.add(link);
      }
    }
  }

  return [
    ...[...paths, ...moviePaths].map((path) => ({ url: SITE_URL + path, alternates: { languages: alternatives(path) } })),
    ...BLOG_POSTS.map((post) => ({
      url: `${SITE_URL}/blog/${post.slug}`,
      lastModified: post.updated ?? post.date,
    })),
  ];
}

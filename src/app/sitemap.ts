import type { MetadataRoute } from "next";
import { BLOG_POSTS } from "@/lib/blog";
import { GENRES } from "@/lib/genres";
import { US_PROVIDERS } from "@/lib/providers";
import { SITE_URL } from "@/lib/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [
    "/", "/premium", "/faq", "/genres", "/watch", "/blog", "/terms", "/privacy", "/privacy/data-deletion",
    ...GENRES.map((genre) => `/genres/${genre.slug}`),
    ...US_PROVIDERS.map((provider) => `/watch/${provider.slug}`),
  ];

  return [
    ...paths.map((path) => ({ url: `${SITE_URL}${path}` })),
    ...BLOG_POSTS.map((post) => ({
      url: `${SITE_URL}/blog/${post.slug}`,
      lastModified: post.date,
    })),
  ];
}

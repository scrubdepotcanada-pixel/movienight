import type { Metadata } from "next";

export const SITE_URL = "https://www.nextmovie.app";

const defaultImage = {
  url: "/api/og",
  width: 1200,
  height: 630,
  alt: "Next Movie, the family movie picker",
};

export function pageMetadata({
  path, title, description, image, publishedTime, modifiedTime,
}: {
  path: string;
  title: string;
  description: string;
  image?: string;
  publishedTime?: string;
  modifiedTime?: string;
}): Metadata {
  const url = new URL(path, SITE_URL).href;
  const images = image ? [{ url: image, alt: title }] : [defaultImage];

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      ...(publishedTime ? { type: "article", publishedTime, modifiedTime } : { type: "website" }),
      title,
      description,
      url,
      siteName: "Next Movie",
      locale: "en_US",
      images,
    },
    twitter: {
      card: image ? "summary" : "summary_large_image",
      title,
      description,
      images: images.map((entry) => entry.url),
    },
  };
}

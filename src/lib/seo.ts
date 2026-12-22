import type { Metadata } from "next";

export const SITE_URL = "https://www.nextmovie.app";

import { basePath, localPath, pilot, translations } from "./locales";

export function alternatives(path: string) {
  const base = basePath(path);
  if (!pilot.includes(base)) return undefined;
  return Object.fromEntries([
    ["fa-IR", SITE_URL + localPath("fa", base)], ["en", SITE_URL + base], ["x-default", SITE_URL + base],
    ...translations.map(lang => [lang, SITE_URL + localPath(lang, base)]),
  ]);
}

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
    alternates: { canonical: url, languages: alternatives(path) },
    openGraph: {
      ...(publishedTime ? { type: "article", publishedTime, modifiedTime } : { type: "website" }),
      title,
      description,
      url,
      siteName: "Next Movie",
      locale: ({fa:"fa_IR", es:"es_MX", fr:"fr_FR"} as Record<string,string>)[path.split("/")[1]] || "en_US",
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

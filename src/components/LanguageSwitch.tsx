/* eslint-disable @next/next/no-html-link-for-pages -- Links between locales must reload the document to reset HTML language and direction. */
"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { languages, localPath, translated, basePath, pilot, type Language } from "@/lib/locales";
import { rememberUpgradePlacement } from "@/lib/results-funnel";

export default function LanguageSwitch() {
  const pathname = usePathname();
  const base = basePath(pathname);
  const segment = pathname.split("/")[1];
  const current = translated(segment) ? segment : "en";
  const [suggestion, suggest] = useState<string>();

  useEffect(() => {
    let preferred = navigator.language.split("-")[0];
    try { preferred = localStorage.getItem("nextmovie_ui_language") || preferred; } catch {}
    // Respect direct links and in-progress sessions. Offer a language, never force a redirect.
    const timer = setTimeout(() => suggest(preferred), 0);
    return () => clearTimeout(timer);
  }, []);

  return <nav dir="ltr" aria-label="Language" className="flex flex-wrap justify-center gap-1 py-2 text-sm">
    {(Object.keys(languages) as Language[]).map(lang =>
      <a key={lang} lang={lang} hrefLang={lang} href={localPath(lang, pilot.includes(base) ? base : "/")}
        aria-current={lang === current ? "page" : undefined}
        className={"rounded-full px-3 py-2 " + (lang === current ? "bg-purple-900 text-white" : lang === suggestion ? "ring-1 ring-fuchsia-400 text-fuchsia-200" : "text-gray-300 hover:text-white")}
        onClick={event => {
          try { localStorage.setItem("nextmovie_ui_language", lang); } catch {}
          if (current === lang && pilot.includes(base)) event.preventDefault();
        }}>{languages[lang]}</a>)}
  </nav>;
}

export function PremiumLink({lang}: {lang: Language}) {
  return <a href="/premium" onClick={() => rememberUpgradePlacement("language_" + lang)}
    className="text-fuchsia-300">Premium (EN)</a>;
}

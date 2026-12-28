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

const SHORT: Record<Language, string> = { en: "EN", fa: "فا", es: "ES", fr: "FR" };

/** Compact language dropdown for page headers: shows the current language's short code,
 * opens the full list. Changing it reloads the page in that language. */
export function LanguageMenu({ label = "Language" }: { label?: string }) {
  const pathname = usePathname();
  const base = basePath(pathname);
  const segment = pathname.split("/")[1];
  const current: Language = translated(segment) ? segment : "en";
  return (
    <label dir="ltr" className="relative inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full border border-gray-700 bg-gray-900 px-3 text-sm font-semibold text-white hover:border-gray-500">
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 text-gray-300" fill="none" stroke="currentColor" strokeWidth="1.8">
        <circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z" />
      </svg>
      <span aria-hidden="true">{SHORT[current]}</span>
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3.5 w-3.5 text-gray-400" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 9 6 6 6-6" /></svg>
      <select aria-label={label} value={current} className="absolute inset-0 cursor-pointer opacity-0"
        onChange={(event) => {
          const lang = event.target.value as Language;
          try { localStorage.setItem("nextmovie_ui_language", lang); } catch {}
          // A full reload resets the page's language and text direction.
          window.location.href = localPath(lang, pilot.includes(base) ? base : "/");
        }}>
        {(Object.keys(languages) as Language[]).map((lang) => <option key={lang} value={lang} lang={lang}>{languages[lang]}</option>)}
      </select>
    </label>
  );
}

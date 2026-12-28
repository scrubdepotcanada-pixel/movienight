"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import JustWatchCredit from "@/components/JustWatchCredit";
import type { SavedPick } from "@/lib/results-funnel";
import { genreName, HOME_TEXT, type HomeLang } from "@/lib/home-i18n";

type Tab = "for-you" | "movies" | "shows" | "theaters";
type Kind = "movie" | "show";

interface HomeTitle {
  id: number;
  kind: Kind;
  title: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_date: string;
  genre_ids: number[];
  certification: string;
}

interface Feed { pick: HomeTitle | null; trending: HomeTitle[]; region?: string; worldwide?: boolean; showtimes?: boolean }

/** Google lists nearby theaters and times for a movie using the viewer's location, in the page's language. */
function showtimesUrl(title: string, lang: HomeLang) {
  const params = new URLSearchParams({ q: `${title} ${HOME_TEXT[lang].showtimesQuery}`, hl: lang });
  return `https://www.google.com/search?${params}`;
}

function since(date: string, lang: HomeLang) {
  const parsed = new Date(`${date}T12:00:00`);
  if (!date || Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString(HOME_TEXT[lang].locale, { month: "short", day: "numeric", year: "numeric" });
}

function countryName(code: string, lang: HomeLang) {
  try { return new Intl.DisplayNames([HOME_TEXT[lang].locale], { type: "region" }).of(code) ?? code; } catch { return code; }
}

const TABS = ["for-you", "movies", "shows", "theaters"] as const satisfies readonly Tab[];

const IMG = "https://image.tmdb.org/t/p";

function facts(title: HomeTitle, lang: HomeLang, genres = 2, withYear = true) {
  return [withYear ? title.release_date.slice(0, 4) : null, ...title.genre_ids.map((id) => genreName(id, lang)).filter(Boolean).slice(0, genres)]
    .filter(Boolean).join(" · ");
}

function detailsHref(title: HomeTitle) {
  return title.kind === "movie" ? `/movies/${title.id}` : `/watch?q=${encodeURIComponent(title.title)}&type=show`;
}

/**
 * Home: "What are we watching tonight?" with tabs, Tonight's pick and Trending now, above the picker.
 * Family-safe unless a rating cap is passed; "For you" builds on the latest saved pick.
 */
export default function HomeDiscover({ lang = "en", maxRating, seed, savedKeys, onSave, onPick, pickArrow = "↓" }: {
  /** Page language: English picker, or the Persian, Spanish and French pages. */
  lang?: HomeLang;
  maxRating: string | null;
  seed: SavedPick | null;
  savedKeys: Set<string>;
  onSave: (pick: SavedPick) => void;
  onPick: () => void;
  /** "↓" when the picker is below on the same page, "→" when it opens another view. */
  pickArrow?: string;
}) {
  const [tab, setTab] = useState<Tab>("for-you");
  const [feeds, setFeeds] = useState<Partial<Record<string, Feed>>>({});
  const [failed, setFailed] = useState<string | null>(null);
  const t = HOME_TEXT[lang];
  // Personalize only when the tab can name the title it's based on.
  const basis = seed?.title ? seed : null;
  const cacheKey = `${tab}|${lang}|${maxRating ?? "PG"}|${tab === "for-you" && basis ? `${basis.kind}:${basis.id}` : ""}`;
  const feed = feeds[cacheKey];

  useEffect(() => {
    if (feeds[cacheKey]) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ tab, lang });
    if (maxRating && maxRating !== "ALL") params.set("maxRating", maxRating);
    else if (maxRating === "ALL") params.set("maxRating", "ALL");
    if (tab === "for-you" && basis) params.set("seed", `${basis.kind}:${basis.id}`);
    fetch(`/api/home?${params}`, { signal: controller.signal })
      .then((response) => { if (!response.ok) throw new Error(); return response.json(); })
      .then((data: Feed) => setFeeds((current) => ({ ...current, [cacheKey]: data })))
      .catch(() => { if (!controller.signal.aborted) setFailed(cacheKey); });
    return () => controller.abort();
  }, [cacheKey, feeds, tab, lang, maxRating, basis]);

  const pick = feed?.pick;
  const pickSaved = pick ? savedKeys.has(`${pick.kind}-${pick.id}`) : false;

  return (
    <section aria-labelledby="home-title" className="mb-6">
      <h2 id="home-title" className="text-3xl font-bold leading-tight text-white sm:text-4xl">{t.title}</h2>


      <div role="tablist" aria-label={t.title} className="mt-4 flex gap-2 overflow-x-auto pb-1">
        {TABS.map((option) => (
          <button key={option} id={`home-${option}`} type="button" role="tab" aria-selected={tab === option} onClick={() => { setTab(option); setFailed(null); }}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${tab === option ? "bg-purple-300 text-gray-950" : "bg-gray-800 text-gray-200 hover:bg-gray-700"}`}>
            {option === "for-you"
              // Says what it's based on, never "For you": a family account doesn't tell Home who is watching.
              ? (seed?.title ? t.like(seed.title.length > 22 ? `${seed.title.slice(0, 21)}…` : seed.title) : t.popular)
              : t.tabs[option]}
          </button>
        ))}
      </div>

      {!feed && failed !== cacheKey && <div aria-label={t.loading} className="mt-4 h-64 animate-pulse rounded-3xl bg-gray-900 sm:h-80" />}
      {failed === cacheKey && !feed && (
        <p role="alert" className="mt-4 text-sm text-red-300">{t.loadError} <button type="button" className="underline" onClick={() => setFailed(null)}>{t.tryAgain}</button></p>
      )}

      {/* In theaters shows every movie as a list with showtimes instead of one featured card. */}
      {pick && tab !== "theaters" && (
        <article className="relative mt-4 overflow-hidden rounded-3xl bg-gray-900">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${IMG}/w1280${pick.backdrop_path}`} alt="" className="h-72 w-full object-cover sm:h-96" />
          <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent" />
          <div className="absolute inset-x-0 top-0 p-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-xs font-bold uppercase tracking-widest text-white">
              <span aria-hidden="true">✦</span> {t.tonightsPick}
            </span>
          </div>
          <div className="absolute inset-x-0 bottom-0 p-4 sm:p-6">
            <h3 className="text-3xl font-extrabold leading-tight text-white sm:text-4xl">{pick.title}</h3>
            <p className="mt-1 text-sm text-gray-200">{facts(pick, lang)}</p>
            <div className="mt-3 flex gap-3">
              <Link href={detailsHref(pick)} className="flex min-h-12 flex-1 items-center justify-center rounded-2xl bg-gradient-to-r from-purple-600 to-pink-600 px-5 font-bold text-white hover:from-purple-500 hover:to-pink-500 sm:flex-none sm:px-10">
                {t.explore}
              </Link>
              <button type="button" aria-label={pickSaved ? t.saved(pick.title) : t.save(pick.title)} disabled={pickSaved}
                onClick={() => onSave({ id: pick.id, title: pick.title, kind: pick.kind })}
                className="flex min-h-12 w-14 items-center justify-center rounded-2xl bg-white/15 text-2xl text-white hover:bg-white/25">
                {pickSaved ? <span className="text-pink-300">♥</span> : "+"}
              </button>
            </div>
          </div>
        </article>
      )}

      <button type="button" onClick={onPick}
        className="mt-5 flex w-full items-center gap-3 rounded-2xl border border-purple-600/60 bg-purple-900/25 p-4 text-start hover:bg-purple-900/40">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/popcorn-clapperboard.png" alt="" width={36} height={54} className="h-[54px] w-9" />
        <span className="flex-1">
          <span className="block font-bold text-white">{t.getPicks}</span>
          <span className="block text-sm text-gray-300">{t.getPicksText}</span>
        </span>
        <span aria-hidden="true" className="text-purple-200">{pickArrow}</span>
      </button>

      {tab !== "theaters" && (
        <button type="button" onClick={() => {
          setTab("theaters");
          setFailed(null);
          document.getElementById("home-theaters")?.scrollIntoView({ block: "center", inline: "nearest" });
          document.getElementById("home-theaters")?.focus({ preventScroll: true });
        }} className="mt-3 flex min-h-12 w-full items-center gap-3 rounded-2xl border border-white/10 bg-gray-900 px-4 text-start font-semibold text-purple-100 hover:bg-gray-800">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-6 w-6 -rotate-12">
            <path d="M2 5h20v5a2 2 0 0 0 0 4v5H2v-5a2 2 0 0 0 0-4zM15 5v3m0 2v4m0 2v3" />
          </svg>
          <span className="flex-1">{lang === "en" ? "Now in theaters" : t.tabs.theaters}</span>
          <span aria-hidden="true">{lang === "fa" ? "←" : "→"}</span>
        </button>
      )}

      {tab === "theaters" && feed && (pick || feed.trending.length > 0) && (
        <div className="mt-6">
          <h3 className="text-xl font-bold text-white">
            {feed.worldwide ? t.newInTheaters : t.nowPlayingIn(countryName(feed.region ?? "US", lang))}
          </h3>
          <p className="mt-1 text-sm text-gray-400">{feed.showtimes === false ? t.noShowtimes : t.tapShowtimes}</p>
          <ul className="mt-3 space-y-3">
            {[pick, ...feed.trending].filter((title): title is HomeTitle => Boolean(title)).map((title) => (
              <li key={`theater-${title.id}`} className="flex gap-3 rounded-2xl border border-gray-800 bg-gray-900/60 p-3">
                {title.poster_path
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={`${IMG}/w185${title.poster_path}`} alt="" loading="lazy" className="h-28 w-[75px] shrink-0 rounded-lg object-cover" />
                  : <span className="flex h-28 w-[75px] shrink-0 items-center justify-center rounded-lg bg-gray-800">🎬</span>}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-white">{title.title}</p>
                  <p className="text-sm text-gray-400">
                    <bdi>{[title.certification && title.certification !== "NR" ? title.certification : null, since(title.release_date, lang) ? t.inTheatersSince(since(title.release_date, lang)!) : null].filter(Boolean).join(" · ")}</bdi>
                  </p>
                  <p className="text-xs text-gray-500">{facts(title, lang, 2, false)}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {feed.showtimes !== false && (
                    <a href={showtimesUrl(title.title, lang)} target="_blank" rel="noopener noreferrer"
                      className="rounded-full bg-purple-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-purple-500">
                      🎟️ {t.showtimesNearYou}
                    </a>
                    )}
                    <Link href={detailsHref(title)} className="rounded-full border border-gray-700 px-3 py-1.5 text-sm text-gray-200 hover:bg-gray-800">{t.details}</Link>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {tab !== "theaters" && feed && feed.trending.length > 0 && (
        <div className="mt-6">
          <h3 className="text-xl font-bold text-white">{t.trendingNow}</h3>
          <ul className="mt-3 flex gap-3 overflow-x-auto pb-2">
            {feed.trending.map((title) => (
              <li key={`${title.kind}-${title.id}`} className="w-32 shrink-0">
                <Link href={detailsHref(title)} className="group block">
                  {title.poster_path
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={`${IMG}/w342${title.poster_path}`} alt="" loading="lazy" className="h-48 w-32 rounded-xl object-cover group-hover:opacity-90" />
                    : <span className="flex h-48 w-32 items-center justify-center rounded-xl bg-gray-800">🎬</span>}
                  <span className="mt-1.5 block truncate text-sm font-semibold text-white">{title.title}</span>
                  <span className="block truncate text-xs text-gray-400">{facts(title, lang, 1)}</span>
                </Link>
              </li>
            ))}
          </ul>
          <JustWatchCredit className="mt-1" />
        </div>
      )}

    </section>
  );
}

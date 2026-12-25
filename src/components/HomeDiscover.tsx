"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import JustWatchCredit from "@/components/JustWatchCredit";
import type { SavedPick } from "@/lib/results-funnel";
import { WATCH_REGIONS, type WatchRegion } from "@/lib/watch-region";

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

interface Feed { pick: HomeTitle | null; trending: HomeTitle[]; region?: string; worldwide?: boolean }

/** Google lists nearby theaters and times for a movie using the viewer's location. */
function showtimesUrl(title: string) {
  return `https://www.google.com/search?q=${encodeURIComponent(`${title} showtimes near me`)}`;
}

function since(date: string) {
  const parsed = new Date(`${date}T12:00:00`);
  if (!date || Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

const TABS: { id: Tab; label: string }[] = [
  { id: "for-you", label: "For you" },
  { id: "movies", label: "Movies" },
  { id: "shows", label: "TV shows" },
  { id: "theaters", label: "In theaters" },
];

const GENRES: Record<number, string> = {
  28: "Action", 12: "Adventure", 16: "Animation", 35: "Comedy", 80: "Crime", 99: "Documentary", 18: "Drama",
  10751: "Family", 14: "Fantasy", 36: "History", 27: "Horror", 10402: "Music", 9648: "Mystery", 10749: "Romance",
  878: "Sci-Fi", 53: "Thriller", 10752: "War", 37: "Western", 10759: "Action & Adventure", 10762: "Kids",
  10765: "Sci-Fi & Fantasy", 10764: "Reality", 10766: "Soap", 10768: "War & Politics",
};

const IMG = "https://image.tmdb.org/t/p";

function facts(title: HomeTitle, genres = 2) {
  return [title.release_date.slice(0, 4), ...title.genre_ids.map((id) => GENRES[id]).filter(Boolean).slice(0, genres)]
    .filter(Boolean).join(" · ");
}

function detailsHref(title: HomeTitle) {
  return title.kind === "movie" ? `/movies/${title.id}` : `/watch?q=${encodeURIComponent(title.title)}&type=show`;
}

/**
 * Home: "What are we watching tonight?" with tabs, Tonight's pick and Trending now, above the picker.
 * Family-safe unless a rating cap is passed; "For you" builds on the latest saved pick.
 */
export default function HomeDiscover({ maxRating, seed, savedKeys, onSave, onPick }: {
  maxRating: string | null;
  seed: SavedPick | null;
  savedKeys: Set<string>;
  onSave: (pick: SavedPick) => void;
  onPick: () => void;
}) {
  const [tab, setTab] = useState<Tab>("for-you");
  const [feeds, setFeeds] = useState<Partial<Record<string, Feed>>>({});
  const [failed, setFailed] = useState<string | null>(null);
  const cacheKey = `${tab}|${maxRating ?? "PG"}|${tab === "for-you" && seed ? `${seed.kind}:${seed.id}` : ""}`;
  const feed = feeds[cacheKey];

  useEffect(() => {
    if (feeds[cacheKey]) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ tab });
    if (maxRating && maxRating !== "ALL") params.set("maxRating", maxRating);
    else if (maxRating === "ALL") params.set("maxRating", "ALL");
    if (tab === "for-you" && seed) params.set("seed", `${seed.kind}:${seed.id}`);
    fetch(`/api/home?${params}`, { signal: controller.signal })
      .then((response) => { if (!response.ok) throw new Error(); return response.json(); })
      .then((data: Feed) => setFeeds((current) => ({ ...current, [cacheKey]: data })))
      .catch(() => { if (!controller.signal.aborted) setFailed(cacheKey); });
    return () => controller.abort();
  }, [cacheKey, feeds, tab, maxRating, seed]);

  const pick = feed?.pick;
  const pickSaved = pick ? savedKeys.has(`${pick.kind}-${pick.id}`) : false;

  return (
    <section aria-labelledby="home-title" className="mb-6">
      <h2 id="home-title" className="text-3xl font-bold leading-tight text-white sm:text-4xl">What are we watching tonight?</h2>
      <p className="mt-1 text-base text-gray-400">Less scrolling. More watching.</p>

      <div role="tablist" aria-label="Home" className="mt-4 flex gap-2 overflow-x-auto pb-1">
        {TABS.map((option) => (
          <button key={option.id} type="button" role="tab" aria-selected={tab === option.id} onClick={() => { setTab(option.id); setFailed(null); }}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${tab === option.id ? "bg-purple-600 text-white" : "bg-gray-800 text-gray-200 hover:bg-gray-700"}`}>
            {option.label}
          </button>
        ))}
      </div>

      {!feed && failed !== cacheKey && <div aria-label="Loading" className="mt-4 h-64 animate-pulse rounded-3xl bg-gray-900 sm:h-80" />}
      {failed === cacheKey && !feed && (
        <p role="alert" className="mt-4 text-sm text-red-300">Couldn&apos;t load tonight&apos;s picks. <button type="button" className="underline" onClick={() => setFailed(null)}>Try again</button></p>
      )}

      {/* In theaters shows every movie as a list with showtimes instead of one featured card. */}
      {pick && tab !== "theaters" && (
        <article className="relative mt-4 overflow-hidden rounded-3xl bg-gray-900">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${IMG}/w1280${pick.backdrop_path}`} alt="" className="h-72 w-full object-cover sm:h-96" />
          <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent" />
          <div className="absolute inset-x-0 top-0 p-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-xs font-bold uppercase tracking-widest text-white">
              <span aria-hidden="true">✦</span> Tonight&apos;s pick
            </span>
          </div>
          <div className="absolute inset-x-0 bottom-0 p-4 sm:p-6">
            <h3 className="text-3xl font-extrabold leading-tight text-white sm:text-4xl">{pick.title}</h3>
            <p className="mt-1 text-sm text-gray-200">{facts(pick)}</p>
            <div className="mt-3 flex gap-3">
              <Link href={detailsHref(pick)} className="flex min-h-12 flex-1 items-center justify-center rounded-2xl bg-gradient-to-r from-purple-600 to-pink-600 px-5 font-bold text-white hover:from-purple-500 hover:to-pink-500 sm:flex-none sm:px-10">
                Explore
              </Link>
              <button type="button" aria-label={pickSaved ? `Saved ${pick.title}` : `Save ${pick.title}`} disabled={pickSaved}
                onClick={() => onSave({ id: pick.id, title: pick.title, kind: pick.kind })}
                className="flex min-h-12 w-14 items-center justify-center rounded-2xl bg-white/15 text-2xl text-white hover:bg-white/25">
                {pickSaved ? <span className="text-pink-300">♥</span> : "+"}
              </button>
            </div>
          </div>
        </article>
      )}

      {tab === "theaters" && feed && feed.trending.length > 0 && (
        <div className="mt-6">
          <h3 className="text-xl font-bold text-white">
            {feed.worldwide ? "New in theaters" : `Now playing in ${WATCH_REGIONS[(feed.region ?? "US") as WatchRegion] ?? feed.region}`}
          </h3>
          <p className="mt-1 text-sm text-gray-400">Tap Showtimes to see theaters and times near you.</p>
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
                    {[title.certification && title.certification !== "NR" ? title.certification : null, since(title.release_date) ? `In theaters since ${since(title.release_date)}` : null].filter(Boolean).join(" · ")}
                  </p>
                  <p className="text-xs text-gray-500">{facts(title, 2).split(" · ").slice(1).join(" · ")}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <a href={showtimesUrl(title.title)} target="_blank" rel="noopener noreferrer"
                      className="rounded-full bg-purple-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-purple-500">
                      🎟️ Showtimes near you
                    </a>
                    <Link href={detailsHref(title)} className="rounded-full border border-gray-700 px-3 py-1.5 text-sm text-gray-200 hover:bg-gray-800">Details</Link>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {tab !== "theaters" && feed && feed.trending.length > 0 && (
        <div className="mt-6">
          <h3 className="text-xl font-bold text-white">Trending now</h3>
          <ul className="mt-3 flex gap-3 overflow-x-auto pb-2">
            {feed.trending.map((title) => (
              <li key={`${title.kind}-${title.id}`} className="w-32 shrink-0">
                <Link href={detailsHref(title)} className="group block">
                  {title.poster_path
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={`${IMG}/w342${title.poster_path}`} alt="" loading="lazy" className="h-48 w-32 rounded-xl object-cover group-hover:opacity-90" />
                    : <span className="flex h-48 w-32 items-center justify-center rounded-xl bg-gray-800">🎬</span>}
                  <span className="mt-1.5 block truncate text-sm font-semibold text-white">{title.title}</span>
                  <span className="block truncate text-xs text-gray-400">{facts(title, 1)}</span>
                </Link>
              </li>
            ))}
          </ul>
          <JustWatchCredit className="mt-1" />
        </div>
      )}

      <button type="button" onClick={onPick}
        className="mt-5 flex w-full items-center gap-3 rounded-2xl border border-purple-600/60 bg-purple-900/25 p-4 text-left hover:bg-purple-900/40">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/popcorn-clapperboard.png" alt="" width={36} height={54} className="h-[54px] w-9" />
        <span className="flex-1">
          <span className="block font-bold text-white">Get picks made for you</span>
          <span className="block text-sm text-gray-300">Pick 3 favorites below and we&apos;ll find what to watch next.</span>
        </span>
        <span aria-hidden="true" className="text-purple-200">↓</span>
      </button>
    </section>
  );
}

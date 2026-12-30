"use client";

import JustWatchCredit from "@/components/JustWatchCredit";
import Link from "next/link";
import { useEffect, useState } from "react";
import { longDate, upcomingNote, type UpcomingDetails } from "@/lib/upcoming";
import NearbyTheaters from "@/components/NearbyTheaters";

type Kind = "movie" | "show";

interface Result {
  id: number;
  title?: string;
  name?: string;
  poster_path?: string | null;
  release_date?: string;
  first_air_date?: string;
  certification?: string | null;
}

interface Provider {
  provider_id: number;
  provider_name: string;
  logo_path: string;
}

interface Providers {
  flatrate?: Provider[];
  rent?: Provider[];
  buy?: Provider[];
  link?: string;
}

const IMAGE = "https://image.tmdb.org/t/p";

/** Search any movie or show and see where it streams, rents or sells in the visitor's country. */
export default function WhereToWatchSearch({ countryName, initialQuery = "", initialKind = "movie" }: {
  countryName: string; initialQuery?: string; initialKind?: Kind;
}) {
  const [kind, setKind] = useState<Kind>(initialKind);
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<Result[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const trimmed = query.trim();

  const searching = trimmed.length >= 2;

  useEffect(() => {
    if (!searching) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setOpen(null);
      setLoading(true);
      setFailed(false);
      try {
        const base = kind === "show" ? "/api/shows" : "/api/movies";
        const response = await fetch(`${base}/search?q=${encodeURIComponent(trimmed.slice(0, 100))}`, { signal: controller.signal });
        if (!response.ok) throw new Error(String(response.status));
        setResults(await response.json());
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed, kind, searching]);

  return (
    <section aria-labelledby="where-search-title" className="rounded-2xl border border-purple-700/50 bg-purple-950/30 p-4 sm:p-6">
      <h2 id="where-search-title" className="text-xl font-bold">🔍 Is it streaming? Search any title</h2>
      <p className="mt-1 text-sm text-gray-300">
        Search any movie or show to see if it&apos;s on Netflix, Disney+, Prime Video and more in {countryName}.
      </p>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <div className="inline-flex shrink-0 self-start rounded-full border border-gray-700 bg-gray-900 p-1" role="group" aria-label="Type">
          {(["movie", "show"] as const).map((value) => (
            <button key={value} type="button" aria-pressed={kind === value} onClick={() => setKind(value)}
              className={`rounded-full px-4 py-1.5 text-sm font-medium ${kind === value ? "bg-purple-600 text-white" : "text-gray-300 hover:text-white"}`}>
              {value === "movie" ? "Movies" : "Shows"}
            </button>
          ))}
        </div>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={kind === "show" ? "Search a show" : "Search a movie"}
          aria-label={kind === "show" ? "Search a show" : "Search a movie"}
          className="w-full rounded-full border border-gray-700 bg-gray-900 px-4 py-2.5 text-base text-white placeholder-gray-500 focus:border-purple-400 focus:outline-none"
        />
      </div>

      <div aria-live="polite" className="mt-4">
        {searching && loading && <p className="text-sm text-gray-400">Searching…</p>}
        {searching && failed && <p role="alert" className="text-sm text-red-300">Search didn&apos;t work. Please try again.</p>}
        {searching && !loading && !failed && results.length === 0 && (
          <p className="text-sm text-gray-400">No results for “{trimmed}”.</p>
        )}
        <ul className="space-y-2">
          {searching && results.map((item) => (
            <ResultRow key={`${kind}-${item.id}`} item={item} kind={kind} countryName={countryName}
              expanded={open === item.id} onToggle={() => setOpen(open === item.id ? null : item.id)} />
          ))}
        </ul>
      </div>
    </section>
  );
}

function ResultRow({ item, kind, countryName, expanded, onToggle }: {
  item: Result; kind: Kind; countryName: string; expanded: boolean; onToggle: () => void;
}) {
  const [providers, setProviders] = useState<Providers | null>(null);
  const [failed, setFailed] = useState(false);
  const [upcoming, setUpcoming] = useState<UpcomingDetails | null>(null);
  const title = item.title || item.name || "";
  const year = (item.release_date || item.first_air_date || "").slice(0, 4);

  useEffect(() => {
    if (!expanded || providers) return;
    const controller = new AbortController();
    const url = kind === "show" ? `/api/shows/providers?showId=${item.id}` : `/api/movies/providers?movieId=${item.id}`;
    fetch(url, { signal: controller.signal })
      .then((response) => { if (!response.ok) throw new Error(); return response.json(); })
      .then(async (data: Providers) => {
        setProviders(data);
        // Nothing listed: check whether it's coming soon (date and network) or just released.
        if (!data.flatrate?.length && !data.rent?.length && !data.buy?.length) {
          const detailsUrl = kind === "show" ? `/api/shows/details?showId=${item.id}` : `/api/movies/details?movieId=${item.id}`;
          const details = await fetch(detailsUrl, { signal: controller.signal }).then((r) => r.ok ? r.json() : null).catch(() => null);
          if (details) setUpcoming(details);
        }
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [expanded, providers, kind, item.id]);

  const empty = providers && !providers.flatrate?.length && !providers.rent?.length && !providers.buy?.length;

  return (
    <li className="rounded-xl border border-gray-800 bg-gray-900/70">
      <button type="button" onClick={() => { setFailed(false); onToggle(); }} aria-expanded={expanded} className="flex w-full items-center gap-3 p-2 text-left">
        {item.poster_path ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`${IMAGE}/w92${item.poster_path}`} alt="" width={46} height={69} className="h-[69px] w-[46px] rounded-md object-cover" />
        ) : (
          <span className="flex h-[69px] w-[46px] items-center justify-center rounded-md bg-gray-800">🎬</span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold text-white">{title}</span>
          <span className="block text-sm text-gray-400">{[year, item.certification].filter(Boolean).join(" · ")}</span>
        </span>
        <span className="shrink-0 text-sm font-semibold text-purple-200">{expanded ? "Hide" : "Where to watch"}</span>
      </button>
      {expanded && (
        <div className="border-t border-gray-800 px-3 pb-3 pt-2">
          {!providers && !failed && <p className="text-sm text-gray-400">Checking where it&apos;s streaming…</p>}
          {failed && <p role="alert" className="text-sm text-red-300">Couldn&apos;t check where it&apos;s streaming.</p>}
          {providers && (
            <>
              <ProviderGroup label="Stream · included with a subscription" list={providers.flatrate} highlight />
              <ProviderGroup label="Rent" list={providers.rent} />
              <ProviderGroup label="Buy" list={providers.buy} />
              {empty && (() => {
                const note = upcoming ? upcomingNote(upcoming) : null;
                if (!note) return <p className="text-sm text-gray-300">Not available to stream, rent or buy in {countryName} right now.</p>;
                const day = longDate(note.date);
                return note.kind === "coming-soon" ? (
                  <div className="text-sm">
                    <p className="font-semibold text-amber-300">📅 Coming soon</p>
                    <p className="text-gray-200">{kind === "movie" ? `In theaters ${day}` : `Premieres ${day}${note.network ? ` on ${note.network}` : ""}`}</p>
                  </div>
                ) : (
                  <div className="text-sm">
                    <p className="font-semibold text-amber-300">✨ Just released</p>
                    <p className="text-gray-200">{note.network ? `Premiered ${day} on ${note.network}` : `Released ${day}`}</p>
                    <p className="text-gray-400">Where to watch in {countryName} isn&apos;t listed yet. Check back soon.</p>
                  </div>
                );
              })()}
              <JustWatchCredit className="mt-2" />
            </>
          )}
          {kind === "movie" && <NearbyTheaters movieId={item.id} title={title} className="mt-3" />}
          {kind === "movie" && (
            <Link href={`/movies/${item.id}`} className="mt-2 inline-block text-sm text-purple-200 underline">Trailer, rating and details</Link>
          )}
        </div>
      )}
    </li>
  );
}

function ProviderGroup({ label, list, highlight = false }: { label: string; list?: Provider[]; highlight?: boolean }) {
  if (!list?.length) return null;
  return (
    <div className="mt-2">
      <p className={`text-xs font-semibold uppercase tracking-wide ${highlight ? "text-green-300" : "text-gray-400"}`}>{label}</p>
      <ul className="mt-1 flex flex-wrap gap-2">
        {list.map((provider) => (
          <li key={provider.provider_id} className="flex items-center gap-1.5 rounded-full bg-gray-800 py-1 pl-1 pr-3 text-sm text-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`${IMAGE}/w92${provider.logo_path}`} alt="" width={24} height={24} className="h-6 w-6 rounded-full" />
            {provider.provider_name}
          </li>
        ))}
      </ul>
    </div>
  );
}

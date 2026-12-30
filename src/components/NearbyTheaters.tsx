"use client";

import { useEffect, useState } from "react";

type Theater = { name: string; distanceKm: number; lat: number; lon: number; address: string | null; website: string | null };
type State = { kind: "idle" } | { kind: "locating" } | { kind: "denied" } | { kind: "failed" } | { kind: "found"; theaters: Theater[] };

/**
 * "In theaters near you" for Where to watch: shows only for movies playing in theaters now, then lists
 * theaters up to 30 km away, closest first. Location is asked for only when the button is tapped.
 */
export default function NearbyTheaters({ movieId, title, className = "" }: { movieId: number; title: string; className?: string }) {
  const [inTheaters, setInTheaters] = useState(false);
  const [state, setState] = useState<State>({ kind: "idle" });

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/movies/details?movieId=${movieId}`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setInTheaters(d?.in_theaters === true))
      .catch(() => {});
    return () => controller.abort();
  }, [movieId]);

  if (!inTheaters) return null;

  function find() {
    if (!navigator.geolocation) return setState({ kind: "failed" });
    setState({ kind: "locating" });
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        const res = await fetch(`/api/theaters?lat=${coords.latitude.toFixed(4)}&lon=${coords.longitude.toFixed(4)}`).catch(() => null);
        const data = res?.ok ? await res.json().catch(() => null) : null;
        setState(data ? { kind: "found", theaters: data.theaters ?? [] } : { kind: "failed" });
      },
      (error) => setState({ kind: error.code === error.PERMISSION_DENIED ? "denied" : "failed" }),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 30 * 60_000 },
    );
  }

  return (
    <section className={`text-left ${className}`} aria-label="In theaters near you">
      <h3 className="font-semibold text-white">In theaters near you</h3>
      <p className="mb-2 text-xs text-gray-400">Theaters up to 30 km away, closest first.</p>
      {state.kind === "idle" && (
        <button type="button" onClick={find} className="w-full rounded-xl bg-purple-700 px-4 py-3 text-sm font-semibold text-white hover:bg-purple-600">
          📍 Find theaters near me
        </button>
      )}
      {state.kind === "locating" && <p className="text-sm text-gray-300">Finding theaters near you…</p>}
      {state.kind === "denied" && <p className="text-sm text-gray-300">Allow location for this site in your browser to see theaters near you.</p>}
      {state.kind === "failed" && <p className="text-sm text-gray-300">Couldn&apos;t find theaters near you right now.</p>}
      {state.kind === "found" && (state.theaters.length === 0
        ? <p className="text-sm text-gray-300">No theaters found within 30 km.</p>
        : (
          <ul className="max-h-80 space-y-2 overflow-y-auto">
            {state.theaters.map((t) => (
              <li key={`${t.name}-${t.lat}`} className="rounded-xl bg-gray-800/80 p-3">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold text-white">{t.name}</span>
                  <span className="shrink-0 text-xs text-gray-400">{t.distanceKm} km</span>
                </div>
                {t.address && <p className="text-xs text-gray-400">{t.address}</p>}
                <div className="mt-2 flex gap-2 text-xs font-semibold">
                  <a href={t.website || `https://www.google.com/search?q=${encodeURIComponent(`${title} showtimes ${t.name}`)}`}
                    target="_blank" rel="noopener noreferrer" className="rounded-full bg-purple-700/70 px-3 py-1.5 text-white">🎟 Showtimes</a>
                  <a href={`https://www.google.com/maps/dir/?api=1&destination=${t.lat},${t.lon}`}
                    target="_blank" rel="noopener noreferrer" className="rounded-full bg-white/10 px-3 py-1.5 text-gray-100">Directions</a>
                </div>
              </li>
            ))}
          </ul>
        ))}
    </section>
  );
}

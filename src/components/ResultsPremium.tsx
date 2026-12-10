"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { rememberUpgradePlacement, trackResults } from "@/lib/results-funnel";
import { MOVIE_LANGUAGES } from "@/lib/movie-languages";
import PremiumModal from "./PremiumModal";

const SEEN_OFFER = "nextmovie_results_offer_seen";

export const REFINEMENTS = [
  { label: "<90 min", detail: "Find movies under 90 minutes", id: "runtime" },
  { label: "8+", detail: "Filter movies by an audience rating of 8 or higher", id: "rating" },
  { label: "Language", detail: `Filter movies by original language — browse movies in ${MOVIE_LANGUAGES.length} languages with Premium`, id: "language" },
  { label: "Actor/director", detail: "Search for movies by actor or director", id: "person" },
];

export type ResultsOffer = { placement: string; detail: string; id?: string };

export function ResultsUpgradeSheet({ offer, onClose }: { offer: ResultsOffer; onClose: () => void }) {
  useEffect(() => { trackResults("view", offer.placement, offer.id); }, [offer]);
  return <PremiumModal feature={offer.detail} onClose={onClose} onPlans={() => {
    rememberUpgradePlacement(offer.placement);
    trackResults("tap", offer.placement, "see_plans");
  }} />;
}

export function ResultsPremiumCard({ seeds }: { seeds: string[] }) {
  const [visible, setVisible] = useState(false);
  const card = useRef<HTMLElement>(null);

  useEffect(() => {
    try { if (sessionStorage.getItem(SEEN_OFFER)) return; } catch {}
    setVisible(true);
  }, []);

  useEffect(() => {
    const element = card.current;
    if (!visible || !element) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      try { sessionStorage.setItem(SEEN_OFFER, "1"); } catch {}
      trackResults("view", "after_pick_3");
      observer.disconnect();
    }, { threshold: 0.35 });
    observer.observe(element);
    return () => observer.disconnect();
  }, [visible]);

  if (!visible) return null;
  return (
    <section ref={card} className="mt-4 rounded-2xl border border-purple-600/50 bg-purple-950/40 p-5 text-white">
      <h3 className="text-lg font-bold">Want picks tuned to your family?</h3>
      {seeds.length > 0 && <p className="mt-1 text-sm text-purple-200">Start with your taste for {seeds.join(", ")} and narrow down what fits tonight.</p>}
      <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-gray-200">
        <li>Filter by runtime, original language, or audience rating</li>
        <li>Search by actor or director</li>
        <li>Add unlimited family profiles, each with its own age cap</li>
      </ul>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <a href="/premium" className="rounded-xl bg-purple-700 px-4 py-2 text-sm font-semibold hover:bg-purple-600" onClick={() => {
          rememberUpgradePlacement("after_pick_3");
          trackResults("tap", "after_pick_3", "see_plans");
        }}>See Premium · US$4.99/mo</a>
        <span className="text-sm text-gray-300">or US$49.99/yr</span>
        <button type="button" className="text-sm text-gray-300 underline" onClick={() => {
          try { sessionStorage.setItem(SEEN_OFFER, "1"); } catch {}
          trackResults("tap", "after_pick_3", "dismiss");
          setVisible(false);
        }}>Not now</button>
      </div>
    </section>
  );
}

export function LockedExtraPicks({ count, seeds, onOpen }: { count: number; seeds: string[]; onOpen: () => void }) {
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = section.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      trackResults("view", "extra_picks");
      observer.disconnect();
    }, { threshold: 0.35 });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <section ref={section} className="mt-6 rounded-2xl border border-purple-900 bg-gray-900 p-5">
      <h3 className="font-bold text-white">{count} more {count === 1 ? "pick" : "picks"} matched to {seeds.join(", ")}</h3>
      <div aria-hidden="true" className="my-3 grid grid-cols-5 gap-2 overflow-hidden">
        {Array.from({ length: count }, (_, i) => <span key={i} className="aspect-[2/3] rounded-lg bg-gradient-to-br from-indigo-500 via-purple-950 to-pink-700 blur-[3px]" />)}
      </div>
      <button type="button" onClick={onOpen} className="text-sm font-semibold text-purple-200 underline">Unlock more picks with Premium</button>
    </section>
  );
}

export function FeatureNotify({ placement, alertsOnly = false }: { placement: string; alertsOnly?: boolean }) {
  const [feature, setFeature] = useState(alertsOnly ? "watchlist-alerts" : "family-swipe");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function subscribe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setPending(true);
    setMessage("");
    trackResults("tap", placement, feature);
    try {
      const response = await fetch("/api/feature-notify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: data.get("email"), feature, consent: data.get("consent") === "on" }),
      });
      if (!response.ok) throw new Error();
      trackResults("notify_signup", placement, feature);
      setMessage("You’re on the list for a launch update.");
    } catch {
      setMessage("Couldn’t save your request. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <details className="mt-6 rounded-2xl border border-gray-700 bg-gray-900 p-5 text-gray-200">
      <summary className="cursor-pointer font-semibold" onClick={() => trackResults("tap", placement, "open")}>
        {alertsOnly ? "Premium streaming alerts" : "Family voting and streaming alerts"} · Coming Soon
      </summary>
      <p className="mt-2 text-sm text-gray-300">{alertsOnly
        ? "Get an alert when a saved pick becomes available on one of your services."
        : "Family Swipe Mode will let everyone vote on one movie. Streaming alerts will let you know when a saved title reaches one of your services."}</p>
      <form onSubmit={subscribe} className="mt-3 space-y-3">
        {!alertsOnly && <label className="block text-sm">Notify me about
          <select value={feature} onChange={(event) => setFeature(event.target.value)} className="ml-2 rounded-lg border border-gray-600 bg-gray-950 p-2">
            <option value="family-swipe">Family Swipe Mode</option>
            <option value="watchlist-alerts">Watchlist alerts</option>
          </select>
        </label>}
        <label className="block text-sm">Email
          <input type="email" name="email" required maxLength={254} className="mt-1 block w-full rounded-lg border border-gray-600 bg-gray-950 px-3 py-2" />
        </label>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="consent" required className="mt-1" /> Email me when this feature launches.</label>
        <button type="submit" disabled={pending} className="rounded-lg bg-gray-700 px-3 py-2 text-sm font-semibold hover:bg-gray-600">{pending ? "Saving…" : "Notify me"}</button>
        {message && <p role="status" className="text-sm">{message}</p>}
      </form>
    </details>
  );
}

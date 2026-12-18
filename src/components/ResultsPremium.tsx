"use client";

import { useEffect, useRef, useState } from "react";
import { rememberUpgradePlacement, trackResults } from "@/lib/results-funnel";
import { MOVIE_LANGUAGES } from "@/lib/movie-languages";
import PremiumModal from "./PremiumModal";

// "Viewed" only de-duplicates the analytics event; only an explicit "Not now" hides the card,
// so it survives Back/reload on resumed results for the rest of the browser session.
const VIEWED_OFFER = "nextmovie_results_offer_seen";
const DISMISSED_OFFER = "nextmovie_results_offer_dismissed";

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
    try { if (sessionStorage.getItem(DISMISSED_OFFER)) return; } catch {}
    setVisible(true);
  }, []);

  useEffect(() => {
    const element = card.current;
    if (!visible || !element) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      let firstView = true;
      try {
        firstView = !sessionStorage.getItem(VIEWED_OFFER);
        sessionStorage.setItem(VIEWED_OFFER, "1");
      } catch {}
      if (firstView) trackResults("view", "after_pick_10");
      observer.disconnect();
    }, { threshold: 0.35 });
    observer.observe(element);
    return () => observer.disconnect();
  }, [visible]);

  if (!visible) return null;
  return (
    <section ref={card} className="mt-4 rounded-2xl border border-purple-600/50 bg-purple-950/40 p-5 text-white">
      <h3 className="text-lg font-bold">Find a movie everyone can agree on</h3>
      {seeds.length > 0 && <p className="mt-1 text-sm text-purple-200">Start with your taste for {seeds.join(", ")} and narrow down what fits tonight.</p>}
      <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-gray-200">
        <li>Vote together with Family Swipe</li>
        <li>Get an alert when a saved movie reaches your services</li>
        <li>Add unlimited family profiles, each with its own age cap</li>
      </ul>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <a href="/premium" className="rounded-xl bg-purple-700 px-4 py-2 text-sm font-semibold hover:bg-purple-600" onClick={() => {
          rememberUpgradePlacement("after_pick_10");
          trackResults("tap", "after_pick_10", "see_plans");
        }}>See Premium · US$4.99/mo</a>
        <span className="text-sm text-gray-300">or US$49.99/yr</span>
        <button type="button" className="text-sm text-gray-300 underline" onClick={() => {
          try { sessionStorage.setItem(DISMISSED_OFFER, "1"); } catch {}
          trackResults("tap", "after_pick_10", "dismiss");
          setVisible(false);
        }}>Not now</button>
      </div>
    </section>
  );
}

export function LockedExtraPicks({ previews, seeds, onOpen }: { previews: {poster:string}[]; seeds: string[]; onOpen: () => void }) {
  const count=previews.length;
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
        {previews.map(p=><div key={p.poster} className="relative aspect-[2/3] overflow-hidden rounded-lg">
          {/* Low-res + heavy blur so even the title printed on the poster art can't be read. */}
          <div className="absolute -inset-2 bg-cover bg-center blur-md" style={{backgroundImage:"url(https://image.tmdb.org/t/p/w92"+p.poster+")"}} />
        </div>)}
      </div>
      <button type="button" onClick={onOpen} className="text-sm font-semibold text-purple-200 underline">Unlock more picks with Premium</button>
    </section>
  );
}


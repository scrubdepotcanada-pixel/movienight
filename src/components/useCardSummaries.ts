"use client";

import { useCallback, useEffect, useState } from "react";
import type { WatchProviders } from "@/lib/tmdb";
import type { SavedPick } from "@/lib/results-funnel";
import { pickKey } from "@/lib/device-picks";

type Summary = {
  id: number; providers: WatchProviders; poster_path?: string; release_date?: string;
  runtime?: number; vote_average?: number;
};

const CACHE_KEY = "nextmovie_card_summaries_v1";

function readCache(): Record<string, Summary> {
  try {
    const parsed: unknown = JSON.parse(sessionStorage.getItem(CACHE_KEY) || "{}");
    return parsed && typeof parsed === "object" ? parsed as Record<string, Summary> : {};
  } catch {
    return {};
  }
}

function writeCache(cards: Record<string, Summary | null>) {
  try {
    const known = Object.fromEntries(Object.entries(cards).filter(([, v]) => v));
    sessionStorage.setItem(CACHE_KEY, JSON.stringify(known));
  } catch {
    // storage full or blocked: the in-memory copy still works for this visit
  }
}

// Returns a summary once loaded, `null` if it couldn't be loaded, and `undefined` while loading.
export function useCardSummaries(picks: SavedPick[], region: string) {
  const [cards, setCards] = useState<Record<string, Summary | null>>({});
  const keys = picks.map(pickKey).join(",");
  useEffect(() => {
    if (!keys) return;
    const cached = readCache();
    const missing = keys.split(",").filter((key) => !cached[region + key]);
    const controller = new AbortController();
    // Read during the effect (not initial state) to keep server and client first renders identical.
    void Promise.resolve().then(() => { if (!controller.signal.aborted) setCards((old) => ({ ...cached, ...old })); });
    for (const kind of ["movie","show"]) {
      const ids = missing.filter(key => key.startsWith(kind+"-")).map(key => key.split("-")[1]);
      for (let i=0; i<ids.length; i+=10) {
        const batch = ids.slice(i, i+10);
        const markFailed = () => setCards(old => ({ ...old, ...Object.fromEntries(batch.map(id => [region+kind+"-"+id, old[region+kind+"-"+id] ?? null])) }));
        fetch("/api/movies/cards?kind="+kind+"&ids="+batch.join(","), {signal:controller.signal})
          .then(r => r.ok ? r.json() : null)
          .then(data => {
            if (controller.signal.aborted) return;
            if (data?.region !== region) return markFailed();
            const updates = Object.fromEntries(data.rows.map((m:Summary) => [region+kind+"-"+m.id, m]));
            setCards(old => {
              const next = { ...old, ...Object.fromEntries(batch.map(id => [region+kind+"-"+id, null])), ...updates };
              writeCache(next);
              return next;
            });
          }).catch(() => { if (!controller.signal.aborted) markFailed(); });
      }
    }
    return () => controller.abort();
  }, [keys,region]);
  return useCallback((pick: SavedPick) => cards[region+pickKey(pick)], [cards,region]);
}

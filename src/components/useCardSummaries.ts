"use client";

import { useCallback, useEffect, useState } from "react";
import type { WatchProviders } from "@/lib/tmdb";
import type { SavedPick } from "@/lib/results-funnel";
import { pickKey } from "@/lib/device-picks";

type Summary = {
  id: number; providers: WatchProviders; poster_path?: string; release_date?: string;
  runtime?: number; vote_average?: number;
};

export function useCardSummaries(picks: SavedPick[], region: string) {
  const [cards, setCards] = useState<Record<string, Summary>>({});
  const keys = picks.map(pickKey).join(",");
  useEffect(() => {
    if (!keys) return;
    const controller = new AbortController();
    for (const kind of ["movie","show"]) {
      const ids = keys.split(",").filter(key => key.startsWith(kind+"-")).map(key => key.split("-")[1]);
      for (let i=0; i<ids.length; i+=10) {
        fetch("/api/movies/cards?kind="+kind+"&ids="+ids.slice(i,i+10).join(","), {signal:controller.signal})
          .then(r => r.ok ? r.json() : null)
          .then(data => {
            if (data?.region !== region || controller.signal.aborted) return;
            const updates = Object.fromEntries(data.rows.map((m:Summary) => [region+kind+"-"+m.id, m]));
            setCards(old => ({...old, ...updates}));
          }).catch(() => {});
      }
    }
    return () => controller.abort();
  }, [keys,region]);
  return useCallback((pick: SavedPick) => cards[region+pickKey(pick)], [cards,region]);
}

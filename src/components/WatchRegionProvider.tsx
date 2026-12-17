"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import type { WatchRegion } from "@/lib/watch-region";

type Settings = { country: WatchRegion; localCountry: WatchRegion };
const RegionContext = createContext<(Settings & { selectCountry: (value: WatchRegion) => void }) | null>(null);

export function WatchRegionProvider({ initial, children }: { initial: Settings; children: ReactNode }) {
  const [selection, selectCountry] = useState<WatchRegion>();
  return (
    <RegionContext.Provider value={{ ...initial, country: selection ?? initial.country, selectCountry }}>
      {children}
    </RegionContext.Provider>
  );
}

export function useWatchRegion() {
  const settings = useContext(RegionContext);
  if (!settings) throw new Error("Missing WatchRegionProvider");
  return settings;
}

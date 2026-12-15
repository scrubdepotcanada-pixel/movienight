/* eslint-disable @next/next/no-html-link-for-pages -- Links between locales must reload the document to reset HTML language and direction. */
"use client";


import { useEffect, useState } from "react";
import { canSelectWatchRegion, parseWatchRegion, WATCH_REGION_COOKIE, WATCH_REGIONS, type WatchRegion } from "@/lib/watch-region";

type RegionSettings = { country: WatchRegion; localCountry: WatchRegion };

export default function CountrySwitch({ onChange, region, isPremium = false, labels }: {
  onChange?: (region: WatchRegion) => void;
  labels?: { country: string; auto: string; more: string; lang: string };
  region?: WatchRegion;
  isPremium?: boolean;
}) {
  const [settings, setSettings] = useState<RegionSettings | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/geo", { signal: controller.signal, cache: "no-store" })
      .then(async (response) => response.ok ? response.json() : null)
      .then((data: RegionSettings | null) => {
        if (data && !controller.signal.aborted) setSettings(data);
      }).catch(() => {});
    return () => controller.abort();
  }, []);

  const country = region ?? settings?.country ?? "US";
  const localCountry = settings?.localCountry ?? country;
  const names = labels && new Intl.DisplayNames([labels.lang], {type:"region"});
  const options = Object.entries(WATCH_REGIONS).filter(([code]) =>
    code === country || canSelectWatchRegion(code, localCountry, isPremium),
  );

  return (
    <div className="flex items-center gap-1.5">
      <label className="inline-flex items-center gap-1 text-xs text-gray-200">
        <span className="sr-only lg:not-sr-only">{labels?.country || "Streaming country"}</span>
        <select
          value={country === localCountry ? "auto" : country}
          disabled={!settings}
          className="max-w-36 rounded-lg border border-gray-600 bg-gray-900 px-2 py-1.5 text-sm text-white"
          onChange={(event) => {
            const automatic = event.target.value === "auto";
            const value = automatic ? localCountry : parseWatchRegion(event.target.value);
            if (!value || !canSelectWatchRegion(value, localCountry, isPremium)) return;
            document.cookie = `${WATCH_REGION_COOKIE}=${automatic ? "" : value}; Path=/; Max-Age=${automatic ? 0 : 31536000}; SameSite=Lax; Secure`;
            setSettings({ country: value, localCountry });
            if (onChange) onChange(value);
            else window.location.reload();
          }}
        >
          <option value="auto">{labels?.auto || "Auto"} · {names?.of(localCountry) || WATCH_REGIONS[localCountry]}</option>
          {options.filter(([code]) => code !== localCountry).map(([code, label]) => <option key={code} value={code}>{names?.of(code) || label}</option>)}
        </select>
      </label>
      {settings && !isPremium && <a href="/premium" aria-label={labels ? labels.more + " · Premium" : "Browse more countries with Premium"} className="shrink-0 text-[10px] text-purple-200 underline sm:text-xs"><span className="sm:hidden">Premium</span><span className="hidden sm:inline">{labels?.more || "More countries"}</span></a>}
    </div>
  );
}

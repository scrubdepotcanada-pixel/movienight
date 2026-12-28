/* eslint-disable @next/next/no-html-link-for-pages -- Links between locales must reload the document to reset HTML language and direction. */
"use client";

import { useWatchRegion } from "@/components/WatchRegionProvider";

import { canSelectWatchRegion, parseWatchRegion, WATCH_REGION_COOKIE, WATCH_REGIONS, type WatchRegion } from "@/lib/watch-region";

/** Flag emoji for a two-letter country code. */
const flag = (code: string) => code.toUpperCase().replace(/./g, (c) => String.fromCodePoint(127397 + c.charCodeAt(0)));

export default function CountrySwitch({ onChange, region, isPremium = false, labels, compact = false }: {
  onChange?: (region: WatchRegion) => void;
  labels?: { country: string; auto: string; more: string; lang: string };
  region?: WatchRegion;
  isPremium?: boolean;
  /** App-style pill (flag and country name) without the Premium link, for the picker header. */
  compact?: boolean;
}) {
  const {country: selected, localCountry, selectCountry} = useWatchRegion();
  const country = region ?? selected;
  const names = labels && new Intl.DisplayNames([labels.lang], {type:"region"});
  const options = Object.entries(WATCH_REGIONS).filter(([code]) =>
    code === country || canSelectWatchRegion(code, localCountry, isPremium),
  );

  const onSelect = (event: { target: { value: string } }) => {
    const automatic = event.target.value === "auto";
    const value = automatic ? localCountry : parseWatchRegion(event.target.value);
    if (!value || !canSelectWatchRegion(value, localCountry, isPremium)) return;
    document.cookie = `${WATCH_REGION_COOKIE}=${automatic ? "" : value}; Path=/; Max-Age=${automatic ? 0 : 31536000}; SameSite=Lax; Secure`;
    selectCountry(value);
    if (onChange) onChange(value);
    else window.location.reload();
  };

  // Header pill: flag and country code; tapping opens the full list of countries.
  if (compact) return (
    <label dir="ltr" className="relative inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full border border-gray-700 bg-gray-900 px-3 text-sm font-semibold text-white hover:border-gray-500">
      <span aria-hidden="true">{flag(country)}</span>
      <span aria-hidden="true">{country}</span>
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3.5 w-3.5 text-gray-400" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 9 6 6 6-6" /></svg>
      <select aria-label={labels?.country || "Streaming country"} value={country === localCountry ? "auto" : country}
        className="absolute inset-0 cursor-pointer opacity-0" onChange={onSelect}>
        <option value="auto">{flag(localCountry)} {labels?.auto || "Auto"} · {names?.of(localCountry) || WATCH_REGIONS[localCountry]}</option>
        {options.filter(([code]) => code !== localCountry).map(([code, label]) => <option key={code} value={code}>{flag(code)} {names?.of(code) || label}</option>)}
      </select>
    </label>
  );

  return (
    <div className="flex items-center gap-1.5">
      <label className="inline-flex items-center gap-1 text-xs text-gray-200">
        <span className="sr-only lg:not-sr-only">{labels?.country || "Streaming country"}</span>
        <select
          value={country === localCountry ? "auto" : country}
          className={compact
            ? "max-w-[9.5rem] min-h-9 truncate rounded-full border border-gray-700 bg-gray-900 px-3 text-sm text-white"
            : "max-w-36 rounded-lg border border-gray-600 bg-gray-900 px-2 py-1.5 text-sm text-white"}
          onChange={(event) => {
            const automatic = event.target.value === "auto";
            const value = automatic ? localCountry : parseWatchRegion(event.target.value);
            if (!value || !canSelectWatchRegion(value, localCountry, isPremium)) return;
            document.cookie = `${WATCH_REGION_COOKIE}=${automatic ? "" : value}; Path=/; Max-Age=${automatic ? 0 : 31536000}; SameSite=Lax; Secure`;
            selectCountry(value);
            if (onChange) onChange(value);
            else window.location.reload();
          }}
        >
          <option value="auto">{compact ? `${flag(localCountry)} ` : `${labels?.auto || "Auto"} · `}{names?.of(localCountry) || WATCH_REGIONS[localCountry]}</option>
          {options.filter(([code]) => code !== localCountry).map(([code, label]) => <option key={code} value={code}>{compact ? `${flag(code)} ` : ""}{names?.of(code) || label}</option>)}
        </select>
      </label>
      {!isPremium && !compact && <a href="/premium" aria-label={labels ? labels.more + " · Premium" : "Browse more countries with Premium"} className="shrink-0 text-[10px] text-purple-200 underline sm:text-xs"><span className="sm:hidden">Premium</span><span className="hidden sm:inline">{labels?.more || "More countries"}</span></a>}
    </div>
  );
}

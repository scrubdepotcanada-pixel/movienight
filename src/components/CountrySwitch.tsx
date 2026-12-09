"use client";

import { useEffect, useState } from "react";
import { watchRegion, watchRegionFromCookie, WATCH_REGION_COOKIE, WATCH_REGIONS, type WatchRegion } from "@/lib/watch-region";

export default function CountrySwitch({ onChange }: { onChange?: (region: WatchRegion) => void }) {
  const [region, setRegion] = useState<WatchRegion>("US");

  useEffect(() => {
    setRegion(watchRegionFromCookie(document.cookie));
  }, []);

  return (
    <label className="inline-flex items-center gap-1 text-xs text-gray-200">
      <span className="sr-only sm:not-sr-only">Streaming country</span>
      <select
        value={region}
        className="max-w-36 rounded-lg border border-gray-600 bg-gray-900 px-2 py-1.5 text-sm text-white"
        onChange={(event) => {
          const value = watchRegion(event.target.value);
          document.cookie = `${WATCH_REGION_COOKIE}=${value}; Path=/; Max-Age=31536000; SameSite=Lax; Secure`;
          setRegion(value);
          if (onChange) onChange(value);
          else window.location.reload();
        }}
      >
        {Object.entries(WATCH_REGIONS).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
      </select>
    </label>
  );
}

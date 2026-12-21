"use client";

import Link from "next/link";
import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { ADSENSE_CLIENT } from "@/lib/web-ads";

let premiumCheck: Promise<boolean> | null = null;
function viewerIsPremium() {
  premiumCheck ??= fetch("/api/premium", { cache: "no-store" })
    .then((response) => response.ok ? response.json() : null)
    .then((data) => Boolean(data?.isPremium))
    .catch(() => false);
  return premiumCheck;
}

/**
 * A display ad for free visitors. Renders nothing until AdSense is configured, for Premium,
 * or when `hidden` (e.g. a kids' profile is watching).
 */
export default function AdSlot({ slot, hidden = false, className = "" }: { slot: string; hidden?: boolean; className?: string }) {
  const [premium, setPremium] = useState<boolean | null>(null);
  const pushed = useRef(false);
  const enabled = Boolean(ADSENSE_CLIENT && slot) && !hidden;

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void viewerIsPremium().then((value) => { if (active) setPremium(value); });
    return () => { active = false; };
  }, [enabled]);

  useEffect(() => {
    if (!enabled || premium !== false || pushed.current) return;
    pushed.current = true;
    try {
      const w = window as unknown as { adsbygoogle?: unknown[] };
      (w.adsbygoogle = w.adsbygoogle || []).push({});
    } catch {}
  }, [enabled, premium]);

  if (!enabled || premium !== false) return null;
  return (
    <aside aria-label="Advertisement" className={`overflow-hidden rounded-xl border border-gray-800 bg-gray-900/40 p-2 ${className}`}>
      <p className="mb-1 text-[10px] uppercase tracking-wide text-gray-500">Ad · <Link href="/premium" className="underline">Remove ads with Premium</Link></p>
      <Script id="adsbygoogle-js" async strategy="afterInteractive" crossOrigin="anonymous"
        src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`} />
      <ins className="adsbygoogle block" style={{ display: "block" }} data-ad-client={ADSENSE_CLIENT} data-ad-slot={slot}
        data-ad-format="auto" data-full-width-responsive="true" />
    </aside>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { localDay, REWARDED_ADS_ENABLED, showRewardedAd, trackReward } from "@/lib/web-ads";

interface RewardedOfferProps {
  title: string;
  /** What the feature does. The dialog adds how to unlock it (ad or Premium) itself. */
  description: string;
  feature: "runtime" | "rating" | "language" | "person" | "session";
  /** Profile id, or null for guests and the Whole Family screen. */
  memberId: number | null;
  /** "family" when kids may be watching together: ads are then child-directed. */
  audience: "adult" | "family";
  /** False for kids' profiles: only Premium is offered. */
  canWatch: boolean;
  watchLabel?: string;
  onUnlocked: (unlocked: string[]) => void;
  onClose: () => void;
}

/** "Watch a short ad to unlock this for this session, or go Premium for no ads." */
export default function RewardedOffer({ title, description, feature, memberId, audience, canWatch, watchLabel, onUnlocked, onClose }: RewardedOfferProps) {
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState("");
  const offerAd = canWatch && REWARDED_ADS_ENABLED;
  useEffect(() => { if (offerAd) trackReward("reward_offer_view", feature); }, [offerAd, feature]);

  async function watch() {
    if (busy) return;
    setBusy(true);
    setIssue("");
    const result = await showRewardedAd(audience === "family");
    if (result !== "granted") {
      setBusy(false);
      setIssue(result === "closed"
        ? "Watch the whole ad to unlock it."
        : audience === "family"
          ? "No family-safe ad is available right now. Premium unlocks it with no ads."
          : "Ad unavailable right now. Please try again in a moment.");
      return;
    }
    try {
      const response = await fetch("/api/rewards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ day: localDay(), feature, memberId, audience }),
      });
      const data = await response.json();
      if (response.status === 409 && data.error === "DAILY_CAP") {
        trackReward("reward_daily_cap", feature);
        if (Array.isArray(data.unlocked) && data.unlocked.includes(feature)) { onUnlocked(data.unlocked); return; }
        setIssue("You’ve already used today’s unlock for this. Try again tomorrow, or go Premium.");
        return;
      }
      if (!response.ok || !Array.isArray(data.unlocked)) throw new Error(data.error || "Unlock failed");
      trackReward("reward_unlocked", feature);
      onUnlocked(data.unlocked);
    } catch {
      setIssue("Couldn’t save this unlock. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[215] flex items-end justify-center px-4 pb-4 sm:items-center sm:pb-0">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={busy ? undefined : onClose} />
      <div role="dialog" aria-modal="true" aria-labelledby="reward-offer-title" className="relative w-full max-w-sm rounded-3xl border border-gray-700/50 bg-gray-900 p-6 text-center shadow-2xl">
        <button aria-label="Close" onClick={onClose} disabled={busy} className="absolute right-4 top-4 text-xl text-gray-500 hover:text-white">&times;</button>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/popcorn-ticket.png" alt="" className="mx-auto mb-3 h-20 w-20 object-contain" />
        <h2 id="reward-offer-title" className="text-xl font-bold text-white">{title}</h2>
        <p className="mt-1 text-sm text-gray-300">
          {description} {offerAd ? "Watch a short ad to use it for the rest of today, or go Premium for no ads." : "Included with Premium."}
        </p>
        {offerAd && (
          <>
            <button type="button" onClick={() => void watch()} disabled={busy}
              className="mt-5 w-full rounded-2xl bg-amber-400 py-3 font-bold text-gray-950 hover:bg-amber-300 disabled:opacity-60">
              {busy ? "Loading ad…" : watchLabel ?? "▶ Watch a short ad to unlock"}
            </button>
            <p className="mt-1.5 text-xs text-gray-400">Unlocks for today. One ad per feature per day.</p>
          </>
        )}
        {issue && <p role="alert" className="mt-2 text-sm text-orange-300">{issue}</p>}
        <Link href="/premium" className={`mt-4 block w-full rounded-2xl py-3 font-bold ${offerAd ? "border border-purple-500/60 text-purple-100 hover:bg-purple-900/40" : "bg-gradient-to-r from-purple-600 to-pink-600 text-white"}`}>
          Go Premium · no ads, everything unlocked
        </Link>
        <button onClick={onClose} disabled={busy} className="mt-3 w-full rounded-2xl bg-gray-800 py-2.5 text-sm text-gray-300 hover:bg-gray-700">Maybe later</button>
      </div>
    </div>
  );
}

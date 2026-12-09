"use client";

import Link from "next/link";
import { signIn, useSession } from "next-auth/react";
import { useEffect, useState } from "react";
import { FeatureNotify } from "@/components/ResultsPremium";
import { PENDING_SAVED_PICK_KEY, trackResults, type SavedPick } from "@/lib/results-funnel";

export default function SavedPicksPage() {
  const { status } = useSession();
  const [data, setData] = useState<{ picks: SavedPick[]; isPremium: boolean } | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (status !== "authenticated") return;
    let active = true;
    async function load() {
      const pending = sessionStorage.getItem(PENDING_SAVED_PICK_KEY);
      if (pending) {
        const response = await fetch("/api/saved-picks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: pending,
        });
        if (!response.ok) throw new Error();
        if (!active) return;
        sessionStorage.removeItem(PENDING_SAVED_PICK_KEY);
        trackResults("account_connected", "save_heart");
      }
      const response = await fetch("/api/saved-picks", { cache: "no-store" });
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (active) setData(result);
    }
    void load().catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [status, attempt]);

  return (
    <main className="mx-auto min-h-screen max-w-xl px-5 py-10 text-white">
      <Link href="/" className="text-purple-200 underline">Back to Next Movie</Link>
      <h1 className="mt-4 text-2xl font-bold">Saved picks</h1>
      {status === "unauthenticated" && <button type="button" onClick={() => signIn("google", { redirectTo: "/saved-picks" })} className="mt-4 rounded-lg bg-purple-700 px-4 py-2">Sign in with Google</button>}
      {status === "authenticated" && error && <button type="button" className="mt-4 underline" onClick={() => { setError(false); setAttempt((value) => value + 1); }}>Couldn’t load your picks. Try again</button>}
      {status === "authenticated" && !error && !data && <p role="status" className="mt-4">Loading saved picks…</p>}
      {data && <>
        {data.picks.length ? <ul className="mt-4 space-y-2">{data.picks.map((pick) => <li key={`${pick.kind}-${pick.id}`} className="rounded-lg border border-gray-700 p-3">
          {pick.kind === "movie" ? <Link href={`/movies/${pick.id}`} className="text-purple-200 underline">{pick.title}</Link> : pick.title}
        </li>)}</ul> : <p className="mt-4 text-gray-300">Your saved picks will appear here.</p>}
        {!data.isPremium && <FeatureNotify placement="saved_picks_alerts" alertsOnly />}
      </>}
    </main>
  );
}

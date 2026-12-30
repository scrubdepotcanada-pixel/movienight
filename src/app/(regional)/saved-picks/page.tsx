"use client";

import JustWatchCredit from "@/components/JustWatchCredit";
import { useWatchRegion } from "@/components/WatchRegionProvider";
import { useCardSummaries } from "@/components/useCardSummaries";
import { devicePicks, pickKey, updateDevicePick } from "@/lib/device-picks";
import type { SavedPick } from "@/lib/results-funnel";
import Image from "next/image";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useEffect, useState } from "react";
import { PENDING_SAVED_PICK_KEY, trackResults } from "@/lib/results-funnel";
import { googleSignIn } from "@/lib/google-sign-in";

type Pick = { id: number; title: string; kind: "movie" | "show"; streamingOn: string[] };
type Alerts = { enabled: boolean; region: string | null; regionName: string | null; services: string[] };
type Data = { picks: Pick[]; isPremium: boolean; alerts: Alerts };

function AlertsPanel({ alerts, onChange }: { alerts: Alerts; onChange: (alerts: Alerts) => void }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/saved-picks/alerts", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: !alerts.enabled }),
      });
      if (!response.ok) throw new Error();
      // Re-read so the country and "streaming now" labels reflect the new setting.
      const fresh = await fetch("/api/saved-picks", { cache: "no-store" }).then((r) => r.json());
      onChange(fresh.alerts);
    } catch {
      setError("Couldn’t update alerts. Please try again.");
    } finally {
      setPending(false);
    }
  }

  const services = alerts.services.length ? alerts.services.join(", ") : "any subscription streaming service";

  return (
    <section className="mt-6 rounded-2xl border border-purple-700/40 bg-purple-950/20 p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-semibold">Streaming alerts</h2>
          <p className="mt-1 text-sm text-gray-300">
            Email me when a saved pick lands on {services}.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={alerts.enabled}
          aria-label="Streaming alerts"
          disabled={pending}
          onClick={toggle}
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${alerts.enabled ? "bg-purple-600" : "bg-gray-700"}`}
        >
          <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${alerts.enabled ? "left-6" : "left-1"}`} />
        </button>
      </div>
      {alerts.enabled && (
        <p className="mt-3 text-xs text-gray-400">
          On · Checked daily{alerts.regionName ? ` · Region: ${alerts.regionName}` : ""} · One email when something new lands.
        </p>
      )}
      {alerts.services.length === 0 && (
        <p className="mt-3 text-xs text-gray-400">
          Tip: <Link href="/" className="underline">set your services in the picker</Link> to only hear about the ones you pay for.
        </p>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
    </section>
  );
}

export default function SavedPicksPage() {
  const { status } = useSession();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState(false);
  const [local, setLocal] = useState<SavedPick[]>([]);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const {country} = useWatchRegion();
  const list = status === "authenticated" ? data?.picks ?? [] : local;
  const summary = useCardSummaries(list, country);
  useEffect(() => {
    try { setLocal(devicePicks()); } catch { setNotice("Couldn’t read saved picks on this device."); }
  }, []);
  async function remove(pick: SavedPick) {
    setBusy(true);
    try {
      if (status === "authenticated") {
        const response = await fetch("/api/saved-picks", {method:"DELETE", headers:{"Content-Type":"application/json"},body:JSON.stringify(pick)});
        if (!response.ok) throw new Error();
        setData(old => old && ({...old,picks:old.picks.filter(p=>pickKey(p)!==pickKey(pick))}));
      } else setLocal(updateDevicePick(pick,true));
      setNotice("Removed " + pick.title);
    } catch { setNotice("Couldn’t remove that pick. Please retry."); }
    finally { setBusy(false); }
  }
  async function importPicks() {
    setBusy(true);
    try {
      for (const pick of local) {
        const response = await fetch("/api/saved-picks", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(pick)});
        if (!response.ok) throw new Error();
        setLocal(updateDevicePick(pick,true));
      }
      setNotice("Saved to your account.");
    } catch { setNotice("Some picks are still on this device. Retry to finish."); }
    finally { setBusy(false); setAttempt(n=>n+1); }
  }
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
    <main className="mx-auto min-h-screen w-full max-w-xl px-5 py-10 text-white">
      <Link href="/" className="text-purple-200 underline">Back to Next Movie</Link>
      <h1 className="mt-4 text-2xl font-bold">Saved picks ({list.length})</h1>
      <p role="status" className="mt-2 text-purple-200">{notice}</p>
      {status === "authenticated" && local.length>0 && <button disabled={busy} className="my-4 rounded-xl bg-purple-700 p-3" onClick={importPicks}>Move {local.length} device picks to my account</button>}
      {status === "unauthenticated" && <p className="mt-2 text-sm text-gray-300">Saved in this browser until you remove them or clear site data. Sign in for free, then move your picks to your account to keep them across devices.</p>}
      {status === "unauthenticated" && <button type="button" onClick={() => googleSignIn({ redirectTo: "/saved-picks" })} className="mt-4 rounded-lg bg-purple-700 px-4 py-2">Sign in with Google</button>}
      {status === "authenticated" && error && <button type="button" className="mt-4 underline" onClick={() => { setError(false); setAttempt((value) => value + 1); }}>Couldn’t load your picks. Try again</button>}
      {(status === "loading" || (status === "authenticated" && !error && !data)) && (
        <ul role="status" aria-label="Loading saved picks" className="mt-6 space-y-3">
          {[0, 1, 2].map((i) => <li key={i} className="flex gap-4 rounded-xl border border-gray-800 bg-gray-900 p-3">
            <div className="h-[132px] w-[88px] shrink-0 animate-pulse rounded-lg bg-gray-800" />
            <div className="flex-1 space-y-2 pt-1">
              <div className="h-4 w-2/3 animate-pulse rounded bg-gray-800" />
              <div className="h-3 w-1/2 animate-pulse rounded bg-gray-800" />
              <div className="h-3 w-1/3 animate-pulse rounded bg-gray-800" />
            </div>
          </li>)}
        </ul>
      )}
      {status !== "loading" && (status === "unauthenticated" || data) && (list.length ? <ul className="mt-6 space-y-3">{list.map(pick => {
        const m=summary(pick);
        const loadingDetails=m===undefined;
        const providers=m?.providers;
        const services=providers?.flatrate?.map(p=>p.provider_name).join(", ");
        return <li key={pickKey(pick)} className="flex gap-4 rounded-xl border border-gray-700 bg-gray-900 p-3">
          {m?.poster_path
            ? <Image alt={pick.title + " poster"} src={"https://image.tmdb.org/t/p/w185"+m.poster_path} width={88} height={132} className="self-start rounded-lg" />
            : <div aria-hidden="true" className={`h-[132px] w-[88px] shrink-0 rounded-lg bg-gray-800 ${loadingDetails ? "animate-pulse" : ""}`} />}
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold">{pick.kind==="movie" ? <Link href={"/movies/"+pick.id} className="text-purple-200 underline">{pick.title}</Link> : pick.title}</h2>
            {loadingDetails && <div aria-hidden="true" className="mt-2 space-y-2"><div className="h-3 w-1/2 animate-pulse rounded bg-gray-800" /><div className="h-3 w-1/3 animate-pulse rounded bg-gray-800" /></div>}
            {m && <p className="my-1 text-sm text-gray-300">{[m.release_date?.slice(0,4),m.vote_average ? "★ "+m.vote_average.toFixed(1):null,m.runtime ? m.runtime+" min":"Runtime unavailable"].filter(Boolean).join(" · ")}</p>}
            {m && <p className="text-sm">{services || (providers?.rent?.length || providers?.buy?.length ? "Rent or buy" : "No local subscription listing")}</p>}
            <button type="button" className="mt-2 py-1 text-sm text-red-200 underline" disabled={busy} onClick={()=>remove(pick)}>Remove</button>
          </div>
        </li>;
      })}</ul> : <p className="mt-6 text-gray-300">Your saved picks will appear here.</p>)}
      {list.length > 0 && <JustWatchCredit className="mt-3" />}
      {status==="authenticated" && data?.isPremium && <AlertsPanel alerts={data.alerts} onChange={(alerts)=>setData({...data,alerts})} />}
    </main>
  );
}

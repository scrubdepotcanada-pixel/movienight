"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { useEffect, useState } from "react";
import SwipeFlow from "@/components/SwipeFlow";
import SwipeResults from "@/components/SwipeResults";
import { GENRES } from "@/lib/genres";
import { googleSignIn } from "@/lib/google-sign-in";

interface Member {
  id: number;
  name: string;
  avatar: string;
}

interface Candidate {
  id: number;
  title: string;
  poster_path: string | null;
  vote_average: number;
  certification?: string;
  overview?: string;
  release_date?: string;
}

interface ResultMovie {
  tmdb_id: number;
  title: string;
  poster_path: string | null;
  vote_average: number | null;
  certification: string | null;
  overview: string | null;
  release_date: string | null;
  yesCount?: number;
}

type Stage =
  | { name: "setup" }
  | { name: "creating" }
  | { name: "swiping"; sessionId: string; candidates: Candidate[]; members: Member[] }
  | { name: "results"; perfectMatches: ResultMovie[]; closeMatches: ResultMovie[]; totalMembers: number };

export default function FamilySwipePage() {
  const { status } = useSession();
  const [isPremium, setIsPremium] = useState<boolean | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [contentType, setContentType] = useState<"movie" | "show">("movie");
  const [category, setCategory] = useState("general");
  const [stage, setStage] = useState<Stage>({ name: "setup" });
  const [error, setError] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    if (status !== "authenticated") return;
    let active = true;
    Promise.all([
      fetch("/api/premium", { cache: "no-store" }).then((r) => (r.ok ? r.json() : Promise.reject())),
      fetch("/api/members", { cache: "no-store" }).then((r) => (r.ok ? r.json() : Promise.reject())),
    ])
      .then(([premium, rows]: [{ isPremium: boolean }, Member[]]) => {
        if (!active) return;
        const list = rows.map((m) => ({ id: Number(m.id), name: String(m.name), avatar: String(m.avatar ?? "🙂") }));
        setIsPremium(Boolean(premium.isPremium));
        setMembers(list);
        setSelected(list.map((m) => m.id));
      })
      .catch(() => { if (active) setLoadFailed(true); });
    return () => { active = false; };
  }, [status]);

  const toggleMember = (id: number) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const start = async () => {
    setError(null);
    setStage({ name: "creating" });
    try {
      const res = await fetch("/api/swipe/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberIds: selected, contentType, category }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Couldn't start Family Swipe");
      const order = new Map<number, number>(selected.map((id, i) => [id, i]));
      const voters = (data.members as Member[]).sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
      setStage({ name: "swiping", sessionId: data.sessionId, candidates: data.candidates, members: voters });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't start Family Swipe");
      setStage({ name: "setup" });
    }
  };

  const loadResults = async (sessionId: string) => {
    try {
      const res = await fetch(`/api/swipe/results?sessionId=${encodeURIComponent(sessionId)}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Couldn't tally the votes");
      setStage({ name: "results", ...data });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't tally the votes");
      setStage({ name: "setup" });
    }
  };

  const shell = (content: React.ReactNode) => (
    <div className="min-h-screen bg-[#0a0a1a] text-white">
      <header className="flex items-center justify-between px-4 py-3 border-b border-gray-800/50">
        <Link href="/" className="text-xl font-bold bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">
          Next Movie
        </Link>
        <span className="text-xs font-semibold uppercase tracking-wider text-purple-300 bg-purple-900/40 px-2 py-1 rounded-full">
          Family Swipe
        </span>
      </header>
      {content}
    </div>
  );

  if (stage.name === "swiping") {
    return shell(
      <SwipeFlow
        sessionId={stage.sessionId}
        candidates={stage.candidates}
        members={stage.members}
        onComplete={() => loadResults(stage.sessionId)}
      />
    );
  }

  if (stage.name === "results") {
    return shell(
      <SwipeResults
        perfectMatches={stage.perfectMatches}
        closeMatches={stage.closeMatches}
        totalMembers={stage.totalMembers}
        onPlayAgain={() => setStage({ name: "setup" })}
        onGoHome={() => { window.location.href = "/"; }}
      />
    );
  }

  const intro = (
    <div className="text-center mb-8">
      <div className="text-5xl mb-4">🗳️</div>
      <h1 className="text-3xl font-bold mb-2">Family Swipe</h1>
      <p className="text-gray-400 max-w-md mx-auto">
        Pass the phone around. Everyone swipes yes or no on the same shortlist,
        and we show you the movie the whole family agrees on.
      </p>
    </div>
  );

  if (status === "loading" || (status === "authenticated" && isPremium === null && !loadFailed)) {
    return shell(<main className="max-w-xl mx-auto px-5 py-12">{intro}<p role="status" className="text-center text-gray-400">Loading…</p></main>);
  }

  if (status === "unauthenticated") {
    return shell(
      <main className="max-w-xl mx-auto px-5 py-12 text-center">
        {intro}
        <button
          type="button"
          onClick={() => googleSignIn({ redirectTo: "/swipe" })}
          className="bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-xl px-6 py-3 font-bold"
        >
          Sign in with Google
        </button>
        <p className="text-gray-500 text-sm mt-3">Family Swipe is a Premium feature.</p>
      </main>
    );
  }

  if (loadFailed) {
    return shell(
      <main className="max-w-xl mx-auto px-5 py-12 text-center">
        {intro}
        <button type="button" className="underline text-purple-200" onClick={() => window.location.reload()}>
          Couldn&apos;t load your family. Try again
        </button>
      </main>
    );
  }

  if (!isPremium) {
    return shell(
      <main className="max-w-xl mx-auto px-5 py-12 text-center">
        {intro}
        <span className="inline-block text-xs font-bold uppercase tracking-wider text-white bg-gradient-to-r from-purple-600 to-pink-600 px-3 py-1 rounded-full mb-4">
          Premium
        </span>
        <p className="text-gray-300 mb-6">Family Swipe is included with Next Movie Premium.</p>
        <Link
          href="/premium"
          className="inline-block bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-xl px-6 py-3 font-bold"
        >
          See Plans &amp; Features →
        </Link>
      </main>
    );
  }

  if (members.length < 2) {
    return shell(
      <main className="max-w-xl mx-auto px-5 py-12 text-center">
        {intro}
        <p className="text-gray-300 mb-6">
          Family Swipe needs at least 2 family profiles. Add everyone who&apos;s watching, then come back.
        </p>
        <Link href="/" className="inline-block bg-gray-800 border border-gray-700 text-white rounded-xl px-6 py-3 font-bold">
          Add family members
        </Link>
      </main>
    );
  }

  const creating = stage.name === "creating";
  const canStart = selected.length >= 2 && !creating;

  return shell(
    <main className="max-w-xl mx-auto px-5 py-10">
      {intro}

      <section className="mb-6">
        <h2 className="text-sm font-semibold text-gray-300 mb-3">Who&apos;s watching tonight?</h2>
        <div className="flex flex-wrap gap-2">
          {members.map((m) => {
            const on = selected.includes(m.id);
            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggleMember(m.id)}
                className={`flex items-center gap-2 rounded-full px-4 py-2 text-base border transition-colors ${
                  on ? "bg-purple-600/30 border-purple-500 text-white" : "bg-gray-900/60 border-gray-700 text-gray-400"
                }`}
              >
                <span className="text-xl">{m.avatar}</span> {m.name}
              </button>
            );
          })}
        </div>
        {selected.length < 2 && <p className="text-yellow-300 text-sm mt-2">Pick at least 2 people.</p>}
      </section>

      <section className="mb-6">
        <h2 className="text-sm font-semibold text-gray-300 mb-3">Movies or shows?</h2>
        <div className="grid grid-cols-2 gap-2">
          {(["movie", "show"] as const).map((type) => (
            <button
              key={type}
              type="button"
              aria-pressed={contentType === type}
              onClick={() => setContentType(type)}
              className={`rounded-xl py-3 text-base font-medium border ${
                contentType === type ? "bg-purple-600/30 border-purple-500 text-white" : "bg-gray-900/60 border-gray-700 text-gray-400"
              }`}
            >
              {type === "movie" ? "🎬 Movies" : "📺 TV Shows"}
            </button>
          ))}
        </div>
      </section>

      <section className="mb-8">
        <label htmlFor="swipe-genre" className="block text-sm font-semibold text-gray-300 mb-3">Genre</label>
        <select
          id="swipe-genre"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="w-full rounded-xl bg-gray-900 border border-gray-700 px-4 py-3 text-base text-white"
        >
          <option value="general">Surprise us — a mix of crowd-pleasers</option>
          {GENRES.map((g) => (
            <option key={g.slug} value={g.slug}>{g.emoji} {g.name}</option>
          ))}
        </select>
        <p className="text-gray-500 text-xs mt-2">
          Picks respect the strictest age rating among the people watching.
        </p>
      </section>

      {error && <p role="alert" className="text-red-300 text-sm mb-4">{error}</p>}

      <button
        type="button"
        disabled={!canStart}
        onClick={start}
        className="w-full bg-gradient-to-r from-purple-600 to-pink-600 disabled:opacity-50 text-white rounded-2xl py-4 text-lg font-bold"
      >
        {creating ? "Building your shortlist…" : `Start swiping (${selected.length} people)`}
      </button>
    </main>
  );
}

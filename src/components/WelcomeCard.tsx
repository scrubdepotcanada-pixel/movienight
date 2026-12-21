"use client";

import { useState, useSyncExternalStore } from "react";

const KEY = "nm-welcome-seen";

const STEPS = [
  { icon: "👆", title: "Pick 3 favorites", text: "Tap 3 movies or shows you love and get personal picks for what to watch next." },
  { icon: "📺", title: "See where it’s streaming", text: "Every pick shows if it’s on Netflix, Disney+, Prime Video and more." },
  { icon: "👨‍👩‍👧", title: "Safe for the whole family", text: "Each profile gets its own age limit, so kids only see what’s right for them." },
];

const noSubscribe = () => () => {};

function readFirstVisit() {
  try { return !localStorage.getItem(KEY); } catch { return false; }
}

/** First-visit welcome, inline above the picker (not a pop-up), dismissed once per browser. */
export default function WelcomeCard() {
  // Hidden on the server and until the browser confirms this is a first visit.
  const firstVisit = useSyncExternalStore(noSubscribe, readFirstVisit, () => false);
  const [closed, setClosed] = useState(false);

  if (!firstVisit || closed) return null;

  const close = () => {
    setClosed(true);
    try { localStorage.setItem(KEY, "1"); } catch {}
  };

  return (
    <section aria-labelledby="welcome-title" className="relative mb-5 rounded-2xl border border-purple-700/50 bg-gradient-to-br from-purple-950/70 to-gray-900 p-4 sm:p-5">
      <button type="button" onClick={close} aria-label="Close welcome" className="absolute right-3 top-2 text-xl text-gray-400 hover:text-white">×</button>
      <div className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/popcorn-clapperboard.png" alt="" width={40} height={60} className="h-[60px] w-[40px]" />
        <div>
          <h2 id="welcome-title" className="text-xl font-bold text-white">Welcome to Next Movie</h2>
          <p className="text-sm text-gray-300">Stop scrolling. Find something everyone will enjoy in about a minute.</p>
        </div>
      </div>
      <ol className="mt-4 grid gap-2 sm:grid-cols-3">
        {STEPS.map((step) => (
          <li key={step.title} className="rounded-xl bg-gray-900/70 px-3 py-2 sm:p-3">
            <p className="font-semibold text-white"><span aria-hidden="true">{step.icon}</span> {step.title}</p>
            <p className="mt-1 hidden text-xs text-gray-300 sm:block">{step.text}</p>
          </li>
        ))}
      </ol>
      <button type="button" onClick={close} className="mt-4 w-full rounded-full bg-purple-600 py-2.5 font-semibold text-white hover:bg-purple-500 sm:w-auto sm:px-8">
        Get started
      </button>
    </section>
  );
}

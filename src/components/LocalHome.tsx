"use client";

import { useSyncExternalStore } from "react";
import HomeDiscover from "@/components/HomeDiscover";
import { devicePicks, pickKey, updateDevicePick } from "@/lib/device-picks";
import type { HomeLang } from "@/lib/home-i18n";
import type { SavedPick } from "@/lib/results-funnel";

const CHANGED = "nextmovie-device-picks";

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => { window.removeEventListener(CHANGED, onChange); window.removeEventListener("storage", onChange); };
}

function snapshot() {
  try { return JSON.stringify(devicePicks()); } catch { return "[]"; }
}

/** Home for the Persian, Spanish and French pages: family-safe, saves on this device, scrolls to the picker. */
export default function LocalHome({ lang, onPick }: { lang: Exclude<HomeLang, "en">; onPick?: () => void }) {
  const saved = JSON.parse(useSyncExternalStore(subscribe, snapshot, () => "[]")) as SavedPick[];
  const save = (pick: SavedPick) => {
    try { updateDevicePick(pick); window.dispatchEvent(new Event(CHANGED)); } catch {}
  };
  return (
    <HomeDiscover
      lang={lang}
      maxRating="PG"
      seed={saved[0] ?? null}
      savedKeys={new Set(saved.map(pickKey))}
      onSave={save}
      onPick={onPick ?? (() => document.getElementById("local-picker")?.scrollIntoView({ behavior: "smooth", block: "start" }))}
      pickArrow={onPick ? (lang === "fa" ? "←" : "→") : "↓"}
    />
  );
}

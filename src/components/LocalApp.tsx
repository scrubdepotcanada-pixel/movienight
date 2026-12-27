"use client";

import { useState } from "react";
import AppTabBar from "@/components/AppTabBar";
import LocalHome from "@/components/LocalHome";
import { LocalPicker, pickerText } from "@/components/LocalPicker";
import type { Translation } from "@/lib/locales";

/** The Persian, Spanish and French home pages, laid out like the app: Home and Pick views with a tab bar. */
export default function LocalApp({ lang, country, details }: { lang: Translation; country: string; details: string }) {
  const t = pickerText[lang];
  const [view, setView] = useState<"home" | "pick">("home");
  const go = (next: "home" | "pick") => { setView(next); window.scrollTo({ top: 0 }); };
  const tabBar = (
    <AppTabBar active={view} onHome={() => go("home")} onPick={() => go("pick")}
      labels={{ home: t.home, pick: t.pick, search: t.searchTab, saved: t.saved, premium: t.premium }}
      hrefs={{ search: `/${lang}/watch` }} />
  );
  return (
    <div id="local-picker" className="scroll-mt-6">
      {/* Home / Pick 3 on wider screens; phones use the tab bar */}
      <div className="mb-5 hidden justify-center sm:flex">
        <div role="tablist" className="inline-flex rounded-full border border-gray-800 bg-gray-900/80 p-1">
          {(["home", "pick"] as const).map((option) => (
            <button key={option} type="button" role="tab" aria-selected={view === option} onClick={() => go(option)}
              className={`min-h-10 rounded-full px-6 text-sm font-semibold transition ${view === option ? "bg-purple-600 text-white" : "text-gray-300 hover:text-white"}`}>
              {option === "home" ? t.home : t.pick3}
            </button>
          ))}
        </div>
      </div>
      {/* Both stay mounted so picks survive switching views. */}
      <div hidden={view !== "home"}>
        <LocalHome lang={lang} onPick={() => go("pick")} />
        <div className="sticky bottom-0 z-50 -mx-5 px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:hidden">{tabBar}</div>
      </div>
      <div hidden={view !== "pick"}>
        <LocalPicker lang={lang} country={country} details={details} footer={tabBar} />
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import type { ReactNode } from "react";

export type AppTab = "home" | "pick" | "search" | "saved" | "premium";

const icons: Record<AppTab, ReactNode> = {
  home: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />,
  pick: <path d="M6 8h12l-1.5 12.5a1 1 0 0 1-1 .9h-7a1 1 0 0 1-1-.9zM7 8a3 3 0 0 1 2.4-4.6A3 3 0 0 1 14.6 3 3 3 0 0 1 17 8" />,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></>,
  saved: <path d="M12 20.5s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.9c0 5.4-7.5 10-7.5 10z" />,
  premium: <path d="m12 3 2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6-4.5-4.2 6.1-.7z" />,
};

/** The app's bottom tab bar, for the website on phones: Home, Pick, Search, Saved, Premium. */
export default function AppTabBar({ active, onHome, onPick, savedCount = 0, isPremium = false, labels = {}, hrefs = {} }: {
  active: AppTab;
  /** Translated tab names (Persian, Spanish and French pages). */
  labels?: Partial<Record<AppTab | "plan", string>>;
  /** Where Search, Saved and Premium go, when not the English pages. */
  hrefs?: Partial<Record<AppTab, string>>;
  onHome?: () => void;
  onPick?: () => void;
  savedCount?: number;
  isPremium?: boolean;
}) {
  const item = (tab: AppTab, label: string, action: { onClick?: () => void; href?: string }) => {
    const selected = active === tab;
    const body = (
      <>
        <span className="relative">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill={selected ? "currentColor" : "none"}
            stroke="currentColor" strokeWidth={selected ? 1.2 : 1.8} strokeLinecap="round" strokeLinejoin="round">
            {icons[tab]}
          </svg>
          {tab === "saved" && savedCount > 0 && (
            <span className="absolute -right-2 -top-1 min-w-4 rounded-full bg-pink-500 px-1 text-center text-[10px] font-bold leading-4 text-white">
              {savedCount > 99 ? "99+" : savedCount}
            </span>
          )}
        </span>
        <span className="text-[11px] font-medium">{label}</span>
      </>
    );
    const className = `flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-full transition ${
      selected ? "bg-white/10 text-purple-300" : "text-gray-200 hover:text-white"}`;
    if (!action.href) {
      return <button key={tab} type="button" onClick={action.onClick} className={className} aria-current={selected ? "page" : undefined}>{body}</button>;
    }
    // Language pages reload the document so the page's language and text direction reset.
    if (Object.keys(labels).length > 0) {
      return <a key={tab} href={action.href} className={className} aria-current={selected ? "page" : undefined}>{body}</a>;
    }
    return <Link key={tab} href={action.href} className={className} aria-current={selected ? "page" : undefined}>{body}</Link>;
  };
  return (
    <nav aria-label="Main" className="mx-auto flex w-full max-w-md items-center gap-1 rounded-full border border-white/10 bg-gray-900/85 p-1 shadow-lg shadow-black/40 backdrop-blur-md">
      {item("home", labels.home ?? "Home", onHome ? { onClick: onHome } : { href: hrefs.home ?? "/" })}
      {item("pick", labels.pick ?? "Pick", onPick ? { onClick: onPick } : { href: hrefs.pick ?? "/?view=pick" })}
      {item("search", labels.search ?? "Search", { href: hrefs.search ?? "/watch" })}
      {item("saved", labels.saved ?? "Saved", { href: hrefs.saved ?? "/saved-picks" })}
      {item("premium", isPremium ? (labels.plan ?? "Plan") : (labels.premium ?? "Premium"), { href: hrefs.premium ?? "/premium" })}
    </nav>
  );
}

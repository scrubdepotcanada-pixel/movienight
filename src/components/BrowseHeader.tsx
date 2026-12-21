"use client";

import Link from "next/link";
import CountrySwitch from "./CountrySwitch";
import { useSession } from "next-auth/react";
import { useEffect, useState } from "react";

export default function BrowseHeader({ pickerHref = "/" }: { pickerHref?: string }) {
  const { data: session, status } = useSession();
  const memberId = session?.user?.id;
  const [premiumAccount, setPremiumAccount] = useState<string | null>(null);

  useEffect(() => {
    if (!memberId) return;
    const controller = new AbortController();
    fetch("/api/premium", { cache: "no-store", signal: controller.signal })
      .then(async (response) => response.ok ? response.json() : null)
      .then((billing) => {
        if (!controller.signal.aborted) setPremiumAccount(billing?.isPremium ? memberId : null);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [memberId]);

  return (
    <header className="sticky top-0 z-50 border-b border-gray-800/50 bg-gray-950/90 backdrop-blur-lg">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-4">
        <Link href="/" className="text-lg font-bold text-purple-200 sm:text-xl">Next Movie</Link>
        <div className="flex flex-wrap items-center justify-end gap-3 text-sm">
          <Link href="/watch" className="text-gray-300 hover:text-white">🔍 Where to watch</Link>
          <CountrySwitch isPremium={Boolean(memberId && premiumAccount === memberId)} />
          {status === "authenticated" && (
            <Link href="/premium" className="text-gray-300 hover:text-white">
              {memberId && premiumAccount === memberId ? "Premium active" : "Signed in"}
            </Link>
          )}
          {status !== "loading" && (
            <Link href={pickerHref === "/" && status !== "authenticated" ? "/?fresh=1" : pickerHref} className="rounded-xl bg-purple-700 px-4 py-2 font-semibold text-white hover:bg-purple-600">
              {status === "authenticated" || pickerHref !== "/" ? "Open picker" : "Try It Free"}
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

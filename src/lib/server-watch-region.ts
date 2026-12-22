import { cache } from "react";
import { cookies, headers } from "next/headers";
import type { NextRequest } from "next/server";
import { auth } from "@/auth";
import db from "./db";
import { getFamilyPremiumStatus } from "./premium";
import { canSelectWatchRegion, parseWatchRegion, watchRegion, WATCH_REGION_COOKIE } from "./watch-region";

export async function resolveWatchRegion(requestHeaders: Headers, preference?: string) {
  const localCountry = watchRegion(requestHeaders.get("x-vercel-ip-country"));
  const selected = parseWatchRegion(preference);
  if (!selected || canSelectWatchRegion(selected, localCountry, false)) {
    return { country: selected || localCountry, localCountry };
  }
  const identity = (await auth())?.user?.id;
  if (!identity) return { country: localCountry, localCountry };
  const family = await db.execute({ sql: "SELECT id FROM families WHERE google_id = ?", args: [identity] });
  const id = family.rows[0]?.id;
  const isPremium = typeof id === "string" && (await getFamilyPremiumStatus(id)).isPremium;
  return { country: isPremium ? selected : localCountry, localCountry };
}

export async function getRequestWatchRegion(req: NextRequest) {
  return (await resolveWatchRegion(req.headers, req.cookies.get(WATCH_REGION_COOKIE)?.value)).country;
}

// React shares this lookup only within one server render.
export const getWatchSettings = cache(async () => {
  const [requestHeaders, jar] = await Promise.all([headers(), cookies()]);
  return resolveWatchRegion(requestHeaders, jar.get(WATCH_REGION_COOKIE)?.value);
});

export async function getWatchRegion() {
  return (await getWatchSettings()).country;
}

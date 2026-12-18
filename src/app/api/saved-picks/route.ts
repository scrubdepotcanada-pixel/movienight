import { NextResponse } from "next/server";
import { auth } from "@/auth";
import db, { initDB } from "@/lib/db";
import { getOrCreateFamily } from "@/lib/session";
import { getFamilyPremiumStatus } from "@/lib/premium";
import { getProviderBySlug, US_PROVIDERS } from "@/lib/providers";
import { getFamilyServiceIds, onServices, parseProviders } from "@/lib/streaming-alerts";
import { WATCH_REGIONS } from "@/lib/watch-region";

const SERVICE_NAMES = new Map<number, string>(
  [...US_PROVIDERS, getProviderBySlug("crave")!].map((p) => [p.id, p.name]),
);

export async function GET() {
  const identity = (await auth())?.user?.id;
  if (!identity) return NextResponse.json({ error: "Sign in to view saved picks." }, { status: 401 });
  const family = await getOrCreateFamily();
  const [saved, premium, settings, serviceIds] = await Promise.all([
    db.execute({
      sql: `SELECT p.media_id AS id, p.title, p.kind, a.region AS seen_region, a.providers
            FROM saved_picks p
            LEFT JOIN saved_pick_availability a
              ON a.account_id = p.account_id AND a.kind = p.kind AND a.media_id = p.media_id
            WHERE p.account_id = ? ORDER BY p.saved_at DESC`,
      args: [identity],
    }),
    family ? getFamilyPremiumStatus(family) : null,
    db.execute({ sql: "SELECT enabled, region FROM streaming_alert_settings WHERE account_id = ?", args: [identity] }),
    family ? getFamilyServiceIds(family) : Promise.resolve([]),
  ]);

  const alertRow = settings.rows[0];
  const region = alertRow ? String(alertRow.region) : null;
  const picks = saved.rows.map((row) => ({
    id: Number(row.id),
    title: String(row.title),
    kind: row.kind === "show" ? "show" : "movie",
    // Only shown when the last check was for the alert country, so it can't be stale across a country change.
    streamingOn: region && row.seen_region === region
      ? onServices(parseProviders(row.providers), serviceIds).map((p) => p.name)
      : [],
  }));

  return NextResponse.json({
    picks,
    isPremium: Boolean(premium?.isPremium),
    alerts: {
      enabled: Boolean(alertRow?.enabled),
      region,
      regionName: region ? WATCH_REGIONS[region] ?? region : null,
      services: serviceIds.map((id) => SERVICE_NAMES.get(id)).filter((name): name is string => Boolean(name)),
    },
  });
}

export async function POST(req: Request) {
  const identity = (await auth())?.user?.id;
  if (!identity) return NextResponse.json({ error: "Sign in to save this pick." }, { status: 401 });
  const data = await req.json().catch(() => null);
  const title = typeof data?.title === "string" ? data.title.trim() : "";
  if (!Number.isSafeInteger(data?.id) || data.id < 1 || !title || title.length > 250 ||
    (data.kind !== "movie" && data.kind !== "show")) {
    return NextResponse.json({ error: "Invalid pick." }, { status: 400 });
  }
  await initDB();
  await db.execute({
    sql: "INSERT INTO saved_picks (account_id, media_id, kind, title) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING",
    args: [identity, data.id, data.kind, title],
  });
  return NextResponse.json({ saved: true });
}

export async function DELETE(req: Request) {
  const identity = (await auth())?.user?.id;
  if (!identity) return NextResponse.json({error:"Sign in first."}, {status:401});
  const data = await req.json().catch(() => null);
  if (!Number.isSafeInteger(data?.id) || data.id < 1 || !["movie","show"].includes(data.kind))
    return NextResponse.json({error:"Invalid pick."}, {status:400});
  await db.batch(["saved_pick_availability","saved_picks"].map(table => ({
    sql: "DELETE FROM " + table + " WHERE account_id = ? AND kind = ? AND media_id = ?",
    args: [identity, data.kind, data.id],
  })), "write");
  return NextResponse.json({removed:true});
}

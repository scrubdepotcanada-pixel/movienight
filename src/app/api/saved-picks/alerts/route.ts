import { NextResponse } from "next/server";
import { auth } from "@/auth";
import db, { initDB } from "@/lib/db";
import { getOrCreateFamily } from "@/lib/session";
import { getFamilyPremiumStatus } from "@/lib/premium";
import { getWatchRegion } from "@/lib/server-watch-region";

// Turn streaming alerts on or off. Turning them on also (re)sets the alert
// country to the one the user is currently browsing in.
export async function PUT(req: Request) {
  const identity = (await auth())?.user?.id;
  if (!identity) return NextResponse.json({ error: "Sign in to manage alerts." }, { status: 401 });
  const data = await req.json().catch(() => null);
  if (typeof data?.enabled !== "boolean") {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  await initDB();

  if (!data.enabled) {
    await db.execute({
      sql: "UPDATE streaming_alert_settings SET enabled = 0, updated_at = datetime('now') WHERE account_id = ?",
      args: [identity],
    });
    return NextResponse.json({ enabled: false });
  }

  const family = await getOrCreateFamily();
  if (!family || !(await getFamilyPremiumStatus(family)).isPremium) {
    return NextResponse.json({ error: "Streaming alerts are a Premium feature.", premiumRequired: true }, { status: 403 });
  }

  const region = await getWatchRegion();
  await db.execute({
    sql: `INSERT INTO streaming_alert_settings (account_id, enabled, region, updated_at)
          VALUES (?, 1, ?, datetime('now'))
          ON CONFLICT (account_id) DO UPDATE SET enabled = 1, region = excluded.region, updated_at = excluded.updated_at`,
    args: [identity, region],
  });
  return NextResponse.json({ enabled: true, region });
}

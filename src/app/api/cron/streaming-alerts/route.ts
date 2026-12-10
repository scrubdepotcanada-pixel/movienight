import { NextRequest, NextResponse } from "next/server";
import db, { initDB } from "@/lib/db";
import { getFamilyPremiumStatus } from "@/lib/premium";
import { sendStreamingAlertEmail } from "@/lib/email";
import {
  getFamilyServiceIds,
  getSubscriptionProviders,
  newlyAvailable,
  parseProviders,
  type Provider,
} from "@/lib/streaming-alerts";

export const maxDuration = 60;
const TIME_BUDGET_MS = 45_000;
const CONCURRENCY = 6;

// Runs daily via vercel.json. Accounts checked least recently go first, so
// if the time budget runs out the rest are picked up on the next run.
export async function GET(req: NextRequest) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const started = Date.now();
  await initDB();

  const accounts = await db.execute(`
    SELECT s.account_id, s.region, f.id AS family_id, f.email, f.name
    FROM streaming_alert_settings s
    JOIN families f ON f.google_id = s.account_id
    WHERE s.enabled = 1 AND f.email IS NOT NULL
    ORDER BY (SELECT MIN(a.checked_at) FROM saved_pick_availability a WHERE a.account_id = s.account_id) ASC NULLS FIRST
  `);

  const lookups = new Map<string, Promise<Provider[]>>();
  const providersFor = (kind: "movie" | "show", id: number, region: string) => {
    const key = `${kind}:${id}:${region}`;
    if (!lookups.has(key)) lookups.set(key, getSubscriptionProviders(kind, id, region));
    return lookups.get(key)!;
  };

  const summary = { accounts: 0, picksChecked: 0, emailsSent: 0, emailsFailed: 0, skippedNotPremium: 0, stoppedEarly: false };

  for (const account of accounts.rows) {
    if (Date.now() - started > TIME_BUDGET_MS) {
      summary.stoppedEarly = true;
      break;
    }

    const accountId = String(account.account_id);
    const familyId = String(account.family_id);
    const region = String(account.region);

    if (!(await getFamilyPremiumStatus(familyId)).isPremium) {
      summary.skippedNotPremium++;
      continue;
    }
    summary.accounts++;

    const serviceIds = await getFamilyServiceIds(familyId);
    const picks = await db.execute({
      sql: `SELECT p.media_id, p.kind, p.title, a.region AS seen_region, a.providers AS seen_providers
            FROM saved_picks p
            LEFT JOIN saved_pick_availability a
              ON a.account_id = p.account_id AND a.kind = p.kind AND a.media_id = p.media_id
            WHERE p.account_id = ?`,
      args: [accountId],
    });

    const alerts: { title: string; providers: string[] }[] = [];
    const updates: { kind: string; mediaId: number; providers: Provider[] }[] = [];

    const rows = picks.rows;
    for (let i = 0; i < rows.length; i += CONCURRENCY) {
      await Promise.all(rows.slice(i, i + CONCURRENCY).map(async (row) => {
        const kind = row.kind === "show" ? "show" : "movie";
        const mediaId = Number(row.media_id);
        let current: Provider[];
        try {
          current = await providersFor(kind, mediaId, region);
        } catch (err) {
          console.error("Streaming alert lookup failed", kind, mediaId, err);
          return;
        }
        summary.picksChecked++;
        updates.push({ kind, mediaId, providers: current });

        // No previous check in this country yet: record a baseline, don't alert.
        if (row.seen_providers == null || row.seen_region !== region) return;
        const fresh = newlyAvailable(parseProviders(row.seen_providers), current, serviceIds);
        if (fresh.length > 0) alerts.push({ title: String(row.title), providers: fresh.map((p) => p.name) });
      }));
    }

    if (alerts.length > 0) {
      try {
        await sendStreamingAlertEmail(String(account.email), account.name != null ? String(account.name) : null, alerts);
        summary.emailsSent++;
      } catch (err) {
        // Keep the old snapshot so tomorrow's run sees the same change and retries the email.
        console.error("Streaming alert email failed", accountId, err);
        summary.emailsFailed++;
        continue;
      }
    }

    if (updates.length > 0) {
      await db.batch(updates.map((u) => ({
        sql: `INSERT INTO saved_pick_availability (account_id, kind, media_id, region, providers, checked_at)
              VALUES (?, ?, ?, ?, ?, datetime('now'))
              ON CONFLICT (account_id, kind, media_id) DO UPDATE SET
                region = excluded.region, providers = excluded.providers, checked_at = excluded.checked_at`,
        args: [accountId, u.kind, u.mediaId, region, JSON.stringify(u.providers)],
      })), "write");
    }
  }

  return NextResponse.json({ ok: true, ...summary });
}

import db, { initDB } from "@/lib/db";
import { editions, eligibleSubscribers, recipientHash } from "@/lib/newsletter";
import { sendNewsletter } from "@/lib/email";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  // The cron repeats annually. Only run during each edition's dated delivery window.
  const now = new Date();
  const edition = editions.find((item) => item.date === now.toISOString().slice(0, 10));
  if (process.env.VERCEL_ENV !== "production" || !edition || now.getUTCHours() < 15 || now.getUTCHours() >= 21) {
    return Response.json({ skipped: true });
  }

  const deadline = Date.now() + 45000;
  await initDB();
  const accepted = await db.execute({
    sql: "SELECT recipient_hash FROM newsletter_deliveries WHERE edition = ?",
    args: [edition.date],
  });
  const sent = new Set(accepted.rows.map((row) => String(row.recipient_hash)));
  const audience = await db.execute({
    sql: `${eligibleSubscribers} AND s.subscribed_at < ? ORDER BY s.subscribed_at, s.email`,
    args: [`${edition.date} 15:00:00`],
  });
  let delivered = 0;
  let failed = 0;
  for (const row of audience.rows) {
    if (Date.now() >= deadline) break;
    const email = String(row.email);
    const hash = recipientHash(email);
    if (sent.has(hash)) continue;
    const token = String(row.token);
    const active = await db.execute({ sql: `${eligibleSubscribers} AND s.token = ?`, args: [token] });
    if (!active.rows.length) continue;
    // Resend deduplicates concurrent runs and retries after a database failure.
    const ok = await sendNewsletter(edition, email, token, hash).catch(() => false);
    if (ok) {
      await db.execute({
        sql: "INSERT OR IGNORE INTO newsletter_deliveries (edition, recipient_hash) VALUES (?, ?)",
        args: [edition.date, hash],
      });
      delivered++;
    } else {
      failed++;
    }
    await new Promise((resolve) => setTimeout(resolve, 550));
  }
  if (failed) console.error("Newsletter delivery failures", edition.date, failed);
  return Response.json({ accepted: delivered, failed });
}

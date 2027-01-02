import db, { initDB } from "@/lib/db";
import { eligibleSubscribers, recipientHash } from "@/lib/newsletter";
import { buildWeekly, DEFAULT_SERVICES, editionDate, familyCap, personalPick, serviceNames, type WeeklyContent } from "@/lib/weekly-newsletter";
import { sendWeekly, weeklyContent } from "@/lib/weekly-email";
import { watchRegion } from "@/lib/watch-region";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

/**
 * Weekly email, Fridays 14:00–18:00 UTC (10 a.m.–2 p.m. Eastern), every 10 minutes until everyone
 * has it. Opt-in subscribers only; each delivery is recorded so nobody gets it twice.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Unauthorized", { status: 401 });
  const now = new Date();
  if (process.env.VERCEL_ENV !== "production" || now.getUTCDay() !== 5 || now.getUTCHours() < 14 || now.getUTCHours() >= 18) {
    return Response.json({ skipped: true });
  }
  const edition = editionDate(now);
  const key = `weekly-${edition}`;
  const deadline = Date.now() + 45_000;
  await initDB();
  const sent = new Set((await db.execute({ sql: "SELECT recipient_hash FROM newsletter_deliveries WHERE edition = ?", args: [key] }))
    .rows.map((r) => String(r.recipient_hash)));
  const audience = await db.execute(`
    SELECT s.email, s.token, COALESCE(s.region, a.region) AS region, f.id AS family_id
    FROM (${eligibleSubscribers}) e
    JOIN newsletter_subscriptions s ON s.email = e.email
    JOIN families f ON f.google_id IS NOT NULL AND lower(trim(f.email)) = s.email
    LEFT JOIN streaming_alert_settings a ON a.account_id = f.google_id
    ORDER BY s.subscribed_at, s.email`);

  // Content is the same for everyone with the same country, rating cap and services: build it once.
  const cache = new Map<string, Promise<WeeklyContent>>();
  let delivered = 0, failed = 0, skippedEmpty = 0;
  for (const row of audience.rows) {
    if (Date.now() >= deadline) break;
    const email = String(row.email);
    const hash = recipientHash(email);
    if (sent.has(hash)) continue;
    const members = (await db.execute({ sql: "SELECT age, max_rating, preferred_providers FROM members WHERE family_id = ?", args: [String(row.family_id)] })).rows;
    const cap = familyCap(members.map((m) => ({ age: m.age == null ? null : Number(m.age), maxRating: m.max_rating == null ? null : String(m.max_rating) })));
    const chosen = [...new Set(members.flatMap((m) => { try { return JSON.parse(String(m.preferred_providers ?? "[]")) as number[]; } catch { return []; } }))];
    const region = watchRegion(row.region == null ? "US" : String(row.region));
    const ids = (chosen.length ? chosen : DEFAULT_SERVICES).slice(0, 8).sort((a, b) => a - b);
    const cacheKey = `${region}|${cap}|${ids.join(",")}`;
    if (!cache.has(cacheKey)) cache.set(cacheKey, serviceNames(region, ids).then((services) => buildWeekly(region, cap, services, edition)));
    const content = await cache.get(cacheKey)!.catch(() => null);
    const pick = await pickFor(String(row.family_id), hash, region, content?.cap ?? cap, ids).catch(() => null);
    if (!content || weeklyContent(content, "", pick).empty) { skippedEmpty++; continue; }
    const ok = await sendWeekly(content, email, String(row.token), hash, pick).catch(() => false);
    if (ok) {
      await db.execute({ sql: "INSERT OR IGNORE INTO newsletter_deliveries (edition, recipient_hash) VALUES (?, ?)", args: [key, hash] });
      if (pick) await db.execute({ sql: "INSERT OR IGNORE INTO newsletter_picks (recipient_hash, tmdb_id, edition) VALUES (?, ?, ?)", args: [hash, pick.id, key] });
      delivered++;
    } else failed++;
    await new Promise((r) => setTimeout(r, 550)); // Resend's default rate limit
  }
  if (failed) console.error("Weekly newsletter failures", key, failed);
  return Response.json({ edition: key, accepted: delivered, failed, skippedEmpty });
}

/** The family's taste (recent saves and likes) and everything they've already seen, rated or been sent. */
async function pickFor(familyId: string, hash: string, region: string, cap: Parameters<typeof personalPick>[1], services: number[]) {
  const [saved, liked, seen] = await Promise.all([
    db.execute({ sql: `SELECT p.media_id AS id, p.title FROM saved_picks p JOIN families f ON f.google_id = p.account_id
                       WHERE f.id = ? AND p.kind = 'movie' ORDER BY p.saved_at DESC LIMIT 3`, args: [familyId] }),
    db.execute({ sql: `SELECT l.title FROM liked_movies l JOIN members m ON m.id = l.member_id
                       WHERE m.family_id = ? AND COALESCE(l.content_type, 'movie') = 'movie' ORDER BY l.created_at DESC LIMIT 5`, args: [familyId] }),
    db.execute({ sql: `SELECT w.tmdb_id AS id FROM watched_movies w JOIN members m ON m.id = w.member_id WHERE m.family_id = ?
                       UNION SELECT d.tmdb_id FROM disliked_movies d JOIN members m ON m.id = d.member_id WHERE m.family_id = ?
                       UNION SELECT p.media_id FROM saved_picks p JOIN families f ON f.google_id = p.account_id WHERE f.id = ?
                       UNION SELECT tmdb_id FROM newsletter_picks WHERE recipient_hash = ?`, args: [familyId, familyId, familyId, hash] }),
  ]);
  const seeds = [...saved.rows.map((r) => ({ id: Number(r.id), title: String(r.title) })), ...liked.rows.map((r) => ({ title: String(r.title) }))];
  if (!seeds.length) return null;
  return personalPick(region, cap, services, seeds, new Set(seen.rows.map((r) => Number(r.id))));
}

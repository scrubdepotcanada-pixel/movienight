import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import db from "./db";
import { checkReviewerCode, isReviewerEmail } from "./reviewer-account";

/** Email sign-in for the apps: a 6-digit code, valid 10 minutes, 5 tries, at most 5 codes per hour per address. */
const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const MAX_CODES_PER_HOUR = 5;

let ready: Promise<unknown> | null = null;
function ensureTable() {
  ready ??= db.execute(`CREATE TABLE IF NOT EXISTS email_codes (
    email TEXT NOT NULL, code_hash TEXT NOT NULL, expires INTEGER NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL)`);
  return ready;
}

const hash = (email: string, code: string) =>
  createHash("sha256").update(`${process.env.AUTH_SECRET ?? ""}:${email}:${code}`).digest("hex");

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? email : null;
}

export type SendResult = "sent" | "rate_limited" | "not_configured" | "failed";

export async function sendSignInCode(email: string): Promise<SendResult> {
  // Store reviewers already have their code (Play Console sign-in details); nothing is sent.
  if (isReviewerEmail(email)) return "sent";
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) return "not_configured";
  await ensureTable();
  const now = Date.now();
  const recent = await db.execute({ sql: "SELECT COUNT(*) AS n FROM email_codes WHERE email = ? AND created > ?", args: [email, now - 3600_000] });
  if (Number(recent.rows[0]?.n ?? 0) >= MAX_CODES_PER_HOUR) return "rate_limited";
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.batch([
    { sql: "DELETE FROM email_codes WHERE expires < ?", args: [now - 3600_000] },
    { sql: "INSERT INTO email_codes (email, code_hash, expires, attempts, created) VALUES (?, ?, ?, 0, ?)", args: [email, hash(email, code), now + CODE_TTL_MS, now] },
  ], "write");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from, to: [email], subject: `${code} is your Next Movie sign-in code`,
      text: `Your Next Movie sign-in code is ${code}.\n\nIt expires in 10 minutes. If you didn't ask for it, you can ignore this email.`,
    }),
    signal: AbortSignal.timeout(15000),
  }).catch(() => null);
  return response?.ok ? "sent" : "failed";
}

/** True once for a correct, unexpired code; the code is then used up. */
export async function checkSignInCode(email: string, code: string): Promise<boolean> {
  if (!/^\d{6}$/.test(code)) return false;
  await ensureTable();
  const now = Date.now();
  if (isReviewerEmail(email)) {
    // At most 10 wrong tries an hour for the reviewer address.
    const fails = await db.execute({ sql: "SELECT COUNT(*) AS n FROM email_codes WHERE email = ? AND code_hash = 'reviewer-fail' AND created > ?", args: [email, now - 3600_000] });
    if (Number(fails.rows[0]?.n ?? 0) >= 10) return false;
    if (await checkReviewerCode(code)) return true;
    await db.execute({ sql: "INSERT INTO email_codes (email, code_hash, expires, attempts, created) VALUES (?, 'reviewer-fail', ?, 0, ?)", args: [email, now + 3600_000, now] });
    return false;
  }
  const row = (await db.execute({
    sql: "SELECT rowid, code_hash, attempts FROM email_codes WHERE email = ? AND expires > ? ORDER BY created DESC LIMIT 1", args: [email, now],
  })).rows[0];
  if (!row || Number(row.attempts) >= MAX_ATTEMPTS) return false;
  const expected = Buffer.from(String(row.code_hash), "hex");
  const given = Buffer.from(hash(email, code), "hex");
  const ok = expected.length === given.length && timingSafeEqual(expected, given);
  await db.execute(ok
    ? { sql: "DELETE FROM email_codes WHERE email = ?", args: [email] }
    : { sql: "UPDATE email_codes SET attempts = attempts + 1 WHERE rowid = ?", args: [row.rowid] });
  return ok;
}

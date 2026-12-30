import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { isAdminEmail } from "@/lib/session";
import db, { initDB } from "@/lib/db";
import { sendGeneralFeedbackRequestEmail } from "@/lib/email";

// Registered (not guest) families, with an email on file, who haven't
// already received this broadcast, and aren't mid-way through the
// separate gifted-premium day-7/day-30 feedback drip (avoid double-asking).
const ELIGIBLE_RECIPIENTS_SQL = `
  SELECT email, name
  FROM families
  WHERE google_id IS NOT NULL AND COALESCE(suspected_bot, 0) = 0
    AND email IS NOT NULL
    AND general_feedback_email_sent_at IS NULL
    AND NOT (subscription_plan = 'gifted' AND gifted_at IS NOT NULL AND expiry_email_sent_at IS NULL)
`;

const MAX_PER_REQUEST = 200; // safety cap per invocation; re-run to continue

// GET: preview how many registered users would receive this broadcast,
// without sending anything.
export async function GET() {
  const session = await auth();
  if (!isAdminEmail(session?.user?.email)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await initDB();
  const result = await db.execute(ELIGIBLE_RECIPIENTS_SQL);
  return NextResponse.json({ eligibleCount: result.rows.length });
}

// POST: actually send. Marks each family as sent immediately after a
// successful send, so re-running after a partial failure or hitting the
// per-request cap is safe and won't double-send.
export async function POST() {
  const session = await auth();
  if (!isAdminEmail(session?.user?.email)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!process.env.RESEND_API_KEY) {
    return NextResponse.json({ error: "RESEND_API_KEY not set" }, { status: 400 });
  }

  await initDB();

  const result = await db.execute(ELIGIBLE_RECIPIENTS_SQL);
  const rows = result.rows.slice(0, MAX_PER_REQUEST);

  const sent: string[] = [];
  const failed: { email: string; error: string }[] = [];

  for (const r of rows) {
    const email = String(r.email);
    const name = r.name != null ? String(r.name) : null;
    try {
      await sendGeneralFeedbackRequestEmail(email, name);
      await db.execute({
        sql: "UPDATE families SET general_feedback_email_sent_at = datetime('now') WHERE email = ?",
        args: [email],
      });
      sent.push(email);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`Feedback broadcast failed for ${email}:`, msg);
      failed.push({ email, error: msg });
    }
  }

  return NextResponse.json({
    sent,
    failed,
    remaining: Math.max(0, result.rows.length - rows.length),
  });
}

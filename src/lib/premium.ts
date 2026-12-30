import db, { ensureAppleSchema } from "./db";
import { isAdminEmail } from "./session";
import { isReviewerAccount } from "./reviewer-account";

export interface PremiumStatus {
  isPremium: boolean;
  plan: "monthly" | "yearly" | "lifetime" | "gifted" | "trial" | null;
  expiresAt: string | null;
}

export const PLANS = {
  monthly: { price: 4.99, label: "$4.99/month" },
  yearly: { price: 49.99, label: "$49.99/year", savings: "Save 17%" },
  lifetime: { price: 99.99, label: "$99.99 one-time" },
} as const;

export const FREE_MEMBER_LIMIT = 2;

// TestFlight uses Sandbox. Only explicitly designated QA account IDs may use
// those receipts. Keep this unset for normal production subscribers.
export function allowSandbox(id: string) {
  return !!id && (process.env.APPLE_SANDBOX_TESTER_IDS ?? "").split(",").map(v => v.trim()).includes(id);
}

export async function getFamilyPremiumStatus(familyId: string): Promise<PremiumStatus> {
  const row = await db.execute({
    sql: "SELECT premium_until, subscription_plan, email, google_id FROM families WHERE id = ?",
    args: [familyId],
  });

  if (row.rows.length === 0) {
    return { isPremium: false, plan: null, expiresAt: null };
  }

  const premiumUntil = row.rows[0].premium_until as string | null;
  const plan = row.rows[0].subscription_plan as string | null;

  const isAdmin = Boolean(row.rows[0].google_id) && isAdminEmail(row.rows[0].email as string | null);
  // The store reviewer account always has Premium (lifetime, no expiry).
  if (isReviewerAccount(row.rows[0].google_id, row.rows[0].email)) return { isPremium: true, plan: "lifetime", expiresAt: null };
  const planExpiresAt = plan === "admin" ? null : premiumUntil;
  const hasPaidAccess = Boolean(planExpiresAt && new Date(planExpiresAt) > new Date());
  await ensureAppleSchema();
  const apple = (await db.execute({
    sql: `SELECT p.plan, p.expires FROM apple_purchases p JOIN apple_accounts a ON a.token=p.token
          WHERE a.family_id=? AND p.revoked=0
          AND (p.environment='Production' OR (p.environment='Sandbox' AND (p.plan<>'lifetime' OR ?=1 OR p.signed_at>?)))
          AND (p.plan='lifetime' OR p.expires>?) ORDER BY (p.plan='lifetime') DESC, p.expires DESC LIMIT 1`,
    // Sandbox (TestFlight / App Review) purchases count for anyone. Sandbox subscriptions renew every few
    // minutes and stop on their own; a sandbox lifetime purchase lasts 7 days unless the account is a listed tester.
    args: [familyId, Number(allowSandbox(String(row.rows[0].google_id ?? ""))), Date.now() - 7 * 86_400_000, Date.now()],
  })).rows[0];
  if (apple && (!hasPaidAccess || plan === "trial" || plan === "gifted" || apple.plan === "lifetime")) {
    return { isPremium: true, plan: apple.plan as PremiumStatus["plan"],
      expiresAt: apple.expires ? new Date(Number(apple.expires)).toISOString() : null };
  }
  return {
    isPremium: isAdmin || hasPaidAccess,
    plan: planExpiresAt && (plan === "monthly" || plan === "yearly" || plan === "lifetime" || plan === "gifted" || plan === "trial") ? plan : null,
    expiresAt: planExpiresAt,
  };
}

export async function getMemberCount(familyId: string): Promise<number> {
  const result = await db.execute({
    sql: "SELECT COUNT(*) as count FROM members WHERE family_id = ?",
    args: [familyId],
  });
  return Number(result.rows[0].count);
}

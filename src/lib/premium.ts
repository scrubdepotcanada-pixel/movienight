import db from "./db";
import { isAdminEmail } from "./session";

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
  const planExpiresAt = plan === "admin" ? null : premiumUntil;
  const hasPaidAccess = Boolean(planExpiresAt && new Date(planExpiresAt) > new Date());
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

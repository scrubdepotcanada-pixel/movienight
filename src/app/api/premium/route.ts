import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { getOrCreateFamily, isAdminEmail } from "@/lib/session";
import { getFamilyPremiumStatus, getMemberCount, FREE_MEMBER_LIMIT, PLANS } from "@/lib/premium";

import db from "@/lib/db";
import { getStripe } from "@/lib/stripe";

async function getRenewalDate(familyId: string, plan: "monthly" | "yearly") {
  try {
    const family = await db.execute({
      sql: "SELECT stripe_subscription_id, stripe_customer_id FROM families WHERE id = ?",
      args: [familyId],
    });
    const row = family.rows[0];
    if (typeof row?.stripe_subscription_id !== "string" || typeof row.stripe_customer_id !== "string") return null;

    const subscription = await getStripe().subscriptions.retrieve(row.stripe_subscription_id);
    const customerId = typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id;
    if (customerId !== row.stripe_customer_id || subscription.status !== "active" ||
        subscription.cancel_at_period_end || subscription.cancel_at || subscription.pause_collection) return null;

    const interval = plan === "monthly" ? "month" : "year";
    const item = subscription.items.data.find(({ price }) => price.recurring?.interval === interval);
    const end = item?.current_period_end;
    return end && end * 1000 > Date.now() ? new Date(end * 1000).toISOString() : null;
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const familyId = await getOrCreateFamily();
  if (!familyId) {
    return NextResponse.json({ isPremium: false, plan: null, expiresAt: null, memberCount: 0, memberLimit: FREE_MEMBER_LIMIT, plans: PLANS, isAdmin: false });
  }

  const session = await auth();
  const isAdmin = isAdminEmail(session?.user?.email);

  const status = await getFamilyPremiumStatus(familyId);
  const memberCount = await getMemberCount(familyId);
  const renewalAt = session?.user?.id && req.nextUrl.searchParams.get("billing") === "1" &&
    status.isPremium && (status.plan === "monthly" || status.plan === "yearly")
    ? await getRenewalDate(familyId, status.plan)
    : null;

  return NextResponse.json({
    ...status,
    renewalAt,
    memberCount,
    memberLimit: status.isPremium ? null : FREE_MEMBER_LIMIT,
    plans: PLANS,
    isAdmin,
  });
}

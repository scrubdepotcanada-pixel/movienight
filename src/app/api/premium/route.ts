import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { getOrCreateFamily, isAdminEmail } from "@/lib/session";
import { getFamilyPremiumStatus, getMemberCount, FREE_MEMBER_LIMIT, PLANS } from "@/lib/premium";
import db from "@/lib/db";
import { getStripe } from "@/lib/stripe";

async function getSubscriptionDetails(familyId: string) {
  try {
    const family = await db.execute({
      sql: "SELECT stripe_subscription_id, stripe_customer_id FROM families WHERE id = ?",
      args: [familyId],
    });
    const customerId = family.rows[0]?.stripe_customer_id;
    const subscriptionId = family.rows[0]?.stripe_subscription_id;
    if (typeof customerId !== "string") return null;

    const stripe = getStripe();
    // Older admin grants overwrote the plan without saving the Stripe subscription ID.
    const subscriptions = typeof subscriptionId === "string"
      ? [await stripe.subscriptions.retrieve(subscriptionId)]
      : stripe.subscriptions.list({ customer: customerId, status: "active", limit: 20 });

    let latest: { plan: "monthly" | "yearly"; expiresAt: string; renewalAt: string | null } | null = null;
    for await (const subscription of subscriptions) {
      const subscriptionCustomer = typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id;
      if (subscriptionCustomer !== customerId || subscription.status !== "active") continue;

      for (const item of subscription.items.data) {
        const priceId = item.price.id;
        const plan = priceId === process.env.STRIPE_MONTHLY_PRICE_ID?.trim() ? "monthly"
          : priceId === process.env.STRIPE_YEARLY_PRICE_ID?.trim() ? "yearly" : null;
        const end = item.current_period_end * 1000;
        if (!plan || !Number.isFinite(end) || end <= Date.now()) continue;

        const accessEnd = subscription.cancel_at ? Math.min(end, subscription.cancel_at * 1000) : end;
        if (accessEnd <= Date.now()) continue;
        const expiresAt = new Date(accessEnd).toISOString();
        const renews = subscription.collection_method === "charge_automatically" &&
          !subscription.cancel_at && !subscription.cancel_at_period_end && !subscription.pause_collection;
        if (!latest || latest.expiresAt < expiresAt) {
          latest = { plan, expiresAt, renewalAt: renews ? expiresAt : null };
        }
      }
    }
    return latest;
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const familyId = await getOrCreateFamily();
  if (!familyId) {
    return NextResponse.json({ isPremium: false, plan: null, expiresAt: null, renewalAt: null, memberCount: 0, memberLimit: FREE_MEMBER_LIMIT, plans: PLANS, isAdmin: false });
  }

  const session = await auth();
  const isAdmin = isAdminEmail(session?.user?.email);
  const [status, memberCount] = await Promise.all([getFamilyPremiumStatus(familyId), getMemberCount(familyId)]);
  const isPremium = status.isPremium || isAdmin;
  const recurring = status.plan === "monthly" || status.plan === "yearly";
  const subscription = session?.user?.id && req.nextUrl.searchParams.get("billing") === "1" &&
    (isAdmin || (status.isPremium && recurring))
    ? await getSubscriptionDetails(familyId)
    : null;

  return NextResponse.json({
    ...status,
    ...subscription,
    isPremium,
    renewalAt: subscription?.renewalAt ?? null,
    memberCount,
    memberLimit: isPremium ? null : FREE_MEMBER_LIMIT,
    plans: PLANS,
    isAdmin,
  });
}

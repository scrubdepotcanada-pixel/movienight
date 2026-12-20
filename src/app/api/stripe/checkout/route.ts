import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { auth } from "@/auth";
import { getStripe } from "@/lib/stripe";
import db from "@/lib/db";
import { getFamilyPremiumStatus } from "@/lib/premium";
import { getOrCreateFamily } from "@/lib/session";

const plans = {
  monthly: ["STRIPE_MONTHLY_PRICE_ID", "price_1UkWSd4pKHvIwPUbL4KDBoGP"],
  yearly: ["STRIPE_YEARLY_PRICE_ID", "price_1UkWSg4pKHvIwPUbS9q5j5jq"],
  lifetime: ["STRIPE_LIFETIME_PRICE_ID", "price_1UkWSi4pKHvIwPUbIVqGe0yA"],
} as const;

export async function POST(req: NextRequest) {
  const reference = crypto.randomUUID();
  let step = "authenticate";

  try {
    const session = await auth();
    if (!session?.user?.id || !session.user.email) {
      return NextResponse.json({ error: "Sign in again to start checkout." }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    if (body?.email !== session.user.email) {
      return NextResponse.json({error:"Your account changed. Reload to review the plan again."},{status:409});
    }
    const plan: unknown = body?.plan;
    if (plan !== "monthly" && plan !== "yearly" && plan !== "lifetime") {
      return NextResponse.json({ error: "Choose a valid Premium plan." }, { status: 400 });
    }

    const production = process.env.VERCEL_ENV === "production";
    const [priceVariable, livePrice] = plans[plan];
    const priceId = process.env[priceVariable]?.trim();
    step = priceVariable;
    if (!priceId || (production && priceId !== livePrice)) {
      throw new Error("Missing or mismatched Stripe price");
    }
    step = "STRIPE_WEBHOOK_SECRET";
    if (!process.env.STRIPE_WEBHOOK_SECRET?.trim().startsWith("whsec_")) {
      throw new Error("Missing or invalid webhook secret");
    }

    step = "STRIPE_SECRET_KEY";
    if (production && !/^[sr]k_live_/.test(process.env.STRIPE_SECRET_KEY?.trim() ?? "")) {
      throw new Error("Production requires a live Stripe key");
    }
    const stripe = getStripe();
    step = "load_price";
    const price = await stripe.prices.retrieve(priceId);
    const interval = price.recurring?.interval;
    if (!price.active || (production && !price.livemode) ||
      (plan === "lifetime" ? price.type !== "one_time" : interval !== (plan === "yearly" ? "year" : "month"))) {
      throw new Error("Stripe price is inactive or does not match the selected plan");
    }

    step = "load_family";
    const familyId = await getOrCreateFamily();
    if (!familyId) throw new Error("No family found for signed-in account");

    const family = await db.execute({
      sql: "SELECT stripe_customer_id FROM families WHERE id = ? AND google_id = ?",
      args: [familyId, session.user.id],
    });
    if (family.rows.length === 0) throw new Error("No signed-in family record");

    const current = await getFamilyPremiumStatus(familyId);
    if (current.isPremium && current.plan !== "trial") {
      return NextResponse.json({ error: "Premium is already active on this account." }, { status: 409 });
    }
    let customerId = family.rows[0].stripe_customer_id as string | null;
    if (!customerId) {
      step = "create_customer";
      const customer = await stripe.customers.create({
        email: session.user.email,
        name: session.user.name || undefined,
        metadata: { familyId },
      }, { idempotencyKey: `nextmovie-customer-${familyId}` });

      const saved = await db.execute({
        sql: `UPDATE families SET stripe_customer_id = COALESCE(stripe_customer_id, ?)
              WHERE id = ? RETURNING stripe_customer_id`,
        args: [customer.id, familyId],
      });
      const storedCustomer = saved.rows[0]?.stripe_customer_id;
      customerId = typeof storedCustomer === "string" ? storedCustomer : null;
      if (!customerId) throw new Error("Could not save Stripe customer");
    }

    step = "create_checkout_session";
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://www.nextmovie.app";
    const checkout = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: plan === "lifetime" ? "payment" : "subscription",
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: body.source === "ios" ? `${baseUrl}/mobile/return` : `${baseUrl}/?upgraded=true`,
      cancel_url: body.source === "ios" ? `${baseUrl}/mobile/return?cancel=1` : `${baseUrl}/premium`,
      metadata: { familyId, plan },
      integration_identifier: "nextmovie_premium_mqkzbvnt",
    });

    if (!checkout.url) throw new Error("Stripe did not return a Checkout URL");
    return NextResponse.json({ url: checkout.url });
  } catch (error) {
    const stripeError = error instanceof Stripe.errors.StripeError ? error : null;
    console.error("Stripe checkout failed", {
      reference,
      step,
      type: stripeError?.type ?? (error instanceof Error ? error.name : "Unknown"),
      code: stripeError?.code,
      param: stripeError?.param,
      stripeRequestId: stripeError?.requestId,
    });

    let reason = "Checkout could not start. Please try again.";
    if (step.startsWith("STRIPE_") || stripeError?.type === "StripeAuthenticationError") {
      reason = "Checkout is unavailable because of a billing configuration error.";
    } else if (step === "load_price") {
      reason = "This Premium plan is currently unavailable.";
    } else if (step === "load_family" || stripeError?.param === "customer") {
      reason = "We couldn’t load your billing account.";
    } else if (stripeError) {
      reason = "Stripe couldn’t start checkout. Please try again.";
    }

    return NextResponse.json({ error: reason, reference }, { status: 503 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import db, { initDB } from "@/lib/db";
import { getStripe } from "@/lib/stripe";

type Invoice = Stripe.Invoice & {
  subscription?: string | Stripe.Subscription | null;
  payment_intent?: string | Stripe.PaymentIntent | null;
};

function objectId(value: string | { id: string } | null | undefined) {
  return typeof value === "string" ? value : value?.id;
}

async function recordPayment(payment: {
  objectId: string;
  customerId: string;
  familyId?: string;
  subscriptionId?: string;
  plan: "monthly" | "yearly" | "lifetime";
  expiresAt: string;
  amount: number;
  currency: string;
  paymentId?: string;
}) {
  const transaction = await db.transaction("write");
  try {
    const existing = await transaction.execute({
      sql: "SELECT object_id FROM stripe_fulfillments WHERE object_id IN (?, ?)",
      args: [payment.objectId, payment.subscriptionId ?? payment.objectId],
    });
    if (existing.rows.length) return;

    const family = await transaction.execute({
      sql: `SELECT id FROM families WHERE stripe_customer_id = ?
            AND (? IS NULL OR id = ?) LIMIT 1`,
      args: [payment.customerId, payment.familyId ?? null, payment.familyId ?? null],
    });
    const familyId = family.rows[0]?.id;
    if (typeof familyId !== "string") throw new Error("Stripe customer has no matching family");

    await transaction.execute({
      sql: `UPDATE families SET premium_until = ?, subscription_plan = ?, stripe_subscription_id = ?
            WHERE id = ? AND COALESCE(subscription_plan, '') != 'admin'
              AND (? = 'lifetime' OR (
                COALESCE(subscription_plan, '') != 'lifetime'
                AND (premium_until IS NULL OR julianday(premium_until) <= julianday(?))
              ))`,
      args: [payment.expiresAt, payment.plan, payment.subscriptionId ?? null, familyId, payment.plan, payment.expiresAt],
    });

    await transaction.execute({
      sql: `INSERT INTO payments (family_id, plan, amount, currency, status, stripe_payment_id)
            SELECT ?, ?, ?, ?, 'active', ?
            WHERE NOT EXISTS (SELECT 1 FROM payments WHERE family_id = ? AND stripe_payment_id = ?)`,
      args: [
        familyId, payment.plan, payment.amount, payment.currency, payment.paymentId ?? payment.objectId,
        familyId, payment.paymentId ?? payment.objectId,
      ],
    });
    await transaction.execute({
      sql: "INSERT INTO stripe_fulfillments (object_id) VALUES (?)",
      args: [payment.objectId],
    });
    await transaction.commit();
  } finally {
    transaction.close();
  }
}

async function revokeSubscription(subscription: Stripe.Subscription) {
  const transaction = await db.transaction("write");
  try {
    const receipt = await transaction.execute({
      sql: "INSERT INTO stripe_fulfillments (object_id) VALUES (?) ON CONFLICT DO NOTHING",
      args: [subscription.id],
    });
    if (!receipt.rowsAffected) return;

    await transaction.execute({
      sql: `UPDATE families SET premium_until = NULL, subscription_plan = NULL,
              stripe_subscription_id = NULL
            WHERE stripe_customer_id = ? AND subscription_plan IN ('monthly', 'yearly')
              AND (stripe_subscription_id = ? OR (stripe_subscription_id IS NULL AND ? = 'canceled'))`,
      args: [objectId(subscription.customer) ?? null, subscription.id, subscription.status],
    });
    await transaction.commit();
  } finally {
    transaction.close();
  }
}

export async function POST(req: NextRequest) {
  const signature = req.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Missing signature" }, { status: 400 });

  let stripe: Stripe;
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  try {
    if (!secret) throw new Error("STRIPE_WEBHOOK_SECRET is not set");
    stripe = getStripe();
  } catch (error) {
    console.error("Stripe webhook configuration error", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json({ error: "Webhook unavailable" }, { status: 503 });
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(await req.text(), signature, secret);
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }
  if (process.env.VERCEL_ENV === "production" && !event.livemode) {
    return NextResponse.json({ error: "Expected a live event" }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const session = event.data.object;
        const familyId = session.metadata?.familyId;
        const customerId = objectId(session.customer);
        if (session.mode !== "payment" || session.metadata?.plan !== "lifetime" ||
          session.payment_status !== "paid") break;
        if (!familyId || !customerId || session.amount_total == null || !session.currency) {
          throw new Error("Paid lifetime checkout is missing fulfillment details");
        }

        await initDB();
        await recordPayment({
          objectId: session.id,
          customerId,
          familyId,
          plan: "lifetime",
          expiresAt: "2099-12-31T23:59:59Z",
          amount: session.amount_total / 100,
          currency: session.currency,
          paymentId: objectId(session.payment_intent),
        });
        break;
      }
      case "invoice.paid":
      case "invoice.payment_succeeded": {
        const invoice = event.data.object as Invoice;
        const subscriptionId = objectId(invoice.parent?.subscription_details?.subscription)
          ?? objectId(invoice.subscription);
        if (!subscriptionId || invoice.status !== "paid") break;

        const subscription = await stripe.subscriptions.retrieve(subscriptionId);
        if (subscription.status === "canceled" || subscription.status === "incomplete_expired") break;
        const customerId = objectId(subscription.customer);
        const item = subscription.items.data.find(({ price }) => {
          return price.id === process.env.STRIPE_MONTHLY_PRICE_ID?.trim()
            || price.id === process.env.STRIPE_YEARLY_PRICE_ID?.trim();
        });
        if (!item) break;
        if (!customerId) throw new Error("Subscription is missing its Stripe customer");

        const lines = invoice.lines.has_more
          ? stripe.invoices.listLineItems(invoice.id, { limit: 100 })
          : invoice.lines.data;
        let periodEnd = 0;
        for await (const line of lines) {
          const details = line.parent?.subscription_item_details;
          const legacy = line as typeof line & { subscription_item?: string; proration?: boolean };
          if ((details?.subscription_item ?? legacy.subscription_item) === item.id &&
            !(details?.proration ?? legacy.proration)) {
            periodEnd = Math.max(periodEnd, line.period.end);
          }
        }
        if (!periodEnd) break;

        await initDB();
        await recordPayment({
          objectId: invoice.id,
          customerId,
          subscriptionId,
          plan: item.price.recurring?.interval === "year" ? "yearly" : "monthly",
          expiresAt: new Date(periodEnd * 1000).toISOString(),
          amount: invoice.amount_paid / 100,
          currency: invoice.currency,
          paymentId: objectId(invoice.payment_intent),
        });
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const subscription = event.data.object;
        // Paid invoices set access. Scheduled cancelations keep the paid period.
        if (event.type === "customer.subscription.deleted" ||
          subscription.status === "canceled" || subscription.status === "incomplete_expired") {
          await initDB();
          await revokeSubscription(subscription);
        }
        break;
      }
      case "invoice.payment_failed":
        // Keep any existing paid time. A successful retry arrives as a paid invoice.
        console.warn("Stripe invoice payment failed", { invoiceId: event.data.object.id });
        break;
    }
  } catch (error) {
    const stripeError = error instanceof Stripe.errors.StripeError ? error : null;
    console.error("Stripe webhook processing failed", {
      eventId: event.id,
      eventType: event.type,
      type: stripeError?.type ?? (error instanceof Error ? error.name : "Unknown"),
      code: stripeError?.code,
      stripeRequestId: stripeError?.requestId,
    });
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}

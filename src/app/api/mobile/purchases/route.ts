import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getOrCreateFamily } from "@/lib/session";
import { appleToken, recordApple, verifyApple } from "@/lib/apple-purchases";
import { getFamilyPremiumStatus } from "@/lib/premium";
import { acknowledgePlayPurchase, playConfigured, PLAY_PRODUCTS, readPlayPurchase, recordPlay } from "@/lib/google-play";

const headers = { "Cache-Control": "private, no-store" };
const error = (message: string, status: number) => NextResponse.json({ error: message }, { status, headers });

export async function GET() {
  if (!(await auth())?.user?.id) return error("Sign in to purchase.", 401);
  const family = await getOrCreateFamily();
  if (!family) return error("Account unavailable.", 403);
  if ((await getFamilyPremiumStatus(family)).isPremium) return error("Premium is already active.", 409);
  return NextResponse.json({ token: await appleToken(family) }, { headers });
}

export async function POST(req: Request) {
  const user = (await auth())?.user;
  if (!user?.id) return error("Sign in to restore purchases.", 401);
  const body = await req.json().catch(() => null);
  if (body?.platform === "android") return androidPurchase(body);
  const jws = body?.signedTransaction;
  if (typeof jws !== "string" || jws.length > 32000) return error("Invalid transaction.", 400);
  const tx = await verifyApple(jws).catch(() => null);
  if (!tx) return error("Apple verification failed.", 400);
  // Sandbox purchases are accepted from any account: App Review and TestFlight testers can only buy in
  // sandbox, and App Store builds can't make sandbox purchases. getFamilyPremiumStatus limits what they unlock.
  const family = await getOrCreateFamily();
  if (!family || !(await recordApple(tx, family))) return error("Use the original Next Movie account.", 403);
  return NextResponse.json({ received: true }, { headers });
}

// Android: { platform: "android", productId, purchaseToken } from Google Play Billing (new purchases and restores).
async function androidPurchase(body: { productId?: unknown; purchaseToken?: unknown }) {
  const productId = typeof body.productId === "string" ? body.productId : "";
  const purchaseToken = typeof body.purchaseToken === "string" && body.purchaseToken.length < 4096 ? body.purchaseToken : "";
  if (!(PLAY_PRODUCTS as readonly string[]).includes(productId) || !purchaseToken) return error("Invalid purchase.", 400);
  if (!playConfigured()) return error("Google Play purchases can't be verified yet.", 503);
  const purchase = await readPlayPurchase(productId, purchaseToken).catch(() => null);
  if (!purchase) return error("Google Play verification failed.", 400);
  const family = await getOrCreateFamily();
  if (!family || !(await recordPlay(purchase, purchaseToken, family))) return error("Use the original Next Movie account.", 403);
  if (purchase.active && !purchase.acknowledged) {
    await acknowledgePlayPurchase(productId, purchaseToken).catch((err) => console.error("Play acknowledge failed", err instanceof Error ? err.message : err));
  }
  return NextResponse.json({ received: true, active: purchase.active }, { headers });
}


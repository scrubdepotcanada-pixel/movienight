import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getOrCreateFamily } from "@/lib/session";
import { appleToken, recordApple, verifyApple } from "@/lib/apple-purchases";
import { getFamilyPremiumStatus } from "@/lib/premium";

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
  const jws = (await req.json().catch(() => null))?.signedTransaction;
  if (typeof jws !== "string" || jws.length > 32000) return error("Invalid transaction.", 400);
  const tx = await verifyApple(jws).catch(() => null);
  if (!tx) return error("Apple verification failed.", 400);
  // Sandbox purchases are accepted from any account: App Review and TestFlight testers can only buy in
  // sandbox, and App Store builds can't make sandbox purchases. getFamilyPremiumStatus limits what they unlock.
  const family = await getOrCreateFamily();
  if (!family || !(await recordApple(tx, family))) return error("Use the original Next Movie account.", 403);
  return NextResponse.json({ received: true }, { headers });
}

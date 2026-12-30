import { NextRequest, NextResponse } from "next/server";
import { accountIdFor, mintSessionToken, sessionCookieName, SESSION_MAX_AGE_SECONDS } from "@/lib/mobile-auth";
import { checkSignInCode, normalizeEmail, sendSignInCode } from "@/lib/email-signin";

const headers = { "Cache-Control": "private, no-store" };

// Email sign-in for the apps. POST { email } sends a 6-digit code; POST { email, code } returns a session
// in the same shape as /api/mobile/session, so every API route accepts it unchanged.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const email = normalizeEmail(body?.email);
  if (!email) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400, headers });

  if (body?.code === undefined) {
    const result = await sendSignInCode(email);
    if (result === "sent") return NextResponse.json({ sent: true }, { headers });
    if (result === "rate_limited") return NextResponse.json({ error: "Too many codes. Try again in an hour." }, { status: 429, headers });
    if (result === "not_configured") return NextResponse.json({ error: "Email sign-in isn't available yet. Use Google or continue as a guest." }, { status: 503, headers });
    return NextResponse.json({ error: "Couldn't send the code. Please try again." }, { status: 502, headers });
  }

  const code = typeof body.code === "string" ? body.code.trim() : "";
  if (!(await checkSignInCode(email, code))) {
    return NextResponse.json({ error: "That code is wrong or has expired." }, { status: 401, headers });
  }
  const identity = { provider: "email" as const, subject: email, email, emailVerified: true, name: null, picture: null };
  const accountId = await accountIdFor(identity);
  const cookieName = sessionCookieName(req.nextUrl.protocol === "https:");
  const token = await mintSessionToken(accountId, identity, null, cookieName);
  return NextResponse.json({
    token, cookieName,
    expiresAt: new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000).toISOString(),
    user: { id: accountId, email, name: null },
  }, { headers });
}

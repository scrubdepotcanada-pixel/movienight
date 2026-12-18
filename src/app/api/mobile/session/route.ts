import { NextRequest, NextResponse } from "next/server";
import {
  accountIdFor,
  mintSessionToken,
  sessionCookieName,
  SESSION_MAX_AGE_SECONDS,
  verifyIdentityToken,
  type IdentityProvider,
} from "@/lib/mobile-auth";

// The iPhone app signs in natively with Google or Apple and exchanges the identity
// token here for a site session token, which it sends as the Auth.js session cookie.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const provider: IdentityProvider | null = body?.provider === "google" || body?.provider === "apple" ? body.provider : null;
  const identityToken = typeof body?.identityToken === "string" && body.identityToken.length < 8192 ? body.identityToken : null;
  if (!provider || !identityToken) {
    return NextResponse.json({ error: "Missing provider or identity token" }, { status: 400 });
  }
  // Apple only shares the user's name with the app on first sign-in, outside the token.
  const displayName = typeof body?.fullName === "string" ? body.fullName.trim().slice(0, 100) || null : null;

  let identity;
  try {
    identity = await verifyIdentityToken(provider, identityToken);
  } catch (err) {
    console.warn("Mobile sign-in rejected", provider, err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Sign-in couldn't be verified. Please try again." }, { status: 401 });
  }

  const accountId = await accountIdFor(identity);
  const cookieName = sessionCookieName(req.nextUrl.protocol === "https:");
  const token = await mintSessionToken(accountId, identity, displayName, cookieName);

  return NextResponse.json({
    token,
    cookieName,
    expiresAt: new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000).toISOString(),
    user: { id: accountId, email: identity.email, name: identity.name ?? displayName },
  });
}

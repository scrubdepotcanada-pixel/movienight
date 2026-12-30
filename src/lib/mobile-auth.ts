import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import { encode } from "next-auth/jwt";
import db, { initDB } from "./db";

export type IdentityProvider = "google" | "apple";
/** Everything a session can come from: native Google/Apple tokens, or an emailed one-time code. */
export type SessionProvider = IdentityProvider | "email";

export const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60; // Auth.js default

const GOOGLE_ISSUERS = ["https://accounts.google.com", "accounts.google.com"];
const APPLE_ISSUER = "https://appleid.apple.com";

const remoteKeys: Record<IdentityProvider, JWTVerifyGetKey> = {
  google: createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs")),
  apple: createRemoteJWKSet(new URL("https://appleid.apple.com/auth/keys")),
};

/**
 * Web OAuth client in the Google Cloud project that holds the Android clients (nextmovie-493523). The Android
 * app asks Credential Manager for ID tokens issued to it. Public value (client ids aren't secret).
 * The website keeps its own web client (AUTH_GOOGLE_ID); both are accepted.
 */
const ANDROID_SERVER_CLIENT_ID = "940558986463-cr0ref3lhl9d5aff4b7ni84rjn66jr8o.apps.googleusercontent.com";

function audiences(provider: IdentityProvider): string[] {
  // Google: the iPhone client, plus the web client that Android's Credential Manager issues ID tokens for
  // (Android passes it as the server client id), plus an optional dedicated Android/server client.
  const raw = provider === "google"
    ? [process.env.GOOGLE_IOS_CLIENT_ID, process.env.GOOGLE_ANDROID_SERVER_CLIENT_ID ?? ANDROID_SERVER_CLIENT_ID, process.env.AUTH_GOOGLE_ID].filter(Boolean).join(",")
    : process.env.APPLE_BUNDLE_ID ?? "app.nextmovie";
  return (raw ?? "").split(",").map((v) => v.trim()).filter(Boolean);
}

export interface VerifiedIdentity {
  provider: SessionProvider;
  subject: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
  picture: string | null;
}

// Verifies a Google (iOS client) or Sign in with Apple identity token: signature, issuer, audience, expiry.
export async function verifyIdentityToken(
  provider: IdentityProvider,
  token: string,
  keys: JWTVerifyGetKey = remoteKeys[provider],
): Promise<VerifiedIdentity> {
  const audience = audiences(provider);
  if (audience.length === 0) throw new Error(`${provider} sign-in is not configured`);
  const { payload } = await jwtVerify(token, keys, {
    issuer: provider === "google" ? GOOGLE_ISSUERS : APPLE_ISSUER,
    audience,
  });
  if (typeof payload.sub !== "string" || !payload.sub) throw new Error("Token has no subject");
  const email = typeof payload.email === "string" ? payload.email.toLowerCase() : null;
  // Apple sends email_verified as the string "true".
  const emailVerified = payload.email_verified === true || payload.email_verified === "true";
  return {
    provider,
    subject: payload.sub,
    email,
    emailVerified,
    name: typeof payload.name === "string" ? payload.name : null,
    picture: typeof payload.picture === "string" ? payload.picture : null,
  };
}

const isApplePrivateRelay = (email: string) => email.endsWith("@privaterelay.appleid.com");

// The account id used as the session subject. Google ids match the website's Google sign-in.
// Apple ids are namespaced; a verified, non-relay Apple email that already belongs to a
// Google account signs into that account so saved picks and Premium aren't split.
export async function accountIdFor(identity: VerifiedIdentity): Promise<string> {
  if (identity.provider === "google") return identity.subject;
  // Email codes: an existing Google account with that address keeps its picks and Premium.
  if (identity.provider === "email" && identity.email) {
    await initDB();
    const existing = await db.execute({
      sql: "SELECT google_id FROM families WHERE lower(email) = ? AND google_id IS NOT NULL AND google_id NOT LIKE 'apple:%' AND google_id NOT LIKE 'email:%' LIMIT 1",
      args: [identity.email],
    });
    const linked = existing.rows[0]?.google_id;
    if (typeof linked === "string" && linked) return linked;
    return `email:${identity.email}`;
  }
  if (identity.email && identity.emailVerified && !isApplePrivateRelay(identity.email)) {
    await initDB();
    const existing = await db.execute({
      sql: "SELECT google_id FROM families WHERE lower(email) = ? AND google_id IS NOT NULL AND google_id NOT LIKE 'apple:%' LIMIT 1",
      args: [identity.email],
    });
    const linked = existing.rows[0]?.google_id;
    if (typeof linked === "string" && linked) return linked;
  }
  return `apple:${identity.subject}`;
}

export function sessionCookieName(secure: boolean) {
  return secure ? "__Secure-authjs.session-token" : "authjs.session-token";
}

// Mints the same encrypted session token the website's Auth.js cookie carries,
// so every existing API route accepts the app's requests unchanged.
export async function mintSessionToken(
  accountId: string,
  identity: VerifiedIdentity,
  displayName: string | null,
  cookieName: string,
) {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set");
  return encode({
    secret,
    salt: cookieName,
    maxAge: SESSION_MAX_AGE_SECONDS,
    token: {
      sub: accountId,
      email: identity.email,
      name: identity.name ?? displayName,
      picture: identity.picture,
      // Web trials are tied to verified Google accounts; in the app, Premium trials go through the App Store.
      verifiedForTrial: identity.provider === "google" && identity.emailVerified,
    },
  });
}

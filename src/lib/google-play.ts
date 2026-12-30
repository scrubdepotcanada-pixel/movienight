import { createHash } from "node:crypto";
import { importPKCS8, SignJWT } from "jose";
import db, { ensureAppleSchema } from "./db";

/**
 * Google Play purchases for the Android app. The server checks each purchase with the Play Developer API
 * (service account in GOOGLE_PLAY_SERVICE_ACCOUNT, JSON), acknowledges it (unacknowledged purchases are
 * refunded after 3 days), and records Premium in the same table as App Store purchases, so web, iPhone and
 * Android share one entitlement. Purchases are bound to the account through obfuscatedAccountId, which the
 * app sets to the same per-family token App Store purchases use (GET /api/mobile/purchases).
 */
export const PACKAGE = "app.nextmovie";
export const PLAY_PRODUCTS = ["premium_monthly", "premium_yearly", "premium_lifetime"] as const;
const API = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE}/purchases`;

interface ServiceAccount { client_email: string; private_key: string; token_uri?: string }
let cached: { token: string; expires: number } | null = null;

export function playConfigured() {
  return Boolean(process.env.GOOGLE_PLAY_SERVICE_ACCOUNT);
}

async function accessToken(): Promise<string> {
  if (cached && cached.expires > Date.now() + 60_000) return cached.token;
  const account = JSON.parse(process.env.GOOGLE_PLAY_SERVICE_ACCOUNT ?? "{}") as ServiceAccount;
  if (!account.client_email || !account.private_key) throw new Error("Google Play service account is not set");
  const audience = account.token_uri ?? "https://oauth2.googleapis.com/token";
  const assertion = await new SignJWT({ scope: "https://www.googleapis.com/auth/androidpublisher" })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(account.client_email).setAudience(audience)
    .setIssuedAt().setExpirationTime("1h")
    .sign(await importPKCS8(account.private_key, "RS256"));
  const response = await fetch(audience, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`Google token HTTP ${response.status}`);
  const data = await response.json() as { access_token: string; expires_in: number };
  cached = { token: data.access_token, expires: Date.now() + data.expires_in * 1000 };
  return data.access_token;
}

async function play(path: string, method = "GET") {
  const response = await fetch(`${API}/${path}`, {
    method, headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json" },
    body: method === "POST" ? "{}" : undefined, signal: AbortSignal.timeout(15000),
  });
  if (response.status === 404 || response.status === 410) return null;
  if (!response.ok) throw new Error(`Google Play HTTP ${response.status}`);
  return method === "POST" ? {} : response.json();
}

export interface PlayPurchase {
  plan: "monthly" | "yearly" | "lifetime";
  accountToken: string | null;
  expires: number | null;
  active: boolean;
  test: boolean;
  acknowledged: boolean;
}

type SubscriptionV2 = {
  subscriptionState?: string; acknowledgementState?: string; testPurchase?: object;
  lineItems?: { productId?: string; expiryTime?: string }[];
  externalAccountIdentifiers?: { obfuscatedExternalAccountId?: string };
};
type ProductPurchase = { purchaseState?: number; acknowledgementState?: number; purchaseType?: number; obfuscatedExternalAccountId?: string };

/** Reads a purchase from Google Play. Null when Google doesn't know the token for that product. */
export async function readPlayPurchase(productId: string, purchaseToken: string): Promise<PlayPurchase | null> {
  if (!(PLAY_PRODUCTS as readonly string[]).includes(productId)) return null;
  const token = encodeURIComponent(purchaseToken);
  if (productId === "premium_lifetime") {
    const data = await play(`products/${productId}/tokens/${token}`) as ProductPurchase | null;
    if (!data) return null;
    return { plan: "lifetime", accountToken: data.obfuscatedExternalAccountId ?? null, expires: null,
      active: data.purchaseState === 0, test: data.purchaseType === 0, acknowledged: data.acknowledgementState === 1 };
  }
  const data = await play(`subscriptionsv2/tokens/${token}`) as SubscriptionV2 | null;
  const item = data?.lineItems?.find((line) => line.productId === productId);
  if (!data || !item) return null;
  const state = data.subscriptionState ?? "";
  return {
    plan: productId === "premium_yearly" ? "yearly" : "monthly",
    accountToken: data.externalAccountIdentifiers?.obfuscatedExternalAccountId ?? null,
    expires: item.expiryTime ? Date.parse(item.expiryTime) : null,
    // Canceled subscriptions stay Premium until they expire; on hold, paused and pending don't count.
    active: ["SUBSCRIPTION_STATE_ACTIVE", "SUBSCRIPTION_STATE_CANCELED", "SUBSCRIPTION_STATE_IN_GRACE_PERIOD"].includes(state),
    test: Boolean(data.testPurchase),
    acknowledged: data.acknowledgementState === "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED",
  };
}

export async function acknowledgePlayPurchase(productId: string, purchaseToken: string) {
  const token = encodeURIComponent(purchaseToken);
  await play(productId === "premium_lifetime" ? `products/${productId}/tokens/${token}:acknowledge`
    : `subscriptions/${productId}/tokens/${token}:acknowledge`, "POST");
}

/**
 * Records a verified Play purchase for the family whose token Google returns. Test purchases (license testers,
 * internal testing, App Review-style checks) are stored like App Store sandbox purchases.
 */
export async function recordPlay(purchase: PlayPurchase, purchaseToken: string, family?: string) {
  const accountToken = purchase.accountToken?.toLowerCase();
  if (!accountToken) return false;
  await ensureAppleSchema();
  const owner = (await db.execute({ sql: "SELECT family_id FROM apple_accounts WHERE token=?", args: [accountToken] })).rows[0]?.family_id;
  if (!owner || (family && owner !== family)) return false;
  if (purchase.plan !== "lifetime" && !purchase.expires) return false;
  const transactionId = "gp:" + createHash("sha256").update(purchaseToken).digest("hex").slice(0, 40);
  await db.execute({
    sql: `INSERT INTO apple_purchases(environment,transaction_id,token,plan,expires,revoked,signed_at)
          VALUES(?,?,?,?,?,?,?) ON CONFLICT(environment,transaction_id) DO UPDATE SET
          revoked=excluded.revoked, expires=excluded.expires, signed_at=excluded.signed_at
          WHERE apple_purchases.token=excluded.token`,
    args: [purchase.test ? "Sandbox" : "Production", transactionId, accountToken, purchase.plan,
      purchase.expires, Number(!purchase.active), Date.now()],
  });
  return true;
}

import { Environment, SignedDataVerifier, type JWSTransactionDecodedPayload } from "@apple/app-store-server-library";
import db from "./db";

// DER from https://www.apple.com/certificateauthority/AppleRootCA-G3.cer
const root = Buffer.from("MIICQzCCAcmgAwIBAgIILcX8iNLFS5UwCgYIKoZIzj0EAwMwZzEbMBkGA1UEAwwSQXBwbGUgUm9vdCBDQSAtIEczMSYwJAYDVQQLDB1BcHBsZSBDZXJ0aWZpY2F0aW9uIEF1dGhvcml0eTETMBEGA1UECgwKQXBwbGUgSW5jLjELMAkGA1UEBhMCVVMwHhcNMTQwNDMwMTgxOTA2WhcNMzkwNDMwMTgxOTA2WjBnMRswGQYDVQQDDBJBcHBsZSBSb290IENBIC0gRzMxJjAkBgNVBAsMHUFwcGxlIENlcnRpZmljYXRpb24gQXV0aG9yaXR5MRMwEQYDVQQKDApBcHBsZSBJbmMuMQswCQYDVQQGEwJVUzB2MBAGByqGSM49AgEGBSuBBAAiA2IABJjpLz1AcqTtkyJygRMc3RCV8cWjTnHcFBbZDuWmBSp3ZHtfTjjTuxxEtX/1H7YyYl3J6YRbTzBPEVoA/VhYDKX1DyxNB0cTddqXl5dvMVztK517IDvYuVTZXpmkOlEKMaNCMEAwHQYDVR0OBBYEFLuw3qFYM4iapIqZ3r6966/ayySrMA8GA1UdEwEB/wQFMAMBAf8wDgYDVR0PAQH/BAQDAgEGMAoGCCqGSM49BAMDA2gAMGUCMQCD6cHEFl4aXTQY2e3v9GwOAEZLuN+yRhHFD/3meoyhpmvOwgPUnPWTxnS4at+qIxUCMG1mihDK1A3UT82NQz60imOlM27jbdoXt2QfyFMm+YhidDkLF1vLUagM6BgD56KyKA==", "base64");
const bundle = "app.nextmovie";
const live = new SignedDataVerifier([root], true, Environment.PRODUCTION, bundle, 6849292557);
const sandbox = new SignedDataVerifier([root], true, Environment.SANDBOX, bundle, 6849292557);

export async function verifyApple(signed: string, notification = false) {
  for (const verifier of [live, sandbox]) {
    try {
      const jws = notification ? (await verifier.verifyAndDecodeNotification(signed)).data?.signedTransactionInfo : signed;
      if (!jws) return null;
      return await verifier.verifyAndDecodeTransaction(jws);
    } catch { /* Both environments must validate Apple's chain, signature and bundle. */ }
  }
  throw new Error("Apple signature verification failed");
}

export async function appleToken(family: string) {
  const results = await db.batch([
    { sql: "INSERT OR IGNORE INTO apple_accounts(family_id,token) VALUES(?,?)", args: [family, crypto.randomUUID()] },
    { sql: "SELECT token FROM apple_accounts WHERE family_id=?", args: [family] },
  ], "write");
  return String(results[1].rows[0].token);
}

// Called only after SignedDataVerifier. A transaction is bound to the account
// that initiated it. Never let a sandbox transaction grant general web access.
export async function recordApple(tx: JWSTransactionDecodedPayload, family?: string) {
  const token = tx.appAccountToken?.toLowerCase();
  const { transactionId, signedDate, environment, productId } = tx;
  if (!token || !transactionId || !signedDate || tx.bundleId !== bundle ||
      (environment !== Environment.PRODUCTION && environment !== Environment.SANDBOX) ||
      !productId || !["premium_monthly", "premium_yearly", "premium_lifetime"].includes(productId)) return false;
  const plan = productId.slice(8);
  if (plan !== "lifetime" && !tx.expiresDate) return false;
  const owner = (await db.execute({
    sql: "SELECT family_id FROM apple_accounts WHERE token=?", args: [token],
  })).rows[0]?.family_id;
  if (!owner || (family && owner !== family)) return false;
  await db.execute({
    sql: `INSERT INTO apple_purchases(environment,transaction_id,token,plan,expires,revoked,signed_at)
          VALUES(?,?,?,?,?,?,?) ON CONFLICT(environment,transaction_id) DO UPDATE SET
          revoked=excluded.revoked, expires=excluded.expires, signed_at=excluded.signed_at
          WHERE apple_purchases.token=excluded.token AND
            (excluded.signed_at>apple_purchases.signed_at OR
            (excluded.signed_at=apple_purchases.signed_at AND excluded.revoked>apple_purchases.revoked))`,
    args: [environment, transactionId, token, plan, tx.expiresDate ?? null, Number(Boolean(tx.revocationDate || tx.isUpgraded)), signedDate],
  });
  return true;
}

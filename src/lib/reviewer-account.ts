import { scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

/**
 * Store reviewer account (Google Play / App Store review). Reviewers can't receive emailed codes, so for this one
 * address no email is sent and a fixed code works instead; only a salted scrypt hash of it is stored here.
 * The account always has Premium (lifetime, no expiry).
 */
export const REVIEWER_EMAIL = "play-review@nextmovie.app";
const SALT = "4e9b0d09e1c68506661c6ed47c90471f";
const HASH = "2b3b250e1694a012cefc4b959ce5b0018a1d727ff2c94cb8eebc513a3bdae685";
const run = promisify(scrypt) as (pw: string, salt: Buffer, len: number, opts: object) => Promise<Buffer>;

export const isReviewerEmail = (email: string | null | undefined) => email?.toLowerCase() === REVIEWER_EMAIL;
export const isReviewerAccount = (accountId: unknown, email: unknown) =>
  accountId === `email:${REVIEWER_EMAIL}` && isReviewerEmail(typeof email === "string" ? email : null);

export async function checkReviewerCode(code: string) {
  if (!/^\d{6}$/.test(code)) return false;
  const actual = await run(code, Buffer.from(SALT, "hex"), 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return timingSafeEqual(actual, Buffer.from(HASH, "hex"));
}

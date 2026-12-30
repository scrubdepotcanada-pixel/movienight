import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Cloudflare Turnstile gate for website sign-in. After a passed check, /api/human sets a short signed cookie;
 * Google sign-in is refused without it (auth.ts). Off until TURNSTILE_SECRET_KEY is set.
 */
export const HUMAN_COOKIE = "nm_human";
export const HUMAN_TTL_SECONDS = 600;

export const humanCheckEnabled = () => Boolean(process.env.TURNSTILE_SECRET_KEY);

const sign = (expires: number) => createHmac("sha256", process.env.AUTH_SECRET ?? "").update(`human:${expires}`).digest("hex");

export function humanCookieValue(now = Date.now()) {
  const expires = Math.floor(now / 1000) + HUMAN_TTL_SECONDS;
  return `${expires}.${sign(expires)}`;
}

export function validHumanCookie(value: string | undefined, now = Date.now()) {
  const [exp, mac] = (value ?? "").split(".");
  const expires = Number(exp);
  if (!Number.isSafeInteger(expires) || expires < now / 1000 || !mac) return false;
  const expected = Buffer.from(sign(expires), "hex");
  const given = Buffer.from(mac, "hex");
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** Asks Cloudflare whether a Turnstile token is valid. */
export async function verifyTurnstile(token: string, ip: string | null) {
  const body = new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY ?? "", response: token });
  if (ip) body.set("remoteip", ip);
  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST", body, signal: AbortSignal.timeout(10000),
  }).catch(() => null);
  const data = response?.ok ? await response.json().catch(() => null) as { success?: boolean } | null : null;
  return data?.success === true;
}

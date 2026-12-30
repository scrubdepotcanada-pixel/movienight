import { NextRequest, NextResponse } from "next/server";
import { HUMAN_COOKIE, HUMAN_TTL_SECONDS, humanCheckEnabled, humanCookieValue, verifyTurnstile } from "@/lib/human-check";

// The website's sign-in buttons send a Cloudflare Turnstile token here before starting Google sign-in.
export async function POST(req: NextRequest) {
  const headers = { "Cache-Control": "private, no-store" };
  if (!humanCheckEnabled()) return NextResponse.json({ ok: true, enforced: false }, { headers });
  const token = (await req.json().catch(() => null))?.token;
  if (typeof token !== "string" || token.length > 4096) return NextResponse.json({ error: "Verification missing." }, { status: 400, headers });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  if (!(await verifyTurnstile(token, ip))) return NextResponse.json({ error: "Verification failed. Please try again." }, { status: 403, headers });
  const response = NextResponse.json({ ok: true }, { headers });
  response.cookies.set(HUMAN_COOKIE, humanCookieValue(), { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: HUMAN_TTL_SECONDS });
  return response;
}

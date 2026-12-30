"use client";

import { signIn } from "next-auth/react";

/** Public Cloudflare Turnstile site key (not secret). Empty: no check, sign-in works as before. */
export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

type Turnstile = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  remove: (id: string) => void;
};

let loading: Promise<Turnstile | null> | null = null;
function loadTurnstile(): Promise<Turnstile | null> {
  if (loading) return loading;
  loading = new Promise((resolve) => {
    const w = window as unknown as { turnstile?: Turnstile };
    if (w.turnstile) return resolve(w.turnstile);
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.onload = () => resolve(w.turnstile ?? null);
    script.onerror = () => { loading = null; resolve(null); };
    document.head.appendChild(script);
  });
  return loading;
}

/** Runs Cloudflare's check (usually invisible; a checkbox only if Cloudflare is unsure) and returns a token. */
async function humanToken(): Promise<string | null> {
  const turnstile = await loadTurnstile();
  if (!turnstile) return null;
  return new Promise((resolve) => {
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:300";
    document.body.appendChild(box);
    let id = "";
    const done = (token: string | null) => { try { turnstile.remove(id); } catch {} box.remove(); resolve(token); };
    id = turnstile.render(box, {
      sitekey: TURNSTILE_SITE_KEY, appearance: "interaction-only", action: "signin",
      callback: (token: string) => done(token),
      "error-callback": () => done(null), "timeout-callback": () => done(null),
    });
    setTimeout(() => done(null), 60000);
  });
}

/** Google sign-in for the website, with the bot check first when it's set up. */
export async function googleSignIn(options?: { redirectTo?: string }) {
  if (TURNSTILE_SITE_KEY) {
    const token = await humanToken();
    const ok = token && (await fetch("/api/human", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }),
    }).then((r) => r.ok).catch(() => false));
    if (!ok) { alert("We couldn't confirm you're not a bot. Please try again."); return; }
  }
  await signIn("google", options);
}

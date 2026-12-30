"use client";

import { googleSignIn } from "@/lib/google-sign-in";

/** Google sign-in button for server-rendered pages (runs the bot check first when it's set up). */
export default function GoogleSignInButton({ redirectTo, className, children }: { redirectTo?: string; className?: string; children: React.ReactNode }) {
  return <button type="button" className={className} onClick={() => void googleSignIn({ redirectTo })}>{children}</button>;
}

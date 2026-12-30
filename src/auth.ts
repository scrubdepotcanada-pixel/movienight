import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { cookies } from "next/headers";
import { HUMAN_COOKIE, humanCheckEnabled, validHumanCookie } from "@/lib/human-check";

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    Google({
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
    }),
  ],
  trustHost: true,
  debug: process.env.NODE_ENV === "development",
  pages: {
    error: "/",
  },
  callbacks: {
    // Website Google sign-in needs a passed Cloudflare Turnstile check (lib/human-check.ts) once it's set up.
    async signIn({ account }) {
      if (account?.provider !== "google" || !humanCheckEnabled()) return true;
      const jar = await cookies();
      const ok = validHumanCookie(jar.get(HUMAN_COOKIE)?.value);
      jar.delete(HUMAN_COOKIE);
      return ok ? true : "/?error=Verification";
    },
    async jwt({token,account,profile}) {
      if (account) token.verifiedForTrial = account.provider === "google" && profile?.email_verified === true;
      return token;
    },
    async session({ session, token }) {
      Object.assign(session, {verifiedForTrial: token.verifiedForTrial === true});
      if (token.sub) {
        session.user.id = token.sub;
      }
      return session;
    },
  },
});

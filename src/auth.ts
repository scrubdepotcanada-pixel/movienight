import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import Facebook from "next-auth/providers/facebook";

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    Google({
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
    }),
    Facebook({
      clientId: process.env.AUTH_FACEBOOK_ID,
      clientSecret: process.env.AUTH_FACEBOOK_SECRET,
      authorization: { params: { scope: "public_profile" } },
    }),
  ],
  trustHost: true,
  debug: process.env.NODE_ENV === "development",
  pages: {
    error: "/",
  },
  callbacks: {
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

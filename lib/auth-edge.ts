// lib/auth-edge.ts
// Purpose: Edge-safe NextAuth config used by middleware (and any Edge runtime code).
// IMPORTANT: Do NOT import Prisma or the Prisma adapter here — the Edge runtime
// cannot load Node-native binaries, and bundling them can cause WASM compile errors.

import NextAuth from "next-auth";
import Vipps from "next-auth/providers/vipps";
import Credentials from "next-auth/providers/credentials";
import type { NextAuthConfig } from "next-auth";
import {
  DEV_BYPASS_USER_ID,
  DEV_BYPASS_USER_NAME,
  DEV_BYPASS_USER_PHONE,
  DEV_VIPPS_BYPASS_ENABLED,
  IS_DEV,
  SESSION_USER_FIELDS,
  SESSION_MAX_AGE_SECONDS,
  SESSION_UPDATE_AGE_SECONDS,
} from "./constants";
import {
  claimMatchesToken,
  hasImpersonationClaim,
  readImpersonationClaim,
  sessionImpersonation,
} from "./impersonation";

const edgeAuthConfig: NextAuthConfig = {
  // Keep sessions JWT-only; no DB lookups required in the Edge runtime.
  session: {
    strategy: "jwt",
    // Shorten session lifetime to 5 hours and refresh periodically while active.
    maxAge: SESSION_MAX_AGE_SECONDS,
    updateAge: SESSION_UPDATE_AGE_SECONDS,
  },
  debug: IS_DEV,
  providers: [
    Vipps({
      clientId: process.env.AUTH_VIPPS_ID!,
      clientSecret: process.env.AUTH_VIPPS_SECRET!,
      issuer: process.env.AUTH_VIPPS_ISSUER,
    }),
    ...(IS_DEV && DEV_VIPPS_BYPASS_ENABLED
      ? [
        Credentials({
          name: "Dev Login",
          credentials: {},
          async authorize() {
            return {
              id: DEV_BYPASS_USER_ID,
              name: DEV_BYPASS_USER_NAME,
              phone: DEV_BYPASS_USER_PHONE,
              devBypass: true,
            };
          },
        }),
      ]
      : []),
  ],
  pages: {
    signIn: "/login",
    newUser: "/onboarding", // redirect new users to onboarding
  },
  callbacks: {
    // NOTE: No DB work in Edge. The OAuthAccountNotLinked redirect
    // happens in the Node runtime (lib/auth.ts) during the real OAuth flow.

    async jwt({ token, user, account }) {
      if (user) {
        token.uid = user.id;
        token.acceptedTerms = (user as any).acceptedTerms ?? false;
        copyUserFields(token as any, user as any);
        (token as any).devBypass =
          account?.provider === "credentials" &&
          IS_DEV &&
          DEV_VIPPS_BYPASS_ENABLED &&
          (user as any).devBypass === true;
      }
      // Same rule as in lib/session-token.ts, so the middleware and the pages
      // agree on who is signed in: a claim to be acting as another user that
      // does not add up signs the user out.
      if (hasImpersonationClaim(token)) {
        const claim = readImpersonationClaim(token);
        if (!claim || !claimMatchesToken(claim, token)) return null;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.uid as string;
        session.user.acceptedTerms = (token as any).acceptedTerms ?? false;
        copyUserFields(session.user as any, token as any);
        session.user.devBypass = Boolean((token as any).devBypass);
      }
      // Set while an administrator acts as the user the session names. It may
      // have run out of time: only lib/auth.ts, which can read the database,
      // turns the session back into the administrator's.
      const impersonation = sessionImpersonation(token);
      if (impersonation) session.impersonation = impersonation;
      return session;
    },
  },
};

// Export only the Edge-safe helper used by middleware.
export const { auth } = NextAuth(edgeAuthConfig);

function copyUserFields(target: Record<string, unknown>, source: Record<string, unknown> | null | undefined) {
  if (!source) return;
  for (const key of SESSION_USER_FIELDS) {
    if (source[key] !== undefined) {
      const value = source[key];
      target[key] = value instanceof Date ? value.toISOString() : value;
    }
  }
}

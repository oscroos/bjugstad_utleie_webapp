// components/AuthProvider.tsx
"use client";

import type { Session } from "next-auth";
import { SessionProvider } from "next-auth/react";

export default function AuthProvider({
  children,
  session,
}: {
  children: React.ReactNode;
  /**
   * The session as the server read it for this page load. With it, the first
   * frame already knows who is signed in (the sidebar's admin tabs, the user's
   * name). Left out, the browser asks /api/auth/session after the page loads.
   */
  session?: Session;
}) {
  return <SessionProvider session={session}>{children}</SessionProvider>;
}

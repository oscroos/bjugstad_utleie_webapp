// app/layout.tsx
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import type { Session } from "next-auth";
import "./globals.css";
import AuthProvider from "@/components/AuthProvider";
import IdentityWatch from "@/components/IdentityWatch";
import ImpersonationBanner from "@/components/ImpersonationBanner";
import RouteShell from "@/components/RouteShell";
import ConfirmDialogProvider from "@/components/dialogs/ConfirmDialog";
import { auth } from "@/lib/auth";
import { SIDEBAR_COOKIE, SIDEBAR_COOKIE_COLLAPSED } from "@/lib/constants";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Bjugstad Utleie",
  description: "Bjugstad Utleie Web App",
  icons: {
    icon: "/favicon.ico",
  },
};

/**
 * Who is signed in, read from the session cookie (no database call), so the
 * sidebar shows the right tabs and the user's name in the first frame. If it
 * cannot be read, the browser asks for the session itself, as it did before.
 */
async function readSession(): Promise<Session | undefined> {
  try {
    return (await auth()) ?? undefined;
  } catch (error) {
    // Next.js signals some things by throwing (a redirect, a page that must be rendered per request): pass those on.
    unstable_rethrow(error);
    console.error("[layout] could not read the session", (error as Error)?.name);
    return undefined;
  }
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [session, cookieStore] = await Promise.all([readSession(), cookies()]);
  const sidebarCollapsed = cookieStore.get(SIDEBAR_COOKIE)?.value === SIDEBAR_COOKIE_COLLAPSED;
  // Set while an administrator acts as the user in the session ("opptre som bruker").
  const impersonation = session?.impersonation ?? null;

  return (
    // data-acting-as makes room for the banner at the top of the window (app/globals.css).
    <html lang="no" data-acting-as={impersonation ? "" : undefined}>
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        <AuthProvider session={session}>
          <ConfirmDialogProvider>
            {impersonation ? (
              <ImpersonationBanner userName={session?.user?.name ?? null} expiresAt={impersonation.expiresAt} />
            ) : null}
            <IdentityWatch userId={session?.user?.id ?? null} actingSince={impersonation?.startedAt ?? null} />
            <RouteShell sidebarCollapsed={sidebarCollapsed}>{children}</RouteShell>
          </ConfirmDialogProvider>
        </AuthProvider>
      </body>
    </html>
  );
}

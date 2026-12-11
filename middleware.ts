// middleware.ts
// Purpose: Gate your app’s routes. Uses NextAuth session (via `auth()` from lib/auth.ts)
// which is configured with the Vipps provider. If no session, redirect to /login
// (NextAuth will use the Vipps flow when the user clicks the login button).

import { NextResponse, type NextRequest } from "next/server";
// Use Edge-safe auth to avoid bundling Prisma/native binaries in middleware
import { auth } from "@/lib/auth-edge";
import { IS_DEV, LAST_PROJECT_COOKIE, LATEST_TERMS_VERSION } from "@/lib/constants";
import { isImpersonationOver } from "@/lib/impersonation";

export async function middleware(req: NextRequest) {
  const url = new URL(req.url);
  const pathname = url.pathname;

  // Inbound machine-to-machine routes perform their own shared-secret checks.
  // NextAuth and static assets must also pass through without a browser session.
  if (
    pathname.startsWith("/_next") ||
    pathname === "/favicon.ico" ||
    /\.(?:png|jpg|jpeg|svg|gif|ico|css|js|map|pdf|txt|woff2?|ttf|eot)$/i.test(pathname) ||
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/api/inbound/")
  ) {
    return NextResponse.next();
  }

  // Reads the session from NextAuth using the JWT/cookies
  // `auth()` is created by NextAuth(authConfig) in lib/auth.ts and
  // reflects whatever provider was used (Vipps in prod, Credentials in dev).
  const session = await auth();

  const acceptedLatestTerms =
    session?.user?.acceptedTerms === true &&
    session?.user?.acceptedTermsVersion === LATEST_TERMS_VERSION;
  const hasLoggedInBefore = Boolean(session?.user?.lastLoginAt);
  const isDevBypassSession = IS_DEV && session?.user?.devBypass === true;
  // An administrator acting as another user ("opptre som bruker") is not sent
  // through that user's onboarding: accepting the terms is the user's own act.
  const impersonation = session?.impersonation;
  const needsOnboarding =
    Boolean(session) && !isDevBypassSession && !impersonation && (!acceptedLatestTerms || !hasLoggedInBefore);

  if (needsOnboarding) {
    if (!pathname.startsWith("/onboarding") && !pathname.startsWith("/api/auth") && !pathname.startsWith("/api/onboarding")) {
      return NextResponse.redirect(new URL("/onboarding", url.origin));
    }
  }

  // When the time for acting as another user is up, the pages turn the session
  // back into the administrator's, or sign out if the administrator is gone.
  // The middleware cannot tell which, so it does not send such a session away
  // from /login: that would go round in circles if the answer is "signed out".
  const impersonationOver = impersonation ? isImpersonationOver(impersonation) : false;

  // If user is already authenticated and opens /login manually,
  // send them to the intended callback (or /).
  if (session && !impersonationOver && pathname === "/login") {
    const target = url.searchParams.get("callbackUrl") || "/";
    return NextResponse.redirect(new URL(target, url.origin));
  }

  // Public routes: allow login and onboarding steps without a session.
  // The onboarding flow starts a Vipps sign-in and then lands on /onboarding/complete.
  if (pathname.startsWith("/login") || pathname.startsWith("/onboarding")) {
    return NextResponse.next();
  }

  // Everything else requires auth: if no session, redirect to /login and
  // pass the current path as callbackUrl so NextAuth returns here after Vipps completes.
  if (!session) {
    const login = new URL("/login", url.origin);
    login.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(login);
  }

  // The Prosjekter tab has no list page: send the user straight to the project
  // they opened last. Doing it here avoids rendering /prosjekter only to redirect
  // on the client. "nullstill" means the remembered project was not accessible.
  if (pathname === "/prosjekter" && !url.searchParams.has("nullstill")) {
    const lastProjectId = req.cookies.get(LAST_PROJECT_COOKIE)?.value;
    if (lastProjectId && /^[a-z0-9]{8,40}$/i.test(lastProjectId)) {
      return NextResponse.redirect(new URL(`/prosjekter/${lastProjectId}`, url.origin));
    }
  }

  return NextResponse.next();
}

// Scope middleware to everything except static/Next internals/NextAuth endpoints.
// This prevents breaking the Vipps OAuth callback handled by /api/auth/*.
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|api/auth|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|gif|ico|css|js|map|pdf|txt|woff|woff2|ttf|eot)$).*)",
  ],
};

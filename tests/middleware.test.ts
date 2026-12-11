import { describe, expect, it, vi } from "vitest";

// Where the middleware sends a request, for the sessions that concern acting
// as another user ("opptre som bruker") and the onboarding it must not trigger.

const mocks = vi.hoisted(() => ({ auth: vi.fn() }));

vi.mock("@/lib/auth-edge", () => ({ auth: mocks.auth }));

import { NextRequest } from "next/server";
import { middleware } from "@/middleware";

const ORIGIN = "http://localhost:3000";

/** A user who has been through onboarding. */
const onboarded = { acceptedTerms: true, acceptedTermsVersion: "v1", lastLoginAt: "2026-01-05T08:00:00.000Z" };
/** A user who has never logged in. */
const fresh = { acceptedTerms: false, acceptedTermsVersion: null, lastLoginAt: null };

const acting = (minutesLeft: number) => ({
  adminId: "u-kari",
  adminName: "Kari Admin",
  startedAt: new Date(Date.now() - 60_000).toISOString(),
  expiresAt: new Date(Date.now() + minutesLeft * 60_000).toISOString(),
});

/** Where the request ends up: "next" when it is let through, otherwise the path it is redirected to. */
async function route(path: string, session: unknown) {
  mocks.auth.mockResolvedValue(session);
  const response = await middleware(new NextRequest(`${ORIGIN}${path}`));
  const location = response.headers.get("location");
  if (!location) return "next";
  const url = new URL(location);
  return `${url.pathname}${url.search}`;
}

describe("the middleware", () => {
  it("lets a signed-in user through and sends everyone else to the login page", async () => {
    expect(await route("/avtaler", { user: { id: "u-ola", ...onboarded } })).toBe("next");
    expect(await route("/avtaler", null)).toBe("/login?callbackUrl=%2Favtaler");
  });

  it("sends a user who has not accepted the terms to onboarding", async () => {
    expect(await route("/avtaler", { user: { id: "u-nina", ...fresh } })).toBe("/onboarding");
  });

  it("does not send an administrator who acts as such a user to onboarding", async () => {
    const session = { user: { id: "u-nina", ...fresh }, impersonation: acting(30) };
    expect(await route("/avtaler", session)).toBe("next");
    expect(await route("/api/prosjekter", session)).toBe("next");
  });

  it("sends a signed-in user away from the login page", async () => {
    expect(await route("/login", { user: { id: "u-ola", ...onboarded } })).toBe("/");
    expect(await route("/login", { user: { id: "u-ola", ...onboarded }, impersonation: acting(30) })).toBe("/");
  });

  it("lets the login page through once the time for acting as a user is up", async () => {
    // The pages decide whether the session becomes the administrator's again or is signed out.
    const session = { user: { id: "u-ola", ...onboarded }, impersonation: acting(-1) };
    expect(await route("/login", session)).toBe("next");
    expect(await route("/avtaler", session)).toBe("next");
  });
});

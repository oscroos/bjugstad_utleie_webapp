import { beforeEach, describe, expect, it, vi } from "vitest";

// The session as the middleware reads it (lib/auth-edge.ts), which has no
// database. It must agree with the pages (lib/auth.ts, tests/auth-session.test.ts)
// on who is signed in while an administrator acts as another user.

const browser = vi.hoisted(() => {
  process.env.AUTH_SECRET = "test-secret-only-used-by-this-test-file";
  process.env.AUTH_URL = "http://localhost:3000";
  process.env.AUTH_VIPPS_ID = "test";
  process.env.AUTH_VIPPS_SECRET = "test";
  process.env.AUTH_VIPPS_ISSUER = "https://vipps.example.test/";
  return { cookie: "" };
});

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ host: "localhost:3000", "x-forwarded-proto": "http", cookie: browser.cookie }),
  cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }),
}));

import { encode } from "next-auth/jwt";
import { auth } from "@/lib/auth-edge";

const SESSION_COOKIE = "authjs.session-token";
const SECRET = process.env.AUTH_SECRET as string;

/** Ola's token, as it is while Kari acts as Ola. */
function actingToken(claim: Record<string, unknown> = {}) {
  return {
    sub: "u-kari",
    uid: "u-ola",
    name: "Ola Kunde",
    role: "customer",
    acceptedTerms: true,
    impersonation: {
      adminId: "u-kari",
      adminName: "Kari Admin",
      startedAt: new Date(Date.now() - 5 * 60_000).toISOString(),
      expiresAt: new Date(Date.now() + 55 * 60_000).toISOString(),
      adminDevBypass: false,
      ...claim,
    },
  };
}

/** The session the middleware gets for a browser that holds this token. */
async function sessionFor(token: Record<string, unknown>) {
  browser.cookie = `${SESSION_COOKIE}=${await encode({ token, secret: SECRET, salt: SESSION_COOKIE })}`;
  return auth();
}

beforeEach(() => {
  browser.cookie = "";
});

describe("the session as the middleware reads it", () => {
  it("is the user's own for an ordinary token", async () => {
    const session = await sessionFor({ sub: "u-ola", uid: "u-ola", name: "Ola Kunde", role: "customer", acceptedTerms: true });

    expect(session?.user).toMatchObject({ id: "u-ola", role: "customer", acceptedTerms: true });
    expect(session?.impersonation).toBeUndefined();
  });

  it("is the user's, with a note of the administrator, while an administrator acts as them", async () => {
    const session = await sessionFor(actingToken());

    expect(session?.user).toMatchObject({ id: "u-ola", role: "customer" });
    expect(session?.impersonation).toMatchObject({ adminId: "u-kari", adminName: "Kari Admin" });
    // Not something that leaves the token.
    expect(session?.impersonation).not.toHaveProperty("adminDevBypass");
  });

  it("still names the user after the time is up: only the pages can read the administrator back", async () => {
    const session = await sessionFor(actingToken({ expiresAt: new Date(Date.now() - 1000).toISOString() }));

    expect(session?.user?.id).toBe("u-ola");
    expect(session?.impersonation?.adminId).toBe("u-kari");
  });

  it.each([
    ["names another administrator than the one who signed in", { ...actingToken(), sub: "u-per" }],
    ["has lost who signed in", { ...actingToken(), sub: undefined }],
    ["is not well-formed", { ...actingToken(), impersonation: { adminId: "u-kari" } }],
  ])("is nobody's when the claim to be acting as a user %s", async (_what, token) => {
    expect(await sessionFor(token)).toBeNull();
  });

  it("is nobody's without a session cookie", async () => {
    expect(await auth()).toBeNull();
  });
});

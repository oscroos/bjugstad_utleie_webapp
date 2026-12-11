import { beforeEach, describe, expect, it, vi } from "vitest";

// The real sign-in configuration (lib/auth.ts) behind the real session
// endpoint, with a made-up database. It covers what the session token may be
// made to say: by a browser that sends its own data with an update, and by an
// administrator who acts as another user. Nothing here talks to a network.

const db = vi.hoisted(() => {
  process.env.AUTH_SECRET = "test-secret-only-used-by-this-test-file";
  process.env.AUTH_URL = "http://localhost:3000";
  process.env.AUTH_VIPPS_ID = "test";
  process.env.AUTH_VIPPS_SECRET = "test";
  process.env.AUTH_VIPPS_ISSUER = "https://vipps.example.test/";
  return {
    users: new Map<string, Record<string, unknown>>(),
    accesses: new Map<string, Array<Record<string, unknown>>>(),
    auditLog: [] as AuditRow[],
    /** How many times the database has been asked for something. */
    calls: 0,
    /** Every call fails, as when the database cannot be reached. */
    down: false,
    /** Only writing to the activity log fails. */
    logDown: false,
  };
});

vi.mock("@/lib/prisma", () => {
  async function call<T>(run: () => T): Promise<T> {
    db.calls += 1;
    if (db.down) throw new Error("Can't reach database server (made up)");
    return run();
  }
  return {
    prisma: {
      user: {
        findUnique: ({ where }: { where: { id: string } }) => call(() => db.users.get(where.id) ?? null),
      },
      userCustomerAccess: {
        findMany: ({ where }: { where: { userId: string } }) => call(() => db.accesses.get(where.userId) ?? []),
      },
      auditLog: {
        create: ({ data }: { data: AuditRow }) =>
          call(() => {
            if (db.logDown) throw new Error("activity log unavailable (made up)");
            db.auditLog.push(data);
            return data;
          }),
      },
    },
  };
});

import { decode, encode } from "next-auth/jwt";
import { NextRequest } from "next/server";
import { handlers } from "@/lib/auth";
import { IMPERSONATION_MAX_MINUTES } from "@/lib/impersonation";

const ORIGIN = "http://localhost:3000";
const SESSION_COOKIE = "authjs.session-token";
const CSRF_COOKIE = "authjs.csrf-token";
const SECRET = process.env.AUTH_SECRET as string;

/** A row written to the activity log. */
type AuditRow = {
  userId: string | null;
  action: string;
  entityType?: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
};

/** What a token and a session say about the administrator who is acting as the user. */
type Acting = {
  adminId: string;
  adminName: string | null;
  startedAt: string;
  expiresAt: string;
  adminDevBypass?: boolean;
};

type User = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: "super_admin" | "customer";
  acceptedTerms: boolean;
  acceptedTermsVersion: string | null;
  lastLoginAt: Date | null;
  createdAt: Date;
};

function user(id: string, name: string, role: User["role"], overrides: Partial<User> = {}): User {
  return {
    id,
    name,
    email: `${id}@example.test`,
    phone: `+47900000${id.length}${name.length}`,
    role,
    acceptedTerms: true,
    acceptedTermsVersion: "v1",
    lastLoginAt: new Date("2026-01-05T08:00:00Z"),
    createdAt: new Date("2025-06-01T08:00:00Z"),
    ...overrides,
  };
}

const kari = user("u-kari", "Kari Admin", "super_admin");
const per = user("u-per", "Per Admin", "super_admin");
const ola = user("u-ola", "Ola Kunde", "customer");
const nina = user("u-nina", "Nina Ny", "customer", { acceptedTerms: false, acceptedTermsVersion: null, lastLoginAt: null });

const olaAccesses = [{ customerId: 42, role: "admin", customer: { name: "Demo Entreprenør AS", customer_number: 1042 } }];

beforeEach(() => {
  db.users = new Map([kari, per, ola, nina].map((entry) => [entry.id, { ...entry }]));
  db.accesses = new Map([[ola.id, olaAccesses]]);
  db.auditLog = [];
  db.calls = 0;
  db.down = false;
  db.logDown = false;
});

/** The session token as it is after sign-in. */
function tokenFor(entry: User, extra: Record<string, unknown> = {}) {
  return {
    sub: entry.id,
    uid: entry.id,
    name: entry.name,
    email: entry.email,
    phone: entry.phone,
    role: entry.role,
    acceptedTerms: entry.acceptedTerms,
    acceptedTermsVersion: entry.acceptedTermsVersion,
    lastLoginAt: entry.lastLoginAt?.toISOString() ?? null,
    accesses: db.accesses.get(entry.id) ?? [],
    devBypass: false,
    ...extra,
  };
}

function cookieFor(token: Record<string, unknown>) {
  return encode({ token, secret: SECRET, salt: SESSION_COOKIE });
}

/** The token of an administrator who is acting as a user, as the app would have written it. */
function actingToken(admin: User, target: User, claim: Record<string, unknown> = {}) {
  return {
    ...tokenFor(target),
    sub: admin.id,
    impersonation: {
      adminId: admin.id,
      adminName: admin.name,
      startedAt: new Date(Date.now() - 5 * 60_000).toISOString(),
      expiresAt: new Date(Date.now() + 55 * 60_000).toISOString(),
      adminDevBypass: false,
      ...claim,
    },
  };
}

function cookiesOf(response: Response) {
  const jar = new Map<string, string>();
  for (const line of response.headers.getSetCookie()) {
    const [pair] = line.split(";");
    const at = pair.indexOf("=");
    jar.set(pair.slice(0, at), pair.slice(at + 1));
  }
  return jar;
}

type Outcome = {
  /** What the endpoint answered: the session, or null when nobody is signed in. */
  session: { user?: Record<string, unknown>; impersonation?: Acting } | null;
  /** The token in the cookie the endpoint handed back, or null when it handed none back. */
  token: (Record<string, unknown> & { impersonation?: Acting }) | null;
  /** The endpoint told the browser to drop its session cookie. */
  signedOut: boolean;
};

async function outcomeOf(response: Response): Promise<Outcome> {
  const body = (await response.json()) as Outcome["session"];
  const jar = cookiesOf(response);
  const issued = jar.get(SESSION_COOKIE);
  return {
    session: body && body.user ? body : null,
    token: issued ? ((await decode({ token: issued, secret: SECRET, salt: SESSION_COOKIE })) as Outcome["token"]) : null,
    signedOut: jar.has(SESSION_COOKIE) && !issued,
  };
}

/** What every page load does: read the session. */
async function readSession(sessionCookie: string) {
  const response = await handlers.GET(
    new NextRequest(`${ORIGIN}/api/auth/session`, { headers: { cookie: `${SESSION_COOKIE}=${sessionCookie}` } }),
  );
  return outcomeOf(response);
}

async function csrf() {
  const response = await handlers.GET(new NextRequest(`${ORIGIN}/api/auth/csrf`));
  const { csrfToken } = (await response.json()) as { csrfToken: string };
  return { csrfToken, csrfCookie: cookiesOf(response).get(CSRF_COOKIE) as string };
}

/** What the browser's `update(data)` does: post the data to the session endpoint. `data` can be anything. */
async function updateSession(sessionCookie: string, data: unknown) {
  const { csrfToken, csrfCookie } = await csrf();
  const response = await handlers.POST(
    new NextRequest(`${ORIGIN}/api/auth/session`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: `${CSRF_COOKIE}=${csrfCookie}; ${SESSION_COOKIE}=${sessionCookie}`,
      },
      body: JSON.stringify({ csrfToken, data }),
    }),
  );
  return outcomeOf(response);
}

async function signOut(sessionCookie: string) {
  const { csrfToken, csrfCookie } = await csrf();
  return handlers.POST(
    new NextRequest(`${ORIGIN}/api/auth/signout`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-auth-return-redirect": "1",
        cookie: `${CSRF_COOKIE}=${csrfCookie}; ${SESSION_COOKIE}=${sessionCookie}`,
      },
      body: JSON.stringify({ csrfToken }),
    }),
  );
}

const start = (userId: string) => ({ impersonation: { action: "start", userId } });
const stop = { impersonation: { action: "stop" } };

describe("a session update sent by the browser", () => {
  it("cannot change the role, the accesses or anything else the token says", async () => {
    const result = await updateSession(await cookieFor(tokenFor(ola)), {
      user: {
        id: kari.id,
        role: "super_admin",
        name: "Noen Andre",
        devBypass: true,
        accesses: [{ customerId: 7, role: "admin" }],
      },
      acceptedTerms: false,
      uid: kari.id,
      sub: kari.id,
      impersonation: { adminId: kari.id, adminName: "Kari", startedAt: "2026-01-01", expiresAt: "2999-01-01", adminDevBypass: true },
    });

    expect(result.session?.user).toMatchObject({
      id: ola.id,
      role: "customer",
      name: "Ola Kunde",
      devBypass: false,
      acceptedTerms: true,
      accesses: olaAccesses,
    });
    expect(result.session?.impersonation).toBeUndefined();
    expect(result.token).toMatchObject({ sub: ola.id, uid: ola.id, role: "customer", devBypass: false });
    expect(result.token?.impersonation).toBeUndefined();
  });

  it("reads the user again from the database, as after accepting the terms", async () => {
    const cookie = await cookieFor(tokenFor(nina));
    // What the onboarding route writes when the user accepts.
    db.users.set(nina.id, {
      ...nina,
      acceptedTerms: true,
      acceptedTermsVersion: "v1",
      lastLoginAt: new Date("2026-02-01T09:30:00Z"),
    });
    db.accesses.set(nina.id, olaAccesses);

    // The onboarding page sends these along; they are not what counts.
    const result = await updateSession(cookie, { acceptedTerms: true, acceptedTermsVersion: "v9", lastLoginAt: "2000-01-01" });

    expect(result.session?.user).toMatchObject({
      id: nina.id,
      acceptedTerms: true,
      acceptedTermsVersion: "v1",
      lastLoginAt: "2026-02-01T09:30:00.000Z",
      accesses: olaAccesses,
    });
  });

  it("cannot claim that the terms are accepted", async () => {
    const result = await updateSession(await cookieFor(tokenFor(nina)), { acceptedTerms: true });
    expect(result.session?.user).toMatchObject({ acceptedTerms: false, acceptedTermsVersion: null });
  });

  it("signs out a user who has been deleted", async () => {
    const cookie = await cookieFor(tokenFor(ola));
    db.users.delete(ola.id);

    const result = await updateSession(cookie, {});
    expect(result).toEqual({ session: null, token: null, signedOut: true });
  });

  it("keeps the session as it was when the database cannot be reached", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    db.down = true;

    const result = await updateSession(await cookieFor(tokenFor(ola)), { user: { role: "super_admin" } });

    expect(result.signedOut).toBe(false);
    expect(result.session?.user).toMatchObject({ id: ola.id, role: "customer" });
    // The error message may contain user data, so only its kind is logged.
    expect(JSON.stringify(consoleError.mock.calls)).not.toContain("made up");
    consoleError.mockRestore();
  });

  it("reads the session without asking the database", async () => {
    const result = await readSession(await cookieFor(tokenFor(ola)));
    expect(result.session?.user).toMatchObject({ id: ola.id, role: "customer" });
    expect(db.calls).toBe(0);
  });
});

describe("starting to act as another user", () => {
  it("gives an administrator the user's id, role and accesses, and logs it", async () => {
    const result = await updateSession(await cookieFor(tokenFor(kari)), start(ola.id));

    expect(result.session?.user).toMatchObject({
      id: ola.id,
      name: "Ola Kunde",
      email: ola.email,
      role: "customer",
      accesses: olaAccesses,
      devBypass: false,
    });
    expect(result.session?.impersonation).toEqual({
      adminId: kari.id,
      adminName: "Kari Admin",
      startedAt: expect.any(String),
      expiresAt: expect.any(String),
    });
    const { startedAt, expiresAt } = result.session?.impersonation as Acting;
    expect(Date.parse(expiresAt) - Date.parse(startedAt)).toBe(IMPERSONATION_MAX_MINUTES * 60_000);

    // `sub` still says who really signed in.
    expect(result.token).toMatchObject({ sub: kari.id, uid: ola.id, role: "customer" });

    expect(db.auditLog).toEqual([
      {
        userId: kari.id,
        action: "impersonation.start",
        entityType: "User",
        entityId: ola.id,
        metadata: { actingAs: { id: ola.id, name: "Ola Kunde" }, startedAt, expiresAt },
      },
    ]);
  });

  it("works for a user who has not been through onboarding, without changing anything about them", async () => {
    const before = { ...db.users.get(nina.id) };
    const result = await updateSession(await cookieFor(tokenFor(kari)), start(nina.id));

    expect(result.session?.user).toMatchObject({ id: nina.id, acceptedTerms: false, lastLoginAt: null, accesses: [] });
    expect(result.session?.impersonation?.adminId).toBe(kari.id);
    expect(db.users.get(nina.id)).toEqual(before);
  });

  it("is refused for a customer, who stays who they are", async () => {
    const result = await updateSession(await cookieFor(tokenFor(ola)), start(nina.id));

    expect(result.session?.user).toMatchObject({ id: ola.id, role: "customer" });
    expect(result.session?.impersonation).toBeUndefined();
    expect(db.auditLog).toEqual([]);
  });

  it("goes by the role in the database, not the one in the token", async () => {
    // Kari's token still says administrator, but the role has been taken away.
    const cookie = await cookieFor(tokenFor(kari));
    db.users.set(kari.id, { ...kari, role: "customer" });

    const result = await updateSession(cookie, start(ola.id));

    expect(result.session?.user).toMatchObject({ id: kari.id, role: "customer" });
    expect(result.session?.impersonation).toBeUndefined();
    expect(db.auditLog).toEqual([]);
  });

  it.each([
    ["another administrator", per.id],
    ["themselves", kari.id],
    ["a user who does not exist", "u-finnes-ikke"],
    ["something that is not a user id", "../../etc"],
  ])("is refused for %s", async (_what, userId) => {
    const result = await updateSession(await cookieFor(tokenFor(kari)), start(userId));

    expect(result.session?.user).toMatchObject({ id: kari.id, role: "super_admin" });
    expect(result.session?.impersonation).toBeUndefined();
    expect(db.auditLog).toEqual([]);
  });

  it("does not happen when it cannot be logged", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    db.logDown = true;

    const result = await updateSession(await cookieFor(tokenFor(kari)), start(ola.id));

    expect(result.session?.user).toMatchObject({ id: kari.id, role: "super_admin" });
    expect(result.session?.impersonation).toBeUndefined();
    consoleError.mockRestore();
  });

  it("is not followed while already acting as someone", async () => {
    const result = await updateSession(await cookieFor(actingToken(kari, ola)), start(nina.id));

    expect(result.session?.user?.id).toBe(ola.id);
    expect(result.session?.impersonation?.adminId).toBe(kari.id);
    expect(db.auditLog).toEqual([]);
  });

  it("remembers that the administrator used the development login, and drops it for the user", async () => {
    const result = await updateSession(await cookieFor(tokenFor(kari, { devBypass: true })), start(ola.id));

    expect(result.session?.user?.devBypass).toBe(false);
    expect(result.token?.impersonation?.adminDevBypass).toBe(true);
    // Not something the browser needs to know.
    expect(result.session?.impersonation).not.toHaveProperty("adminDevBypass");
  });
});

describe("while acting as another user", () => {
  it("reads the session as that user, without asking the database", async () => {
    const result = await readSession(await cookieFor(actingToken(kari, ola)));

    expect(result.session?.user).toMatchObject({ id: ola.id, role: "customer" });
    expect(result.session?.impersonation?.adminId).toBe(kari.id);
    expect(result.token).toMatchObject({ sub: kari.id, uid: ola.id });
    expect(db.calls).toBe(0);
  });

  it("brings the user's fields up to date on an update", async () => {
    const cookie = await cookieFor(actingToken(kari, ola));
    db.users.set(ola.id, { ...ola, name: "Ola Nytt Navn" });
    db.accesses.set(ola.id, []);

    const result = await updateSession(cookie, {});

    expect(result.session?.user).toMatchObject({ id: ola.id, name: "Ola Nytt Navn", accesses: [] });
    expect(result.session?.impersonation?.adminId).toBe(kari.id);
  });

  it.each([
    ["the user has been deleted", () => db.users.delete(ola.id)],
    ["the user has been made an administrator", () => db.users.set(ola.id, { ...ola, role: "super_admin" })],
    ["the administrator's role has been taken away", () => db.users.set(kari.id, { ...kari, role: "customer" })],
  ])("ends on an update when %s", async (_what, change) => {
    const cookie = await cookieFor(actingToken(kari, ola));
    change();

    const result = await updateSession(cookie, {});

    expect(result.session?.user?.id).toBe(kari.id);
    expect(result.session?.impersonation).toBeUndefined();
    expect(result.token?.impersonation).toBeUndefined();
  });
});

describe("no longer acting as another user", () => {
  it("makes the session the administrator's again, from the database, and logs it", async () => {
    const acting = actingToken(kari, ola);
    db.users.set(kari.id, { ...kari, name: "Kari Admin Hansen" });

    const result = await updateSession(await cookieFor(acting), stop);

    expect(result.session?.user).toMatchObject({
      id: kari.id,
      name: "Kari Admin Hansen",
      email: kari.email,
      role: "super_admin",
      accesses: [],
    });
    expect(result.session?.impersonation).toBeUndefined();
    expect(result.token).toMatchObject({ sub: kari.id, uid: kari.id, role: "super_admin" });
    expect(result.token?.impersonation).toBeUndefined();

    expect(db.auditLog).toEqual([
      {
        userId: kari.id,
        action: "impersonation.stop",
        entityType: "User",
        entityId: ola.id,
        metadata: {
          actingAs: { id: ola.id, name: "Ola Kunde" },
          startedAt: acting.impersonation.startedAt,
          expiresAt: acting.impersonation.expiresAt,
        },
      },
    ]);
  });

  it("still ends when the end cannot be logged", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    db.logDown = true;

    const result = await updateSession(await cookieFor(actingToken(kari, ola)), stop);

    expect(result.session?.user?.id).toBe(kari.id);
    expect(result.session?.impersonation).toBeUndefined();
    consoleError.mockRestore();
  });

  it("ends by itself when the time is up, the next time the session is read", async () => {
    const expired = actingToken(kari, ola, { expiresAt: new Date(Date.now() - 1000).toISOString() });

    const result = await readSession(await cookieFor(expired));

    expect(result.session?.user).toMatchObject({ id: kari.id, role: "super_admin" });
    expect(result.session?.impersonation).toBeUndefined();
    expect(result.token).toMatchObject({ sub: kari.id, uid: kari.id });
    expect(result.token?.impersonation).toBeUndefined();
    // Reading can happen many times before the cookie is replaced: the end is logged when it is asked for.
    expect(db.auditLog).toEqual([]);
  });

  it("logs the end once when it is asked for after the time is up", async () => {
    const expired = actingToken(kari, ola, { expiresAt: new Date(Date.now() - 1000).toISOString() });

    const result = await updateSession(await cookieFor(expired), stop);

    expect(result.session?.user?.id).toBe(kari.id);
    expect(db.auditLog.map((entry) => entry.action)).toEqual(["impersonation.stop"]);
  });

  it("lets the administrator go straight on to another user after the time is up", async () => {
    const expired = actingToken(kari, ola, { expiresAt: new Date(Date.now() - 1000).toISOString() });

    const result = await updateSession(await cookieFor(expired), start(nina.id));

    expect(result.session?.user?.id).toBe(nina.id);
    expect(result.session?.impersonation?.adminId).toBe(kari.id);
    expect(db.auditLog.map((entry) => [entry.action, entry.entityId])).toEqual([["impersonation.start", nina.id]]);
  });

  it("signs out when the administrator has been deleted in the meantime", async () => {
    const cookie = await cookieFor(actingToken(kari, ola));
    db.users.delete(kari.id);

    const result = await updateSession(cookie, stop);
    expect(result).toEqual({ session: null, token: null, signedOut: true });
  });

  it("keeps acting, rather than signing out, when the database cannot be reached", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const cookie = await cookieFor(actingToken(kari, ola));
    db.down = true;

    const result = await updateSession(cookie, stop);

    expect(result.signedOut).toBe(false);
    expect(result.session?.user?.id).toBe(ola.id);
    expect(result.session?.impersonation?.adminId).toBe(kari.id);
    consoleError.mockRestore();
  });

  it("logs the end when the administrator signs out while acting as a user", async () => {
    await signOut(await cookieFor(actingToken(kari, ola)));

    expect(db.auditLog).toMatchObject([
      { userId: kari.id, action: "impersonation.stop", entityId: ola.id },
    ]);
  });

  it("logs nothing about acting as a user at an ordinary sign-out", async () => {
    await signOut(await cookieFor(tokenFor(ola)));
    expect(db.auditLog).toEqual([]);
  });
});

describe("a token whose claim to be acting as a user does not add up", () => {
  it.each([
    ["names another administrator than the one who signed in", { ...actingToken(kari, ola), sub: per.id }],
    ["has lost who signed in", { ...actingToken(kari, ola), sub: undefined }],
    ["is not well-formed", { ...tokenFor(ola), sub: kari.id, impersonation: { adminId: kari.id } }],
  ])("signs out when it %s", async (_what, token) => {
    const result = await readSession(await cookieFor(token));
    expect(result).toEqual({ session: null, token: null, signedOut: true });
  });
});

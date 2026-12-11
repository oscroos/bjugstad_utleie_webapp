import { beforeEach, describe, expect, it, vi } from "vitest";

// The routes an administrator uses to start and stop acting as another user
// (app/api/impersonation), with the real sign-in library behind them, a made-up
// database, and a made-up browser that only keeps cookies.

const world = vi.hoisted(() => {
  process.env.AUTH_SECRET = "test-secret-only-used-by-this-test-file";
  process.env.AUTH_URL = "http://localhost:3000";
  process.env.AUTH_VIPPS_ID = "test";
  process.env.AUTH_VIPPS_SECRET = "test";
  process.env.AUTH_VIPPS_ISSUER = "https://vipps.example.test/";
  return {
    users: new Map<string, Record<string, unknown>>(),
    auditLog: [] as AuditRow[],
    down: false,
    /** The browser's cookies. */
    cookies: new Map<string, string>(),
  };
});

vi.mock("@/lib/prisma", () => {
  async function call<T>(run: () => T): Promise<T> {
    if (world.down) throw new Error("Can't reach database server (made up)");
    return run();
  }
  return {
    prisma: {
      user: { findUnique: ({ where }: { where: { id: string } }) => call(() => world.users.get(where.id) ?? null) },
      userCustomerAccess: { findMany: () => call(() => []) },
      auditLog: {
        create: ({ data }: { data: AuditRow }) =>
          call(() => {
            world.auditLog.push(data);
            return data;
          }),
      },
    },
  };
});

// What Next.js gives a route handler: the request's headers, and the cookies to set on the answer.
vi.mock("next/headers", () => ({
  headers: async () =>
    new Headers({
      host: "localhost:3000",
      "x-forwarded-proto": "http",
      cookie: [...world.cookies].map(([name, value]) => `${name}=${value}`).join("; "),
    }),
  cookies: async () => ({
    get: (name: string) => (world.cookies.has(name) ? { name, value: world.cookies.get(name) } : undefined),
    set: (name: string, value: string, options?: { maxAge?: number }) => {
      if (!value || options?.maxAge === 0) world.cookies.delete(name);
      else world.cookies.set(name, value);
    },
    delete: (name: string) => world.cookies.delete(name),
  }),
}));

import { decode, encode } from "next-auth/jwt";
import { DELETE, POST } from "@/app/api/impersonation/route";

const SESSION_COOKIE = "authjs.session-token";
const SECRET = process.env.AUTH_SECRET as string;

/** A row written to the activity log. */
type AuditRow = { userId: string | null; action: string; entityId?: string };

const kari = { id: "u-kari", name: "Kari Admin", email: "kari@example.test", role: "super_admin", acceptedTerms: true };
const per = { id: "u-per", name: "Per Admin", email: "per@example.test", role: "super_admin", acceptedTerms: true };
const ola = { id: "u-ola", name: "Ola Kunde", email: "ola@example.test", role: "customer", acceptedTerms: true };

beforeEach(() => {
  world.users = new Map([kari, per, ola].map((entry) => [entry.id, { ...entry }]));
  world.auditLog = [];
  world.down = false;
  world.cookies = new Map();
});

/** Signs the made-up browser in as a user. */
async function signedInAs(entry: typeof kari) {
  const token = { sub: entry.id, uid: entry.id, name: entry.name, email: entry.email, role: entry.role, acceptedTerms: true, accesses: [] };
  world.cookies.set(SESSION_COOKIE, await encode({ token, secret: SECRET, salt: SESSION_COOKIE }));
}

/** Who the browser's session cookie says it is. */
async function browserToken() {
  const cookie = world.cookies.get(SESSION_COOKIE);
  return cookie ? ((await decode({ token: cookie, secret: SECRET, salt: SESSION_COOKIE })) as Record<string, unknown>) : null;
}

function request(method: "POST" | "DELETE", body?: unknown, headers: Record<string, string> = {}) {
  return new Request("http://localhost:3000/api/impersonation", {
    method,
    headers: { "content-type": "application/json", "sec-fetch-site": "same-origin", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function answer(response: Response) {
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

describe("POST /api/impersonation", () => {
  it("makes the administrator's browser act as the user", async () => {
    await signedInAs(kari);

    const result = await answer(await POST(request("POST", { userId: ola.id })));

    expect(result).toEqual({ status: 200, body: { ok: true, expiresAt: expect.any(String) } });
    expect(await browserToken()).toMatchObject({
      sub: kari.id,
      uid: ola.id,
      role: "customer",
      name: "Ola Kunde",
      impersonation: { adminId: kari.id, adminName: "Kari Admin" },
    });
    expect(world.auditLog.map((entry) => [entry.userId, entry.action, entry.entityId])).toEqual([
      [kari.id, "impersonation.start", ola.id],
    ]);
  });

  it("tells a customer that only administrators can, and changes nothing", async () => {
    await signedInAs(ola);
    const before = world.cookies.get(SESSION_COOKIE);

    const result = await answer(await POST(request("POST", { userId: kari.id })));

    expect(result).toEqual({
      status: 403,
      body: { error: "Bare administratorer kan opptre som en annen bruker." },
    });
    expect(world.cookies.get(SESSION_COOKIE)).toBe(before);
    expect(world.auditLog).toEqual([]);
  });

  it.each([
    ["another administrator", { userId: per.id }, 403, "Du kan ikke opptre som en annen administrator."],
    ["themselves", { userId: kari.id }, 400, "Du kan ikke opptre som deg selv."],
    ["a user who is gone", { userId: "u-borte" }, 404, "Brukeren finnes ikke lenger."],
    ["no user at all", {}, 400, "Ugyldig bruker-id."],
    ["something that is not a user id", { userId: "u ola; --" }, 400, "Ugyldig bruker-id."],
  ])("refuses %s with a reason", async (_what, body, status, error) => {
    await signedInAs(kari);

    const result = await answer(await POST(request("POST", body)));

    expect(result).toEqual({ status, body: { error } });
    expect((await browserToken())?.impersonation).toBeUndefined();
    expect(world.auditLog).toEqual([]);
  });

  it("refuses to start while already acting as someone", async () => {
    await signedInAs(kari);
    await POST(request("POST", { userId: ola.id }));

    const result = await answer(await POST(request("POST", { userId: per.id })));

    expect(result.status).toBe(409);
    expect((await browserToken())?.uid).toBe(ola.id);
  });

  it("refuses when nobody is signed in", async () => {
    const result = await answer(await POST(request("POST", { userId: ola.id })));
    expect(result.status).toBe(401);
  });

  it.each(["cross-site", "same-site"])("refuses a request made from another site (%s)", async (site) => {
    await signedInAs(kari);

    const result = await answer(await POST(request("POST", { userId: ola.id }, { "sec-fetch-site": site })));

    expect(result.status).toBe(403);
    expect((await browserToken())?.impersonation).toBeUndefined();
    expect(world.auditLog).toEqual([]);
  });

  it("answers with an error, and changes nothing, when the database cannot be reached", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    await signedInAs(kari);
    world.down = true;

    const result = await answer(await POST(request("POST", { userId: ola.id })));

    expect(result.status).toBe(500);
    expect((await browserToken())?.uid).toBe(kari.id);
    consoleError.mockRestore();
  });
});

describe("DELETE /api/impersonation", () => {
  it("makes the browser the administrator's again", async () => {
    await signedInAs(kari);
    await POST(request("POST", { userId: ola.id }));

    const result = await answer(await DELETE(request("DELETE")));

    expect(result).toEqual({ status: 200, body: { ok: true, signedOut: false } });
    const token = await browserToken();
    expect(token).toMatchObject({ sub: kari.id, uid: kari.id, role: "super_admin", name: "Kari Admin" });
    expect(token?.impersonation).toBeUndefined();
    expect(world.auditLog.map((entry) => entry.action)).toEqual(["impersonation.start", "impersonation.stop"]);
  });

  it("is harmless when the session is not acting as anyone", async () => {
    await signedInAs(ola);

    const result = await answer(await DELETE(request("DELETE")));

    expect(result).toEqual({ status: 200, body: { ok: true, signedOut: false } });
    expect(await browserToken()).toMatchObject({ uid: ola.id, role: "customer" });
    expect(world.auditLog).toEqual([]);
  });

  it("signs the browser out when the administrator has been deleted in the meantime", async () => {
    await signedInAs(kari);
    await POST(request("POST", { userId: ola.id }));
    world.users.delete(kari.id);

    const result = await answer(await DELETE(request("DELETE")));

    expect(result).toEqual({ status: 200, body: { ok: true, signedOut: true } });
    expect(await browserToken()).toBeNull();
  });

  it("says so when it could not end", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    await signedInAs(kari);
    await POST(request("POST", { userId: ola.id }));
    world.down = true;

    const result = await answer(await DELETE(request("DELETE")));

    expect(result).toEqual({ status: 500, body: { error: "Kunne ikke avslutte. Prøv igjen." } });
    expect((await browserToken())?.uid).toBe(ola.id);
    consoleError.mockRestore();
  });

  it("refuses a request made from another site, and when nobody is signed in", async () => {
    expect((await answer(await DELETE(request("DELETE")))).status).toBe(401);
    await signedInAs(kari);
    expect((await answer(await DELETE(request("DELETE", undefined, { "sec-fetch-site": "cross-site" })))).status).toBe(403);
  });
});

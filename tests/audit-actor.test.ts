import { describe, expect, it, vi } from "vitest";

// Who an activity log entry is logged on (writeAuditLog in lib/access.ts):
// the signed-in user, or the administrator who was acting as that user.

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  createAuditLog: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ auth: mocks.auth }));
vi.mock("@/lib/prisma", () => ({ prisma: { auditLog: { create: mocks.createAuditLog } } }));

import { writeAuditLog } from "@/lib/access";

const entry = { customerId: 42, action: "call_off.sign", entityType: "CallOff", entityId: "c1" };

/** The row that was written to the log. */
function written() {
  expect(mocks.createAuditLog).toHaveBeenCalledTimes(1);
  return mocks.createAuditLog.mock.calls[0][0].data as { userId: string | null; metadata?: Record<string, unknown> };
}

describe("who an activity log entry is logged on", () => {
  it("is the signed-in user", async () => {
    mocks.auth.mockResolvedValue({ user: { id: "u-ola", name: "Ola Kunde", role: "customer" } });

    await writeAuditLog({ ...entry, userId: "u-ola" });

    expect(written()).toMatchObject({ userId: "u-ola", customerId: 42, action: "call_off.sign" });
    expect(written().metadata).toBeUndefined();
  });

  it("is the administrator when they act as the user, with a note of whom they acted as", async () => {
    mocks.auth.mockResolvedValue({
      user: { id: "u-ola", name: "Ola Kunde", role: "customer" },
      impersonation: { adminId: "u-kari", adminName: "Kari Admin", startedAt: "", expiresAt: "" },
    });

    await writeAuditLog({ ...entry, userId: "u-ola", metadata: { note: "x" }, changes: [{ label: "Status", from: "A", to: "B" }] });

    expect(written()).toMatchObject({
      userId: "u-kari",
      metadata: {
        note: "x",
        actingAs: { id: "u-ola", name: "Ola Kunde" },
        changes: [{ label: "Status", from: "A", to: "B" }],
      },
    });
  });

  it("is the administrator also when the time ran out while the request was being handled", async () => {
    // The route read the session as Ola; by now the session is Kari's own again.
    mocks.auth.mockResolvedValue({ user: { id: "u-kari", name: "Kari Admin", role: "super_admin" } });

    await writeAuditLog({ ...entry, userId: "u-ola" });

    expect(written()).toMatchObject({ userId: "u-kari", metadata: { actingAs: { id: "u-ola", name: null } } });
  });

  it("is left alone for an administrator's own actions", async () => {
    mocks.auth.mockResolvedValue({ user: { id: "u-kari", name: "Kari Admin", role: "super_admin" } });

    await writeAuditLog({ ...entry, userId: "u-kari" });

    expect(written().userId).toBe("u-kari");
    expect(written().metadata).toBeUndefined();
  });

  it("is nobody for an entry from an integration call, which has no session", async () => {
    await writeAuditLog(entry);

    expect(written().userId).toBeNull();
    expect(mocks.auth).not.toHaveBeenCalled();
  });

  it("is the given user when the session cannot be read", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.auth.mockRejectedValue(new Error("no request"));

    await writeAuditLog({ ...entry, userId: "u-ola" });

    expect(written().userId).toBe("u-ola");
    consoleError.mockRestore();
  });

  it("is the given user when a customer's session names someone else", async () => {
    // Not something the routes do, but it must never turn into an entry on the wrong person.
    mocks.auth.mockResolvedValue({ user: { id: "u-nina", name: "Nina", role: "customer" } });

    await writeAuditLog({ ...entry, userId: "u-ola" });

    expect(written().userId).toBe("u-ola");
    expect(written().metadata).toBeUndefined();
  });
});

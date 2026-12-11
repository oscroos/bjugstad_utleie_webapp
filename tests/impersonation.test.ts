import { describe, expect, it } from "vitest";
import {
  IMPERSONATION_REFUSALS,
  checkImpersonationStart,
  claimMatchesToken,
  hasImpersonationClaim,
  isImpersonationOver,
  isUserId,
  parseImpersonationCommand,
  readImpersonationClaim,
  sessionImpersonation,
} from "@/lib/impersonation";

// The rules for acting as another user ("opptre som bruker"), on their own.
// How they are applied to a session is covered by tests/auth-session.test.ts.

const admin = { id: "u-kari", role: "super_admin" };
const otherAdmin = { id: "u-per", role: "super_admin" };
const customer = { id: "u-ola", role: "customer" };

const claim = {
  adminId: "u-kari",
  adminName: "Kari Admin",
  startedAt: "2026-12-10T10:00:00.000Z",
  expiresAt: "2026-12-10T11:00:00.000Z",
  adminDevBypass: false,
};

describe("who may act as whom", () => {
  it("lets an administrator act as a customer", () => {
    expect(checkImpersonationStart({ actor: admin, target: customer, alreadyActing: false })).toBeNull();
  });

  it.each([
    ["a customer", { actor: customer, target: { id: "u-nina", role: "customer" }, alreadyActing: false }, "not_admin"],
    ["someone who no longer exists", { actor: null, target: customer, alreadyActing: false }, "not_admin"],
    ["a user without a role", { actor: { id: "u-x", role: null }, target: customer, alreadyActing: false }, "not_admin"],
  ] as const)("refuses %s", (_what, input, refusal) => {
    expect(checkImpersonationStart(input)).toBe(refusal);
  });

  it.each([
    ["a user who does not exist", null, "target_missing"],
    ["themselves", admin, "self"],
    ["another administrator", otherAdmin, "target_is_admin"],
  ] as const)("refuses an administrator who wants to act as %s", (_what, target, refusal) => {
    expect(checkImpersonationStart({ actor: admin, target, alreadyActing: false })).toBe(refusal);
  });

  it("refuses to start while already acting as someone", () => {
    expect(checkImpersonationStart({ actor: admin, target: customer, alreadyActing: true })).toBe("already_active");
  });

  it("does not tell someone who is not an administrator whether a user exists", () => {
    expect(checkImpersonationStart({ actor: customer, target: null, alreadyActing: false })).toBe("not_admin");
  });

  it("has a message and a status for every refusal", () => {
    for (const { status, message } of Object.values(IMPERSONATION_REFUSALS)) {
      expect(status).toBeGreaterThanOrEqual(400);
      expect(message.length).toBeGreaterThan(10);
    }
  });
});

describe("a request sent with a session update", () => {
  it("reads a start and a stop", () => {
    expect(parseImpersonationCommand({ impersonation: { action: "start", userId: "cm4abc123" } })).toEqual({
      action: "start",
      userId: "cm4abc123",
    });
    expect(parseImpersonationCommand({ impersonation: { action: "stop", userId: "ignored" } })).toEqual({ action: "stop" });
  });

  it.each([
    ["nothing", undefined],
    ["null", null],
    ["text", "start"],
    ["a list", [{ impersonation: { action: "stop" } }]],
    ["other session fields", { user: { role: "super_admin" } }],
    ["a claim instead of a request", { impersonation: claim }],
    ["a start without a user", { impersonation: { action: "start" } }],
    ["a start with a user id that is not text", { impersonation: { action: "start", userId: { id: "u-ola" } } }],
    ["a start with a strange user id", { impersonation: { action: "start", userId: "u-ola' OR 1=1" } }],
    ["a start with a very long user id", { impersonation: { action: "start", userId: "a".repeat(65) } }],
    ["an unknown action", { impersonation: { action: "extend" } }],
  ])("ignores %s", (_what, data) => {
    expect(parseImpersonationCommand(data)).toBeNull();
  });

  it("knows what a user id looks like", () => {
    expect(isUserId("cm4z1x2y30000abcdefghijkl")).toBe(true);
    expect(isUserId("")).toBe(false);
    expect(isUserId("a b")).toBe(false);
    expect(isUserId(42)).toBe(false);
  });
});

describe("the claim on a session token", () => {
  it("is read when it is well-formed", () => {
    expect(readImpersonationClaim({ uid: "u-ola", impersonation: claim })).toEqual(claim);
    expect(readImpersonationClaim({ impersonation: { ...claim, adminName: null } })?.adminName).toBeNull();
  });

  it.each([
    ["missing", { uid: "u-ola" }],
    ["null", { impersonation: null }],
    ["text", { impersonation: "u-kari" }],
    ["without an administrator", { impersonation: { ...claim, adminId: "" } }],
    ["with a name that is not text", { impersonation: { ...claim, adminName: 7 } }],
    ["without an end", { impersonation: { ...claim, expiresAt: undefined } }],
    ["with an end that is not a time", { impersonation: { ...claim, expiresAt: "snart" } }],
    ["without the development login flag", { impersonation: { ...claim, adminDevBypass: undefined } }],
  ])("is not read when it is %s", (_what, token) => {
    expect(readImpersonationClaim(token)).toBeNull();
  });

  it("tells a token with something under `impersonation` from one without", () => {
    expect(hasImpersonationClaim({ impersonation: { adminId: "x" } })).toBe(true);
    expect(hasImpersonationClaim({ impersonation: "anything" })).toBe(true);
    expect(hasImpersonationClaim({ impersonation: null })).toBe(false);
    expect(hasImpersonationClaim({ uid: "u-ola" })).toBe(false);
    expect(hasImpersonationClaim(null)).toBe(false);
  });

  it("only counts when it names the user who signed in", () => {
    expect(claimMatchesToken(claim, { sub: "u-kari", uid: "u-ola" })).toBe(true);
    expect(claimMatchesToken(claim, { sub: "u-ola", uid: "u-ola" })).toBe(false);
    expect(claimMatchesToken(claim, { uid: "u-ola" })).toBe(false);
  });

  it("is over from the moment it expires", () => {
    expect(isImpersonationOver(claim, new Date("2026-12-10T10:59:59.999Z"))).toBe(false);
    expect(isImpersonationOver(claim, new Date("2026-12-10T11:00:00.000Z"))).toBe(true);
    expect(isImpersonationOver(claim, new Date("2026-12-11T00:00:00.000Z"))).toBe(true);
  });

  it("shows pages who the administrator is and when it ends, and nothing else", () => {
    expect(sessionImpersonation({ impersonation: claim })).toEqual({
      adminId: "u-kari",
      adminName: "Kari Admin",
      startedAt: "2026-12-10T10:00:00.000Z",
      expiresAt: "2026-12-10T11:00:00.000Z",
    });
    expect(sessionImpersonation({ uid: "u-ola" })).toBeUndefined();
    expect(sessionImpersonation({ impersonation: { adminId: "u-kari" } })).toBeUndefined();
  });
});

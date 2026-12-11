// Acting as another user ("opptre som bruker"): an administrator sees the
// portal as a customer sees it, and what they do is done on that user's behalf.
//
// This file holds the rules and the shapes. It has no database access, so the
// middleware and the browser can import it. The part that reads the database
// and changes the session token is lib/session-token.ts.
//
// How it works: the administrator stays signed in as themselves. Their session
// token is given the other user's id, role and accesses, plus a claim that says
// who the administrator is and when it ends. No sign-in is made as the other
// user, so nothing of theirs (the Vipps account and its tokens) is read or sent
// anywhere.

/** How long an administrator can act as another user before it ends by itself. */
export const IMPERSONATION_MAX_MINUTES = 60;

/**
 * What the session token carries while an administrator acts as another user.
 * The token's user fields are then the other user's; this is the way back.
 */
export type ImpersonationClaim = {
  /** The administrator who is really signed in. Always the same as the token's `sub`. */
  adminId: string;
  adminName: string | null;
  startedAt: string;
  expiresAt: string;
  /** Whether the administrator signed in with the development login, which is restored afterwards. */
  adminDevBypass: boolean;
};

/** The part of the claim that pages and the browser see, as `session.impersonation`. */
export type SessionImpersonation = Pick<ImpersonationClaim, "adminId" | "adminName" | "startedAt" | "expiresAt">;

/** What is sent with a session update to start or stop acting as another user. */
export type ImpersonationCommand = { action: "start"; userId: string } | { action: "stop" };

export type ImpersonationRefusal = "not_admin" | "already_active" | "target_missing" | "self" | "target_is_admin";

/** What the user is told when a start is refused, and the HTTP status that goes with it. */
export const IMPERSONATION_REFUSALS: Record<ImpersonationRefusal, { status: number; message: string }> = {
  not_admin: { status: 403, message: "Bare administratorer kan opptre som en annen bruker." },
  already_active: { status: 409, message: "Du opptrer allerede som en annen bruker. Avslutt det først." },
  target_missing: { status: 404, message: "Brukeren finnes ikke lenger." },
  self: { status: 400, message: "Du kan ikke opptre som deg selv." },
  target_is_admin: { status: 403, message: "Du kan ikke opptre som en annen administrator." },
};

type UserRole = { id: string; role: string | null };

/**
 * Who may act as whom. `actor` and `target` are the users as the database has
 * them now (null when they do not exist). Returns why not, or null when it is
 * allowed.
 */
export function checkImpersonationStart(input: {
  actor: UserRole | null;
  target: UserRole | null;
  /** The session is already acting as someone. */
  alreadyActing: boolean;
}): ImpersonationRefusal | null {
  const { actor, target } = input;
  if (input.alreadyActing) return "already_active";
  if (!actor || actor.role !== "super_admin") return "not_admin";
  if (!target) return "target_missing";
  if (target.id === actor.id) return "self";
  // An administrator already sees everything, and the log must never be unclear about which administrator did what.
  if (target.role === "super_admin") return "target_is_admin";
  return null;
}

const USER_ID = /^[A-Za-z0-9_-]{1,64}$/;

export function isUserId(value: unknown): value is string {
  return typeof value === "string" && USER_ID.test(value);
}

/**
 * Reads a start or stop request out of the data sent with a session update.
 * That data comes from the browser and can be anything; whatever is not a
 * well-formed request gives null.
 */
export function parseImpersonationCommand(data: unknown): ImpersonationCommand | null {
  if (!isRecord(data) || !isRecord(data.impersonation)) return null;
  const { action, userId } = data.impersonation;
  if (action === "stop") return { action: "stop" };
  if (action === "start" && isUserId(userId)) return { action: "start", userId };
  return null;
}

/** True when the token carries anything at all under `impersonation`, well-formed or not. */
export function hasImpersonationClaim(token: unknown): boolean {
  return isRecord(token) && token.impersonation !== undefined && token.impersonation !== null;
}

/** The claim on a session token, or null when there is none or it is not well-formed. */
export function readImpersonationClaim(token: unknown): ImpersonationClaim | null {
  if (!isRecord(token) || !isRecord(token.impersonation)) return null;
  const { adminId, adminName, startedAt, expiresAt, adminDevBypass } = token.impersonation;
  if (!isUserId(adminId)) return null;
  if (adminName !== null && typeof adminName !== "string") return null;
  if (!isTimestamp(startedAt) || !isTimestamp(expiresAt)) return null;
  if (typeof adminDevBypass !== "boolean") return null;
  return { adminId, adminName, startedAt, expiresAt, adminDevBypass };
}

/**
 * A claim only counts when it names the user who really signed in. The token's
 * `sub` is set at sign-in and never changed afterwards.
 */
export function claimMatchesToken(claim: ImpersonationClaim, token: unknown): boolean {
  return isRecord(token) && claim.adminId === token.sub;
}

export function isImpersonationOver(claim: Pick<ImpersonationClaim, "expiresAt">, now: Date = new Date()): boolean {
  return now.getTime() >= Date.parse(claim.expiresAt);
}

/** What `session.impersonation` is for a token: set while it carries a well-formed claim. */
export function sessionImpersonation(token: unknown): SessionImpersonation | undefined {
  const claim = readImpersonationClaim(token);
  if (!claim) return undefined;
  return {
    adminId: claim.adminId,
    adminName: claim.adminName,
    startedAt: claim.startedAt,
    expiresAt: claim.expiresAt,
  };
}

function isTimestamp(value: unknown): value is string {
  return typeof value === "string" && !Number.isNaN(Date.parse(value));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

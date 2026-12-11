// The session token: what it holds, and how it is kept true.
//
// The token (the signed-in cookie) is the app's only record of who is signed
// in: every page and API route trusts its user id and role. That is why nothing
// the browser sends is ever copied into it. When an update is asked for, the
// user is read again from the database. It is also here that acting as another
// user starts and ends; the rules for that are in lib/impersonation.ts.

import { prisma } from "./prisma";
import { DEV_VIPPS_BYPASS_ENABLED, IS_DEV, SESSION_USER_FIELDS } from "./constants";
import {
  IMPERSONATION_MAX_MINUTES,
  checkImpersonationStart,
  claimMatchesToken,
  hasImpersonationClaim,
  isImpersonationOver,
  parseImpersonationCommand,
  readImpersonationClaim,
  type ImpersonationClaim,
} from "./impersonation";

export type SessionToken = Record<string, unknown>;

// The columns of a user that go into the token.
const SESSION_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  address_street: true,
  address_postal_code: true,
  address_region: true,
  createdAt: true,
  updatedAt: true,
  acceptedTerms: true,
  acceptedTermsVersion: true,
  lastLoginAt: true,
} as const;

type SessionUser = NonNullable<Awaited<ReturnType<typeof findSessionUser>>>;
type SessionAccesses = Awaited<ReturnType<typeof findSessionAccesses>>;

/**
 * Brings a session token up to date. It runs every time the session is read
 * (`update` is null), and when an update is asked for (`update.data` is what
 * was sent with it, which comes from the browser and can be anything).
 *
 * Returns the token to keep, or null to sign the user out. It never throws: a
 * token that cannot be checked right now, because the database is unreachable,
 * is kept as it is.
 */
export async function settleSessionToken(
  token: SessionToken,
  update: { data: unknown } | null,
  now: Date = new Date(),
): Promise<SessionToken | null> {
  try {
    const command = update ? parseImpersonationCommand(update.data) : null;

    if (hasImpersonationClaim(token)) {
      const claim = readImpersonationClaim(token);
      // A claim that does not add up cannot say who is signed in.
      if (!claim || !claimMatchesToken(claim, token)) return null;
      if (command?.action === "stop") return await endImpersonation(token, claim, { log: true });
      if (isImpersonationOver(claim, now)) {
        // The time is up. This can run many times before the cookie is replaced, so it is not logged.
        const restored = await endImpersonation(token, claim, { log: false });
        // The administrator may go straight on to act as someone else.
        return restored && command?.action === "start"
          ? await startImpersonation(restored, command.userId, now)
          : restored;
      }
      // Reading the session costs no database call. A request to start while already acting is not followed.
      return update ? await refreshWhileActing(token, claim) : token;
    }

    if (command?.action === "start") return await startImpersonation(token, command.userId, now);
    return update ? await refreshFromDatabase(token) : token;
  } catch (error) {
    // The message can hold user data, so only the kind of error is logged.
    console.error("[auth:session-token] could not bring the session up to date:", (error as Error)?.name);
    return token;
  }
}

/**
 * The two users involved in a start, as the database has them now, and why it
 * is refused (null when it is allowed). Used both for the answer to the
 * administrator and, again, at the moment the token is changed.
 */
export async function checkImpersonationRequest(input: { actorId: string; targetId: string; alreadyActing: boolean }) {
  const actor = await findSessionUser(input.actorId);
  // Unless the one asking is an administrator, nothing is read about the other user.
  const mayAsk = actor?.role === "super_admin" && !input.alreadyActing;
  const target = mayAsk ? await findSessionUser(input.targetId) : null;
  const refusal = checkImpersonationStart({ actor, target, alreadyActing: input.alreadyActing });
  return { actor, target, refusal };
}

/** For the sign-out event: signing out while acting as another user ends that too. */
export async function recordSignOutWhileActing(token: unknown) {
  const claim = readImpersonationClaim(token);
  if (!claim) return;
  try {
    await recordImpersonation("impersonation.stop", claim, actedAs(token as SessionToken));
  } catch (error) {
    console.error("[auth:session-token] could not log the end of acting as a user:", (error as Error)?.name);
  }
}

/**
 * Copies the session's user fields from one object to another, leaving alone
 * what the source does not have. Dates are stored as text.
 */
export function copyUserFields(target: Record<string, unknown>, source: Record<string, unknown> | null | undefined) {
  if (!source) return;
  for (const key of SESSION_USER_FIELDS) {
    const value = source[key];
    if (value !== undefined) target[key] = value instanceof Date ? value.toISOString() : value;
  }
}

/** The companies a user can reach, for the token at sign-in. An error gives an empty list, so it never stops a login. */
export async function loadSessionAccesses(userId: string): Promise<SessionAccesses> {
  try {
    return await findSessionAccesses(userId);
  } catch (error) {
    console.error("[auth:session-token] could not load the accesses of user", userId, (error as Error)?.name);
    return [];
  }
}

// ---------------------------------------------------------------------------
// The steps
// ---------------------------------------------------------------------------

/** An update without anything special: the user is read again from the database. */
async function refreshFromDatabase(token: SessionToken): Promise<SessionToken | null> {
  const userId = typeof token.uid === "string" ? token.uid : null;
  if (!userId) return token;
  const user = await findSessionUser(userId);
  // The user has been deleted.
  if (!user) return null;
  return withUser(token, user, await findSessionAccesses(user.id));
}

async function startImpersonation(token: SessionToken, targetId: string, now: Date): Promise<SessionToken | null> {
  const actorId = typeof token.uid === "string" ? token.uid : null;
  // Only a token that still names the user who signed in can start.
  if (!actorId || token.sub !== actorId) return refreshFromDatabase(token);

  // The role is read from the database: the token may be older than a change of role.
  const { actor, target, refusal } = await checkImpersonationRequest({ actorId, targetId, alreadyActing: false });
  if (!actor) return null;
  if (refusal || !target) {
    // Refused. The token is brought up to date, as for any other update.
    return withUser(token, actor, await findSessionAccesses(actor.id));
  }

  const accesses = await findSessionAccesses(target.id);
  const claim: ImpersonationClaim = {
    adminId: actor.id,
    adminName: actor.name,
    startedAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + IMPERSONATION_MAX_MINUTES * 60_000).toISOString(),
    adminDevBypass: token.devBypass === true,
  };

  // Logged before the token changes: if it cannot be logged, it does not happen.
  await recordImpersonation("impersonation.start", claim, target);

  // `sub` stays the administrator's: it is what says who really signed in.
  return { ...withUser(token, target, accesses), devBypass: false, impersonation: claim };
}

/** An update while acting as another user: both users are read again, and it ends if it would no longer be allowed. */
async function refreshWhileActing(token: SessionToken, claim: ImpersonationClaim): Promise<SessionToken | null> {
  const targetId = typeof token.uid === "string" ? token.uid : null;
  const [admin, target] = await Promise.all([
    findSessionUser(claim.adminId),
    targetId ? findSessionUser(targetId) : null,
  ]);
  if (!admin) return null;
  // The administrator's role was taken away, or the user was deleted or made an administrator.
  if (!target || checkImpersonationStart({ actor: admin, target, alreadyActing: false })) {
    return restoreAdministrator(token, claim, admin);
  }
  return withUser(token, target, await findSessionAccesses(target.id));
}

async function endImpersonation(
  token: SessionToken,
  claim: ImpersonationClaim,
  options: { log: boolean },
): Promise<SessionToken | null> {
  const admin = await findSessionUser(claim.adminId);
  // The administrator has been deleted in the meantime: nobody is signed in.
  if (!admin) return null;
  const restored = await restoreAdministrator(token, claim, admin);

  if (options.log) {
    try {
      await recordImpersonation("impersonation.stop", claim, actedAs(token));
    } catch (error) {
      // A way out that fails because of the log would be worse than a missing entry.
      console.error("[auth:session-token] could not log the end of acting as a user:", (error as Error)?.name);
    }
  }
  return restored;
}

async function restoreAdministrator(token: SessionToken, claim: ImpersonationClaim, admin: SessionUser) {
  const restored = withUser(token, admin, await findSessionAccesses(admin.id));
  delete restored.impersonation;
  restored.devBypass = claim.adminDevBypass && IS_DEV && DEV_VIPPS_BYPASS_ENABLED;
  return restored;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * The token with a user's fields in it. Unlike copyUserFields, nothing of the
 * user the token held before is left behind.
 */
function withUser(token: SessionToken, user: SessionUser, accesses: SessionAccesses): SessionToken {
  const next: SessionToken = { ...token, uid: user.id, acceptedTerms: user.acceptedTerms, accesses };
  const fields: Record<string, unknown> = user;
  for (const key of SESSION_USER_FIELDS) {
    const value = fields[key];
    if (value === undefined) delete next[key];
    else next[key] = value instanceof Date ? value.toISOString() : value;
  }
  return next;
}

/** The user a token is acting as: while it carries a claim, its user fields are that user's. */
function actedAs(token: SessionToken) {
  return {
    id: typeof token.uid === "string" ? token.uid : "",
    name: typeof token.name === "string" ? token.name : null,
  };
}

/** One entry in the activity log, on the administrator, naming the user they act as. */
async function recordImpersonation(
  action: "impersonation.start" | "impersonation.stop",
  claim: ImpersonationClaim,
  target: { id: string; name: string | null },
) {
  await prisma.auditLog.create({
    data: {
      userId: claim.adminId,
      action,
      entityType: "User",
      entityId: target.id || null,
      metadata: {
        actingAs: { id: target.id, name: target.name },
        startedAt: claim.startedAt,
        expiresAt: claim.expiresAt,
      },
    },
  });
}

function findSessionUser(id: string) {
  return prisma.user.findUnique({ where: { id }, select: SESSION_USER_SELECT });
}

async function findSessionAccesses(userId: string) {
  const entries = await prisma.userCustomerAccess.findMany({
    where: { userId },
    select: {
      customerId: true,
      role: true,
      customer: { select: { name: true, customer_number: true } },
    },
    orderBy: { customer: { name: "asc" } },
  });

  return entries.map((entry) => ({
    customerId: entry.customerId,
    role: entry.role,
    customer: entry.customer
      ? { name: entry.customer.name, customer_number: entry.customer.customer_number }
      : null,
  }));
}

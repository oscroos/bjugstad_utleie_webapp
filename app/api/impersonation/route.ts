import { NextResponse } from "next/server";
import { auth, requestImpersonation } from "@/lib/auth";
import { IMPERSONATION_REFUSALS, isUserId } from "@/lib/impersonation";
import { checkImpersonationRequest } from "@/lib/session-token";

// Acting as another user ("opptre som bruker"), for administrators.
//
//   POST   { userId }   start acting as that user
//   DELETE              stop, and be the administrator again
//
// These routes ask for the change and report how it went. Whether it happens
// is decided where the session token is written (lib/session-token.ts), which
// checks against the database again. That is the only place a check counts:
// the session endpoint can also be called directly.

const START_FAILED = "Kunne ikke begynne å opptre som brukeren. Prøv igjen.";
const STOP_FAILED = "Kunne ikke avslutte. Prøv igjen.";

export async function POST(request: Request) {
  if (isFromAnotherSite(request)) return refuse("Forespørselen kom ikke fra portalen.", 403);

  const session = await auth();
  if (!session?.user?.id) return refuse("Du er ikke logget inn.", 401);

  const body: unknown = await request.json().catch(() => null);
  const userId = isRecord(body) && typeof body.userId === "string" ? body.userId.trim() : "";
  if (!isUserId(userId)) return refuse("Ugyldig bruker-id.", 400);

  try {
    // Only for a precise answer. The same rules are applied again when the token is changed.
    const { refusal } = await checkImpersonationRequest({
      actorId: session.user.id,
      targetId: userId,
      alreadyActing: Boolean(session.impersonation),
    });
    if (refusal) return refuse(IMPERSONATION_REFUSALS[refusal].message, IMPERSONATION_REFUSALS[refusal].status);

    const updated = await requestImpersonation({ action: "start", userId });
    if (!updated?.impersonation || updated.user?.id !== userId) return refuse(START_FAILED, 500);

    return NextResponse.json({ ok: true, expiresAt: updated.impersonation.expiresAt });
  } catch (error) {
    console.error("[impersonation] start failed:", (error as Error)?.name);
    return refuse(START_FAILED, 500);
  }
}

export async function DELETE(request: Request) {
  if (isFromAnotherSite(request)) return refuse("Forespørselen kom ikke fra portalen.", 403);

  const session = await auth();
  if (!session?.user?.id) return refuse("Du er ikke logget inn.", 401);

  try {
    // Always asked for, also when the session above is the administrator's:
    // the time may be up, and then the cookie still has to be replaced.
    const updated = await requestImpersonation({ action: "stop" });
    if (updated?.impersonation) return refuse(STOP_FAILED, 500);

    // No session afterwards: the administrator's own user is gone, so nobody is signed in.
    return NextResponse.json({ ok: true, signedOut: !updated?.user?.id });
  } catch (error) {
    console.error("[impersonation] stop failed:", (error as Error)?.name);
    return refuse(STOP_FAILED, 500);
  }
}

/**
 * A browser says where a request was made from. One made from another site is
 * refused: these routes change who the session acts as, and the session cookie
 * alone must not be enough to make that happen.
 */
function isFromAnotherSite(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  return site === "cross-site" || site === "same-site";
}

function refuse(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

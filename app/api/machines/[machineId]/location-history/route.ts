import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { canUserAccessMachine, getMachineLocationHistoryById } from "@/lib/machines";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ machineId: string }> },
) {
  const session = await auth();

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const role = session.user.role;
  if (role !== "customer" && role !== "super_admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { machineId } = await params;
  const normalizedId = typeof machineId === "string" ? machineId.trim() : "";
  if (!normalizedId) {
    return NextResponse.json({ error: "Ugyldig maskin-id" }, { status: 400 });
  }

  try {
    const canAccess = await canUserAccessMachine(session.user, normalizedId);
    if (!canAccess) {
      return NextResponse.json({ error: "Maskin ikke funnet" }, { status: 404 });
    }

    // The most recent positions only; `truncated` tells the map that older ones exist.
    const { history, truncated } = await getMachineLocationHistoryById(normalizedId);
    return NextResponse.json({ history, truncated });
  } catch (error) {
    console.error("Failed to fetch machine location history", error);
    return NextResponse.json(
      { error: "Kunne ikke hente posisjonshistorikk" },
      { status: 500 },
    );
  }
}

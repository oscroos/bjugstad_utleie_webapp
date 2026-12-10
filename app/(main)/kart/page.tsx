// app/(main)/kart/page.tsx
import { auth } from "@/lib/auth";
import { normalizeError } from "@/lib/errors";
import { getMapMachinesForUser } from "@/lib/machines";
import { listProjectZonesForUser } from "@/lib/projects";
import MapClient from "./MapClient";
import type { KartLoad } from "./kart-data";

export default async function KartPage() {
  const session = await auth();
  const user = session?.user ?? null;

  // Neither is awaited: the page is sent as soon as the user is known, and the
  // machines and the zones follow in the same response when they are ready.
  // The two are fetched side by side.
  const machines = settle("maskinene", () => getMapMachinesForUser(user));
  const zones = settle("anleggssonene", async () => (user?.id ? listProjectZonesForUser(user.id, user.role) : []));

  return <MapClient machines={machines} zones={zones} viewer={{ id: user?.id ?? null, role: user?.role ?? null }} />;
}

/**
 * Runs a fetch and turns its outcome into a value: the data, or why it failed.
 * A failure in one part then leaves the rest of the page standing.
 */
async function settle<T>(what: string, load: () => Promise<T>): Promise<KartLoad<T>> {
  try {
    return { ok: true, data: await load() };
  } catch (error) {
    console.error(`Kart: kunne ikke hente ${what}`, error);
    // Only what the user is shown is sent to the browser; the details stay in the server log.
    const { code, title, message } = normalizeError(error);
    return { ok: false, error: { code, title, message } };
  }
}

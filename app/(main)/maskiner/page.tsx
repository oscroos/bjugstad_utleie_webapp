import { Suspense } from "react";
import { redirect } from "next/navigation";
import MachinesView from "./MachinesView";
import ErrorPanel from "@/components/ErrorPanel";
import { MachinesSkeleton } from "@/components/PageSkeleton";
import { auth } from "@/lib/auth";
import { normalizeError } from "@/lib/errors";
import { getMachineOverviewForUser } from "@/lib/machine-overview";
import { PAGE_HEADERS } from "@/lib/page-headers";

type Viewer = { id?: string | null; role?: string | null };

export default async function MaskinerPage() {
  const session = await auth();

  if (!session) {
    redirect("/login");
  }

  const viewer: Viewer = { id: session.user?.id, role: session.user?.role };

  return (
    <main className="space-y-6 p-8">
      <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-slate-900">{PAGE_HEADERS["/maskiner"].title}</h1>
          <p className="mt-2 text-slate-600">{PAGE_HEADERS["/maskiner"].subtitle}</p>
        </div>
      </header>

      {/* The heading is sent at once; the machines follow in the same response when they are ready. */}
      <Suspense fallback={<MachinesSkeleton />}>
        <MachinesSection viewer={viewer} />
      </Suspense>
    </main>
  );
}

async function MachinesSection({ viewer }: { viewer: Viewer }) {
  let payload;
  try {
    payload = await getMachineOverviewForUser(viewer);
  } catch (error) {
    console.error("Maskiner: kunne ikke hente maskinene", error);
    // Only what the user is shown is sent to the browser; the details stay in the server log.
    const { code, title, message } = normalizeError(error);
    const shown =
      code === "UNKNOWN"
        ? { code, title: "Kunne ikke hente maskinene", message: "Noe gikk galt under henting av maskinene. Prøv igjen om litt." }
        : { code, title, message };
    return (
      <section className="rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05)]">
        <ErrorPanel withSidebar title="Kunne ikke hente maskinene" error={shown} />
      </section>
    );
  }

  // The dashboard shows made-up figures, and is for administrators only. They start on it; everyone else gets the list.
  return <MachinesView payload={payload} viewer={viewer} showDashboard={viewer.role === "super_admin"} />;
}

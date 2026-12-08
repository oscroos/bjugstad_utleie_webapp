import { Suspense } from "react";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import ActivityTable from "./ActivityTable";
import ErrorPanel from "@/components/ErrorPanel";
import { loadActivityForAdmin } from "@/lib/activity";
import { PAGE_HEADERS } from "@/lib/page-headers";
import { GridSkeleton } from "@/components/PageSkeleton";

export default async function AktivitetPage() {
  const session = await auth();

  if (!session) {
    redirect("/login");
  }

  const isAdmin = session.user?.role === "super_admin";

  if (!isAdmin) {
    return (
      <main className="p-8">
        <section className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
          <h1 className="text-2xl font-semibold text-slate-900">Begrenset tilgang</h1>
          <p className="mt-3 text-slate-600">
            Du trenger administratorrettigheter for å se aktivitet.
          </p>
        </section>
      </main>
    );
  }

  return (
    <main className="p-8 space-y-6">
      <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-slate-900">{PAGE_HEADERS["/aktivitet"].title}</h1>
          <p className="mt-2 text-slate-600">
            {PAGE_HEADERS["/aktivitet"].subtitle}
          </p>
        </div>
      </header>

      <Suspense fallback={<GridSkeleton />}>
        <ActivitySection />
      </Suspense>
    </main>
  );
}

async function ActivitySection() {
  const { items, summary, error } = await loadActivityForAdmin();

  if (error) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <ErrorPanel
          withSidebar
          title="Kunne ikke hente aktivitet"
          error={error}
        />
      </section>
    );
  }

  return <ActivityTable items={items} summary={summary} />;
}

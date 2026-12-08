import { Suspense } from "react";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import AddUserDialog from "./AddUserDialog";
import UsersTable from "./UsersTable";
import ErrorPanel from "@/components/ErrorPanel";
import { loadUserActivity } from "@/lib/user-activity";
import { loadUsersForAdmin } from "@/lib/users";
import { PAGE_HEADERS } from "@/lib/page-headers";
import { GridSkeleton } from "@/components/PageSkeleton";

export default async function BrukerePage() {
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
            Du trenger administratorrettigheter for å se brukerlisten.
          </p>
        </section>
      </main>
    );
  }

  return (
    <main className="p-8 space-y-6">
      <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-slate-900">{PAGE_HEADERS["/brukere"].title}</h1>
          <p className="mt-2 text-slate-600">
            {PAGE_HEADERS["/brukere"].subtitle}
          </p>
        </div>
        <AddUserDialog />
      </header>

      <Suspense fallback={<GridSkeleton rows={7} />}>
        <UsersSection currentUserId={session.user?.id ?? null} />
      </Suspense>
    </main>
  );
}

async function UsersSection({ currentUserId }: { currentUserId: string | null }) {
  // The users and what they have been doing lately are fetched side by side.
  const [{ users, error }, activity] = await Promise.all([loadUsersForAdmin(), loadUserActivity()]);

  if (error) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <ErrorPanel
          withSidebar
          title="Kunne ikke hente brukere"
          error={error}
        />
      </section>
    );
  }

  return <UsersTable users={users} currentUserId={currentUserId} activity={activity} />;
}

import { Suspense } from "react";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import AddUserDialog from "./AddUserDialog";
import UsersTable from "./UsersTable";
import ErrorPanel from "@/components/ErrorPanel";
import { loadUserActivity } from "@/lib/user-activity";
import { loadUsersForAdmin } from "@/lib/users";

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
          <h1 className="text-3xl font-semibold text-slate-900">Brukeroversikt</h1>
          <p className="mt-2 text-slate-600">
            Oversikt over alle brukere i portalen, inkludert registrerte telefonnumre som enda ikke har logget inn.
          </p>
        </div>
        <AddUserDialog />
      </header>

      <Suspense fallback={<UsersSectionLoading />}>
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

function UsersSectionLoading() {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center gap-3 border-b border-slate-100 px-6 py-4 text-sm text-slate-600">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-blue-600" />
        Laster brukere...
      </div>
      <div className="space-y-3 p-4">
        <div className="h-12 rounded-xl bg-slate-100" />
        <div className="h-12 rounded-xl bg-slate-100" />
        <div className="h-12 rounded-xl bg-slate-100" />
        <div className="h-12 rounded-xl bg-slate-100" />
        <div className="h-12 rounded-xl bg-slate-100" />
      </div>
    </section>
  );
}

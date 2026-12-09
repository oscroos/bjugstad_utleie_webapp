import Link from "next/link";
import { redirect } from "next/navigation";
import ErrorPanel from "@/components/ErrorPanel";
import { auth } from "@/lib/auth";
import {
  getActiveProjectSetupCatalog,
  listProjectCustomersForUser,
} from "@/lib/projects";
import ProjectSetupForm from "../ProjectSetupForm";

export default async function NyttProsjektPage() {
  const session = await auth();

  if (!session) {
    redirect("/login");
  }

  try {
    const [customers, catalog] = await Promise.all([
      listProjectCustomersForUser(session.user.id, session.user.role),
      getActiveProjectSetupCatalog(),
    ]);

    if (!customers.length) {
      return (
        <main className="space-y-6 p-8">
          <Link href="/prosjekter" className="text-sm font-semibold text-blue-700 hover:text-blue-900">
            Tilbake til prosjekt
          </Link>
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05)] px-5 py-8">
            <h1 className="text-sm font-semibold text-slate-900">Ingen prosjektrettigheter</h1>
            <p className="mt-1 text-[13px] text-slate-500">
              Du må være selskapsadmin eller portaladmin for å opprette prosjekter.
            </p>
          </section>
        </main>
      );
    }

    return (
      <main className="space-y-6 p-8">
        <header className="space-y-2">
          <Link href="/prosjekter" className="text-sm font-semibold text-blue-700 hover:text-blue-900">
            Tilbake til prosjekt
          </Link>
          <div>
            <h1 className="text-3xl font-semibold text-slate-900">Nytt prosjekt</h1>
            <p className="mt-2 text-slate-600">
              Opprett prosjekt med aktive katalogfelt og massetyper.
            </p>
          </div>
        </header>

        <ProjectSetupForm
          mode="create"
          customers={customers}
          fieldDefinitions={catalog.fieldDefinitions}
          massTypes={catalog.massTypes}
        />
      </main>
    );
  } catch (error) {
    return (
      <main className="p-8">
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05)]">
          <ErrorPanel
            withSidebar
            title="Kunne ikke laste prosjektoppsett"
            error={error}
          />
        </section>
      </main>
    );
  }
}

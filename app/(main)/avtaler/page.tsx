import { Suspense, cache } from "react";
import { redirect } from "next/navigation";
import AgreementsExplorer, { type AgreementRow } from "./AgreementsExplorer";
import { auth } from "@/lib/auth";
import ErrorPanel from "@/components/ErrorPanel";
import { loadAgreementsForUser, type AgreementPayload } from "@/lib/agreements";
import { PAGE_HEADERS } from "@/lib/page-headers";
import { GridSkeleton } from "@/components/PageSkeleton";

type Viewer = { id?: string | null; role?: string | null };

const getAgreementRowsForUser = cache(async (userId: string, role?: string | null) => {
  const { active: activePayloads, historical: historicalPayloads, error } =
    await loadAgreementsForUser(userId, role);

  return {
    active: activePayloads.map(mapAgreement),
    historical: historicalPayloads.map(mapAgreement),
    error,
  };
});

export default async function AvtalerPage() {
  const session = await auth();

  if (!session) {
    redirect("/login");
  }

  const viewer: Viewer = { id: session.user?.id, role: session.user?.role };

  return (
    <main className="p-8 space-y-6">
      <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-slate-900">{PAGE_HEADERS["/avtaler"].title}</h1>
          <p className="mt-2 text-slate-600">
            {PAGE_HEADERS["/avtaler"].subtitle}
          </p>
        </div>
      </header>

      <Suspense fallback={<GridSkeleton />}>
        <AgreementsSection userId={session.user.id} role={session.user.role} viewer={viewer} />
      </Suspense>
    </main>
  );
}

async function AgreementsSection({
  userId,
  role,
  viewer,
}: {
  userId: string;
  role?: string | null;
  viewer: Viewer;
}) {
  const { active, historical, error } = await getAgreementRowsForUser(userId, role);

  if (error) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <ErrorPanel
          withSidebar
          title="Kunne ikke hente avtaler"
          error={error}
        />
      </section>
    );
  }

  // The grid works out each agreement's status from its dates, so it gets all of them in one list.
  return <AgreementsExplorer agreements={[...active, ...historical]} viewer={viewer} />;
}

function mapAgreement(payload: AgreementPayload): AgreementRow {
  return {
    id: payload.id,
    customer: payload.customerId || payload.customerName
      ? {
          id: payload.customerId,
          name: payload.customerName ?? undefined,
        }
      : undefined,
    startDate: payload.startDate ?? null,
    endDate: payload.endDate ?? null,
    comment: payload.comment ?? null,
    projectNumber: payload.projectNumber ?? null,
    contactPersonName: payload.contactPersonName ?? null,
    contactPersonTelephoneNumber: payload.contactPersonTelephoneNumber ?? null,
    contactPersonEmail: payload.contactPersonEmail ?? null,
    customerContactPersonId: payload.customerContactPersonId ?? null,
    customerContactPersonName: payload.customerContactPersonName ?? null,
    customerContactPersonTelephoneNumber: payload.customerContactPersonTelephoneNumber ?? null,
    customerContactPersonEmail: payload.customerContactPersonEmail ?? null,
    insuranceIncluded: payload.insuranceIncluded ?? null,
    contractPrice: payload.contractPrice ?? null,
    location: payload.location ?? null,
    createdBy: payload.createdBy ?? null,
    createdByTelephoneNumber: payload.createdByTelephoneNumber ?? null,
    machines:
      payload.machines?.map((machine) => ({
        id: machine.id,
        name: machine.name ?? undefined,
        make: machine.make ?? undefined,
      })) ?? [],
  };
}

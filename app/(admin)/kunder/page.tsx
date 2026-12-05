import { Suspense } from "react";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import CustomersTable, { type Customer, type CustomerUsage } from "./CustomersTable";
import ErrorPanel from "@/components/ErrorPanel";
import { loadAgreementsForUser } from "@/lib/agreements";
import { normalizeError, type AppError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";

export default async function KunderPage() {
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
            Du trenger administratorrettigheter for å se kundelisten.
          </p>
        </section>
      </main>
    );
  }

  return (
    <main className="p-8 space-y-6">
      <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-slate-900">Kundeoversikt</h1>
          <p className="mt-2 text-slate-600">
            Oversikt over all kundedata, hentet fra Bjugstad API.
          </p>
        </div>
      </header>

      <Suspense fallback={<CustomersSectionLoading />}>
        <CustomersSection userId={session.user.id} role={session.user.role} />
      </Suspense>
    </main>
  );
}

async function CustomersSection({ userId, role }: { userId: string; role?: string | null }) {
  // The customer list and the usage figures are fetched side by side.
  const [{ customers, error }, usage] = await Promise.all([loadCustomers(), loadCustomerUsage(userId, role)]);

  if (error) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <ErrorPanel
          withSidebar
          title="Kunne ikke hente kunder"
          error={error}
        />
      </section>
    );
  }

  return <CustomersTable customers={customers} usage={usage} />;
}

function CustomersSectionLoading() {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center gap-3 border-b border-slate-100 px-6 py-4 text-sm text-slate-600">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-blue-600" />
        Laster kunder...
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

/**
 * Per customer: how many portal users have access, and how many rental agreements
 * run today. These are extras; if one of them cannot be fetched the customer list
 * is still shown, without that figure.
 */
async function loadCustomerUsage(userId: string, role?: string | null): Promise<CustomerUsage> {
  const [accesses, agreements] = await Promise.all([
    prisma.userCustomerAccess
      .groupBy({ by: ["customerId"], _count: { _all: true } })
      .catch((error: unknown) => {
        console.error("Failed to count portal users per customer", error);
        return [];
      }),
    loadAgreementsForUser(userId, role),
  ]);

  const portalUsers: Record<number, number> = {};
  for (const entry of accesses) portalUsers[entry.customerId] = entry._count._all;

  let runningAgreements: Record<number, number> | null = null;
  if (!agreements.error) {
    runningAgreements = {};
    const now = Date.now();
    for (const agreement of agreements.active) {
      // "Active" from the register includes agreements that have not started yet; those do not run today.
      const start = agreement.startDate ? new Date(agreement.startDate).getTime() : null;
      if (start !== null && !Number.isNaN(start) && start > now) continue;
      if (typeof agreement.customerId !== "number") continue;
      runningAgreements[agreement.customerId] = (runningAgreements[agreement.customerId] ?? 0) + 1;
    }
  }

  return { portalUsers, runningAgreements };
}

async function loadCustomers(): Promise<{ customers: Customer[]; error: AppError | null }> {
  try {
    const customers = await fetchCustomers();
    return { customers, error: null };
  } catch (error) {
    return {
      customers: [],
      error: normalizeError(error, {
        title: "Kunne ikke hente kunder",
        message:
          error instanceof Error && error.message
            ? error.message
            : "Vi kunne ikke hente kundelisten. Prov igjen litt senere.",
      }),
    };
  }
}

async function fetchCustomers(): Promise<Customer[]> {
  const apiKey =
    process.env.BJUGSTAD_API_KEY_PRIMARY?.trim() ||
    process.env.BJUGSTAD_API_KEY_SECONDARY?.trim();
  const baseUrl = process.env.BJUGSTAD_API_BASEURL?.trim();

  if (!apiKey) {
    throw {
      code: "CONFIG_MISSING",
      title: "Mangler API-nokkel",
      message: "Legg til BJUGSTAD_API_KEY_PRIMARY eller BJUGSTAD_API_KEY_SECONDARY for a hente kunder.",
      details: { missing: ["BJUGSTAD_API_KEY_PRIMARY", "BJUGSTAD_API_KEY_SECONDARY"] },
    } satisfies AppError;
  }

  if (!baseUrl) {
    throw {
      code: "CONFIG_MISSING",
      title: "Mangler API-baseadresse",
      message: "Sett BJUGSTAD_API_BASEURL for a hente kunder.",
      details: { missing: ["BJUGSTAD_API_BASEURL"] },
    } satisfies AppError;
  }

  const url = `${baseUrl.replace(/\/$/, "")}/GetCustomers`;

  const response = await fetch(url, {
    cache: "no-store",
    headers: {
      Accept: "application/json",
      "Ocp-Apim-Subscription-Key": apiKey,
    },
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    console.error("Failed to load customers from Bjugstad API", response.status, errorText);
    throw {
      code: response.status === 401 || response.status === 403 ? "API_AUTH" : "API_HTTP",
      title: "Kunne ikke hente kunder",
      message: "Bjugstad API svarte med en feil. Prov igjen.",
      details: { status: response.status, statusText: response.statusText, body: errorText || undefined, url },
    } satisfies AppError;
  }

  const data = await response.json();
  if (!Array.isArray(data)) {
    console.error("Unexpected GetCustomers response", data);
    throw {
      code: "API_RESPONSE",
      title: "Uventet svar fra Bjugstad API",
      message: "Kundetjenesten returnerte et uventet format.",
      details: { url, body: data },
    } satisfies AppError;
  }

  return data as Customer[];
}

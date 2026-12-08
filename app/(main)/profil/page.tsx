import { Suspense } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type {
  CustomerAccessEntry,
  CustomerDetails,
} from "@/components/dialogs/CustomerAccessDialog";
import { GridAvatar, GridCard, GridFact, GridFacts, GridMuted, GridPill } from "@/components/DataGridParts";
import { ProfileCompanySkeleton } from "@/components/PageSkeleton";
import { formatDate, formatDisplay, formatPhone, formatUserAddress } from "@/lib/formatters";
import { PAGE_HEADERS } from "@/lib/page-headers";
import ProfileCompaniesSection from "./ProfileCompaniesSection";
import ProfileActions, { EditProfileButton } from "./ProfileActions";
import type { CompanyCardState } from "./profileTypes";

const GLOBAL_ADMIN_TEST_COMPANY_IDS = [2228, 1075] as const;
const ENABLE_GLOBAL_ADMIN_TEST_COMPANIES = true;

type SessionAccessEntry = {
  customerId?: number | string;
  role?: string | null;
  customer?: {
    name?: string | null;
    customer_number?: number | null;
  } | null;
};

type ProfileSessionUser = {
  id: string;
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  role?: string | null;
  createdAt?: string | Date | null;
  address_street?: string | null;
  address_postal_code?: string | null;
  address_region?: string | null;
  accesses?: SessionAccessEntry[] | null;
};

export default async function ProfilPage() {
  const session = await auth();

  if (!session) {
    redirect("/login");
  }

  const user = session.user as ProfileSessionUser;
  const createdLabel = formatDate(user.createdAt, { showTime: false });
  const formattedPhone = user.phone?.trim() ? formatPhone(user.phone) : null;
  const formattedAddress = formatUserAddress({
    street: user.address_street,
    postalCode: user.address_postal_code,
    region: user.address_region,
  });

  const role = typeof user.role === "string" ? user.role : null;
  const isGlobalAdmin = role?.toLowerCase() === "super_admin";
  const userAccessesRaw = user.accesses;
  const sessionAccesses: SessionAccessEntry[] = Array.isArray(userAccessesRaw)
    ? (userAccessesRaw as SessionAccessEntry[])
    : [];

  const accessRoleByCustomer = new Map<number, SessionAccessEntry>();
  sessionAccesses.forEach((access) => {
    const id = normalizeCustomerId(access?.customerId);
    if (typeof id === "number") {
      accessRoleByCustomer.set(id, access);
    }
  });

  const shouldMockGlobalAdminCompanies =
    isGlobalAdmin && ENABLE_GLOBAL_ADMIN_TEST_COMPANIES;

  const accessibleCustomerIds = shouldMockGlobalAdminCompanies
    ? [...GLOBAL_ADMIN_TEST_COMPANY_IDS]
    : Array.from(accessRoleByCustomer.keys()).sort((a, b) => a - b);

  const showEmptyCompanyState = accessibleCustomerIds.length === 0;
  const shouldShowGlobalAdminMessage =
    showEmptyCompanyState && isGlobalAdmin && !shouldMockGlobalAdminCompanies;

  const header = PAGE_HEADERS["/profil"];
  const displayName = formatDisplay(user.name, "Ukjent bruker");

  return (
    <main className="space-y-6 p-8">
      <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-slate-900">{header.title}</h1>
          <p className="mt-2 text-slate-600">{header.subtitle}</p>
        </div>
        <EditProfileButton />
      </header>

      <section className="space-y-3">
        <SectionHeading
          title="Personprofil"
          description="Dine kontaktdata og kontoopplysninger. Dette er all persondata vi har lagret om deg."
        />
        <GridCard>
          <div className="flex items-center gap-4 border-b border-slate-200 px-5 py-4">
            <GridAvatar name={user.name} seed={user.id} size="lg" />
            <div className="min-w-0">
              <h3 className="truncate text-lg font-semibold text-slate-900">{displayName}</h3>
              <div className="mt-1">
                <GridPill tone={isGlobalAdmin ? "violet" : "slate"}>{isGlobalAdmin ? "Administrator" : "Kunde"}</GridPill>
              </div>
            </div>
          </div>
          <GridFacts>
            <GridFact label="Telefon">
              {formattedPhone ? <span className="tabular-nums">{formattedPhone}</span> : <GridMuted>-</GridMuted>}
            </GridFact>
            <GridFact label="E-post">{user.email?.trim() || <GridMuted>-</GridMuted>}</GridFact>
            <GridFact label="Adresse">{formattedAddress ?? <GridMuted>-</GridMuted>}</GridFact>
            <GridFact label="Bruker opprettet">
              {createdLabel ? <span className="tabular-nums">{createdLabel}</span> : <GridMuted>-</GridMuted>}
            </GridFact>
          </GridFacts>
          <ProfileActions />
        </GridCard>
      </section>

      <section className="space-y-3">
        <SectionHeading
          title="Selskapsprofil"
          description="Selskapene du er knyttet til, og hvem som har tilgang til dem."
        />
        {showEmptyCompanyState ? (
          <GridCard>
            <div className="px-5 py-8 text-center">
              <p className="text-sm font-semibold text-slate-700">
                {shouldShowGlobalAdminMessage
                  ? "Som administrator har du tilgang til alle selskaper."
                  : "Ingen selskapsinformasjon tilgjengelig ennå."}
              </p>
              {!shouldShowGlobalAdminMessage ? (
                <p className="mt-2 text-sm text-slate-500">
                  Når selskapet ditt er registrert, vises det her.
                </p>
              ) : null}
            </div>
          </GridCard>
        ) : (
          <Suspense fallback={<ProfileCompanySkeleton />}>
            <ProfileCompaniesSectionServer
              customerIds={accessibleCustomerIds}
              accessEntries={Array.from(accessRoleByCustomer.entries()).map(([customerId, access]) => ({
                customerId,
                role: access.role ?? null,
              }))}
              shouldMockGlobalAdminCompanies={shouldMockGlobalAdminCompanies}
            />
          </Suspense>
        )}
      </section>
    </main>
  );
}

function SectionHeading({ title, description }: { title: string; description: string }) {
  return (
    <div>
      <h2 className="text-base font-semibold text-slate-900">{title}</h2>
      <p className="mt-0.5 text-sm text-slate-500">{description}</p>
    </div>
  );
}

async function ProfileCompaniesSectionServer({
  customerIds,
  accessEntries,
  shouldMockGlobalAdminCompanies,
}: {
  customerIds: number[];
  accessEntries: Array<{ customerId: number; role: string | null }>;
  shouldMockGlobalAdminCompanies: boolean;
}) {
  const { cards, companyError } = await loadCompanyCards(customerIds);

  return (
    <ProfileCompaniesSection
      initialCards={cards}
      companyError={companyError}
      accessEntries={accessEntries}
      shouldMockGlobalAdminCompanies={shouldMockGlobalAdminCompanies}
    />
  );
}

async function loadCompanyCards(customerIds: number[]): Promise<{
  cards: CompanyCardState[];
  companyError: string | null;
}> {
  const results = await Promise.all(
    customerIds.map(async (customerId) => {
      try {
        const [company, accesses] = await Promise.all([
          fetchCustomerDetailsServer(customerId),
          fetchCustomerAccessesServer(customerId),
        ]);

        if (!company) {
          return {
            customerId,
            company: null,
            accesses: [],
            status: "error" as const,
            error: "Fant ikke selskapsinformasjon.",
          };
        }

        return {
          customerId,
          company,
          accesses,
          status: "ready" as const,
          error: null,
        };
      } catch (error) {
        return {
          customerId,
          company: null,
          accesses: [],
          status: "error" as const,
          error:
            error instanceof Error
              ? error.message
              : "Kunne ikke hente selskapsdata.",
        };
      }
    }),
  );

  const hasReadyCard = results.some((card) => card.status === "ready");
  return {
    cards: results,
    companyError: hasReadyCard ? null : "Kunne ikke hente selskapsinformasjon akkurat nå.",
  };
}

async function fetchCustomerDetailsServer(customerId: number): Promise<CustomerDetails | null> {
  const apiKey =
    process.env.BJUGSTAD_API_KEY_PRIMARY?.trim() ||
    process.env.BJUGSTAD_API_KEY_SECONDARY?.trim();
  const baseUrl = process.env.BJUGSTAD_API_BASEURL?.trim();

  if (!apiKey || !baseUrl) {
    throw new Error("Mangler konfigurasjon for Bjugstad API");
  }

  const url = `${baseUrl.replace(/\/$/, "")}/GetCustomerById?customerId=${customerId}`;

  const response = await fetch(url, {
    cache: "no-store",
    headers: {
      Accept: "application/json",
      "Ocp-Apim-Subscription-Key": apiKey,
    },
  });

  if (!response.ok) {
    throw new Error("Kunne ikke hente kundeinformasjon");
  }

  return (await response.json()) as CustomerDetails | null;
}

async function fetchCustomerAccessesServer(customerId: number): Promise<CustomerAccessEntry[]> {
  const accesses = await prisma.userCustomerAccess.findMany({
    where: { customerId },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          phone: true,
          email: true,
        },
      },
    },
  });

  return accesses.map((access) => ({
    userId: access.userId,
    role: access.role,
    name: access.user?.name ?? null,
    phone: access.user?.phone ?? null,
    email: access.user?.email ?? null,
  }));
}

function normalizeCustomerId(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string") {
    const parsed = Number.parseInt(value, 10);
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
}

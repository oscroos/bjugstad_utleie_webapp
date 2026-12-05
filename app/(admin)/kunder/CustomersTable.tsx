"use client";

import { useMemo, useState } from "react";
import DataGrid, { type GridColumn } from "@/components/DataGrid";
import {
  GRID_TONES,
  GridCount,
  GridFigure,
  GridFigures,
  GridMuted,
  GridSearch,
  GridSegments,
  GridToolbar,
  matchesSearch,
  searchTextOf,
} from "@/components/DataGridParts";
import CustomerAccessDialog, {
  type AccessDialogState,
  type CustomerAccessEntry,
} from "@/components/dialogs/CustomerAccessDialog";
import { fetchCustomerDetails } from "@/lib/api/customers";
import { formatPhone } from "@/lib/formatters";

// The Kunder tab (admin) in the new table design: key figures, a filter, a
// search field and one dense grid. A click on a row opens the customer.

export type Customer = {
  customerId: number;
  name?: string;
  email?: string;
  address?: string;
  postalCode?: string;
  city?: string;
  contact?: string;
  telephoneNumber?: string;
  organizationNumber?: string;
  customerNumber?: number;
};

/** How each customer uses the rental company and the portal, keyed by customer id. */
export type CustomerUsage = {
  /** Users with access to the customer in the portal. */
  portalUsers: Record<number, number>;
  /** Rental agreements that run today. Null when the agreements could not be fetched. */
  runningAgreements: Record<number, number> | null;
};

type Row = {
  customer: Customer;
  key: string;
  place: string | null;
  portalUsers: number;
  /** Null when the agreements could not be fetched. */
  runningAgreements: number | null;
  missingContact: boolean;
  searchText: string;
};

type View = "all" | "withAgreements" | "withUsers" | "missingContact";

const VIEW_MATCH: Record<View, (row: Row) => boolean> = {
  all: () => true,
  withAgreements: (row) => (row.runningAgreements ?? 0) > 0,
  withUsers: (row) => row.portalUsers > 0,
  missingContact: (row) => row.missingContact,
};

const VIEW_LABELS: Array<{ value: View; label: string }> = [
  { value: "all", label: "Alle" },
  { value: "withAgreements", label: "Med løpende avtaler" },
  { value: "withUsers", label: "Med portalbrukere" },
  { value: "missingContact", label: "Mangler kontaktinfo" },
];

const CLOSED_DIALOG: AccessDialogState = {
  open: false,
  loading: false,
  error: null,
  customerId: null,
  customerName: "",
  customer: null,
  accesses: [],
};

export default function CustomersTable({ customers, usage }: { customers: Customer[]; usage: CustomerUsage }) {
  const [dialogState, setDialogState] = useState<AccessDialogState>(CLOSED_DIALOG);
  const [view, setView] = useState<View>("all");
  const [search, setSearch] = useState("");
  const agreementsKnown = usage.runningAgreements !== null;

  const rows = useMemo<Row[]>(
    () =>
      customers.map((customer, index) => {
        const place = [customer.postalCode?.trim(), customer.city?.trim()].filter(Boolean).join(" ") || null;
        return {
          customer,
          key: customer.customerId?.toString() ?? `kunde-${index}`,
          place,
          portalUsers: usage.portalUsers[customer.customerId] ?? 0,
          runningAgreements: usage.runningAgreements ? usage.runningAgreements[customer.customerId] ?? 0 : null,
          missingContact: !customer.telephoneNumber?.trim() && !customer.email?.trim(),
          searchText: searchTextOf([
            customer.name,
            customer.customerId,
            customer.customerNumber,
            customer.organizationNumber,
            customer.contact,
            customer.telephoneNumber,
            customer.email,
            customer.address,
            place,
          ]),
        };
      }),
    [customers, usage],
  );

  const counts = useMemo(
    () =>
      Object.fromEntries(VIEW_LABELS.map(({ value }) => [value, rows.filter(VIEW_MATCH[value]).length])) as Record<
        View,
        number
      >,
    [rows],
  );
  const totals = useMemo(
    () => ({
      agreements: rows.reduce((sum, row) => sum + (row.runningAgreements ?? 0), 0),
      users: rows.reduce((sum, row) => sum + row.portalUsers, 0),
    }),
    [rows],
  );

  const visibleRows = useMemo(
    () => rows.filter((row) => VIEW_MATCH[view](row) && matchesSearch(row.searchText, search)),
    [rows, search, view],
  );

  async function openCustomer(customer: Customer) {
    const customerId = customer.customerId;
    if (!customerId) return;

    setDialogState({
      ...CLOSED_DIALOG,
      open: true,
      loading: true,
      customerId,
      customerName: customer.name?.trim() || "Kunde",
    });

    try {
      const [details, accesses] = await Promise.all([
        fetchCustomerDetails(customerId),
        fetchCustomerAccesses(customerId),
      ]);
      setDialogState((prev) => ({ ...prev, loading: false, customer: details, accesses }));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Kunne ikke hente data";
      setDialogState((prev) => ({ ...prev, loading: false, error: message }));
    }
  }

  const text = (value: string | undefined, className = "") =>
    value?.trim() ? (
      <span className={`block truncate ${className}`} title={value}>
        {value}
      </span>
    ) : (
      <GridMuted>-</GridMuted>
    );

  const columns: GridColumn<Row>[] = [
    {
      id: "name",
      header: "Kunde",
      sortValue: (row) => row.customer.name ?? null,
      className: "max-w-[18rem]",
      cell: (row) => (
        <span className="block truncate font-medium text-slate-900" title={row.customer.name}>
          {row.customer.name?.trim() || "Ukjent"}
        </span>
      ),
    },
    {
      id: "customerNumber",
      header: "Kundenr.",
      sortValue: (row) => row.customer.customerNumber ?? null,
      className: "whitespace-nowrap font-mono text-xs text-slate-600",
      cell: (row) => row.customer.customerNumber ?? <GridMuted>-</GridMuted>,
    },
    {
      id: "organization",
      header: "Org.nr.",
      sortValue: (row) => row.customer.organizationNumber ?? null,
      className: "whitespace-nowrap font-mono text-xs text-slate-600",
      cell: (row) => row.customer.organizationNumber?.trim() || <GridMuted>-</GridMuted>,
    },
    {
      id: "contact",
      header: "Kontakt",
      sortValue: (row) => row.customer.contact ?? null,
      className: "max-w-[12rem]",
      cell: (row) => text(row.customer.contact),
    },
    {
      id: "phone",
      header: "Telefon",
      sortValue: (row) => row.customer.telephoneNumber ?? null,
      className: "whitespace-nowrap tabular-nums",
      cell: (row) =>
        row.customer.telephoneNumber?.trim() ? formatPhone(row.customer.telephoneNumber) : <GridMuted>-</GridMuted>,
    },
    {
      id: "email",
      header: "E-post",
      sortValue: (row) => row.customer.email ?? null,
      className: "max-w-[14rem]",
      cell: (row) => text(row.customer.email),
    },
    {
      id: "place",
      header: "Sted",
      sortValue: (row) => row.customer.city ?? null,
      className: "max-w-[12rem]",
      cell: (row) =>
        row.place ? (
          <span className="block truncate" title={[row.customer.address, row.place].filter(Boolean).join(", ")}>
            {row.place}
          </span>
        ) : (
          <GridMuted>-</GridMuted>
        ),
    },
    {
      id: "agreements",
      header: "Løpende avtaler",
      align: "right",
      sortValue: (row) => row.runningAgreements,
      cell: (row) =>
        row.runningAgreements === null ? (
          <GridMuted>-</GridMuted>
        ) : (
          <GridCount value={row.runningAgreements} muted={row.runningAgreements === 0} />
        ),
    },
    {
      id: "users",
      header: "Portalbrukere",
      align: "right",
      sortValue: (row) => row.portalUsers,
      cell: (row) => <GridCount value={row.portalUsers} muted={row.portalUsers === 0} />,
    },
  ];

  return (
    <div className="space-y-4">
      <GridFigures>
        <GridFigure
          label="Kunder"
          value={counts.all}
          detail="I Bjugstads kunderegister"
          tone="blue"
          active={view === "all"}
          onClick={() => setView("all")}
        />
        <GridFigure
          label="Med løpende avtaler"
          value={counts.withAgreements}
          detail={agreementsKnown ? `${totals.agreements} avtaler til sammen` : "Avtalene kunne ikke hentes"}
          tone="emerald"
          active={view === "withAgreements"}
          onClick={() => setView("withAgreements")}
        />
        <GridFigure
          label="Med portalbrukere"
          value={counts.withUsers}
          detail={`${totals.users} tilganger til sammen`}
          tone="violet"
          active={view === "withUsers"}
          onClick={() => setView("withUsers")}
        />
        <GridFigure
          label="Mangler kontaktinfo"
          value={counts.missingContact}
          detail="Verken telefon eller e-post"
          tone="amber"
          active={view === "missingContact"}
          onClick={() => setView("missingContact")}
        />
      </GridFigures>

      <DataGrid
        rows={visibleRows}
        columns={columns}
        getRowId={(row) => row.key}
        defaultSort={{ columnId: "name", direction: "asc" }}
        // Green for customers with something running, grey for the rest.
        rowAccent={(row) =>
          row.runningAgreements === null
            ? undefined
            : GRID_TONES[row.runningAgreements > 0 ? "emerald" : "slate"].accent
        }
        onRowClick={(row) => void openCustomer(row.customer)}
        resetPageKey={`${view}|${search}`}
        rowNoun="kunder"
        emptyMessage={search.trim() ? "Ingen kunder passer med søket." : "Ingen kunder i dette utvalget."}
        toolbar={
          <GridToolbar>
            <GridSegments
              label="Filtrer kunder"
              value={view}
              onChange={setView}
              options={VIEW_LABELS.map((entry) => ({ ...entry, count: counts[entry.value] }))}
            />
            <GridSearch
              value={search}
              onChange={setSearch}
              placeholder="Søk på kunde, org.nr., kontakt, sted..."
              label="Søk i kunder"
            />
          </GridToolbar>
        }
      />

      <CustomerAccessDialog state={dialogState} onClose={() => setDialogState(CLOSED_DIALOG)} />
    </div>
  );
}

async function fetchCustomerAccesses(customerId: number): Promise<CustomerAccessEntry[]> {
  const response = await fetch(`/api/customers/${customerId}/accesses`, { cache: "no-store" });
  const payload = (await response.json().catch(() => ({}))) as { accesses?: CustomerAccessEntry[]; error?: string };
  if (!response.ok) {
    throw new Error(payload.error ?? "Kunne ikke hente tilganger");
  }
  return payload.accesses ?? [];
}

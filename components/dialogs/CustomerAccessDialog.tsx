"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { IconBuilding, IconLoader2, IconTrash } from "@tabler/icons-react";
import { AGREEMENT_STATUS, AgreementDuration, AgreementMachines, AgreementStatusPill } from "@/components/AgreementParts";
import DataGrid, { type GridColumn } from "@/components/DataGrid";
import {
  GRID_TONES,
  GridAvatar,
  GridFact,
  GridFacts,
  GridMuted,
  GridPill,
  gridLinkClass,
  gridText,
  type GridTone,
} from "@/components/DataGridParts";
import {
  DialogFactsSkeleton,
  DialogFooterNote,
  DialogFrame,
  DialogIcon,
  DialogMessage,
  DialogNotice,
  DialogRowsSkeleton,
  DialogSection,
  DialogSkeleton,
  type DialogBreadcrumb,
} from "@/components/dialogs/DialogFrame";
import { getAgreementDurationDays, getAgreementTiming } from "@/lib/agreement-status";
import { destructiveIconButtonClass, standardButtonClass } from "@/lib/buttonStyles";
import { formatDate, formatPhone, normalizePhone } from "@/lib/formatters";

// The popup for one customer: company details, contact persons, the customer's
// rental agreements, and the portal users who have access to it.

export type CustomerContactPerson = {
  contactPersonId: number;
  name?: string | null;
  telephoneNumber?: string | null;
  email?: string | null;
};

export type CustomerDetails = {
  customerId: number;
  name?: string | null;
  email?: string | null;
  address?: string | null;
  postalCode?: string | null;
  city?: string | null;
  contact?: string | null;
  telephoneNumber?: string | null;
  organizationNumber?: string | null;
  customerNumber?: number | null;
  contactPersons?: CustomerContactPerson[] | null;
};

export type CustomerAccessEntry = {
  userId: string;
  role: "admin" | "user" | string;
  name: string | null;
  phone: string | null;
  email: string | null;
};

export type AccessPermissions = {
  canEditRoles: boolean;
  canRemoveUsers: boolean;
  canSave: boolean;
};

export type AccessDialogState = {
  open: boolean;
  loading: boolean;
  error: string | null;
  customerId: number | null;
  customerName: string;
  customer: CustomerDetails | null;
  accesses: CustomerAccessEntry[];
};

type CustomerAgreementSummary = {
  id: string;
  customerId?: number | null;
  customerName?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  isActive: boolean;
  comment?: string | null;
  projectNumber?: string | null;
  contactPersonName?: string | null;
  contactPersonTelephoneNumber?: string | null;
  contactPersonEmail?: string | null;
  customerContactPersonId?: string | number | null;
  customerContactPersonName?: string | null;
  customerContactPersonTelephoneNumber?: string | null;
  customerContactPersonEmail?: string | null;
  insuranceIncluded?: boolean | null;
  contractPrice?: boolean | null;
  location?: string | null;
  createdBy?: string | null;
  createdByTelephoneNumber?: string | null;
  machines: Array<{ id?: string; name?: string | null; make?: string | null }>;
};

export default function CustomerAccessDialog({
  state,
  onClose,
  permissions,
  onBack,
  onAgreementClick,
  onMachineClick,
  breadcrumbs,
}: {
  state: AccessDialogState;
  onClose: () => void;
  permissions?: AccessPermissions;
  onBack?: () => void;
  onAgreementClick?: (agreement: CustomerAgreementSummary) => void;
  onMachineClick?: (machine: {
    id?: string | number | null;
    name?: string | null;
    make?: string | null;
  }) => void;
  breadcrumbs?: DialogBreadcrumb[];
}) {
  const { open, loading, error, customer, accesses, customerId, customerName } = state;
  const [entries, setEntries] = useState<CustomerAccessEntry[]>(accesses);
  const agreementsCacheRef = useRef<Record<number, CustomerAgreementSummary[]>>({});
  const [agreementsState, setAgreementsState] = useState<{
    status: "idle" | "loading" | "ready" | "error";
    agreements: CustomerAgreementSummary[];
    error: string | null;
  }>({
    status: "idle",
    agreements: [],
    error: null,
  });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const effectivePermissions = permissions ?? {
    canEditRoles: true,
    canRemoveUsers: true,
    canSave: true,
  };

  useEffect(() => {
    setEntries(accesses);
    setSaveError(null);
    setSaving(false);
  }, [accesses, state.open]);

  useEffect(() => {
    if (!customerId) {
      setAgreementsState({ status: "idle", agreements: [], error: null });
      return;
    }
    if (!open) return;

    const currentCustomerId = customerId;

    if (agreementsCacheRef.current[currentCustomerId]) {
      setAgreementsState({
        status: "ready",
        agreements: agreementsCacheRef.current[currentCustomerId],
        error: null,
      });
      return;
    }

    const controller = new AbortController();
    let isCancelled = false;

    async function fetchAgreements() {
      setAgreementsState({ status: "loading", agreements: [], error: null });

      try {
        const response = await fetch("/api/agreements", {
          cache: "no-store",
          signal: controller.signal,
        });
        const payload = (await response.json().catch(() => ({}))) as {
          active?: Array<{
            id: string;
            customerId?: number;
            customerName?: string | null;
            startDate?: string | null;
            endDate?: string | null;
            comment?: string | null;
            projectNumber?: string | null;
            contactPersonName?: string | null;
            contactPersonTelephoneNumber?: string | null;
            contactPersonEmail?: string | null;
            customerContactPersonId?: string | number | null;
            customerContactPersonName?: string | null;
            customerContactPersonTelephoneNumber?: string | null;
            customerContactPersonEmail?: string | null;
            insuranceIncluded?: boolean | null;
            contractPrice?: boolean | null;
            location?: string | null;
            createdBy?: string | null;
            createdByTelephoneNumber?: string | null;
            machines?: Array<{ id?: string; name?: string | null; make?: string | null }>;
          }>;
          historical?: Array<{
            id: string;
            customerId?: number;
            customerName?: string | null;
            startDate?: string | null;
            endDate?: string | null;
            comment?: string | null;
            projectNumber?: string | null;
            contactPersonName?: string | null;
            contactPersonTelephoneNumber?: string | null;
            contactPersonEmail?: string | null;
            customerContactPersonId?: string | number | null;
            customerContactPersonName?: string | null;
            customerContactPersonTelephoneNumber?: string | null;
            customerContactPersonEmail?: string | null;
            insuranceIncluded?: boolean | null;
            contractPrice?: boolean | null;
            location?: string | null;
            createdBy?: string | null;
            createdByTelephoneNumber?: string | null;
            machines?: Array<{ id?: string; name?: string | null; make?: string | null }>;
          }>;
          error?: string;
        };

        if (isCancelled) return;

        if (!response.ok) {
          setAgreementsState({
            status: "error",
            agreements: [],
            error: payload.error ?? "Kunne ikke hente leieavtaler",
          });
          return;
        }

        const agreements = [
          ...(payload.active ?? []).map((agreement) => ({ ...agreement, isActive: true })),
          ...(payload.historical ?? []).map((agreement) => ({ ...agreement, isActive: false })),
        ]
          .filter((agreement) => agreement.customerId === currentCustomerId)
          .map((agreement) => ({
            id: agreement.id,
            customerId: agreement.customerId ?? null,
            customerName: agreement.customerName ?? null,
            startDate: agreement.startDate ?? null,
            endDate: agreement.endDate ?? null,
            isActive: agreement.isActive,
            comment: agreement.comment ?? null,
            projectNumber: agreement.projectNumber ?? null,
            contactPersonName: agreement.contactPersonName ?? null,
            contactPersonTelephoneNumber: agreement.contactPersonTelephoneNumber ?? null,
            contactPersonEmail: agreement.contactPersonEmail ?? null,
            customerContactPersonId: agreement.customerContactPersonId ?? null,
            customerContactPersonName: agreement.customerContactPersonName ?? null,
            customerContactPersonTelephoneNumber:
              agreement.customerContactPersonTelephoneNumber ?? null,
            customerContactPersonEmail: agreement.customerContactPersonEmail ?? null,
            insuranceIncluded: agreement.insuranceIncluded ?? null,
            contractPrice: agreement.contractPrice ?? null,
            location: agreement.location ?? null,
            createdBy: agreement.createdBy ?? null,
            createdByTelephoneNumber: agreement.createdByTelephoneNumber ?? null,
            machines: agreement.machines ?? [],
          }))
          .sort(compareCustomerAgreements);

        agreementsCacheRef.current[currentCustomerId] = agreements;
        setAgreementsState({
          status: "ready",
          agreements,
          error: null,
        });
      } catch (err) {
        if (isCancelled) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        const message = err instanceof Error ? err.message : "Kunne ikke hente leieavtaler";
        setAgreementsState({ status: "error", agreements: [], error: message });
      }
    }

    fetchAgreements();

    return () => {
      isCancelled = true;
      controller.abort();
    };
  }, [open, customerId]);

  const isDirty = useMemo(() => {
    if (entries.length !== accesses.length) return true;
    const byId = new Map(entries.map((a) => [a.userId, a.role]));
    return accesses.some((a) => byId.get(a.userId) !== a.role);
  }, [entries, accesses]);

  function toggleRole(userId: string) {
    if (!effectivePermissions.canEditRoles) return;
    setEntries((prev) =>
      prev.map((entry) =>
        entry.userId === userId
          ? { ...entry, role: entry.role === "admin" ? "user" : "admin" }
          : entry,
      ),
    );
  }

  function removeEntry(userId: string) {
    if (!effectivePermissions.canRemoveUsers) return;
    setEntries((prev) => prev.filter((entry) => entry.userId !== userId));
  }

  async function handleSave() {
    if (!effectivePermissions.canSave || !customerId || saving || !isDirty) return;
    setSaving(true);
    setSaveError(null);
    try {
      const response = await fetch(`/api/customers/${customerId}/accesses`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accesses: entries.map((entry) => ({
            userId: entry.userId,
            role: entry.role === "admin" ? "admin" : "user",
          })),
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error((payload as { error?: string }).error ?? "Kunne ikke lagre endringer");
      }
      onClose();
    } catch (err) {
      console.error("Failed to save accesses", err);
      setSaveError(err instanceof Error ? err.message : "Kunne ikke lagre endringer");
    } finally {
      setSaving(false);
    }
  }

  if (!open) return null;

  const { canEditRoles, canRemoveUsers, canSave } = effectivePermissions;
  const contactPersons = customer?.contactPersons ?? [];
  const ready = !loading && !error;

  const contactColumns: GridColumn<CustomerContactPerson>[] = [
    {
      id: "name",
      header: "Navn",
      sortValue: (person) => person.name ?? null,
      className: "max-w-[20rem]",
      cell: (person) => (
        <span className="flex items-center gap-2.5">
          <GridAvatar name={person.name} seed={String(person.contactPersonId)} />
          <span className="truncate font-medium text-slate-900">{person.name?.trim() || "Ukjent navn"}</span>
        </span>
      ),
    },
    {
      id: "phone",
      header: "Telefon",
      sortValue: (person) => person.telephoneNumber ?? null,
      className: "whitespace-nowrap tabular-nums",
      cell: (person) =>
        person.telephoneNumber?.trim() ? (
          formatPhone(normalizePhone(person.telephoneNumber) ?? person.telephoneNumber)
        ) : (
          <GridMuted>-</GridMuted>
        ),
    },
    {
      id: "email",
      header: "E-post",
      sortValue: (person) => person.email ?? null,
      className: "max-w-[20rem]",
      cell: (person) => gridText(person.email, "block truncate"),
    },
  ];

  const agreementColumns: GridColumn<CustomerAgreementSummary>[] = [
    {
      id: "id",
      header: "Avtale",
      sortValue: (agreement) => agreement.id,
      className: "whitespace-nowrap",
      cell: (agreement) =>
        onAgreementClick ? (
          <button
            type="button"
            onClick={() => onAgreementClick(agreement)}
            className={`${gridLinkClass} font-mono text-[12.5px] font-semibold`}
          >
            {agreement.id}
          </button>
        ) : (
          <span className="font-mono text-[12.5px] font-semibold text-slate-900">{agreement.id}</span>
        ),
    },
    {
      id: "status",
      header: "Status",
      sortValue: (agreement) => AGREEMENT_STATUS[timingOf(agreement).status].label,
      cell: (agreement) => <AgreementStatusPill status={timingOf(agreement).status} />,
    },
    {
      id: "startDate",
      header: "Start",
      align: "right",
      sortValue: (agreement) => toTimestamp(agreement.startDate),
      className: "whitespace-nowrap",
      cell: (agreement) => formatDate(agreement.startDate, { showTime: false }) ?? <GridMuted>-</GridMuted>,
    },
    {
      id: "endDate",
      header: "Slutt",
      align: "right",
      sortValue: (agreement) => toTimestamp(agreement.endDate),
      className: "whitespace-nowrap",
      cell: (agreement) => formatDate(agreement.endDate, { showTime: false }) ?? <GridMuted>Åpen</GridMuted>,
    },
    {
      id: "duration",
      header: "Varighet",
      sortValue: (agreement) => getAgreementDurationDays(agreement.startDate, agreement.endDate),
      className: "whitespace-nowrap",
      cell: (agreement) => (
        <AgreementDuration
          timing={timingOf(agreement)}
          durationDays={getAgreementDurationDays(agreement.startDate, agreement.endDate)}
        />
      ),
    },
    {
      id: "machines",
      header: "Maskiner",
      sortValue: (agreement) => agreement.machines.length,
      className: "min-w-[14rem]",
      cell: (agreement) => (
        <AgreementMachines
          machines={agreement.machines}
          keyPrefix={agreement.id}
          onMachineClick={onMachineClick}
          onMore={onAgreementClick ? () => onAgreementClick(agreement) : undefined}
        />
      ),
    },
  ];

  const accessColumns: GridColumn<CustomerAccessEntry>[] = [
    {
      id: "name",
      header: "Bruker",
      sortValue: (access) => access.name ?? null,
      className: "max-w-[18rem]",
      cell: (access) => (
        <span className="flex items-center gap-2.5">
          <GridAvatar name={access.name} seed={access.userId} />
          <span className="truncate font-medium text-slate-900">{access.name?.trim() || "Ukjent bruker"}</span>
        </span>
      ),
    },
    {
      id: "phone",
      header: "Telefon",
      sortValue: (access) => access.phone ?? null,
      className: "whitespace-nowrap tabular-nums",
      cell: (access) => (access.phone ? formatPhone(access.phone) : <GridMuted>-</GridMuted>),
    },
    {
      id: "email",
      header: "E-post",
      sortValue: (access) => access.email ?? null,
      className: "max-w-[18rem]",
      cell: (access) => gridText(access.email, "block truncate"),
    },
    {
      id: "role",
      header: "Rolle",
      sortValue: (access) => formatCompanyRole(access.role),
      cell: (access) =>
        canEditRoles ? (
          <button
            type="button"
            onClick={() => toggleRole(access.userId)}
            title="Klikk for å bytte mellom selskapsadmin og selskapsbruker"
            className="cursor-pointer rounded-full transition hover:brightness-95"
          >
            <GridPill tone={companyRoleTone(access.role)}>{formatCompanyRole(access.role)}</GridPill>
          </button>
        ) : (
          <GridPill tone={companyRoleTone(access.role)}>{formatCompanyRole(access.role)}</GridPill>
        ),
    },
    ...(canRemoveUsers
      ? [
          {
            id: "remove",
            header: "",
            align: "right",
            className: "w-px",
            cell: (access) => (
              <button
                type="button"
                onClick={() => removeEntry(access.userId)}
                className={destructiveIconButtonClass}
                aria-label="Fjern"
                title="Fjern"
              >
                <IconTrash className="h-4 w-4" />
              </button>
            ),
          } satisfies GridColumn<CustomerAccessEntry>,
        ]
      : []),
  ];

  // Agreements that run today, for the pill in the header.
  const runningAgreements =
    agreementsState.status === "ready"
      ? agreementsState.agreements.filter((agreement) => {
          const status = timingOf(agreement).status;
          return status === "ACTIVE" || status === "ENDING";
        }).length
      : 0;

  return (
    <DialogFrame
      kind="Kunde"
      title={customerName || "Kunde"}
      subtitle={customerId ? `ID ${customerId}` : null}
      lead={<DialogIcon icon={IconBuilding} />}
      status={
        ready && runningAgreements > 0 ? (
          <GridPill tone="emerald">
            {runningAgreements} {runningAgreements === 1 ? "løpende avtale" : "løpende avtaler"}
          </GridPill>
        ) : null
      }
      breadcrumbs={breadcrumbs}
      onBack={onBack}
      onClose={onClose}
      closeLabel={ready && canSave && isDirty ? "Avbryt" : "Lukk"}
      footerNote={
        !ready || !canSave ? null : saveError ? (
          <DialogFooterNote tone="error">{saveError}</DialogFooterNote>
        ) : isDirty ? (
          <DialogFooterNote>Du har ulagrede endringer.</DialogFooterNote>
        ) : null
      }
      actions={
        ready && canSave ? (
          <button type="button" onClick={handleSave} disabled={!isDirty || saving} className={standardButtonClass}>
            {saving ? (
              <>
                <IconLoader2 className="h-4 w-4 animate-spin" />
                Lagrer...
              </>
            ) : (
              "Lagre"
            )}
          </button>
        ) : null
      }
    >
      {loading ? (
        <DialogSkeleton label="Laster kundeinformasjon og tilganger">
          <DialogSection title="Generelt">
            <DialogFactsSkeleton count={6} />
          </DialogSection>
          <DialogSection title="Kontaktpersoner">
            <DialogRowsSkeleton rows={3} />
          </DialogSection>
          <DialogSection title="Tilknyttede leieavtaler">
            <DialogRowsSkeleton rows={3} />
          </DialogSection>
          <DialogSection title="Brukertilganger">
            <DialogRowsSkeleton rows={3} />
          </DialogSection>
        </DialogSkeleton>
      ) : error ? (
        <DialogNotice tone="error">{error}</DialogNotice>
      ) : (
        <>
          <DialogSection title="Generelt">
            {customer ? (
              <GridFacts>
                <GridFact label="Kundenummer">{gridText(customer.customerNumber, "font-mono")}</GridFact>
                <GridFact label="Org.nr.">{gridText(customer.organizationNumber, "font-mono")}</GridFact>
                <GridFact label="Kontakt">{gridText(customer.contact)}</GridFact>
                <GridFact label="Telefon">
                  {customer.telephoneNumber?.trim() ? (
                    <span className="tabular-nums">
                      {formatPhone(normalizePhone(customer.telephoneNumber) ?? customer.telephoneNumber)}
                    </span>
                  ) : (
                    <GridMuted>-</GridMuted>
                  )}
                </GridFact>
                <GridFact label="E-post">{gridText(customer.email)}</GridFact>
                <GridFact label="Adresse">{gridText(addressOf(customer))}</GridFact>
              </GridFacts>
            ) : (
              <DialogMessage>Fant ikke kundeinformasjon.</DialogMessage>
            )}
          </DialogSection>

          <DialogSection title="Kontaktpersoner" count={contactPersons.length}>
            {contactPersons.length === 0 ? (
              <DialogMessage>Ingen kontaktpersoner registrert.</DialogMessage>
            ) : (
              <DataGrid
                embedded
                rows={contactPersons}
                columns={contactColumns}
                getRowId={(person) => String(person.contactPersonId)}
                pageSizeOptions={[5, 10, 25]}
                rowNoun="kontakter"
              />
            )}
          </DialogSection>

          <DialogSection
            title="Tilknyttede leieavtaler"
            count={agreementsState.status === "ready" ? agreementsState.agreements.length : undefined}
          >
            {agreementsState.status === "loading" || agreementsState.status === "idle" ? (
              <DialogRowsSkeleton rows={3} />
            ) : agreementsState.status === "error" ? (
              <DialogMessage tone="error">{agreementsState.error ?? "Kunne ikke hente leieavtaler"}</DialogMessage>
            ) : agreementsState.agreements.length === 0 ? (
              <DialogMessage>Ingen leieavtaler funnet for denne kunden.</DialogMessage>
            ) : (
              // No default sort: the list arrives with running agreements first, newest on top.
              <DataGrid
                embedded
                rows={agreementsState.agreements}
                columns={agreementColumns}
                getRowId={(agreement) => agreement.id}
                rowAccent={(agreement) => GRID_TONES[AGREEMENT_STATUS[timingOf(agreement).status].tone].accent}
                pageSizeOptions={[5, 10, 25]}
                rowNoun="avtaler"
              />
            )}
          </DialogSection>

          <DialogSection title="Brukertilganger" count={entries.length}>
            {entries.length === 0 ? (
              <DialogMessage>Ingen registrerte tilganger for denne kunden.</DialogMessage>
            ) : (
              <DataGrid
                embedded
                rows={entries}
                columns={accessColumns}
                getRowId={(access) => access.userId}
                pageSizeOptions={[10, 25, 50]}
                rowNoun="brukere"
              />
            )}
          </DialogSection>
        </>
      )}
    </DialogFrame>
  );
}

function timingOf(agreement: CustomerAgreementSummary) {
  return getAgreementTiming(agreement.startDate, agreement.endDate);
}

function addressOf(customer: Pick<CustomerDetails, "address" | "postalCode" | "city">) {
  const postalCity = [customer.postalCode?.trim(), customer.city?.trim()].filter(Boolean).join(" ");
  return [customer.address?.trim(), postalCity].filter(Boolean).join(", ");
}

function formatCompanyRole(role: string) {
  switch (role) {
    case "admin":
      return "Selskapsadmin";
    case "user":
      return "Selskapsbruker";
    default:
      return role || "Ukjent";
  }
}

function companyRoleTone(role: string): GridTone {
  return role === "admin" ? "amber" : "blue";
}

function compareCustomerAgreements(a: CustomerAgreementSummary, b: CustomerAgreementSummary) {
  if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
  const byStart = (toTimestamp(b.startDate) ?? 0) - (toTimestamp(a.startDate) ?? 0);
  if (byStart !== 0) return byStart;
  return (toTimestamp(b.endDate) ?? 0) - (toTimestamp(a.endDate) ?? 0);
}

function toTimestamp(value?: string | Date | null) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.getTime();
}

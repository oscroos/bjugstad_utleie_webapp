"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { IconLoader2, IconTrash } from "@tabler/icons-react";
import DataGrid, { type GridColumn } from "@/components/DataGrid";
import {
  GridAvatar,
  GridCard,
  GridCount,
  GridFact,
  GridFacts,
  GridMuted,
  GridPill,
  gridLinkClass,
  type GridTone,
} from "@/components/DataGridParts";
import CustomerAccessDialog, {
  type AccessDialogState,
  type CustomerAccessEntry,
} from "@/components/dialogs/CustomerAccessDialog";
import { destructiveIconButtonClass, standardButtonClass } from "@/lib/buttonStyles";
import { formatCustomerAddress, formatPhone, normalizePhone } from "@/lib/formatters";
import type { CompanyCardState } from "./profileTypes";

// The companies the user belongs to, on Min profil: one card per company with
// its details and the users who have access to it. Company admins can change
// roles and remove users there. A click on the company name opens the same
// company dialog as in the admin tables, with contact persons and agreements.

export default function ProfileCompaniesSection({
  initialCards,
  companyError,
  accessEntries,
  shouldMockGlobalAdminCompanies,
}: {
  initialCards: CompanyCardState[];
  companyError: string | null;
  accessEntries: Array<{ customerId: number; role: string | null }>;
  shouldMockGlobalAdminCompanies: boolean;
}) {
  const [companyCards, setCompanyCards] = useState<CompanyCardState[]>(initialCards);
  const [dialogState, setDialogState] = useState<AccessDialogState>(CLOSED_DIALOG);
  // Whether the user may change accesses in the company whose dialog is open.
  const [dialogCanManage, setDialogCanManage] = useState(false);
  const router = useRouter();

  useEffect(() => {
    setCompanyCards(initialCards);
  }, [initialCards]);

  const accessRoleByCustomer = useMemo(
    () => new Map(accessEntries.map((entry) => [entry.customerId, entry.role])),
    [accessEntries],
  );

  function handleAccessesUpdated(customerId: number, updatedAccesses: CustomerAccessEntry[]) {
    setCompanyCards((prev) =>
      prev.map((card) => (card.customerId === customerId ? { ...card, accesses: updatedAccesses } : card)),
    );
  }

  // The card already has the company's details and accesses, so the dialog opens with them at once.
  function openCompany(card: CompanyCardState, canManage: boolean) {
    if (!card.company) return;
    setDialogCanManage(canManage);
    setDialogState({
      ...CLOSED_DIALOG,
      open: true,
      customerId: card.customerId,
      customerName: card.company.name?.trim() || "Kunde",
      customer: card.company,
      accesses: card.accesses,
    });
  }

  function closeCompany() {
    setDialogState(CLOSED_DIALOG);
    // Accesses may have been changed in the dialog; reload the cards.
    if (dialogCanManage) router.refresh();
  }

  return (
    <div className="space-y-4">
      {companyCards.map((card) => {
        const role = accessRoleByCustomer.get(card.customerId) ?? null;
        const canManage = role === "admin" && !shouldMockGlobalAdminCompanies;
        return (
          <CompanyProfileCard
            key={card.customerId}
            card={card}
            // Administrators see example companies here; their own role in them is "administrator".
            viewerRole={shouldMockGlobalAdminCompanies ? "super_admin" : role}
            canManageAccesses={canManage}
            onAccessesUpdated={handleAccessesUpdated}
            onOpen={() => openCompany(card, canManage)}
          />
        );
      })}
      {companyError ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {companyError}
        </div>
      ) : null}

      <CustomerAccessDialog
        state={dialogState}
        onClose={closeCompany}
        // Only company admins may change who has access; everyone else sees the list read-only.
        permissions={{ canEditRoles: dialogCanManage, canRemoveUsers: dialogCanManage, canSave: dialogCanManage }}
      />
    </div>
  );
}

function CompanyProfileCard({
  card,
  viewerRole,
  canManageAccesses,
  onAccessesUpdated,
  onOpen,
}: {
  card: CompanyCardState;
  viewerRole: string | null;
  canManageAccesses: boolean;
  onAccessesUpdated: (customerId: number, accesses: CustomerAccessEntry[]) => void;
  /** Opens the company's details. */
  onOpen: () => void;
}) {
  const { customerId, company, status, error, accesses } = card;
  const [entries, setEntries] = useState<CustomerAccessEntry[]>(accesses);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    setEntries(accesses);
    setSaveError(null);
    setSaving(false);
  }, [accesses]);

  const isDirty = useMemo(() => {
    if (entries.length !== accesses.length) return true;
    const baseline = new Map(accesses.map((entry) => [entry.userId, entry.role]));
    return entries.some((entry) => baseline.get(entry.userId) !== entry.role);
  }, [entries, accesses]);

  function toggleRole(userId: string) {
    if (!canManageAccesses) return;
    setEntries((prev) =>
      prev.map((entry) =>
        entry.userId === userId ? { ...entry, role: entry.role === "admin" ? "user" : "admin" } : entry,
      ),
    );
  }

  function removeEntry(userId: string) {
    if (!canManageAccesses) return;
    setEntries((prev) => prev.filter((entry) => entry.userId !== userId));
  }

  async function handleSave() {
    if (!canManageAccesses || !isDirty || saving) return;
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
      onAccessesUpdated(customerId, entries);
    } catch (err) {
      console.error("Failed to save accesses", err);
      setSaveError(err instanceof Error ? err.message : "Kunne ikke lagre endringer");
    } finally {
      setSaving(false);
    }
  }

  const columns: GridColumn<CustomerAccessEntry>[] = [
    {
      id: "name",
      header: "Bruker",
      sortValue: (entry) => entry.name ?? null,
      className: "max-w-[18rem]",
      cell: (entry) => (
        <span className="flex items-center gap-2.5">
          <GridAvatar name={entry.name} seed={entry.userId} />
          <span className="truncate font-medium text-slate-900">{entry.name?.trim() || "Ukjent bruker"}</span>
        </span>
      ),
    },
    {
      id: "phone",
      header: "Telefon",
      sortValue: (entry) => entry.phone ?? null,
      className: "whitespace-nowrap tabular-nums",
      cell: (entry) => (entry.phone ? formatPhone(entry.phone) : <GridMuted>-</GridMuted>),
    },
    {
      id: "email",
      header: "E-post",
      sortValue: (entry) => entry.email ?? null,
      className: "max-w-[18rem]",
      cell: (entry) =>
        entry.email ? (
          <span className="block truncate" title={entry.email}>
            {entry.email}
          </span>
        ) : (
          <GridMuted>-</GridMuted>
        ),
    },
    {
      id: "role",
      header: "Rolle",
      sortValue: (entry) => companyRoleLabel(entry.role),
      cell: (entry) =>
        canManageAccesses ? (
          <button
            type="button"
            onClick={() => toggleRole(entry.userId)}
            title="Klikk for å bytte mellom selskapsadmin og selskapsbruker"
            className="cursor-pointer rounded-full transition hover:brightness-95"
          >
            <GridPill tone={companyRoleTone(entry.role)}>{companyRoleLabel(entry.role)}</GridPill>
          </button>
        ) : (
          <GridPill tone={companyRoleTone(entry.role)}>{companyRoleLabel(entry.role)}</GridPill>
        ),
    },
    ...(canManageAccesses
      ? [
          {
            id: "remove",
            header: "",
            align: "right",
            className: "w-px",
            cell: (entry) => (
              <button
                type="button"
                onClick={() => removeEntry(entry.userId)}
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

  return (
    <GridCard>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
        <div className="min-w-0">
          <h3 className="text-lg font-semibold text-slate-900">
            {company ? (
              <button
                type="button"
                onClick={onOpen}
                title="Vis selskapsdetaljer"
                className={`${gridLinkClass} block font-semibold`}
              >
                {company.name?.trim() || "Selskap"}
              </button>
            ) : (
              <span className="block truncate">{status === "error" ? "Ukjent selskap" : "Selskap"}</span>
            )}
          </h3>
          <p className="mt-0.5 font-mono text-xs text-slate-500">ID {customerId}</p>
        </div>
        {viewerRole ? (
          <GridPill tone={viewerRole === "super_admin" ? "violet" : companyRoleTone(viewerRole)}>
            {viewerRole === "super_admin" ? "Du er administrator" : `Du er ${companyRoleLabel(viewerRole).toLowerCase()}`}
          </GridPill>
        ) : null}
      </div>

      {status === "error" || !company ? (
        <p className="px-5 py-5 text-sm text-red-700">
          {error ?? "Kunne ikke hente selskapsinformasjon for dette selskapet."}
        </p>
      ) : (
        <GridFacts>
          <GridFact label="Org.nr.">{optional(company.organizationNumber, "font-mono")}</GridFact>
          <GridFact label="Kontakt">{optional(company.contact)}</GridFact>
          <GridFact label="Telefon">
            {company.telephoneNumber?.trim() ? (
              formatPhone(normalizePhone(company.telephoneNumber) ?? company.telephoneNumber)
            ) : (
              <GridMuted>-</GridMuted>
            )}
          </GridFact>
          <GridFact label="E-post">{optional(company.email)}</GridFact>
          <GridFact label="Adresse">{optional(formatCustomerAddress(company, ""))}</GridFact>
        </GridFacts>
      )}

      {status === "ready" ? (
        <div className="border-t border-slate-200">
          <div className="flex items-center gap-2 px-5 py-3">
            <h4 className="text-sm font-semibold text-slate-900">Brukertilganger</h4>
            <GridCount value={entries.length} muted={entries.length === 0} />
          </div>
          <div className="border-t border-slate-200">
            <DataGrid
              embedded
              rows={entries}
              columns={columns}
              getRowId={(entry) => entry.userId}
              defaultSort={{ columnId: "name", direction: "asc" }}
              rowNoun="brukere"
              emptyMessage="Ingen registrerte tilganger for dette selskapet."
            />
          </div>

          {canManageAccesses ? (
            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 bg-slate-50/70 px-5 py-3">
              {saveError ? (
                <span role="alert" className="text-sm text-red-700">
                  {saveError}
                </span>
              ) : isDirty ? (
                <span className="text-sm text-slate-500">Du har ulagrede endringer.</span>
              ) : null}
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
            </div>
          ) : null}
        </div>
      ) : null}
    </GridCard>
  );
}

const CLOSED_DIALOG: AccessDialogState = {
  open: false,
  loading: false,
  error: null,
  customerId: null,
  customerName: "",
  customer: null,
  accesses: [],
};

function optional(value: string | null | undefined, className = "") {
  return value?.trim() ? <span className={className}>{value}</span> : <GridMuted>-</GridMuted>;
}

function companyRoleLabel(role?: string | null) {
  if (role === "admin") return "Selskapsadmin";
  if (role === "user") return "Selskapsbruker";
  return role?.trim() || "Ukjent";
}

function companyRoleTone(role?: string | null): GridTone {
  return role === "admin" ? "amber" : "blue";
}

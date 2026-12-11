"use client";

import { useEffect, useMemo, useState } from "react";
import { IconLoader2, IconPlus, IconTrash, IconUserShare } from "@tabler/icons-react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import DataGrid, { type GridColumn } from "@/components/DataGrid";
import { GridAvatar, GridFact, GridFacts, GridMuted, GridPill } from "@/components/DataGridParts";
import { useDialogs } from "@/components/dialogs/ConfirmDialog";
import {
  DialogFactsSkeleton,
  DialogFooterNote,
  DialogFrame,
  DialogMessage,
  DialogNotice,
  DialogRowsSkeleton,
  DialogSection,
  DialogSkeleton,
} from "@/components/dialogs/DialogFrame";
import { useActAs } from "@/components/useActAs";
import {
  destructiveIconButtonClass,
  destructiveOutlineButtonClass,
  secondaryButtonClass,
  standardButtonClass,
  standardButtonCompactClass,
} from "@/lib/buttonStyles";
import { formatDisplay, formatPhone, formatDate } from "@/lib/formatters";

// The popup for one user (admin): details, which companies the user can reach,
// and the controls for changing those accesses or deleting the user.

type UserAccess = {
  customerId: number;
  role: "admin" | "user" | string;
  customer?: {
    name?: string | null;
    customer_number?: number | null;
  } | null;
};

type CompanyOption = {
  id: number;
  name: string | null;
  organizationNumber: string | null;
};

type UserDetails = {
  id: string;
  name: string | null;
  role: string | null;
  phone: string | null;
  email: string | null;
  address_street: string | null;
  address_postal_code: string | null;
  address_region: string | null;
  createdAt: string | Date | null;
  updatedAt: string | Date | null;
  acceptedTerms: boolean;
  acceptedTermsAt: string | Date | null;
  accesses?: UserAccess[] | null;
};

type UserAccessDialogProps = {
  userId: string | null;
  initialUser?: Partial<UserDetails> | null;
  onClose: () => void;
  onChanged?: () => void;
};

export default function UserAccessDialog({ userId, initialUser, onClose, onChanged }: UserAccessDialogProps) {
  const router = useRouter();
  const { data: session } = useSession();
  const { actAs, pendingId: actingAsId } = useActAs();
  const [loading, setLoading] = useState(false);
  const { confirm } = useDialogs();
  const [error, setError] = useState<string | null>(null);
  const [user, setUser] = useState<UserDetails | null>((initialUser as UserDetails | null) ?? null);
  const [entries, setEntries] = useState<UserAccess[]>(initialUser?.accesses ?? []);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [companies, setCompanies] = useState<CompanyOption[]>([]);
  const [loadingCompanies, setLoadingCompanies] = useState(false);
  const [companiesError, setCompaniesError] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) return;
    const hasInitial = initialUser && initialUser.id === userId && initialUser.accesses;
    if (hasInitial) {
      setUser((initialUser as UserDetails) ?? null);
      setEntries(initialUser?.accesses ?? []);
      setLoading(false);
      setError(null);
      setSaveError(null);
      setDeleteError(null);
      return;
    }

    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      setSaveError(null);
      setDeleteError(null);
      try {
        const response = await fetch(`/api/users/${userId}`, { cache: "no-store" });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error((payload as { error?: string }).error ?? "Kunne ikke hente bruker");
        }
        if (!active) return;
        const fetchedUser = (payload as { user: UserDetails }).user;
        setUser(fetchedUser);
        setEntries(fetchedUser.accesses ?? []);
      } catch (err) {
        console.error("Failed to fetch user details", err);
        if (!active) return;
        setError(err instanceof Error ? err.message : "Kunne ikke hente bruker");
        setUser(null);
        setEntries([]);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [userId, initialUser]);

  useEffect(() => {
    if (initialUser && userId && initialUser.id === userId) {
      setUser((prev) => prev ?? (initialUser as UserDetails));
      setEntries((prev) => (prev.length ? prev : initialUser.accesses ?? []));
    }
  }, [initialUser, userId]);

  useEffect(() => {
    let active = true;

    async function loadCompanies() {
      if (!userId) return;
      try {
        setLoadingCompanies(true);
        setCompaniesError(null);
        const response = await fetch("/api/companies");
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error((payload as { error?: string }).error ?? "Kunne ikke hente selskaper");
        }
        if (!active) return;
        const items = (payload as { companies?: CompanyOption[] }).companies ?? [];
        setCompanies(items);
      } catch (err) {
        console.error("Failed to load companies", err);
        if (!active) return;
        setCompaniesError("Klarte ikke å hente selskapslisten. Prøv igjen senere.");
      } finally {
        if (active) setLoadingCompanies(false);
      }
    }

    loadCompanies();

    return () => {
      active = false;
    };
  }, [userId]);

  const normalizedOriginal = useMemo(() => normalizeAccesses(user?.accesses ?? []), [user]);
  const normalizedCurrent = useMemo(() => normalizeAccesses(entries), [entries]);
  const isDirty = useMemo(
    () => JSON.stringify(normalizedOriginal) !== JSON.stringify(normalizedCurrent),
    [normalizedOriginal, normalizedCurrent],
  );

  function toggleRole(customerId: number) {
    setEntries((prev) =>
      prev.map((entry) =>
        entry.customerId === customerId
          ? { ...entry, role: entry.role === "admin" ? "user" : "admin" }
          : entry,
      ),
    );
  }

  function removeEntry(customerId: number) {
    setEntries((prev) => prev.filter((entry) => entry.customerId !== customerId));
  }

  function addEntry(customerId: number, role: "admin" | "user") {
    if (entries.some((entry) => entry.customerId === customerId)) {
      return "Brukeren har allerede denne kundetilgangen";
    }

    const company = companies.find((item) => item.id === customerId);

    setEntries((prev) => [
      ...prev,
      {
        customerId,
        role,
        customer: company
          ? {
              name: company.name,
              customer_number: null,
            }
          : undefined,
      },
    ]);

    return null;
  }

  async function handleSave() {
    if (!userId || !isDirty || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      const response = await fetch(`/api/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accesses: normalizedCurrent,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error((payload as { error?: string }).error ?? "Kunne ikke lagre endringer");
      }
      setUser((prev) => (prev ? { ...prev, accesses: entries } : prev));
      onChanged?.();
      router.refresh();
      onClose();
    } catch (err) {
      console.error("Failed to save user accesses", err);
      setSaveError(err instanceof Error ? err.message : "Kunne ikke lagre endringer");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!userId || saving) return;
    const confirmed = await confirm({
      title: "Slette brukeren?",
      message: "Brukeren blir permanent slettet og kan ikke lenger logge inn i portalen.",
      confirmLabel: "Slett bruker",
      tone: "danger",
    });
    if (!confirmed) return;
    setSaving(true);
    setDeleteError(null);
    try {
      const response = await fetch(`/api/users/${userId}`, { method: "DELETE" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error((payload as { error?: string }).error ?? "Kunne ikke slette bruker");
      }
      onChanged?.();
      router.refresh();
      onClose();
    } catch (err) {
      console.error("Failed to delete user", err);
      setDeleteError(err instanceof Error ? err.message : "Kunne ikke slette bruker");
    } finally {
      setSaving(false);
    }
  }

  if (!userId) return null;

  const isSuperAdmin = user?.role === "super_admin";
  const ready = !loading && !error;
  // "Opptre som bruker": not for yourself, and not for other administrators.
  const canActAs = Boolean(user) && !isSuperAdmin && Boolean(session?.user?.id) && user?.id !== session?.user?.id;

  const accessColumns: GridColumn<UserAccess>[] = [
    {
      id: "customer",
      header: "Kunde",
      sortValue: (access) => access.customer?.name ?? null,
      className: "max-w-[20rem]",
      cell: (access) => (
        <span className="block truncate font-medium text-slate-900">
          {formatDisplay(access.customer?.name, "Ukjent kunde")}
        </span>
      ),
    },
    {
      id: "customerNumber",
      header: "Kundenr.",
      sortValue: (access) => access.customer?.customer_number ?? null,
      className: "whitespace-nowrap font-mono text-xs text-slate-600",
      cell: (access) => access.customer?.customer_number ?? <GridMuted>-</GridMuted>,
    },
    {
      id: "customerId",
      header: "Kunde-ID",
      sortValue: (access) => access.customerId,
      className: "whitespace-nowrap font-mono text-xs text-slate-600",
      cell: (access) => access.customerId,
    },
    {
      id: "role",
      header: "Rolle",
      sortValue: (access) => formatCompanyRole(access.role),
      cell: (access) => (
        <button
          type="button"
          onClick={() => toggleRole(access.customerId)}
          disabled={saving}
          title="Klikk for å bytte mellom selskapsadmin og selskapsbruker"
          className="cursor-pointer rounded-full transition hover:brightness-95 disabled:cursor-not-allowed"
        >
          <GridPill tone={access.role === "admin" ? "amber" : "blue"}>{formatCompanyRole(access.role)}</GridPill>
        </button>
      ),
    },
    {
      id: "remove",
      header: "",
      align: "right",
      className: "w-px",
      cell: (access) => (
        <button
          type="button"
          onClick={() => removeEntry(access.customerId)}
          disabled={saving}
          className={destructiveIconButtonClass}
          aria-label="Fjern"
          title="Fjern"
        >
          <IconTrash className="h-4 w-4" />
        </button>
      ),
    },
  ];

  return (
    <DialogFrame
      kind="Bruker"
      title={user ? formatDisplay(user.name, "Ukjent bruker") : loading ? null : "Ukjent bruker"}
      subtitle={`ID ${userId}`}
      lead={
        user ? (
          <GridAvatar name={user.name} seed={userId} size="lg" />
        ) : (
          <span aria-hidden="true" className="h-14 w-14 shrink-0 rounded-full bg-slate-200" />
        )
      }
      status={user ? <GridPill tone={isSuperAdmin ? "violet" : "slate"}>{formatRole(user.role)}</GridPill> : null}
      onClose={onClose}
      closeLabel={ready && isDirty ? "Avbryt" : "Lukk"}
      footerStart={
        <>
          <button
            type="button"
            onClick={handleDelete}
            disabled={!ready || saving}
            className={destructiveOutlineButtonClass}
          >
            Slett bruker
          </button>
          {canActAs && user ? (
            <button
              type="button"
              onClick={() => void actAs(user)}
              // Unsaved access changes would not be part of what the administrator then sees.
              disabled={!ready || saving || isDirty || actingAsId !== null}
              title={isDirty ? "Lagre eller forkast endringene først" : undefined}
              className={secondaryButtonClass}
            >
              <IconUserShare className="h-4 w-4" />
              Opptre som bruker
            </button>
          ) : null}
        </>
      }
      footerNote={
        !ready ? null : saveError ?? deleteError ? (
          <DialogFooterNote tone="error">{saveError ?? deleteError}</DialogFooterNote>
        ) : isDirty ? (
          <DialogFooterNote>Du har ulagrede endringer.</DialogFooterNote>
        ) : null
      }
      actions={
        <button
          type="button"
          onClick={handleSave}
          disabled={!ready || !isDirty || saving}
          className={standardButtonClass}
        >
          {saving ? (
            <>
              <IconLoader2 className="h-4 w-4 animate-spin" />
              Lagrer...
            </>
          ) : (
            "Lagre"
          )}
        </button>
      }
    >
      {loading ? (
        <DialogSkeleton label="Laster bruker og tilganger">
          <DialogSection title="Generelt">
            <DialogFactsSkeleton count={6} />
          </DialogSection>
          <DialogSection title="Kundetilganger">
            <DialogRowsSkeleton rows={2} />
          </DialogSection>
        </DialogSkeleton>
      ) : error ? (
        <DialogNotice tone="error">{error}</DialogNotice>
      ) : (
        <>
          <DialogSection title="Generelt">
            {user ? (
              <GridFacts>
                <GridFact label="Telefon">
                  {user.phone ? <span className="tabular-nums">{formatPhone(user.phone)}</span> : <GridMuted>-</GridMuted>}
                </GridFact>
                <GridFact label="E-post">{user.email?.trim() || <GridMuted>-</GridMuted>}</GridFact>
                <GridFact label="Adresse">{formatAddress(user)?.join(", ") ?? <GridMuted>-</GridMuted>}</GridFact>
                <GridFact label="Vilkår">
                  {user.acceptedTerms ? (
                    <span className="inline-flex flex-wrap items-center gap-2">
                      <GridPill tone="emerald">Godtatt</GridPill>
                      <span className="text-xs tabular-nums text-slate-500">
                        {formatDate(user.acceptedTermsAt, { showTime: false }) ?? ""}
                      </span>
                    </span>
                  ) : (
                    <GridPill tone="amber">Ikke godtatt</GridPill>
                  )}
                </GridFact>
                <GridFact label="Opprettet">
                  {formatDate(user.createdAt) ? (
                    <span className="tabular-nums">{formatDate(user.createdAt)}</span>
                  ) : (
                    <GridMuted>-</GridMuted>
                  )}
                </GridFact>
                <GridFact label="Oppdatert">
                  {formatDate(user.updatedAt) ? (
                    <span className="tabular-nums">{formatDate(user.updatedAt)}</span>
                  ) : (
                    <GridMuted>-</GridMuted>
                  )}
                </GridFact>
              </GridFacts>
            ) : (
              <DialogMessage>Fant ikke brukerdata.</DialogMessage>
            )}
          </DialogSection>

          <DialogSection title="Kundetilganger" count={isSuperAdmin ? undefined : entries.length}>
            {isSuperAdmin ? (
              <DialogMessage>Som administrator har brukeren tilgang til alle kunder.</DialogMessage>
            ) : (
              <>
                {entries.length === 0 ? (
                  <DialogMessage>Ingen registrerte tilganger for denne brukeren.</DialogMessage>
                ) : (
                  <DataGrid
                    embedded
                    rows={entries}
                    columns={accessColumns}
                    getRowId={(access) => String(access.customerId)}
                    pageSizeOptions={[10, 25, 50]}
                    rowNoun="tilganger"
                  />
                )}
                <AddAccessForm
                  onAddAccess={addEntry}
                  companies={companies}
                  loadingCompanies={loadingCompanies}
                  companiesError={companiesError}
                  disableActions={saving}
                />
              </>
            )}
          </DialogSection>
        </>
      )}
    </DialogFrame>
  );
}

const fieldLabelClass = "block text-[11px] font-semibold uppercase tracking-wider text-slate-500";
const selectClass =
  "mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-[13px] text-slate-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:cursor-not-allowed disabled:bg-slate-50";

/** The row under the access list for giving the user access to one more company. */
function AddAccessForm({
  onAddAccess,
  companies,
  loadingCompanies,
  companiesError,
  disableActions,
}: {
  onAddAccess?: (customerId: number, role: "admin" | "user") => string | null;
  companies: CompanyOption[];
  loadingCompanies: boolean;
  companiesError: string | null;
  disableActions?: boolean;
}) {
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [selectedRole, setSelectedRole] = useState<"admin" | "user">("user");
  const [error, setError] = useState<string | null>(null);

  function handleAdd() {
    if (disableActions) return;
    if (!selectedCustomerId) {
      setError("Velg selskap for å legge til tilgang");
      return;
    }
    const customerId = Number.parseInt(selectedCustomerId, 10);
    if (!Number.isInteger(customerId) || customerId <= 0) {
      setError("Ugyldig selskap valgt");
      return;
    }

    const addError = onAddAccess?.(customerId, selectedRole) ?? null;
    if (addError) {
      setError(addError);
      return;
    }

    setSelectedCustomerId("");
    setSelectedRole("user");
    setError(null);
  }

  const disabled = disableActions || loadingCompanies || !!companiesError;

  return (
    <div className="border-t border-slate-200 bg-slate-50/70 px-5 py-3">
      <div className="grid gap-3 md:grid-cols-[2fr_1fr_max-content] md:items-end">
        <div>
          <label className={fieldLabelClass} htmlFor="customer-select">
            Legg til selskap
          </label>
          <select
            id="customer-select"
            value={selectedCustomerId}
            onChange={(event) => setSelectedCustomerId(event.target.value)}
            disabled={disabled}
            className={selectClass}
          >
            <option value="">
              {loadingCompanies
                ? "Laster selskaper…"
                : companiesError
                  ? "Feil ved lasting av selskaper"
                  : companies.length
                    ? "Velg selskap"
                    : "Ingen selskap tilgjengelige"}
            </option>
            {companies.map((company) => {
              const labelParts = [
                company.name ?? `Kunde #${company.id}`,
                company.organizationNumber ? `(Org.nr ${company.organizationNumber})` : "",
              ].filter(Boolean);
              return (
                <option key={company.id} value={String(company.id)}>
                  {labelParts.join(" ")}
                </option>
              );
            })}
          </select>
        </div>

        <div>
          <label className={fieldLabelClass} htmlFor="role-select">
            Rolle i selskapet
          </label>
          <select
            id="role-select"
            value={selectedRole}
            onChange={(event) => setSelectedRole(event.target.value as "admin" | "user")}
            disabled={disableActions}
            className={selectClass}
          >
            <option value="admin">Selskapsadmin</option>
            <option value="user">Selskapsbruker</option>
          </select>
        </div>

        <button type="button" onClick={handleAdd} disabled={disabled} className={standardButtonCompactClass}>
          <IconPlus className="h-4 w-4" />
          Legg til
        </button>
      </div>
      {companiesError ?? error ? <p className="mt-2 text-xs text-red-700">{companiesError ?? error}</p> : null}
    </div>
  );
}

function formatAddress(user: Pick<UserDetails, "address_street" | "address_postal_code" | "address_region">) {
  const lines: string[] = [];
  if (user.address_street) {
    lines.push(user.address_street);
  }

  const postalRegion = [user.address_postal_code, user.address_region]
    .map((value) => value?.trim())
    .filter(Boolean)
    .join(" ");

  if (postalRegion) {
    lines.push(postalRegion);
  }

  return lines.length ? lines : undefined;
}

function formatRole(role?: string | null) {
  if (!role) return "Ukjent";
  const labels: Record<string, string> = {
    super_admin: "Administrator",
    customer: "Kunde",
  };
  return labels[role] ?? role;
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

function normalizeAccesses(accesses: UserAccess[]) {
  return [...accesses]
    .map((a) => ({
      customerId: a.customerId,
      role: a.role === "admin" ? "admin" : "user",
    }))
    .sort((a, b) => a.customerId - b.customerId);
}

"use client";

import { useMemo, useState } from "react";
import { IconLoader2, IconUserShare } from "@tabler/icons-react";
import { useRouter } from "next/navigation";
import DataGrid, { type GridColumn } from "@/components/DataGrid";
import {
  GRID_TONES,
  GridAvatar,
  GridBars,
  GridChip,
  GridCount,
  GridFigure,
  GridFigures,
  GridMore,
  GridMuted,
  GridPill,
  GridSearch,
  GridSegments,
  GridToolbar,
  matchesSearch,
  searchTextOf,
  type GridTone,
} from "@/components/DataGridParts";
import CustomerAccessDialog, {
  type AccessDialogState,
  type CustomerAccessEntry,
} from "@/components/dialogs/CustomerAccessDialog";
import UserAccessDialog from "@/components/dialogs/UserAccessDialog";
import { useActAs } from "@/components/useActAs";
import { fetchCustomerDetails } from "@/lib/api/customers";
import { formatDayCount } from "@/lib/agreement-status";
import { secondaryIconButtonClass } from "@/lib/buttonStyles";
import { formatPhone, formatDate } from "@/lib/formatters";
import { ACTIVITY_WEEKS, type UserActivity } from "@/lib/user-activity";

// The Brukere tab (admin) in the new table design: key figures, a filter on what
// kind of user it is, a search field, and one dense grid. A click on a row opens
// the user; a click on a company chip opens that company.

type UserRow = {
  id: string;
  name: string | null;
  role: string | null;
  phone: string | null;
  email: string | null;
  accesses?: UserAccess[] | null;
  address_street: string | null;
  address_postal_code: string | null;
  address_region: string | null;
  createdAt: string | Date | null;
  updatedAt: string | Date | null;
  acceptedTerms: boolean;
  acceptedTermsAt: string | Date | null;
};

type UserAccess = {
  customerId: number;
  role: string;
  customer?: {
    name?: string | null;
    customer_number?: number | null;
  } | null;
};

type UsersTableProps = {
  users: UserRow[];
  currentUserId?: string | null;
  /** Last activity and weekly activity level per user id. Users without any are missing. */
  activity: Record<string, UserActivity>;
};

/** What a user can reach: everything (admin), some companies, or nothing yet. */
type AccessStatus = "ADMIN" | "HAS_ACCESS" | "NO_ACCESS";

type Row = {
  user: UserRow;
  status: AccessStatus;
  accesses: UserAccess[];
  /** Time of the latest login or logged action. Null if the user has never been active. */
  lastActiveAt: number | null;
  /** Events per week for the last weeks, oldest first. */
  weeks: number[];
  searchText: string;
};

type View = "all" | "admins" | "customers" | "noAccess" | "noTerms";

const STATUS_TONE: Record<AccessStatus, GridTone> = {
  ADMIN: "violet",
  HAS_ACCESS: "emerald",
  NO_ACCESS: "amber",
};

const VIEW_MATCH: Record<View, (row: Row) => boolean> = {
  all: () => true,
  admins: (row) => row.status === "ADMIN",
  customers: (row) => row.status !== "ADMIN",
  noAccess: (row) => row.status === "NO_ACCESS",
  noTerms: (row) => !row.user.acceptedTerms,
};

const VIEW_LABELS: Array<{ value: View; label: string }> = [
  { value: "all", label: "Alle" },
  { value: "admins", label: "Administratorer" },
  { value: "customers", label: "Kunder" },
  { value: "noAccess", label: "Uten tilgang" },
  { value: "noTerms", label: "Ikke godtatt vilkår" },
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

const DAY_MS = 24 * 60 * 60 * 1000;
const NO_ACTIVITY: number[] = new Array<number>(ACTIVITY_WEEKS).fill(0);

export default function UsersTable({ users, currentUserId, activity }: UsersTableProps) {
  const [dialogState, setDialogState] = useState<AccessDialogState>(CLOSED_DIALOG);
  const [selectedUser, setSelectedUser] = useState<UserRow | null>(null);
  const [view, setView] = useState<View>("all");
  const [search, setSearch] = useState("");
  const router = useRouter();
  const { actAs, pendingId: actingAsId } = useActAs();

  const rows = useMemo<Row[]>(
    () =>
      users.map((user) => {
        const accesses = user.accesses ?? [];
        const lastAt = activity[user.id]?.lastAt;
        return {
          user,
          accesses,
          lastActiveAt: lastAt ? new Date(lastAt).getTime() : null,
          weeks: activity[user.id]?.weeks ?? NO_ACTIVITY,
          status: user.role === "super_admin" ? "ADMIN" : accesses.length > 0 ? "HAS_ACCESS" : "NO_ACCESS",
          searchText: searchTextOf([
            user.name,
            user.phone,
            formatPhone(user.phone),
            user.email,
            user.id,
            ...accesses.map((access) => access.customer?.name),
          ]),
        };
      }),
    [activity, users],
  );

  // One scale for all rows, so a tall bar means the same for every user.
  const busiestWeek = useMemo(() => Math.max(1, ...rows.flatMap((row) => row.weeks)), [rows]);

  const counts = useMemo(
    () =>
      Object.fromEntries(VIEW_LABELS.map(({ value }) => [value, rows.filter(VIEW_MATCH[value]).length])) as Record<
        View,
        number
      >,
    [rows],
  );

  const visibleRows = useMemo(
    () => rows.filter((row) => VIEW_MATCH[view](row) && matchesSearch(row.searchText, search)),
    [rows, search, view],
  );

  async function openCustomer(access: UserAccess) {
    const customerId = access.customerId;
    if (!customerId) return;

    setDialogState({
      ...CLOSED_DIALOG,
      open: true,
      loading: true,
      customerId,
      customerName: access.customer?.name?.trim() || "Kunde",
    });

    try {
      const [customer, accesses] = await Promise.all([
        fetchCustomerDetails(customerId),
        fetchCustomerAccesses(customerId),
      ]);
      setDialogState((prev) => ({ ...prev, loading: false, customer, accesses }));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Kunne ikke hente data";
      setDialogState((prev) => ({ ...prev, loading: false, error: message }));
    }
  }

  const columns: GridColumn<Row>[] = [
    {
      id: "name",
      header: "Navn",
      sortValue: (row) => row.user.name ?? null,
      className: "max-w-[18rem]",
      cell: ({ user }) => (
        <span className="flex items-center gap-2.5" title={`Bruker-ID: ${user.id}`}>
          <GridAvatar name={user.name} seed={user.id} />
          <span className="truncate font-medium text-slate-900">{user.name ?? "-"}</span>
          {user.id === currentUserId ? (
            <span className="rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
              Deg
            </span>
          ) : null}
        </span>
      ),
    },
    {
      // "Opptre som bruker": see the portal as this user. Not for yourself, and
      // not for other administrators. It stands next to the name, because the
      // grid is wider than most screens and its last columns are out of view.
      id: "actAs",
      header: "",
      className: "w-px",
      cell: ({ user, status }) =>
        status === "ADMIN" || user.id === currentUserId ? null : (
          <button
            type="button"
            onClick={(event) => {
              // The row itself opens the user; this button has its own target.
              event.stopPropagation();
              void actAs(user);
            }}
            disabled={actingAsId !== null}
            className={secondaryIconButtonClass}
            aria-label={`Opptre som ${user.name?.trim() || "brukeren"}`}
            title="Opptre som bruker"
          >
            {actingAsId === user.id ? (
              <IconLoader2 className="h-4 w-4 animate-spin" />
            ) : (
              <IconUserShare className="h-4 w-4" />
            )}
          </button>
        ),
    },
    {
      id: "role",
      header: "Rolle",
      sortValue: (row) => formatRole(row.user.role),
      cell: (row) => (
        <GridPill tone={row.status === "ADMIN" ? "violet" : "slate"}>{formatRole(row.user.role)}</GridPill>
      ),
    },
    {
      id: "phone",
      header: "Telefon",
      sortValue: (row) => row.user.phone ?? null,
      className: "whitespace-nowrap tabular-nums",
      cell: (row) => (row.user.phone ? formatPhone(row.user.phone) : <GridMuted>-</GridMuted>),
    },
    {
      id: "email",
      header: "E-post",
      sortValue: (row) => row.user.email ?? null,
      className: "max-w-[16rem]",
      cell: (row) =>
        row.user.email ? (
          <span className="block truncate" title={row.user.email}>
            {row.user.email}
          </span>
        ) : (
          <GridMuted>-</GridMuted>
        ),
    },
    {
      id: "customers",
      header: "Kundetilganger",
      // Admins first or last as a group; otherwise by how many companies the user can reach.
      sortValue: (row) => (row.status === "ADMIN" ? Number.MAX_SAFE_INTEGER : row.accesses.length),
      className: "min-w-[14rem]",
      cell: (row) => {
        if (row.status === "ADMIN") return <GridPill tone="emerald">Full tilgang</GridPill>;
        if (row.accesses.length === 0) return <GridPill tone="amber">Ingen tilgang</GridPill>;
        const shown = row.accesses.slice(0, 2);
        return (
          <div className="flex items-center gap-1.5">
            <GridCount value={row.accesses.length} />
            {shown.map((access) => (
              <GridChip
                key={`${row.user.id}-${access.customerId}`}
                label={access.customer?.name?.trim() || "Ukjent kunde"}
                onClick={() => void openCustomer(access)}
              />
            ))}
            {row.accesses.length > shown.length ? (
              <GridMore
                count={row.accesses.length - shown.length}
                title="Se alle tilgangene til brukeren"
                onClick={() => setSelectedUser(row.user)}
              />
            ) : null}
          </div>
        );
      },
    },
    {
      id: "terms",
      header: "Vilkår",
      sortValue: (row) => (row.user.acceptedTerms ? toTime(row.user.acceptedTermsAt) ?? 1 : 0),
      className: "whitespace-nowrap",
      cell: ({ user }) =>
        user.acceptedTerms ? (
          <span className="inline-flex items-center gap-2">
            <GridPill tone="emerald">Godtatt</GridPill>
            <span className="text-xs tabular-nums text-slate-500">
              {formatDate(user.acceptedTermsAt, { showTime: false }) ?? ""}
            </span>
          </span>
        ) : (
          <GridPill tone="amber">Ikke godtatt</GridPill>
        ),
    },
    {
      id: "created",
      header: "Opprettet",
      align: "right",
      sortValue: (row) => toTime(row.user.createdAt),
      className: "whitespace-nowrap",
      cell: (row) => formatDate(row.user.createdAt, { showTime: false }) ?? <GridMuted>-</GridMuted>,
    },
    {
      id: "activity",
      header: "Siste aktivitet",
      sortValue: (row) => row.lastActiveAt,
      className: "whitespace-nowrap",
      cell: (row) => <LastActivity lastActiveAt={row.lastActiveAt} weeks={row.weeks} max={busiestWeek} />,
    },
  ];

  return (
    <div className="space-y-4">
      <GridFigures>
        <GridFigure
          label="Brukere"
          value={counts.all}
          detail={`${counts.customers} kunder, ${counts.admins} administratorer`}
          tone="blue"
          active={view === "all"}
          onClick={() => setView("all")}
        />
        <GridFigure
          label="Administratorer"
          value={counts.admins}
          detail="Tilgang til alle kunder"
          tone="violet"
          active={view === "admins"}
          onClick={() => setView("admins")}
        />
        <GridFigure
          label="Uten kundetilgang"
          value={counts.noAccess}
          detail="Kan logge inn, men ser ingenting"
          tone="amber"
          active={view === "noAccess"}
          onClick={() => setView("noAccess")}
        />
        <GridFigure
          label="Ikke godtatt vilkår"
          value={counts.noTerms}
          detail="Har ikke fullført første innlogging"
          tone="sky"
          active={view === "noTerms"}
          onClick={() => setView("noTerms")}
        />
      </GridFigures>

      <DataGrid
        rows={visibleRows}
        columns={columns}
        getRowId={(row) => row.user.id}
        defaultSort={{ columnId: "created", direction: "desc" }}
        rowAccent={(row) => GRID_TONES[STATUS_TONE[row.status]].accent}
        rowClassName={(row) => (row.user.id === currentUserId ? "bg-blue-50/60" : undefined)}
        onRowClick={(row) => setSelectedUser(row.user)}
        resetPageKey={`${view}|${search}`}
        rowNoun="brukere"
        emptyMessage={search.trim() ? "Ingen brukere passer med søket." : "Ingen brukere i dette utvalget."}
        toolbar={
          <GridToolbar>
            <GridSegments
              label="Filtrer brukere"
              value={view}
              onChange={setView}
              options={VIEW_LABELS.map((entry) => ({ ...entry, count: counts[entry.value] }))}
            />
            <GridSearch
              value={search}
              onChange={setSearch}
              placeholder="Søk på navn, telefon, e-post, kunde..."
              label="Søk i brukere"
            />
          </GridToolbar>
        }
      />

      <CustomerAccessDialog state={dialogState} onClose={() => setDialogState(CLOSED_DIALOG)} />
      <UserAccessDialog
        userId={selectedUser?.id ?? null}
        initialUser={selectedUser}
        onClose={() => setSelectedUser(null)}
        onChanged={() => router.refresh()}
      />
    </div>
  );
}

/** When the user was last active, and a bar per week for how active they have been. */
function LastActivity({ lastActiveAt, weeks, max }: { lastActiveAt: number | null; weeks: number[]; max: number }) {
  if (lastActiveAt === null) return <GridMuted>Aldri</GridMuted>;

  const days = Math.max(0, Math.floor((Date.now() - lastActiveAt) / DAY_MS));
  const total = weeks.reduce((sum, value) => sum + value, 0);
  return (
    <span className="inline-flex items-center gap-2.5">
      <GridBars
        values={weeks}
        max={max}
        label={`${total} ${total === 1 ? "hendelse" : "hendelser"} siste ${weeks.length} uker`}
        barTitle={(value, index) => {
          const weeksAgo = weeks.length - 1 - index;
          const when = weeksAgo === 0 ? "Siste 7 dager" : weeksAgo === 1 ? "Forrige uke" : `For ${weeksAgo} uker siden`;
          return `${when}: ${value} ${value === 1 ? "hendelse" : "hendelser"}`;
        }}
      />
      <span
        className={days <= 30 ? "text-slate-700" : "text-slate-500"}
        title={formatDate(new Date(lastActiveAt)) ?? undefined}
      >
        {days === 0 ? "I dag" : days === 1 ? "I går" : `${formatDayCount(days)} siden`}
      </span>
    </span>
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

function toTime(value?: string | Date | null): number | null {
  if (!value) return null;
  const time = (value instanceof Date ? value : new Date(value)).getTime();
  return Number.isNaN(time) ? null : time;
}

function formatRole(role?: string | null) {
  if (!role) return "Ukjent";
  const labels: Record<string, string> = {
    super_admin: "Administrator",
    customer: "Kunde",
  };
  return (
    labels[role] ??
    role
      .split("_")
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ")
  );
}

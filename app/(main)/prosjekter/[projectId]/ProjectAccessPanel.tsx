"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { IconAlertTriangle, IconUserPlus, IconTrash } from "@tabler/icons-react";
import DataGrid, { type GridColumn } from "@/components/DataGrid";
import {
  GridAvatar,
  GridCard,
  GridCardHeader,
  GridMuted,
  GridPill,
  gridText,
  type GridTone,
} from "@/components/DataGridParts";
import { useDialogs } from "@/components/dialogs/ConfirmDialog";
import { SkeletonRows } from "@/components/SkeletonParts";
import {
  destructiveIconButtonSmallClass,
  secondaryButtonSmallClass,
  standardButtonCompactClass,
} from "@/lib/buttonStyles";
import { formatDate, formatPhone } from "@/lib/formatters";
import type { ProjectAccessCandidate, ProjectAccessKind, ProjectAccessMember } from "@/lib/project-access";

// The Brukertilganger sub-tab: who has access to the project, in the same grid
// as the Brukere tab, with the row for adding a participant above the list.

type AccessPayload = {
  members: ProjectAccessMember[];
  hasLead: boolean;
  candidates: ProjectAccessCandidate[];
  canManage: boolean;
  viewerId: string;
};

const KIND_LABELS: Record<ProjectAccessKind, string> = {
  LEAD: "Prosjektleder",
  PARTICIPANT: "Deltaker",
  COMPANY_ADMIN: "Selskapsadmin",
};

const KIND_TONES: Record<ProjectAccessKind, GridTone> = {
  LEAD: "violet",
  PARTICIPANT: "blue",
  COMPANY_ADMIN: "amber",
};

const fieldLabelClass = "block text-[11px] font-semibold uppercase tracking-wider text-slate-500";
const selectClass =
  "h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-[13px] text-slate-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:cursor-not-allowed disabled:bg-slate-50";

export default function ProjectAccessPanel({
  projectId,
  customerName,
}: {
  projectId: string;
  customerName: string;
}) {
  const [data, setData] = useState<AccessPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [selectedUserId, setSelectedUserId] = useState("");
  const { confirm } = useDialogs();

  const load = useCallback(async () => {
    try {
      setData(await requestJson<AccessPayload>(`/api/prosjekter/${projectId}/tilganger`));
    } catch (loadError) {
      setError(errorMessage(loadError, "Kunne ikke hente brukertilganger."));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function runAction(successMessage: string, action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await action();
      setMessage(successMessage);
    } catch (actionError) {
      setError(errorMessage(actionError, "Kunne ikke lagre endringen."));
    } finally {
      // Reload in both cases, so the list never shows something the server rejected.
      await load();
      setBusy(false);
    }
  }

  async function addParticipant() {
    const candidate = data?.candidates.find((entry) => entry.userId === selectedUserId);
    if (!candidate) return;
    await runAction(`${displayName(candidate.name)} har fått tilgang til prosjektet.`, () =>
      requestJson(`/api/prosjekter/${projectId}/tilganger`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: candidate.userId }),
      }),
    );
    setSelectedUserId("");
  }

  async function makeLead(member: ProjectAccessMember) {
    const currentLeads = (data?.members ?? []).filter((entry) => entry.kind === "LEAD");
    const currentNames = currentLeads
      .map((entry) => (entry.userId === data?.viewerId ? `${displayName(entry.name)} (deg)` : displayName(entry.name)))
      .join(" og ");
    const confirmed = await confirm({
      title: "Bytte prosjektleder?",
      message: (
        <>
          <p>
            Ny prosjektleder: <strong>{displayName(member.name)}</strong>
          </p>
          <p className="mt-1">
            {currentLeads.length > 0 ? (
              <>
                Nåværende prosjektleder: <strong>{currentNames}</strong>, som blir vanlig deltaker.
              </>
            ) : (
              "Prosjektet har ingen prosjektleder i dag."
            )}
          </p>
        </>
      ),
      confirmLabel: "Gjør til prosjektleder",
    });
    if (!confirmed) return;

    await runAction(`${displayName(member.name)} er nå prosjektleder.`, () =>
      requestJson(`/api/prosjekter/${projectId}/tilganger/${encodeURIComponent(member.userId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "OWNER" }),
      }),
    );
  }

  async function removeParticipant(member: ProjectAccessMember) {
    const confirmed = await confirm({
      title: "Fjerne fra prosjektet?",
      message: `${displayName(member.name)} mister tilgangen til prosjektet.`,
      confirmLabel: "Fjern",
      tone: "danger",
    });
    if (!confirmed) return;
    await runAction(`${displayName(member.name)} er fjernet fra prosjektet.`, () =>
      requestJson(`/api/prosjekter/${projectId}/tilganger/${encodeURIComponent(member.userId)}`, {
        method: "DELETE",
      }),
    );
  }

  const canManage = data?.canManage ?? false;
  const viewerId = data?.viewerId;

  const columns: GridColumn<ProjectAccessMember>[] = [
    {
      id: "name",
      header: "Navn",
      sortValue: (member) => member.name ?? null,
      className: "max-w-[18rem]",
      cell: (member) => (
        <span className="flex items-center gap-2.5">
          <GridAvatar name={member.name} seed={member.userId} />
          <span className="truncate font-medium text-slate-900">{displayName(member.name)}</span>
          {member.userId === viewerId ? (
            <span className="rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
              Deg
            </span>
          ) : null}
        </span>
      ),
    },
    {
      id: "phone",
      header: "Telefon",
      className: "whitespace-nowrap tabular-nums",
      cell: (member) => (member.phone ? formatPhone(member.phone) : <GridMuted>-</GridMuted>),
    },
    {
      id: "email",
      header: "E-post",
      sortValue: (member) => member.email ?? null,
      className: "max-w-[16rem]",
      cell: (member) => gridText(member.email, "block truncate"),
    },
    {
      id: "kind",
      header: "Rolle",
      sortValue: (member) => KIND_LABELS[member.kind],
      cell: (member) => <GridPill tone={KIND_TONES[member.kind]}>{KIND_LABELS[member.kind]}</GridPill>,
    },
    {
      id: "access",
      header: "Tilgang",
      className: "min-w-[14rem]",
      cell: (member) => (
        <span className={member.hasAccess ? "text-slate-600" : "font-medium text-amber-700"}>{accessNote(member)}</span>
      ),
    },
    {
      id: "addedAt",
      header: "Lagt til",
      align: "right",
      sortValue: (member) => (member.addedAt ? new Date(member.addedAt).getTime() : null),
      className: "whitespace-nowrap",
      cell: (member) =>
        (member.addedAt ? formatDate(member.addedAt, { showTime: false }) : null) ?? <GridMuted>-</GridMuted>,
    },
  ];

  if (canManage) {
    columns.push({
      id: "actions",
      header: "",
      align: "right",
      className: "whitespace-nowrap",
      cell: (member) => {
        const canMakeLead = member.kind !== "LEAD" && member.hasAccess;
        // The lead hands the role over before leaving, so a project is not left without one by accident.
        const canRemove = member.isParticipant && !(member.kind === "LEAD" && member.userId === viewerId);
        return (
          <span className="flex justify-end gap-2">
            {canMakeLead ? (
              <button
                type="button"
                className={secondaryButtonSmallClass}
                disabled={busy}
                onClick={() => void makeLead(member)}
              >
                Gjør til prosjektleder
              </button>
            ) : null}
            {canRemove ? (
              <button
                type="button"
                className={destructiveIconButtonSmallClass}
                aria-label="Fjern"
                title="Fjern"
                disabled={busy}
                onClick={() => void removeParticipant(member)}
              >
                <IconTrash className="h-4 w-4" />
              </button>
            ) : null}
          </span>
        );
      },
    });
  }

  return (
    <GridCard>
      <GridCardHeader
        title="Brukertilganger"
        count={data ? data.members.length : undefined}
        description={
          <>
            Brukere i {customerName} som har tilgang til prosjektet. Systemadministratorer har tilgang til alle
            prosjekter og vises bare her hvis de er prosjektleder.
          </>
        }
      />

      {loading ? (
        <div role="status" aria-busy="true" aria-label="Laster brukertilganger">
          <div className="h-9 border-b border-slate-200 bg-slate-50" />
          <SkeletonRows rows={4} className="h-11 px-5" />
        </div>
      ) : !data ? (
        <div className="p-5">
          <Notice tone="error">{error ?? "Kunne ikke hente brukertilganger."}</Notice>
        </div>
      ) : (
        <>
          {error || message || !data.hasLead ? (
            <div className="space-y-2 border-b border-slate-200 px-5 py-3">
              {error ? <Notice tone="error">{error}</Notice> : null}
              {message ? <Notice tone="success">{message}</Notice> : null}
              {!data.hasLead ? (
                <Notice tone="warning">
                  <IconAlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    Prosjektet har ingen prosjektleder.
                    {canManage ? " Velg «Gjør til prosjektleder» på en bruker i listen." : ""}
                  </span>
                </Notice>
              ) : null}
            </div>
          ) : null}

          {canManage ? (
            <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-3">
              <label htmlFor="access-candidate" className={fieldLabelClass}>
                Legg til deltaker
              </label>
              <div className="mt-1 flex flex-col gap-3 sm:flex-row">
                <select
                  id="access-candidate"
                  className={`${selectClass} sm:max-w-md`}
                  value={selectedUserId}
                  disabled={busy || data.candidates.length === 0}
                  onChange={(event) => setSelectedUserId(event.target.value)}
                >
                  <option value="">
                    {data.candidates.length === 0 ? "Ingen brukere å legge til" : "Velg bruker"}
                  </option>
                  {data.candidates.map((candidate) => (
                    <option key={candidate.userId} value={candidate.userId}>
                      {displayName(candidate.name)}
                      {candidate.phone ? ` (${formatPhone(candidate.phone)})` : ""}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className={standardButtonCompactClass}
                  disabled={busy || !selectedUserId}
                  onClick={() => void addParticipant()}
                >
                  <IconUserPlus className="h-4 w-4" />
                  Legg til
                </button>
              </div>
              <p className="mt-2 text-xs text-slate-500">
                {data.candidates.length === 0
                  ? `Listen viser brukere som er knyttet til ${customerName} og ikke har tilgang til prosjektet fra før. Akkurat nå er det ingen. Nye brukere må først knyttes til selskapet.`
                  : "Deltakere kan se prosjektet, men ikke endre det."}
              </p>
            </div>
          ) : null}

          {data.members.length === 0 ? (
            <div className="px-5 py-8">
              <p className="text-[13px] font-medium text-slate-700">Ingen brukere har tilgang ennå</p>
              <p className="mt-1 text-[13px] text-slate-500">
                {canManage
                  ? "Legg til deltakere fra selskapet for å gi dem tilgang til prosjektet."
                  : "Prosjektleder kan legge til deltakere."}
              </p>
            </div>
          ) : (
            <DataGrid
              embedded
              rows={data.members}
              columns={columns}
              getRowId={(member) => member.userId}
              rowClassName={(member) => (member.userId === viewerId ? "bg-blue-50/60" : undefined)}
              rowNoun="brukere"
            />
          )}
        </>
      )}
    </GridCard>
  );
}

function accessNote(member: ProjectAccessMember) {
  if (!member.hasAccess) return "Har ikke tilgang: er ikke lenger knyttet til selskapet";
  if (member.kind === "LEAD") return "Kan endre prosjektet og tilganger";
  if (member.kind === "COMPANY_ADMIN") return "Tilgang til alle prosjekter i selskapet";
  return member.canEditProject ? "Kan se og endre prosjektet" : "Kan se prosjektet";
}

function Notice({ tone, children }: { tone: "error" | "success" | "warning"; children: ReactNode }) {
  const toneClass =
    tone === "error"
      ? "border-red-200 bg-red-50 text-red-800"
      : tone === "success"
        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
        : "border-amber-200 bg-amber-50 text-amber-800";
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-[13px] ${toneClass}`}
    >
      {children}
    </div>
  );
}

function displayName(name: string | null) {
  return name?.trim() || "Ukjent bruker";
}

async function requestJson<T>(input: string, init?: RequestInit): Promise<T> {
  const response = await fetch(input, { cache: "no-store", ...init });
  const body: unknown = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      typeof body === "object" && body !== null && typeof (body as { error?: unknown }).error === "string"
        ? (body as { error: string }).error
        : "Kunne ikke fullføre forespørselen.";
    throw new Error(message);
  }
  return body as T;
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

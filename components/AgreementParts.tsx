"use client";

import {
  GRID_TONES,
  GridChip,
  GridCount,
  GridMore,
  GridMuted,
  GridPill,
  type GridTone,
} from "@/components/DataGridParts";
import { formatDayCount, type AgreementStatus, type AgreementTiming } from "@/lib/agreement-status";

// How a rental agreement is shown, wherever it appears: the Avtaler tab, the
// list of agreements in the customer popup, and the agreement popup itself.

export const AGREEMENT_STATUS: Record<AgreementStatus, { label: string; tone: GridTone }> = {
  ACTIVE: { label: "Aktiv", tone: "emerald" },
  ENDING: { label: "Utløper snart", tone: "amber" },
  UPCOMING: { label: "Ikke startet", tone: "sky" },
  ENDED: { label: "Avsluttet", tone: "slate" },
};

const numberFormat = new Intl.NumberFormat("nb-NO");

export function AgreementStatusPill({ status }: { status: AgreementStatus }) {
  return <GridPill tone={AGREEMENT_STATUS[status].tone}>{AGREEMENT_STATUS[status].label}</GridPill>;
}

/**
 * How long the agreement has run. Most agreements have no end date, so the time
 * since the start is the figure that is always there; agreements with an end
 * date also get a bar for the share of the period used and the days left.
 * `compact` leaves the bar out, for a grid with many columns.
 */
export function AgreementDuration({
  timing,
  durationDays,
  compact = false,
}: {
  timing: AgreementTiming;
  durationDays: number | null;
  compact?: boolean;
}) {
  if (timing.status === "UPCOMING") {
    return (
      <span className="text-sky-700">
        {timing.daysUntilStart !== null ? `starter om ${formatDayCount(timing.daysUntilStart)}` : "-"}
      </span>
    );
  }

  const ran = durationDays === null ? null : formatDayCount(durationDays);
  if (timing.status === "ENDED") {
    return ran ? <span className="tabular-nums text-slate-500">{ran}</span> : <GridMuted>-</GridMuted>;
  }
  if (timing.daysLeft === null) {
    return ran ? <span className="tabular-nums text-slate-700">{ran}</span> : <GridMuted>-</GridMuted>;
  }

  return (
    <span
      className="inline-flex items-center gap-2"
      title={`Har løpt i ${ran ?? "ukjent tid"}. ${numberFormat.format(timing.daysLeft)} ${timing.daysLeft === 1 ? "dag" : "dager"} igjen.`}
    >
      {compact ? null : (
        <span className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100">
          <span
            className={`block h-full rounded-full ${GRID_TONES[AGREEMENT_STATUS[timing.status].tone].bar}`}
            style={{ width: `${Math.round((timing.progress ?? 0) * 100)}%` }}
          />
        </span>
      )}
      <span className={`tabular-nums ${timing.status === "ENDING" ? "font-semibold text-amber-700" : "text-slate-700"}`}>
        {formatDayCount(timing.daysLeft)} igjen
      </span>
    </span>
  );
}

type AgreementMachine = { id?: string | number; name?: string | null; make?: string | null };

/** The machines on an agreement in a table cell: a count, the first two as chips, and "+N" for the rest. */
export function AgreementMachines<M extends AgreementMachine>({
  machines,
  keyPrefix,
  onMachineClick,
  onMore,
}: {
  machines: M[];
  /** Makes the chip keys unique across rows. */
  keyPrefix: string;
  onMachineClick?: (machine: M) => void;
  /** Opens the full list, normally the agreement itself. */
  onMore?: () => void;
}) {
  if (machines.length === 0) return <GridMuted>Ingen</GridMuted>;
  const shown = machines.slice(0, 2);
  return (
    <div className="flex items-center gap-1.5">
      <GridCount value={machines.length} />
      {shown.map((machine, index) => (
        <GridChip
          key={`${keyPrefix}-${machine?.id ?? index}-${index}`}
          label={machine?.name?.trim() || (machine?.id !== undefined ? `Maskin ${machine.id}` : "Maskin")}
          onClick={onMachineClick ? () => onMachineClick(machine) : undefined}
        />
      ))}
      {machines.length > shown.length ? (
        <GridMore count={machines.length - shown.length} title="Se alle maskinene på avtalen" onClick={onMore} />
      ) : null}
    </div>
  );
}

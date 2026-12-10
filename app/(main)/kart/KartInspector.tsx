"use client";

import { useEffect, useRef, type ReactNode } from "react";
import Link from "next/link";
import { IconArrowLeft, IconArrowUpRight, IconFocusCentered, IconInfoCircle, IconRoute } from "@tabler/icons-react";
import { GridChip, GridFact, GridMore, GridMuted, gridLinkClass } from "@/components/DataGridParts";
import { SkeletonBar } from "@/components/SkeletonParts";
import { secondaryButtonSmallClass, standardButtonSmallClass } from "@/lib/buttonStyles";
import { formatArea, formatDate } from "@/lib/formatters";
import type { MachinePositionHistoryEntry } from "@/types/machines";
import { CloseButton, OemLogo, ZoneSwatch } from "./KartParts";
import {
  formatDurationBetween,
  HISTORY_INTERVALS,
  type KartHistory,
  type KartMachine,
  type KartZone,
} from "./kart-data";

// The card for whatever is selected: a machine, a zone, or a machine's recent
// movements ("Siste bevegelser"). It floats on the map; on a narrow screen it
// is a sheet at the bottom of the page instead.

/** How wide the card is, in pixels. The map keeps what it zooms to clear of it. */
export const INSPECTOR_WIDTH = 352;

/** The most positions listed at once. More than this is slow to draw and nobody reads it. */
const HISTORY_ROWS_SHOWN = 500;
/** The most machines listed on a zone's card before "+n". */
const ZONE_MACHINES_SHOWN = 12;

const numberFormat = new Intl.NumberFormat("nb-NO");

const cardBaseClass = "pointer-events-auto flex min-h-0 max-w-full flex-col overflow-hidden bg-white";

/** How the card's box looks: a floating card of a fixed width, or a sheet as wide as the page. */
function cardBox(sheet: boolean | undefined) {
  return sheet
    ? { className: `${cardBaseClass} w-full` }
    : {
        className: `${cardBaseClass} rounded-xl border border-slate-200 shadow-lg`,
        style: { width: INSPECTOR_WIDTH },
      };
}
const sectionLabelClass = "text-[11px] font-semibold uppercase tracking-wider text-slate-500";

type MachineCardProps = {
  /** Shown as a sheet at the bottom of a narrow screen, not as a card on the map. */
  sheet?: boolean;
  machine: KartMachine;
  /** Whether "Detaljer" can be opened: the machine is in the machine register. */
  canOpenDetails: boolean;
  onClose: () => void;
  onFocus: () => void;
  onShowHistory: () => void;
  onOpenDetails: () => void;
  onOpenAgreement: () => void;
  onSelectZone: (zoneId: string) => void;
};

export function MachineCard({
  sheet,
  machine,
  canOpenDetails,
  onClose,
  onFocus,
  onShowHistory,
  onOpenDetails,
  onOpenAgreement,
  onSelectZone,
}: MachineCardProps) {
  return (
    <aside aria-label={`Maskin ${machine.name}`} {...cardBox(sheet)}>
      <CardHeader
        mark={<OemLogo oem={machine.oem} size="lg" />}
        kind="Maskin"
        title={machine.name}
        detail={<span className="font-mono">{machine.id}</span>}
        onClose={onClose}
      />

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 px-4 py-3">
          <GridFact label="Merke">{machine.oem ?? <GridMuted>-</GridMuted>}</GridFact>
          <GridFact label="Kategori">{machine.category ?? <GridMuted>-</GridMuted>}</GridFact>
          <GridFact label="Sist sett">
            {machine.position ? (
              (formatDate(machine.seenAt) ?? <GridMuted>Ukjent tidspunkt</GridMuted>)
            ) : (
              <GridMuted>Ingen posisjon</GridMuted>
            )}
          </GridFact>
          <GridFact label="Anleggssone">
            {machine.zone ? (
              <GridChip label={machine.zone.name} onClick={() => onSelectZone(machine.zone!.id)} />
            ) : (
              <GridMuted>-</GridMuted>
            )}
          </GridFact>
          {machine.agreement ? (
            <>
              <GridFact label="Avtale">
                <button
                  type="button"
                  onClick={onOpenAgreement}
                  className={`${gridLinkClass} font-mono text-[12.5px] font-semibold`}
                >
                  {machine.agreement.id}
                </button>
              </GridFact>
              <GridFact label="Leietaker">{machine.renter ?? <GridMuted>-</GridMuted>}</GridFact>
            </>
          ) : null}
        </dl>
      </div>

      <CardFooter>
        <button type="button" onClick={onShowHistory} className={standardButtonSmallClass}>
          <IconRoute className="h-4 w-4" />
          Siste bevegelser
        </button>
        <button
          type="button"
          onClick={onOpenDetails}
          disabled={!canOpenDetails}
          className={secondaryButtonSmallClass}
        >
          <IconInfoCircle className="h-4 w-4" />
          Detaljer
        </button>
        <button
          type="button"
          onClick={onFocus}
          disabled={!machine.position}
          aria-label="Vis maskinen i kartet"
          title={machine.position ? "Vis maskinen i kartet" : "Maskinen har ingen posisjon"}
          className={`${secondaryButtonSmallClass} ml-auto px-2`}
        >
          <IconFocusCentered className="h-4 w-4" />
        </button>
      </CardFooter>
    </aside>
  );
}

type ZoneCardProps = {
  sheet?: boolean;
  zone: KartZone;
  onClose: () => void;
  onFocus: () => void;
  onSelectMachine: (machineId: string) => void;
};

export function ZoneCard({ sheet, zone, onClose, onFocus, onSelectMachine }: ZoneCardProps) {
  const projectHref = `/prosjekter/${encodeURIComponent(zone.projectId)}`;
  const listed = zone.machines.slice(0, ZONE_MACHINES_SHOWN);
  const rest = zone.machines.length - listed.length;

  return (
    <aside aria-label={`Anleggssone ${zone.name}`} {...cardBox(sheet)}>
      <CardHeader
        mark={<ZoneSwatch color={zone.color} size="lg" />}
        kind="Anleggssone"
        title={zone.name}
        detail={zone.projectLabel}
        onClose={onClose}
      />

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 px-4 py-3">
          <GridFact label="Prosjekt">
            <Link href={projectHref} className={`${gridLinkClass} block`} title={zone.projectLabel}>
              {zone.projectLabel}
            </Link>
          </GridFact>
          <GridFact label="Kunde">{zone.customerName?.trim() || `Kunde ${zone.customerId}`}</GridFact>
          <GridFact label="Areal">
            <span className="tabular-nums">{formatArea(zone.areaSquareMeters)}</span>
          </GridFact>
          <GridFact label="Maskiner i sonen">
            <span className="tabular-nums">{numberFormat.format(zone.machines.length)}</span>
          </GridFact>
        </dl>

        {listed.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 px-4 py-3">
            {listed.map((machine) => (
              <GridChip key={machine.id} label={machine.name} onClick={() => onSelectMachine(machine.id)} />
            ))}
            {rest > 0 ? <GridMore count={rest} title={`${rest} maskiner til. Se listen under kartet.`} /> : null}
          </div>
        ) : null}
      </div>

      <CardFooter>
        <button type="button" onClick={onFocus} className={secondaryButtonSmallClass}>
          <IconFocusCentered className="h-4 w-4" />
          Vis i kart
        </button>
        <Link href={projectHref} className={`${secondaryButtonSmallClass} ml-auto`}>
          Åpne prosjekt
          <IconArrowUpRight className="h-4 w-4" />
        </Link>
      </CardFooter>
    </aside>
  );
}

type HistoryCardProps = {
  sheet?: boolean;
  machine: KartMachine;
  history: KartHistory;
  /** The positions drawn on the map: in the chosen time span and thinned out, oldest first. */
  shown: MachinePositionHistoryEntry[];
  /** The newest position of them all. */
  currentId: string | null;
  /** Back to the machine's card. */
  onBack: () => void;
  onClose: () => void;
  onRetry: () => void;
  onRangeChange: (start: number, end: number) => void;
  onGapChange: (gapMs: number) => void;
  onSelectEntry: (entry: MachinePositionHistoryEntry) => void;
};

export function HistoryCard({
  sheet,
  machine,
  history,
  shown,
  currentId,
  onBack,
  onClose,
  onRetry,
  onRangeChange,
  onGapChange,
  onSelectEntry,
}: HistoryCardProps) {
  const listRef = useRef<HTMLDivElement>(null);

  // Newest first, as a log is read.
  const newestFirst = [...shown].reverse();
  const listed = newestFirst.slice(0, HISTORY_ROWS_SHOWN);

  // A position picked on the map is brought into view in the list.
  const selectedId = history.selectedId;
  useEffect(() => {
    if (!selectedId) return;
    for (const row of listRef.current?.querySelectorAll<HTMLElement>("[data-history-id]") ?? []) {
      if (row.dataset.historyId === selectedId) {
        row.scrollIntoView({ block: "nearest" });
        return;
      }
    }
  }, [selectedId]);

  const total = history.entries.length;
  const first = history.entries[history.rangeStart];
  const last = history.entries[history.rangeEnd];

  return (
    <aside aria-label={`Siste bevegelser for ${machine.name}`} {...cardBox(sheet)}>
      <div className="flex shrink-0 items-center gap-2 border-b border-slate-200 px-3 py-2.5">
        <button
          type="button"
          onClick={onBack}
          aria-label="Tilbake til maskinen"
          title="Tilbake til maskinen"
          className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
        >
          <IconArrowLeft className="h-4 w-4" />
        </button>
        <div className="min-w-0 flex-1">
          <div className={sectionLabelClass}>Siste bevegelser</div>
          <h2 className="truncate text-sm font-semibold text-slate-900" title={machine.name}>
            {machine.name}
          </h2>
        </div>
        <span className="pr-1">
          <CloseButton label="Lukk" onClick={onClose} />
        </span>
      </div>

      {history.status === "loading" ? (
        <div role="status" aria-busy="true" aria-label="Laster bevegelser" className="space-y-4 px-4 py-4">
          <SkeletonBar className="h-3 w-24" />
          <SkeletonBar className="h-8 w-full rounded-lg" />
          <SkeletonBar className="h-3 w-36" />
          <SkeletonBar className="h-6 w-full rounded-lg" />
          {[0, 1, 2, 3].map((index) => (
            <SkeletonBar key={index} className="h-4 w-3/4" />
          ))}
        </div>
      ) : history.status === "error" ? (
        <div className="space-y-3 px-4 py-4">
          <p className="text-[13px] text-slate-600">Kunne ikke hente bevegelsene for denne maskinen.</p>
          <button type="button" onClick={onRetry} className={secondaryButtonSmallClass}>
            Prøv igjen
          </button>
        </div>
      ) : history.status === "empty" ? (
        <p className="px-4 py-4 text-[13px] text-slate-600">Ingen bevegelser er registrert for denne maskinen.</p>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <section className="space-y-2 border-b border-slate-200 px-4 py-3">
            <div className={sectionLabelClass}>Tidsrom</div>
            <RangeSlider
              max={Math.max(total - 1, 0)}
              start={history.rangeStart}
              end={history.rangeEnd}
              disabled={total < 2}
              onChange={onRangeChange}
            />
            <div className="flex justify-between gap-3 text-[11px] tabular-nums text-slate-500">
              <span>{formatDate(first?.reported_at) ?? "Tidligst"}</span>
              <span className="text-right">{formatDate(last?.reported_at) ?? "Senest"}</span>
            </div>
          </section>

          <section className="space-y-2 border-b border-slate-200 px-4 py-3">
            <div className={sectionLabelClass}>Observasjonsfrekvens</div>
            <div role="radiogroup" aria-label="Observasjonsfrekvens" className="flex flex-wrap gap-1.5">
              {HISTORY_INTERVALS.map((option) => {
                const selected = option.valueMs === history.gapMs;
                return (
                  <button
                    key={option.valueMs}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => onGapChange(option.valueMs)}
                    className={`cursor-pointer rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
                      selected
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="px-4 py-3">
            <div className="flex items-baseline justify-between gap-3">
              <div className={sectionLabelClass}>Observasjoner</div>
              <div className="text-[11px] tabular-nums text-slate-500">
                {shown.length === total
                  ? `${numberFormat.format(total)} posisjoner`
                  : `${numberFormat.format(shown.length)} av ${numberFormat.format(total)} posisjoner`}
              </div>
            </div>
            {history.truncated ? (
              <p className="mt-1 text-[11px] text-slate-500">
                Maskinen har flere posisjoner enn dette. De {numberFormat.format(total)} nyeste er hentet.
              </p>
            ) : null}

            <div ref={listRef} className="relative mt-2">
              {listed.length > 1 ? (
                <span
                  aria-hidden="true"
                  className="absolute bottom-3 left-[7px] top-3 w-px"
                  style={{ backgroundColor: machine.color }}
                />
              ) : null}
              {listed.map((entry, index) => {
                const selected = entry.id === history.selectedId;
                const older = newestFirst[index + 1];
                return (
                  <button
                    key={entry.id}
                    type="button"
                    data-history-id={entry.id}
                    aria-pressed={selected}
                    onClick={() => onSelectEntry(entry)}
                    className={`relative flex w-full cursor-pointer items-start gap-3 rounded-md py-1.5 pr-2 text-left transition hover:bg-slate-50 ${
                      selected ? "bg-emerald-50/70" : ""
                    }`}
                  >
                    {/* The same marks as on the map: a ring per position, filled for the newest, green around the selected. */}
                    <span className="relative mt-1 flex h-[15px] w-[15px] shrink-0 items-center justify-center">
                      <span
                        className="h-3 w-3 rounded-full border-2"
                        style={{
                          borderColor: machine.color,
                          backgroundColor: entry.id === currentId ? machine.color : "#ffffff",
                        }}
                      />
                      {selected ? <span className="absolute -inset-[3px] rounded-full border-2 border-emerald-500" /> : null}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[13px] font-medium tabular-nums leading-5 text-slate-900">
                        {formatDate(entry.reported_at) ?? "Ukjent tidspunkt"}
                      </span>
                      {older ? (
                        <span className="block text-[11px] leading-4 text-slate-400">
                          {formatDurationBetween(older.reported_at, entry.reported_at)} siden forrige
                        </span>
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>

            {listed.length === 0 ? (
              <p className="text-[13px] text-slate-500">Ingen posisjoner i dette tidsrommet.</p>
            ) : null}
            {newestFirst.length > listed.length ? (
              <p className="mt-2 text-[11px] text-slate-500">
                Listen viser de {numberFormat.format(listed.length)} nyeste. Kartet viser alle. Snevre inn tidsrommet
                eller velg en lavere frekvens for å se resten her.
              </p>
            ) : null}
          </section>
        </div>
      )}
    </aside>
  );
}

// ---------------------------------------------------------------------------
// Pieces of a card
// ---------------------------------------------------------------------------

function CardHeader({
  mark,
  kind,
  title,
  detail,
  onClose,
}: {
  /** The logo or colour at the start. */
  mark: ReactNode;
  /** What the card is about: "Maskin", "Anleggssone". */
  kind: string;
  title: string;
  detail: ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="flex shrink-0 items-start gap-3 border-b border-slate-200 px-4 py-3">
      {mark}
      <div className="min-w-0 flex-1">
        <div className={sectionLabelClass}>{kind}</div>
        <h2 className="truncate text-sm font-semibold leading-5 text-slate-900" title={title}>
          {title}
        </h2>
        <div className="truncate text-xs text-slate-500">{detail}</div>
      </div>
      <CloseButton label="Lukk" onClick={onClose} />
    </div>
  );
}

function CardFooter({ children }: { children: ReactNode }) {
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-slate-200 bg-slate-50/70 px-4 py-2.5">
      {children}
    </div>
  );
}

/**
 * A slider with two handles: the first and the last position of the time span.
 * It is two ordinary sliders on top of each other, of which only the handles
 * take the pointer, so both can be dragged and both work from the keyboard.
 */
function RangeSlider({
  max,
  start,
  end,
  disabled,
  onChange,
}: {
  max: number;
  start: number;
  end: number;
  disabled: boolean;
  onChange: (start: number, end: number) => void;
}) {
  const span = Math.max(max, 1);
  const left = disabled ? 0 : (start / span) * 100;
  const width = disabled ? 100 : Math.max(((end - start) / span) * 100, 0);
  const inputClass = `pointer-events-none absolute inset-0 h-6 w-full cursor-pointer appearance-none bg-transparent focus:outline-none ${
    disabled ? "opacity-50" : ""
  } [&::-webkit-slider-runnable-track]:h-1 [&::-webkit-slider-runnable-track]:bg-transparent [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:-mt-1.5 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-slate-400 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-sm focus-visible:[&::-webkit-slider-thumb]:border-blue-600 focus-visible:[&::-webkit-slider-thumb]:ring-2 focus-visible:[&::-webkit-slider-thumb]:ring-blue-500/30 [&::-moz-range-track]:h-1 [&::-moz-range-track]:bg-transparent [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border [&::-moz-range-thumb]:border-slate-400 [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:shadow-sm`;

  return (
    <div className="relative h-6">
      <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-slate-200" />
      <div
        className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-slate-900"
        style={{ left: `${left}%`, width: `${width}%` }}
      />
      <input
        type="range"
        min={0}
        max={max}
        step={1}
        value={start}
        disabled={disabled}
        onChange={(event) => onChange(Math.min(Number(event.target.value), end), end)}
        className={inputClass}
        aria-label="Start for tidsrom"
      />
      <input
        type="range"
        min={0}
        max={max}
        step={1}
        value={end}
        disabled={disabled}
        onChange={(event) => onChange(start, Math.max(Number(event.target.value), start))}
        className={`${inputClass} z-[1]`}
        aria-label="Slutt for tidsrom"
      />
    </div>
  );
}

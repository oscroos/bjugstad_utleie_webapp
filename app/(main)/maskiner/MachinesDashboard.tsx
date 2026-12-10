"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { IconFlask } from "@tabler/icons-react";
import { OemLogo } from "@/app/(main)/kart/KartParts";
import DataGrid, { type GridColumn } from "@/components/DataGrid";
import { GridCard, GridCardHeader, GridFigure, GridFigures, GridMuted, GridSegments } from "@/components/DataGridParts";
import {
  GRANULARITY_UNITS,
  METRICS,
  PERIODS,
  POWERTRAIN_LABELS,
  axisUnitOf,
  buildAnalysis,
  changeOf,
  exampleProfile,
  formatChange,
  formatCo2,
  formatEnergy,
  formatHours,
  formatShare,
  formatTick,
  granularityChoices,
  labelledPoints,
  linePath,
  nearestPoint,
  niceTicks,
  pointX,
  resolveGranularity,
  type AnalysisPoint,
  type AxisUnit,
  type Granularity,
  type MachineSummary,
  type PeriodKey,
} from "./dashboard-data";
import type { MachineRow } from "./machines-data";

// The Maskiner tab's dashboard: operating hours, energy and emissions over
// time, for the machines that the tab's filters leave. The machines are the
// viewer's own, but every figure about them here is made up (see
// dashboard-data.ts): the machines do not send such figures yet. The view says
// so at the top, and only administrators are shown it. Such figures can only
// come from a tracking unit, so machines without one are left out.
//
// The row of filters at the top is the tab's own (see MachinesView.tsx), with
// the period added to it. It decides what everything under it shows: the key
// figures, the three charts and the list of machines. Whether the charts are
// drawn per day, week or month is chosen on the card that holds them.

type MachinesDashboardProps = {
  /** The machines that the tab's filters leave. */
  rows: MachineRow[];
  /** The day the periods are counted back from: "2026-12-10". */
  today: string;
  /** Draws the tab's row of filters, with what is handed to it placed after them. */
  filterRow: (extra?: ReactNode) => ReactNode;
};

/** What a machine's made-up figures are worked out from. */
const profileOf = (row: MachineRow) => exampleProfile(row.machine.id, row.machine.name);

/** The one colour the marks are drawn in: every chart shows a single series. */
const MARK = "#2563eb";
const GRID_LINE = "#e2e8f0";
const BASE_LINE = "#cbd5e1";
const AXIS_TEXT = "#64748b";

const ROW_NOUNS: Record<Granularity, string> = { day: "dager", week: "uker", month: "måneder" };

const numberFormat = new Intl.NumberFormat("nb-NO");

export default function MachinesDashboard({ rows, today, filterRow }: MachinesDashboardProps) {
  const [period, setPeriod] = useState<PeriodKey>("4w");
  // Null: the period's own granularity. A choice holds until the period is changed.
  const [wanted, setWanted] = useState<Granularity | null>(null);
  const [trendView, setTrendView] = useState<"chart" | "table">("chart");
  // The point the pointer is at. Shared by the three charts, so they are read at the same date.
  const [active, setActive] = useState<number | null>(null);

  const granularity = resolveGranularity(period, wanted);
  // A trailer or an attachment without a tracking unit has no operating hours to send.
  const tracked = useMemo(() => rows.filter((row) => row.machine.tracked), [rows]);
  const untracked = rows.length - tracked.length;
  const analysis = useMemo(() => buildAnalysis(tracked, profileOf, period, granularity, today), [granularity, period, today, tracked]);

  // The points change with the period: a point that was pointed at is no longer the same one.
  useEffect(() => {
    setActive(null);
  }, [period, granularity]);

  const { total, previous } = analysis;
  const unit = GRANULARITY_UNITS[granularity];

  return (
    <div className="space-y-4">
      {filterRow(
        <Labelled label="Periode">
          <GridSegments
            label="Periode"
            value={period}
            options={PERIODS}
            onChange={(next) => {
              setPeriod(next);
              setWanted(null);
            }}
          />
        </Labelled>,
      )}

      <p role="note" className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] leading-5 text-amber-900">
        <IconFlask className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          <strong className="font-semibold">Eksempeldata.</strong> Maskinene og prosjektene er de virkelige, men
          driftstimer, tomgang, energibruk, utslipp og drivlinje er oppdiktet, for å vise hvordan visningen vil se ut.
          Slike tall mottas ikke fra maskinene ennå. Bare administratorer ser visningen.
        </span>
      </p>

      {tracked.length === 0 ? (
        <GridCard>
          <p className="px-5 py-12 text-center text-sm text-slate-500">
            {rows.length === 0
              ? "Ingen maskiner i utvalget. Endre filtrene over for å se tallene."
              : "Ingen av maskinene i utvalget har sporing. Tallene kommer fra sporingsenheten på maskinen."}
          </p>
        </GridCard>
      ) : (
        <>
          <GridFigures>
            <GridFigure
              label="Driftstimer"
              value={formatHours(total.hours)}
              detail={`${formatShare(analysis.idleShare)} tomgang · ${changeText(total.hours, previous.hours)}`}
              tone="blue"
            />
            <GridFigure
              label="Energibruk"
              value={formatEnergy(total.kwh)}
              detail={changeText(total.kwh, previous.kwh)}
              tone="blue"
            />
            <GridFigure
              label="CO2-utslipp"
              value={formatCo2(total.co2Kg)}
              detail={changeText(total.co2Kg, previous.co2Kg)}
              tone="blue"
            />
            <GridFigure
              label="Elektrifiseringsgrad"
              value={formatShare(analysis.electricShare)}
              detail={`Av driftstimene · sparer ${formatCo2(analysis.avoidedCo2Kg)} CO2`}
              tone="blue"
            >
              <Meter share={analysis.electricShare} label="Andel av driftstimene på elektriske maskiner" />
            </GridFigure>
          </GridFigures>

          <GridCard>
            {/* Only whole days, weeks and months are shown, so the dates of the period are spelled out. */}
            <GridCardHeader title={`Utvikling ${unit}`} description={`Maskinene med sporing i utvalget samlet, ${analysis.range}`}>
              {/* How finely the period is cut only changes this card, so the choice sits here and not among the filters. */}
              <Labelled label="Vis per">
                <GridSegments label="Vis per" value={granularity} options={granularityChoices(period)} onChange={setWanted} />
              </Labelled>
              <GridSegments
                label="Vis utviklingen som"
                value={trendView}
                onChange={setTrendView}
                options={[
                  { value: "chart", label: "Graf" },
                  { value: "table", label: "Tabell" },
                ]}
              />
            </GridCardHeader>
            {trendView === "chart" ? (
              <div className="grid divide-y divide-slate-100 lg:grid-cols-3 lg:divide-x lg:divide-y-0">
                {METRICS.map((metric) => {
                  const values = analysis.points.map((point) => point[metric.key]);
                  const axis = axisUnitOf(metric.key, Math.max(0, ...values));
                  return (
                    <TrendChart
                      key={metric.key}
                      title={metric.title}
                      unit={`${axis.unit} ${unit}`}
                      average={`Snitt ${metric.format(total[metric.key] / Math.max(1, values.length))}`}
                      points={analysis.points}
                      values={values}
                      axis={axis}
                      format={metric.format}
                      active={active}
                      onActive={setActive}
                    />
                  );
                })}
              </div>
            ) : (
              <DataGrid
                embedded
                rows={analysis.points.map((point, index) => ({ ...point, index }))}
                columns={PERIOD_COLUMNS}
                getRowId={(row) => row.key}
                defaultSort={{ columnId: "period", direction: "desc" }}
                resetPageKey={`${period}|${granularity}`}
                rowNoun={ROW_NOUNS[granularity]}
              />
            )}
          </GridCard>

          <GridCard>
            <GridCardHeader
              title="Maskiner med sporing"
              count={tracked.length}
              description={
                untracked > 0
                  ? `Sum for perioden per maskin · ${numberFormat.format(untracked)} ${untracked === 1 ? "maskin" : "maskiner"} uten sporing er ikke med`
                  : "Sum for perioden per maskin"
              }
            />
            <DataGrid
              embedded
              rows={analysis.machines}
              columns={machineColumns(Math.max(0, ...analysis.machines.map((machine) => machine.hours)))}
              getRowId={(summary) => summary.machine.machine.id}
              defaultSort={{ columnId: "hours", direction: "desc" }}
              resetPageKey={`${period}|${tracked.length}`}
              rowNoun="maskiner"
            />
          </GridCard>
        </>
      )}
    </div>
  );
}

/** "+4,2 % mot forrige periode": how a figure compares with the period of the same length just before. */
function changeText(current: number, previous: number) {
  const change = formatChange(changeOf(current, previous));
  return change ? `${change} mot forrige periode` : "Ingen forrige periode å sammenligne med";
}

/** A control with what it sets written in front of it, as on the filter menus. */
function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-xs font-semibold text-slate-500">{label}</span>
      {children}
    </div>
  );
}

/** A share of a whole as a thin bar. The part that is not filled is a lighter step of the same colour. */
function Meter({ share, label }: { share: number; label: string }) {
  const percent = Math.round(Math.min(1, Math.max(0, share)) * 100);
  return (
    <span
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className="block h-1.5 overflow-hidden rounded-full bg-blue-100"
    >
      <span className="block h-full rounded-full bg-blue-600" style={{ width: `${percent}%` }} />
    </span>
  );
}

// ---------------------------------------------------------------------------
// The charts
// ---------------------------------------------------------------------------

const CHART_HEIGHT = 172;

/**
 * One figure over the period, as a line. The pointer, or the arrow keys when
 * the chart has the keyboard, picks a point; the value at it is shown beside
 * the line. Every value is also in the table the card can be switched to.
 */
function TrendChart({
  title,
  unit,
  average,
  points,
  values,
  axis,
  format,
  active,
  onActive,
}: {
  title: string;
  /** What the axis counts: "timer per dag". */
  unit: string;
  /** "Snitt 91,7 t" */
  average: string;
  points: AnalysisPoint[];
  values: number[];
  axis: AxisUnit;
  format: (value: number) => string;
  active: number | null;
  onActive: (index: number | null) => void;
}) {
  const [frameRef, width] = useElementWidth<HTMLDivElement>();
  const tipRef = useRef<HTMLDivElement>(null);
  const [tipWidth, setTipWidth] = useState(0);
  const [focused, setFocused] = useState(false);

  const count = values.length;
  const ticks = niceTicks(Math.max(0, ...values) / axis.divisor);
  const top = ticks[ticks.length - 1];
  const step = ticks[1] - ticks[0];
  const tickLabels = ticks.map((tick) => formatTick(tick, step));

  // The margins hold the numbers of the axis, and half of the last label under it.
  const labelLength = Math.max(0, ...points.map((point) => point.shortLabel.length));
  const margin = {
    top: 12,
    right: Math.max(10, labelLength * 3 + 2),
    bottom: 24,
    left: Math.max(...tickLabels.map((label) => label.length)) * 6.5 + 12,
  };
  const plotWidth = Math.max(0, width - margin.left - margin.right);
  const plotHeight = CHART_HEIGHT - margin.top - margin.bottom;

  const xs = values.map((_, index) => pointX(index, count, plotWidth));
  const ys = values.map((value) => plotHeight * (1 - value / axis.divisor / top));
  const line = linePath(xs, ys);
  const shown = active !== null && active < count ? active : null;
  // At rest the dot marks where the line ends.
  const marked = shown ?? count - 1;

  const tipText = shown !== null ? `${format(values[shown])} ${points[shown].label}` : "";
  useLayoutEffect(() => {
    if (tipRef.current) setTipWidth(tipRef.current.offsetWidth);
  }, [tipText]);

  // The value is shown beside the point, on the side that has room, and never outside the chart.
  const anchor = shown !== null ? margin.left + xs[shown] : 0;
  const tipLeft = Math.min(Math.max(0, width - tipWidth), Math.max(0, anchor > width / 2 ? anchor - 10 - tipWidth : anchor + 10));

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const from = shown ?? count - 1;
    const next =
      event.key === "ArrowLeft"
        ? Math.max(0, from - 1)
        : event.key === "ArrowRight"
          ? Math.min(count - 1, from + 1)
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? count - 1
              : null;
    if (event.key === "Escape") onActive(null);
    if (next === null) return;
    event.preventDefault();
    onActive(next);
  };

  return (
    <div className="min-w-0 px-5 pb-3 pt-3.5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[13px] font-semibold text-slate-900">
          {title} <span className="font-normal text-slate-500">{unit}</span>
        </h3>
        <span className="whitespace-nowrap text-xs text-slate-500">{average}</span>
      </div>

      <div
        ref={frameRef}
        tabIndex={0}
        role="group"
        aria-label={`${title}, ${unit}. ${average}. Piltastene leser av verdiene.`}
        onKeyDown={onKeyDown}
        onFocus={() => {
          setFocused(true);
          if (shown === null && count > 0) onActive(count - 1);
        }}
        onBlur={() => {
          setFocused(false);
          onActive(null);
        }}
        className="relative mt-2 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500/50"
        style={{ height: CHART_HEIGHT }}
      >
        {width > 0 && count > 0 ? (
          // The frame around it says what the chart shows, and the values are read off with the arrow keys.
          <svg width={width} height={CHART_HEIGHT} aria-hidden="true">
            <g transform={`translate(${margin.left},${margin.top})`}>
              {ticks.map((tick, index) => {
                const y = plotHeight * (1 - tick / top);
                return (
                  <g key={tick}>
                    <line x1={0} x2={plotWidth} y1={y} y2={y} stroke={index === 0 ? BASE_LINE : GRID_LINE} />
                    <text x={-8} y={y} dy="0.32em" textAnchor="end" fontSize={11} fill={AXIS_TEXT} className="tabular-nums">
                      {tickLabels[index]}
                    </text>
                  </g>
                );
              })}

              {labelledPoints(count, plotWidth, labelLength * 6 + 18).map((index) => (
                <text key={points[index].key} x={xs[index]} y={plotHeight + 17} textAnchor="middle" fontSize={11} fill={AXIS_TEXT}>
                  {points[index].shortLabel}
                </text>
              ))}

              <path d={`${line}L${xs[count - 1]},${plotHeight}L${xs[0]},${plotHeight}Z`} fill={MARK} fillOpacity={0.1} />
              <path d={line} fill="none" stroke={MARK} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />

              {shown !== null ? <line x1={xs[shown]} x2={xs[shown]} y1={0} y2={plotHeight} stroke={BASE_LINE} /> : null}
              {/* The white ring keeps the dot apart from the line it sits on. */}
              <circle cx={xs[marked]} cy={ys[marked]} r={4} fill={MARK} stroke="#ffffff" strokeWidth={2} />

              {/* Catches the pointer over the whole chart, so a point never has to be hit exactly. */}
              <rect
                x={-margin.left}
                y={-margin.top}
                width={width}
                height={CHART_HEIGHT}
                fill="transparent"
                style={{ touchAction: "pan-y" }}
                onPointerMove={(event) => {
                  const x = event.clientX - event.currentTarget.getBoundingClientRect().left - margin.left;
                  onActive(nearestPoint(x, count, plotWidth));
                }}
                onPointerLeave={() => {
                  // With the keyboard in the chart, the point stays where the arrow keys left it.
                  if (!focused) onActive(null);
                }}
              />
            </g>
          </svg>
        ) : null}

        {shown !== null ? (
          <div
            ref={tipRef}
            aria-live={focused ? "polite" : "off"}
            className="pointer-events-none absolute top-0 z-10 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2 py-1 shadow-md"
            style={{ left: tipLeft }}
          >
            <div className="text-[13px] font-semibold leading-4 text-slate-900">{format(values[shown])}</div>
            <div className="text-[11px] leading-4 text-slate-500">{points[shown].label}</div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** An element's width, kept up to date as the page is resized. 0 until it has been measured. */
function useElementWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    // The observer reports the size right away, and again whenever it changes.
    const observer = new ResizeObserver((entries) => {
      const next = Math.floor(entries[0].contentRect.width);
      // A hidden element measures 0. It keeps the width it had, so it is drawn at once when it is shown again.
      if (next > 0) setWidth(next);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

// ---------------------------------------------------------------------------
// The tables
// ---------------------------------------------------------------------------

type PeriodRow = AnalysisPoint & { index: number };

/** The charts' figures as a table: a row per day, week or month. */
const PERIOD_COLUMNS: GridColumn<PeriodRow>[] = [
  {
    id: "period",
    header: "Periode",
    sortValue: (row) => row.index,
    className: "whitespace-nowrap",
    cell: (row) => <span className="font-medium text-slate-900">{row.label}</span>,
  },
  { id: "hours", header: "Driftstimer", align: "right", sortValue: (row) => row.hours, cell: (row) => formatHours(row.hours) },
  {
    id: "idle",
    header: "Tomgang",
    align: "right",
    sortValue: (row) => (row.hours > 0 ? row.idleHours / row.hours : null),
    cell: (row) => (row.hours > 0 ? formatShare(row.idleHours / row.hours) : <GridMuted>-</GridMuted>),
  },
  { id: "kwh", header: "Energibruk", align: "right", sortValue: (row) => row.kwh, cell: (row) => formatEnergy(row.kwh) },
  { id: "co2", header: "CO2-utslipp", align: "right", sortValue: (row) => row.co2Kg, cell: (row) => formatCo2(row.co2Kg) },
];

/** The machines of the selection, each with its sum for the period. `maxHours` is what a full bar stands for. */
function machineColumns(maxHours: number): GridColumn<MachineSummary<MachineRow>>[] {
  return [
    {
      id: "name",
      header: "Maskin",
      sortValue: (row) => row.machine.machine.name,
      className: "min-w-[12rem] max-w-[17rem]",
      cell: ({ machine: { machine } }) => (
        <span className="flex items-center gap-2.5">
          <OemLogo oem={machine.oem} />
          <span className="truncate font-medium text-slate-900" title={machine.name}>
            {machine.name}
          </span>
        </span>
      ),
    },
    {
      id: "project",
      header: "Prosjekt",
      sortValue: (row) => row.machine.project?.label,
      className: "max-w-[13rem]",
      cell: ({ machine: { project } }) =>
        project ? (
          <span className="block truncate" title={project.label}>
            {project.label}
          </span>
        ) : (
          <GridMuted>-</GridMuted>
        ),
    },
    {
      id: "powertrain",
      header: "Drivlinje",
      sortValue: (row) => POWERTRAIN_LABELS[row.profile.powertrain],
      className: "whitespace-nowrap",
      cell: (row) => POWERTRAIN_LABELS[row.profile.powertrain],
    },
    {
      id: "hours",
      header: "Driftstimer",
      sortValue: (row) => row.hours,
      className: "whitespace-nowrap",
      cell: (row) => (
        <span className="flex items-center gap-2.5">
          {/* The bars share one starting line, so the machines can be compared by length. */}
          <span className="block h-2 w-24 shrink-0" aria-hidden="true">
            <span
              className="block h-full rounded-r-[4px] bg-blue-600"
              style={{ width: `${maxHours > 0 ? Math.max(1, (row.hours / maxHours) * 100) : 0}%` }}
            />
          </span>
          <span className="w-14 text-right tabular-nums">{formatHours(row.hours)}</span>
        </span>
      ),
    },
    {
      id: "idle",
      header: "Tomgang",
      align: "right",
      sortValue: (row) => row.idleShare,
      cell: (row) => formatShare(row.idleShare),
    },
    { id: "kwh", header: "Energibruk", align: "right", sortValue: (row) => row.kwh, className: "whitespace-nowrap", cell: (row) => formatEnergy(row.kwh) },
    { id: "co2", header: "CO2-utslipp", align: "right", sortValue: (row) => row.co2Kg, className: "whitespace-nowrap", cell: (row) => formatCo2(row.co2Kg) },
  ];
}

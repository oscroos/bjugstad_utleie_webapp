"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { IconBackhoe, IconChevronDown, IconFocusCentered, IconPolygon, IconStack2 } from "@tabler/icons-react";
import { MAP_BASEMAP_CHOICES, type MapTheme } from "@/lib/map-style";
import type { BasemapOptions } from "./kart-style";

// The buttons at the top left of the map: what is drawn on it (machines,
// zones), which basemap is under it, and a way back to the full picture.

const numberFormat = new Intl.NumberFormat("nb-NO");

/** A button floating on the map: white with a grey outline, dark when switched on. */
const mapButtonClass =
  "inline-flex h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-xs font-semibold shadow-sm transition disabled:cursor-not-allowed disabled:opacity-50";
const mapButtonOff = "border-slate-300 bg-white text-slate-700 hover:bg-slate-50";
// The thin light ring gives the dark button an edge on the dark basemap.
const mapButtonOn = "border-slate-900 bg-slate-900 text-white ring-1 ring-white/25 hover:bg-slate-700";

const menuHeadingClass = "text-[11px] font-semibold uppercase tracking-wider text-slate-500";

const BASEMAP_TONES: Array<{ value: MapTheme; label: string }> = [
  { value: "light", label: "Lyst" },
  { value: "dark", label: "Mørkt" },
];

const BASEMAP_SWITCHES: Array<{ key: keyof BasemapOptions; label: string }> = [
  { key: "labels", label: "Stedsnavn" },
  { key: "roads", label: "Veier" },
  { key: "borders", label: "Grenser" },
];

type KartControlsProps = {
  showMachines: boolean;
  showZones: boolean;
  onShowMachinesChange: (show: boolean) => void;
  onShowZonesChange: (show: boolean) => void;
  /** Machines with a position among those listed. Null while they are being fetched. */
  machineCount: number | null;
  zoneCount: number | null;
  /** The kind of basemap that is shown: the id of one of MAP_BASEMAP_CHOICES. */
  basemapChoiceId: string;
  onBasemapChoiceChange: (choiceId: string) => void;
  /** Whether its light or its dark version is shown. */
  basemapTone: MapTheme;
  onBasemapToneChange: (tone: MapTheme) => void;
  /** The basemap's place names, roads and borders, on or off. */
  basemap: BasemapOptions;
  onBasemapChange: (basemap: BasemapOptions) => void;
  /** Which of those three the basemap that is shown has something for. */
  basemapSwitchable: BasemapOptions;
  onFitAll: () => void;
  canFitAll: boolean;
};

export default function KartControls({
  showMachines,
  showZones,
  onShowMachinesChange,
  onShowZonesChange,
  machineCount,
  zoneCount,
  basemapChoiceId,
  onBasemapChoiceChange,
  basemapTone,
  onBasemapToneChange,
  basemap,
  onBasemapChange,
  basemapSwitchable,
  onFitAll,
  canFitAll,
}: KartControlsProps) {
  return (
    // Above the info card that sits under it, so the menu opens on top of the card.
    <div className="pointer-events-auto relative z-10 flex max-w-full flex-wrap items-center gap-2">
      <div role="group" aria-label="Vis i kartet" className="flex flex-wrap items-center gap-2">
        <LayerButton
          label="Maskiner"
          count={machineCount}
          active={showMachines}
          onClick={() => onShowMachinesChange(!showMachines)}
          icon={<IconBackhoe className="h-4 w-4" />}
        />
        <LayerButton
          label="Anleggssoner"
          count={zoneCount}
          active={showZones}
          onClick={() => onShowZonesChange(!showZones)}
          icon={<IconPolygon className="h-4 w-4" />}
        />
      </div>

      <BasemapMenu
        choiceId={basemapChoiceId}
        onChoiceChange={onBasemapChoiceChange}
        tone={basemapTone}
        onToneChange={onBasemapToneChange}
        basemap={basemap}
        onBasemapChange={onBasemapChange}
        switchable={basemapSwitchable}
      />

      <button
        type="button"
        onClick={onFitAll}
        disabled={!canFitAll}
        aria-label="Vis alt i kartet"
        title="Vis alt i kartet"
        className={`${mapButtonClass} ${mapButtonOff} w-8 justify-center px-0`}
      >
        <IconFocusCentered className="h-4 w-4" />
      </button>
    </div>
  );
}

function LayerButton({
  label,
  count,
  active,
  onClick,
  icon,
}: {
  label: string;
  count: number | null;
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      title={active ? `Skjul ${label.toLowerCase()} i kartet` : `Vis ${label.toLowerCase()} i kartet`}
      className={`${mapButtonClass} ${active ? mapButtonOn : mapButtonOff}`}
    >
      {icon}
      {label}
      {count !== null ? (
        <span
          className={`rounded px-1 text-[11px] tabular-nums ${active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500"}`}
        >
          {numberFormat.format(count)}
        </span>
      ) : null}
    </button>
  );
}

/**
 * "Kartvisning": which kind of basemap is under the map, its light or its dark
 * version, and its place names, roads and borders on or off.
 */
function BasemapMenu({
  choiceId,
  onChoiceChange,
  tone,
  onToneChange,
  basemap,
  onBasemapChange,
  switchable,
}: {
  choiceId: string;
  onChoiceChange: (choiceId: string) => void;
  tone: MapTheme;
  onToneChange: (tone: MapTheme) => void;
  basemap: BasemapOptions;
  onBasemapChange: (basemap: BasemapOptions) => void;
  switchable: BasemapOptions;
}) {
  const [open, setOpen] = useState(false);
  // How far below the top of the page the menu opens, in pixels.
  const [top, setTop] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const mapsLabelId = useId();
  const switchesLabelId = useId();
  const choiceName = useId();
  const toneName = useId();

  // A click anywhere else, or Escape, closes the menu.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const toggle = () => {
    if (!open) {
      const page = rootRef.current?.closest("[data-kart-root]");
      if (rootRef.current && page) {
        setTop(Math.round(rootRef.current.getBoundingClientRect().bottom - page.getBoundingClientRect().top));
      }
    }
    setOpen(!open);
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={toggle}
        className={`${mapButtonClass} ${mapButtonOff}`}
      >
        <IconStack2 className="h-4 w-4" />
        Kartvisning
        <IconChevronDown className={`h-3.5 w-3.5 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open ? (
        <div
          className="absolute left-0 top-full mt-1.5 w-64 overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-white shadow-lg"
          // Where the map is too low for the menu it opens on top of the list under the map, and where the page is, it scrolls.
          style={{ maxHeight: `calc(var(--kart-height) - ${top + 16}px)` }}
        >
          {MAP_BASEMAP_CHOICES.length > 0 ? (
            <div className="border-b border-slate-200 px-3 pb-1.5 pt-2">
              <div className="flex items-center justify-between gap-2 pb-0.5">
                <div id={mapsLabelId} className={menuHeadingClass}>
                  Kartgrunnlag
                </div>
                {/* Every kind of basemap comes in a light and a dark version. */}
                <div
                  role="radiogroup"
                  aria-label="Lyst eller mørkt kart"
                  className="grid shrink-0 grid-cols-2 rounded-lg bg-slate-100 p-0.5"
                >
                  {BASEMAP_TONES.map((option) => (
                    <label key={option.value} className="relative cursor-pointer">
                      <input
                        type="radio"
                        name={toneName}
                        value={option.value}
                        checked={option.value === tone}
                        onChange={() => onToneChange(option.value)}
                        className="peer sr-only"
                      />
                      <span className="block rounded-md px-2.5 py-1 text-center text-xs font-semibold text-slate-600 transition hover:text-slate-900 peer-checked:bg-white peer-checked:text-slate-900 peer-checked:shadow-sm peer-focus-visible:ring-2 peer-focus-visible:ring-slate-400">
                        {option.label}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
              <div role="radiogroup" aria-labelledby={mapsLabelId}>
                {MAP_BASEMAP_CHOICES.map((choice) => (
                  <label
                    key={choice.id}
                    className="flex cursor-pointer items-center gap-2 rounded-md py-1.5 text-[13px] text-slate-700 hover:text-slate-900"
                  >
                    <input
                      type="radio"
                      name={choiceName}
                      value={choice.id}
                      checked={choice.id === choiceId}
                      onChange={() => onChoiceChange(choice.id)}
                      className="h-4 w-4 shrink-0 cursor-pointer accent-slate-900"
                    />
                    {choice.label}
                  </label>
                ))}
              </div>
            </div>
          ) : null}

          <div role="group" aria-labelledby={switchesLabelId} className="px-3 py-2.5">
            <div id={switchesLabelId} className={`${menuHeadingClass} mb-1`}>
              Vis i kartgrunnlaget
            </div>
            {BASEMAP_SWITCHES.map((option) => {
              // A basemap may have nothing for a switch: a map without roads, say.
              const available = switchable[option.key];
              return (
                <label
                  key={option.key}
                  title={available ? undefined : "Finnes ikke i dette kartgrunnlaget"}
                  className={`flex items-center gap-2 rounded-md py-1.5 text-[13px] ${
                    available ? "cursor-pointer text-slate-700 hover:text-slate-900" : "cursor-not-allowed text-slate-400"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={available && basemap[option.key]}
                    disabled={!available}
                    onChange={(event) => onBasemapChange({ ...basemap, [option.key]: event.target.checked })}
                    className="h-4 w-4 cursor-pointer rounded border-slate-300 accent-slate-900 disabled:cursor-not-allowed"
                  />
                  {option.label}
                </label>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

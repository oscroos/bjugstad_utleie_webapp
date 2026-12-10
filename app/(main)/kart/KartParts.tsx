import { IconX } from "@tabler/icons-react";
import { getOEMLogo } from "@/lib/get_OEM_logo";

// Small pieces shared by the list under the map and the info card on it.

/** The manufacturer's logo in a small box; "OEM" where there is none. */
export function OemLogo({ oem, size = "sm" }: { oem: string | undefined; size?: "sm" | "lg" }) {
  const logoSrc = getOEMLogo(oem);
  return (
    <span
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-white p-1 ${
        size === "lg" ? "h-10 w-10" : "h-7 w-7"
      }`}
    >
      {logoSrc ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoSrc} alt="" className="h-full w-full object-contain" />
      ) : (
        <span className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">OEM</span>
      )}
    </span>
  );
}

/** A zone's colour as a small square, as in the list of zones on a project's Anleggskart. */
export function ZoneSwatch({ color, size = "sm" }: { color: string; size?: "sm" | "lg" }) {
  return (
    <span
      aria-hidden="true"
      className={`shrink-0 border ${size === "lg" ? "h-10 w-10 rounded-md" : "h-3.5 w-3.5 rounded-[4px]"}`}
      // The fill is the colour thinned out, as the zone is drawn on the map.
      style={{ borderColor: color, backgroundColor: `color-mix(in srgb, ${color} 28%, white)` }}
    />
  );
}

/** The cross that closes a card on the map. */
export function CloseButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="-mr-1 inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
    >
      <IconX className="h-4 w-4" />
    </button>
  );
}

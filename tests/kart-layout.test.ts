import { describe, expect, it } from "vitest";
import { KART_DOCK_BODY_CLASS, kartDockBodyHeight } from "@/app/(main)/kart/kart-layout";

// The list under the map has its height twice: as a class, so it is right from
// the first frame, and as a number, for what is calculated from it.

/** The height the class gives the list on a page of the given height, in pixels (1 rem = 16 px). */
function heightFromClass(pageHeight: number) {
  const match = /^h-\[clamp\(([\d.]+)rem,calc\(var\(--kart-height\)\/(\d+)\),([\d.]+)rem\)\]$/.exec(KART_DOCK_BODY_CLASS);
  if (!match) throw new Error(`Uventet klasse: ${KART_DOCK_BODY_CLASS}`);
  const [, min, share, max] = match.map(Number);
  return Math.min(max * 16, Math.max(min * 16, pageHeight / share));
}

describe("the height of the list under the map", () => {
  it("is a third of the page, within limits", () => {
    expect(kartDockBodyHeight(600)).toBe(200);
    expect(kartDockBodyHeight(300)).toBe(160);
    expect(kartDockBodyHeight(1200)).toBe(296);
  });

  it("is the same as a number and as a class", () => {
    for (const pageHeight of [0, 320, 480, 600, 776, 888, 900, 1080, 1440]) {
      expect(kartDockBodyHeight(pageHeight)).toBe(heightFromClass(pageHeight));
    }
  });
});

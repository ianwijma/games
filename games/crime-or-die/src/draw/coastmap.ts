/**
 * Only the coasts of a city, and its bridges when those are known, as a flat map: for the lobby while the rest is still made. It lies there as
 * `BigMap` shows all of the city after it.
 */
import type { Step } from "../map/types";
import { follow, INK } from "./squares";
import { roundCoasts } from "./viewlists";

export type Coasts = Extract<Step, { type: "coast" }>;

/** What the land is until its streets are there: about what a city looks like from so far away. */
const LAND = "#4a4560";

/** Draws all of it on a canvas of so many pixels. */
export function drawCoasts(
  c: CanvasRenderingContext2D,
  [wide, high]: readonly [number, number],
  { coasts, bridges, widths }: Coasts,
) {
  const { x0, y0, x1, y1 } = roundCoasts(coasts);
  // As much sea round it as on the big map.
  const more = Math.max(x1 - x0, y1 - y0) * 1.08 - Math.max(x1 - x0, y1 - y0);
  const k = Math.min(wide / (x1 - x0 + more), high / (y1 - y0 + more));
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = INK.sea;
  c.fillRect(0, 0, wide, high);
  c.setTransform(k, 0, 0, k, wide / 2 - ((x0 + x1) / 2) * k, high / 2 - ((y0 + y1) / 2) * k);
  for (const { shore, city } of coasts) {
    for (const [line, colour] of [
      [shore, INK.shore],
      [city, LAND],
    ] as const) {
      follow(c, line, 2);
      c.fillStyle = colour;
      c.fill();
    }
  }
  c.strokeStyle = INK.main;
  for (const { line, road } of bridges) {
    c.lineWidth = Math.max(widths[road] ?? 12, 1.4 / k);
    follow(c, line, 3);
    c.stroke();
  }
}

/**
 * For tests: two safehouses on paper, that are no twins. The second one is built the other way round, with another look and at another slant.
 * Only where they stand is made up. Their floor and their walls are those of the game.
 */
import type { House } from "../../map/finder";
import type { DenStyle } from "../../shops/buildingsites";
import { denFloor } from "../../shops/den";
import type { Unit } from "../../shops/unit";

interface Site {
  index: number;
  style: DenStyle;
  flip: boolean;
  /** The left end of its front, and which way that runs. */
  x: number;
  y: number;
  ux: number;
  uy: number;
}
function den({ index, style, flip, x, y, ux, uy }: Site): Unit {
  const house: House = { island: 0, index, width: 40, depth: 26, height: 9, x, y, ux, uy };
  const title = { name: `The ${style}`, slogan: "Made of paper.", sign: "PAPER" };
  const own = { house, zone: "downtown", levels: 1, seed: 77 + index, title } as const;
  const [unit] = denFloor({ ...own, den: { style, x, y, flip } });
  if (!unit) throw new Error("no safehouse");
  return unit;
}
const ONE = { index: 4, style: "hall", flip: false, x: 100, y: 200, ux: 0.6, uy: -0.8 } as const;
const TWO = {
  index: 9,
  style: "boathouse",
  flip: true,
  x: 700,
  y: -90,
  ux: -0.28,
  uy: 0.96,
} as const;
export const [HALL, BOATS] = [den(ONE), den(TWO)];
export const BOTH = [HALL, BOATS] as const;

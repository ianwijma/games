/** What is left of a piece of a building: rubble, glass, and the hole that you see from the street. */
import type { Piece } from "../../shops/pieces";
import type { Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";
import type { Colour, Solids } from "../solids";
import { boxesIn } from "./boxes";

/** What a piece leaves behind on the floor: stones of a wall, planks, and bits of metal. */
const BITS: Partial<Record<Piece["kind"]["name"], readonly Colour[]>> = {
  wall: [
    [168, 160, 156],
    [132, 124, 124],
    [196, 188, 180],
  ],
  boards: [
    [150, 112, 78],
    [112, 82, 60],
    [196, 170, 130],
  ],
  metal: [
    [122, 126, 138],
    [88, 92, 104],
    [160, 164, 174],
  ],
};
export const ASH: readonly Colour[] = [
  [34, 31, 34],
  [56, 51, 52],
  [24, 22, 26],
];
/** What lies where those pieces were. Flat, so a car drives over it. `isAsh`: that one burned. */
export function rubble(
  s: Solids,
  u: Unit,
  broken: readonly Piece[],
  isAsh?: (p: Piece) => boolean,
) {
  const z = 0;
  for (const piece of broken) {
    // Of a big door that went up or fell in nothing is left on the ground.
    if (piece.gate) continue;
    const { a0, a1, b0, b1, kind, less, wall, key } = piece;
    const ash = isAsh?.(piece) === true;
    const colours = ash ? ASH : BITS[kind.name];
    if (!colours) continue;
    if (ash) {
      // The floor below it is black.
      const more = 0.25;
      const spot = { a0: a0 - more, a1: a1 + more, b0: b0 - more, b1: b1 + more };
      boxesIn(s, u)(spot, [0.05, 0.065], [44, 39, 41]);
    }
    const [a, b] = [(a0 + a1) / 2, (b0 + b1) / 2];
    const [wide, deep] = [a1 - a0 - less * 2, b1 - b0 - less * 2];
    const seed = key.length * 7.3 + a * 12.9 + b * 78.2;
    const dice = (k: number) => {
      const v = Math.sin(seed + k * 37.7) * 43758.5;
      return v - Math.floor(v);
    };
    const count = Math.min(9, 3 + Math.round(wide * deep * 1.5 + (wall ? 3 : 0)));
    for (let k = 0; k < count; k++) {
      const [x, y] = onMapOf(
        u,
        a + (dice(k) - 0.5) * (wide + (wall ? 0.9 : 0.2)),
        b + (dice(k + 20) - 0.5) * (deep + (wall ? 0.9 : 0.2)),
      );
      const turn = dice(k + 40) * Math.PI;
      const [l, d] = [0.08 + dice(k + 60) * (wall ? 0.16 : 0.34), 0.05 + dice(k + 80) * 0.1];
      const high = z + 0.07 + dice(k + 99) * (wall ? 0.2 : 0.1);
      const o = s.at(x, y, Math.cos(turn), Math.sin(turn));
      o.box([-l, l], [-d, d], [z + 0.04, high], colours[k % colours.length] as Colour);
    }
  }
}

export const PANE: Colour = [176, 222, 236];
/** Pieces of glass that stay: along the frame of a broken pane, and on the floor on both sides of it. */
export function shards(
  s: Solids,
  x: number,
  y: number,
  dx: number,
  dy: number,
  long: number,
  z: number,
) {
  const o = s.at(x, y, dx, dy, z);
  const dice = (k: number) => {
    const v = Math.sin(x * 12.9 + y * 78.2 + k * 37.7) * 43758.5;
    return v - Math.floor(v);
  };
  const count = Math.round(long * 7);
  for (let k = 0; k < count; k++) {
    const a = (dice(k) - 0.5) * long;
    const b = (dice(k + 50) - 0.5) * 2.3;
    const r = 0.04 + dice(k + 99) * 0.09;
    const c: Colour = dice(k + 150) < 0.4 ? [226, 246, 252] : [150, 196, 212];
    o.box([a - r, a + r], [b - r * 0.7, b + r * 0.7], [0.05, 0.08], c);
  }
}
/**
 * The same from the street: dark holes in the front of the building, with stones before them where a wall was. The rest of it
 * is not there then.
 */
export function drawHoles(s: Solids, u: Unit, broken: readonly Piece[]) {
  for (const w of broken) {
    if (!w.outer || (w.pane && u.mall)) continue;
    const flat = w.a1 - w.a0 > w.b1 - w.b0;
    const [mid, across] = [(w.a0 + w.a1) / 2, (w.b0 + w.b1) / 2];
    // The spot on the outside of that wall.
    const out = flat ? [mid, w.b0 < 1 ? 0 : u.deep] : [w.a0 < 1 ? 0 : u.wide, across];
    const [x, y] = onMapOf(u, out[0] as number, out[1] as number);
    const [dx, dy] = flat ? [u.ux, u.uy] : [-u.uy, u.ux];
    const half = (flat ? w.a1 - w.a0 : w.b1 - w.b0) / 2;
    const o = s.at(x, y, dx, dy);
    if (!w.pane) {
      o.box([-half - 0.02, half + 0.02], [-0.2, 0.2], [0, 2.5 + (mid % 0.4)], [20, 17, 28]);
      continue;
    }
    o.box([-half, half], [-0.16, 0.16], [0.15, 2.3], [20, 17, 28]);
    for (let a = -half + 0.15; a < half; a += 0.3) {
      const high = 0.2 + Math.abs(Math.sin(a * 9 + x)) * 0.35;
      o.box([a - 0.06, a + 0.06], [-0.2, 0.2], [0.15, 0.15 + high], PANE);
      o.box([a - 0.05, a + 0.05], [-0.2, 0.2], [2.3 - high, 2.3], PANE);
    }
    shards(s, x, y, dx, dy, half * 2, 0.02);
  }
  const walls = broken.filter((p) => p.outer && !p.pane);
  if (walls.length > 0) rubble(s, u, walls);
}

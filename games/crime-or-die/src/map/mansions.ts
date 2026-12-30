/**
 * What stands on a plot of the rich island (rows 502 and 503): a very large house far from the road, behind a hedge with a gate, with a
 * drive to a round forecourt, and a garden with a pool behind it. The plots come from `estate.ts`. The ideas are in
 * docs/crime-or-die/research/57-mansions-and-their-plots.md.
 */
import type { Raise } from "./airport";
import type { Plot } from "./estate";
import { bendy, circle, type Extras, type Point } from "./extras";
import { clamp, type Rng } from "./num";
import { area, extent, holds } from "./poly";
import { PATH, type SpotName } from "./types";
import { Yard } from "./yards";

/** Metres of a house, and from the road to its front, by where the plot lies. */
type Range = [least: number, most: number];
const HOUSES: Record<Plot["kind"], { deep: Range; back: Range }> = {
  crown: { deep: [36, 46], back: [50, 72] },
  estate: { deep: [34, 44], back: [52, 84] },
  shore: { deep: [30, 40], back: [32, 50] },
  row: { deep: [26, 34], back: [25, 36] },
  fairway: { deep: [28, 38], back: [27, 42] },
};
/** Which part of the width of its plot a house takes, and metres that it is wide at least and at most. */
const PART: Range = [0.4, 0.6];
const WIDE: Range = [38, 84];

/** One plot, with everything on it. Gives back whether there is a house on it. */
export function layMansion(out: Extras, { lot, kind, ux, uy }: Plot, raise: Raise, rng: Rng) {
  const e = extent(lot, ux, uy);
  const own = HOUSES[kind];
  const at = (u: number, v: number): Point => [u * ux - v * uy, u * uy + v * ux];
  const middle = middleAt(lot, at, e.v0 + (e.v1 - e.v0) * 0.45, e.u0, e.u1);
  // A bigger plot has a bigger house. So those differ as much as the plots do.
  const room_ = area(lot) / (e.v1 - e.v0 || 1);
  const w0 = clamp(room_ * rng.range(...PART), ...WIDE);
  const d0 = Math.min(rng.range(...own.deep), w0 * 0.72);
  const back = Math.min(rng.range(...own.back), (e.v1 - e.v0) * 0.36);
  const lean = rng.range(-3, 3);
  /** The biggest one that stands free on its plot, a few steps smaller when it does not fit. */
  const house = [1, 0.9, 0.8, 0.7, 0.6, 0.5]
    .map((k) => ({ wide: w0 * k, deep: d0 * k }))
    .map(({ wide, deep }) => ({ wide, deep, u: middle + lean, v: e.v0 + back + deep / 2 }))
    .find(({ wide, deep, u, v }) =>
      [-1, 0, 1].every((a) =>
        [-1, 1].every((b) => holds(lot, ...at(u + a * (wide / 2 + 4), v + b * (deep / 2 + 4)))),
      ),
    );
  if (!house) return false;
  const { wide, deep, u, v } = house;
  raise(...at(u, v), ux, uy, wide, deep, 8, "villa");
  const y = new Yard(out, lot, ux, uy, { u, v, width: wide, depth: deep }, rng);
  const front = v - deep / 2;

  // The gate is not right before the door, so you do not look in from the road.
  const side = rng.next() < 0.5 ? -1 : 1;
  const gate = u + side * Math.min(wide * 0.36, (e.u1 - e.u0) / 2 - 8);
  y.fence(PATH.hedge, 0.9, "gate", gate, 3.2, "shared");
  const r = Math.min(8.5, (front - e.v0) / 2 - 2);
  const yard = front - r - 1;
  const street = streetAt(lot, at, gate, e.v0, front);
  if (r > 4) {
    const drive = bendy([at(gate, street - 1), at(gate, yard), at(u, yard)], 7);
    out.stroke(drive, false, 2.4, PATH.paved);
    out.path(circle(...at(u, yard), r, 20), PATH.paved);
    out.path(circle(...at(u, yard), r * 0.36, 12), PATH.clearing);
    y.put(pick(rng, ["statue", "planter", "tree"]), u, yard);
    for (const s of [-1, 1]) if (rng.next() < 0.42) y.put("car", u + s * (r - 1.6), yard + 1, 1);
  }
  for (const s of [-1, 1]) y.put("lamp", gate + s * 3.9, street + 2.4);
  y.ground([u - 3, u + 3, yard + r - 1.5, front + 0.4], PATH.paved);
  y.keep(gate, (street + yard) / 2, 4);
  y.keep(u, yard, r + 1);

  // Behind it: a terrace as wide as the house, a pool in line with it, and lawn up to the end.
  const rear = v + deep / 2;
  const room = e.v1 - rear;
  if (room > 16) {
    const terrace = Math.min(7, room * 0.25);
    y.ground([u - wide * 0.4, u + wide * 0.4, rear - 0.3, rear + terrace], PATH.paved);
    for (const s of [-1, 1]) y.put("table", u + s * wide * 0.26, rear + terrace * 0.55);
    const isHuge = kind === "crown" || kind === "estate";
    const long = Math.min(isHuge ? 14 : 10, wide * 0.24);
    const pool = rear + terrace + 7;
    if (y.inside(u, pool, long + 2)) {
      y.ground([u - long - 1.6, u + long + 1.6, pool - 4.4, pool + 4.4], PATH.paved);
      y.ground([u - long, u + long, pool - 2.8, pool + 2.8], PATH.water);
      for (let k = -1; k <= 1; k++) y.put("lounger", u + k * 3, pool + 3.7, 1);
      y.keep(u, pool, long + 3);
    }
    if (isHuge || rng.next() < 0.22) tennis(y, rng, rear + terrace);
  }
  // About as many trees per hectare on every plot.
  const many = Math.round((area(lot) / 10_000) * 20);
  for (let k = 0; k < many; k++) y.drop(tree(kind, rng), 3, y.whole);
  for (let k = 0; k < many / 2; k++) y.drop("bush", 1.4, y.whole);
  return true;
}

const pick = (rng: Rng, names: readonly SpotName[]): SpotName =>
  names[rng.int(names.length)] as SpotName;
const tree = (kind: Plot["kind"], rng: Rng): SpotName =>
  kind === "shore" || kind === "crown"
    ? pick(rng, ["palm", "palm", "pine", "tree"])
    : pick(rng, ["tree", "tree", "pine", "palm"]);

/** The middle of the plot across the street, that far from the road. */
function middleAt(
  lot: Plot["lot"],
  at: (u: number, v: number) => Point,
  v: number,
  u0: number,
  u1: number,
): number {
  let [lo, hi] = [Infinity, -Infinity];
  for (let k = 0; k <= 60; k++) {
    const u = u0 + ((u1 - u0) * k) / 60;
    if (holds(lot, ...at(u, v))) [lo, hi] = [Math.min(lo, u), Math.max(hi, u)];
  }
  return lo < hi ? (lo + hi) / 2 : (u0 + u1) / 2;
}
/** Where the plot begins there: a street that bends does not lie at the same distance everywhere. */
function streetAt(
  lot: Plot["lot"],
  at: (u: number, v: number) => Point,
  u: number,
  v0: number,
  v1: number,
): number {
  for (let v = v0; v < v1; v += 0.5) if (holds(lot, ...at(u, v))) return v;
  return v0;
}

/** A court of clay in a corner of a very big garden. */
function tennis(y: Yard, rng: Rng, from: number) {
  const { e } = y;
  for (let k = 0; k < 8; k++) {
    const u = rng.range(e.u0 + 12, e.u1 - 12);
    const v = rng.range(from + 14, Math.max(from + 15, e.v1 - 14));
    if (!y.free(u, v, 15)) continue;
    y.keep(u, v, 15);
    y.ground([u - 8, u + 8, v - 14, v + 14], PATH.court);
    y.out.field(...y.at(u, v), -y.uy, y.ux, 24, 11, 4);
    return;
  }
}

/**
 * What stands on a plot of the rich island (rows 502, 503 and 512): one of eleven very large houses far from the road, behind a hedge with
 * a gate, with a drive to its door, and a garden behind it. The plots come from `estate.ts`, the houses from `mansiondesigns.ts`, the
 * gardens from `mansiongardens.ts`. The ideas are in docs/crime-or-die/research/57-mansions-and-their-plots.md.
 */
import type { Raise } from "./airport";
import type { Plot } from "./estate";
import { bendy, circle, type Extras, type Point } from "./extras";
import { HOUSES, type House, heightOf, type Site, SMALL, type SmallName } from "./mansiondesigns";
import { layExtras, layGarden } from "./mansiongardens";
import { clamp, type Rng } from "./num";
import { area, extent, holds } from "./poly";
import { PATH, type SpotName } from "./types";
import { Yard } from "./yards/yard";

type Range = [least: number, most: number];
/** By where a plot lies: what you look at from the house, metres from the road to its front, and points to spend on extras. */
const PLOTS: Record<Plot["kind"], { site: Site; back: Range; points: number }> = {
  crown: { site: "water", back: [42, 66], points: 7 },
  shore: { site: "water", back: [27, 42], points: 3 },
  estate: { site: "inland", back: [46, 78], points: 9 },
  row: { site: "inland", back: [24, 34], points: 3 },
  fairway: { site: "golf", back: [25, 36], points: 3 },
};
/** A house is never smaller or bigger than this part of its drawing, and at most this part of the width of its plot. */
const [LEAST, MOST, PART] = [0.68, 1.2, 0.66] as const;
/** The same house does not stand twice within so many metres. */
const APART = 330;

/** A house that stands already: where, and which one. */
export interface Neighbour {
  x: number;
  y: number;
  name: string;
}

/** One plot, with everything on it. Gives back which house stands there, or null when none fits. The house is the first that is raised. */
export function layMansion(
  out: Extras,
  { lot, kind, ux, uy }: Plot,
  raise: Raise,
  rng: Rng,
  all: readonly Neighbour[],
): Neighbour | null {
  const e = extent(lot, ux, uy);
  const own = PLOTS[kind];
  const at = (u: number, v: number): Point => [u * ux - v * uy, u * uy + v * ux];
  const long = e.v1 - e.v0;
  const [middle, room] = middleAt(lot, at, e.v0 + long * 0.4, e.u0, e.u1);
  const lean = rng.range(-3, 3);
  // From where the road really is there: in a bend a plot begins further on in the middle than at its corners.
  const begin = streetAt(lot, at, middle, e.v0, e.v0 + long * 0.4);
  const back = Math.min(rng.range(...own.back), (e.v1 - begin) * 0.34);

  /** The biggest one of this house that stands free on the plot. */
  const fit = (house: House) => {
    const most = clamp((room * PART) / house.wide, LEAST, MOST);
    for (let k = most; k >= LEAST - 0.001; k -= 0.06) {
      const [wide, deep] = [house.wide * k, house.deep * k];
      for (const more of [0, 8, 16]) {
        const [u, v] = [middle + (more ? 0 : lean), begin + back + more + deep / 2];
        const isOn = [-1, 0, 1].every((a) =>
          [-1, 0, 1].every((b) =>
            holds(lot, ...at(u + a * (wide / 2 + 5), v + b * (deep / 2 + 5))),
          ),
        );
        if (isOn && v + deep / 2 < e.v1 - 14) return { house, k, wide, deep, u, v };
      }
    }
    return null;
  };
  const place = choose(own.site, at(middle, begin + back), all, rng)
    .map(fit)
    .find((p) => p !== null);
  if (!place) return null;
  const { house, k, wide, deep, u, v } = place;
  const [hx, hy] = at(u, v);
  raise(hx, hy, ux, uy, wide, deep, heightOf(house.name), house.name);
  const y = new Yard(out, lot, ux, uy, { u, v, width: wide, depth: deep }, rng);
  const [left, front, rear] = [u - wide / 2, v - deep / 2, v + deep / 2];
  /** A spot of the drawing of the house. */
  const spot = ([a, b]: readonly [number, number]): [number, number] => [
    left + a * k,
    front + b * k,
  ];
  const build = (name: SmallName, a: number, b: number) => {
    const [w, d] = SMALL[name];
    // A corner over the hedge can stand in the garage of the neighbours.
    const isOwn = [-1, 1].every((s) =>
      [-1, 1].every((t) => holds(lot, ...at(a + s * (w / 2 + 0.6), b + t * (d / 2 + 0.6)))),
    );
    if (isOwn) raise(...at(a, b), ux, uy, w, d, heightOf(name), name);
  };

  way();
  const plan = { y, rng, u, wide, from: rear, to: endAt(lot, at, u, rear, e.v1), build };
  layGarden(house.gardens[rng.int(house.gardens.length)] ?? "park", plan);
  // A plot that is twice as big has more on it.
  const points = Math.round(own.points * clamp(area(lot) / 16_000, 0.6, 1.6));
  layExtras(plan, points, house.formal === true);
  plant();
  return { x: hx, y: hy, name: house.name };

  /** From the gate to the front door, to the garage, and into the court when it has one. */
  function way() {
    const [door, doorAt] = spot(house.door);
    // The gate is not right before the door, so you do not look in from the road. Only the old families want you to look.
    const side = rng.next() < 0.5 ? -1 : 1;
    const aside = side * clamp((room / 2 - 12) * rng.range(0.45, 0.85), 0, 46);
    const gate = house.formal ? door : middle + aside;
    const street = streetAt(lot, at, gate, e.v0, front);
    y.fence(PATH.hedge, 0.9, "gate", gate, 3.2, "shared");
    for (const s of [-1, 1]) y.put("lamp", gate + s * 3.9, street + 2.4);
    const drive = (...points: [number, number][]) => {
      const line = points.map(([a, b]) => at(a, b));
      out.stroke(bendy(line, 9), false, 2.4, PATH.paved);
    };

    const { court } = house;
    if (court) {
      const [a0, b0] = spot([court[0], court[2]]);
      const [a1, b1] = spot([court[1], court[3]]);
      y.ground([a0, a1, b0, b1], PATH.paved);
    }
    // A round forecourt with something in the middle, or a plain drive when the house stands close to the road.
    const r = clamp((front - street) / 2 - 3, 0, 10.5);
    const isRound = r >= 4.5;
    const yard = isRound ? front - r - 1.5 : front - 5;
    if (gate === door) drive([gate, street - 1], [door, yard]);
    else drive([gate, street - 1], [gate, yard], [door, yard]);
    y.ground([door - 2.6, door + 2.6, yard, doorAt + 0.4], PATH.paved);
    if (isRound) {
      out.path(circle(...at(door, yard), r, 24), PATH.paved);
      out.path(circle(...at(door, yard), r * 0.38, 14), PATH.flowers);
      const names = ["statue", "planter", "tree", "fountain"] as const;
      y.put(house.formal ? "fountain" : pick(rng, names), door, yard);
      for (const s of [-1, 1]) {
        if (rng.next() < 0.45) y.put("dearcar", door + s * (r - 1.6), yard + 1, 1);
      }
      y.keep(door, yard, r + 1.5);
    }
    // To the garage: off the forecourt, along the front of the house.
    if (house.garage) {
      const [a, b] = spot(house.garage);
      drive([door, yard], [a, yard], [a, b + 0.5]);
      y.ground([a - 6 * k, a + 6 * k, b - 7, b + 0.4], PATH.paved);
      if (rng.next() < 0.7) y.put("dearcar", a + 2, b - 3, 1);
      y.keep(a, b - 4, 6);
    }
    if (court) {
      const [a, b] = spot([(court[0] + court[1]) / 2, (court[2] + court[3]) / 2]);
      if (house.name === "little-palace") y.put("fountain", a, b);
      else if (rng.next() < 0.7) y.put("dearcar", a + 5, b + 2, 1);
    }
    // Two rows of trees along the drive of an old family, and a lodge for who opens the gate.
    if (house.formal) {
      for (let b = street + 7; b < yard - r - 3; b += 8) {
        for (const s of [-1, 1]) y.put("tree", door + s * 6, b);
      }
      const [a, b] = [gate + side * 13, street + 9];
      const [w, d] = SMALL["gate-lodge"];
      if (y.free(a, b, w * 0.75)) {
        y.ground([a - w / 2 - 1, a + w / 2 + 1, b - d / 2 - 1, b + d / 2 + 1], PATH.paved);
        build("gate-lodge", a, b);
        y.keep(a, b, 8);
      }
    }
    for (let b = street; b < yard; b += 6) y.keep(gate, b, 4);
    for (let t = 0; t <= 1; t += 0.2) y.keep(gate + (door - gate) * t, yard, 4);
  }

  /** Big trees along the edges of the plot, a few on the lawn, and bushes at the foot of the house. The middle stays open. */
  function plant() {
    const n = lot.x.length;
    const kinds: SpotName[] =
      own.site === "water" ? ["palm", "palm", "pine", "tree"] : ["tree", "tree", "pine", "palm"];
    // One kind for most of them: somebody thought about it.
    const main = pick(rng, kinds);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const [ax, ay] = [lot.x[i] as number, lot.y[i] as number];
      const [ex, ey] = [(lot.x[j] as number) - ax, (lot.y[j] as number) - ay];
      const size = Math.sqrt(ex * ex + ey * ey);
      if (size < 1) continue;
      for (let s = rng.range(2, 9); s < size; s += rng.range(8, 15)) {
        const off = rng.range(4, 8.5);
        const [px, py] = [ax + (ex * s - ey * off) / size, ay + (ey * s + ex * off) / size];
        const [a, b] = [px * ux + py * uy, py * ux - px * uy];
        if (!y.free(a, b, 2.6)) continue;
        y.keep(a, b, 3);
        y.put(rng.next() < 0.7 ? main : pick(rng, kinds), a, b);
      }
    }
    const lawn = area(lot) / 10_000;
    for (let i = 0; i < lawn * 5; i++) y.drop(pick(rng, kinds), 4, y.whole);
    for (let i = 0; i < lawn * 9; i++) y.drop("bush", 1.4, y.whole);
    for (const s of [-1, 1]) {
      for (let a = 4; a < wide / 2 - 3; a += 4.5) {
        const b = front - 1.6;
        if (rng.next() < 0.75 && y.free(u + s * a, b - 0.4, 1)) y.put("bush", u + s * a, b);
      }
    }
  }
}

/** All houses that may stand there, in the order to try them: those that suit the place more often first, and none that a neighbour has. */
function choose(site: Site, [x, y]: Point, all: readonly Neighbour[], rng: Rng): readonly House[] {
  const isNear = (n: Neighbour) => (n.x - x) * (n.x - x) + (n.y - y) * (n.y - y) < APART * APART;
  const near = new Set(all.filter(isNear).map((n) => n.name));
  const count = (name: string) => all.filter((n) => n.name === name).length;
  const order = HOUSES.flatMap((house) => {
    const [weight, many] = [house.sites[site] ?? 0, count(house.name)];
    if (weight === 0 || many >= (house.most ?? Infinity)) return [];
    // One that there are many of already comes up less often.
    const dice = (rng.next() * (1 + many * 0.35)) / (weight * weight);
    return [{ house, dice: dice + (near.has(house.name) ? 1000 : 0) }];
  });
  return order.sort((a, b) => a.dice - b.dice).map((o) => o.house);
}

const pick = (rng: Rng, names: readonly SpotName[]): SpotName =>
  names[rng.int(names.length)] as SpotName;

/** The middle of the plot across the street, that far from the road, and how wide it is there. */
function middleAt(
  lot: Plot["lot"],
  at: (u: number, v: number) => Point,
  v: number,
  u0: number,
  u1: number,
): [middle: number, wide: number] {
  let [lo, hi] = [Infinity, -Infinity];
  for (let k = 0; k <= 60; k++) {
    const u = u0 + ((u1 - u0) * k) / 60;
    if (holds(lot, ...at(u, v))) [lo, hi] = [Math.min(lo, u), Math.max(hi, u)];
  }
  return lo < hi ? [(lo + hi) / 2, hi - lo] : [(u0 + u1) / 2, u1 - u0];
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
/** And where it ends, straight behind the house. */
function endAt(
  lot: Plot["lot"],
  at: (u: number, v: number) => Point,
  u: number,
  from: number,
  v1: number,
): number {
  let v = from;
  while (v < v1 && holds(lot, ...at(u, v + 1))) v += 1;
  return v;
}

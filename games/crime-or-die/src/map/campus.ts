/**
 * Schools and hospitals: each takes one whole block, so you know them from the air. A school has a painted
 * yard, a field and low wings. A hospital has a helipad, a red lane to the ambulance bay and a garden.
 * Research 38 has the sizes. The school is an evening school too: everybody there is an adult.
 */
import type { Raise } from "./airport";
import type { Extras } from "./extras";
import { Plot } from "./landmarks/plot";
import type { Wish } from "./malls";
import { cos, type Rng, sin, TAU } from "./num";
import type { Poly } from "./poly";
import { PATH, SPORT, SPOT, type SpotName } from "./types";

export type CampusStyle =
  | "school-comb"
  | "school-ring"
  | "school-high"
  | "school-old"
  | "hospital-tower"
  | "hospital-cross"
  | "hospital-park";
export const SCHOOLS: Wish<CampusStyle>[] = [
  { zone: "suburbs", style: "school-high", count: [1, 1], levels: [2, 2] },
  { zone: "suburbs", style: "school-comb", count: [2, 1], levels: [2, 3] },
  { zone: "suburbs", style: "school-ring", count: [1, 0], levels: [2, 2] },
  { zone: "poor-side", style: "school-old", count: [1, 1], levels: [3, 4] },
  { zone: "rich-side", style: "school-ring", count: [1, 1], levels: [2, 2] },
];
export const HOSPITALS: Wish<CampusStyle>[] = [
  { zone: "downtown", style: "hospital-tower", count: [1, 0], levels: [9, 13] },
  { zone: "suburbs", style: "hospital-cross", count: [1, 0.6], levels: [5, 7] },
  { zone: "poor-side", style: "hospital-park", count: [1, 0], levels: [4, 6] },
];
/** Metres its plot needs along and across. */
const ROOM: Record<CampusStyle, readonly [number, number]> = {
  "school-comb": [104, 66],
  "school-ring": [88, 70],
  "school-high": [150, 84],
  "school-old": [58, 46],
  "hospital-tower": [62, 50],
  "hospital-cross": [96, 80],
  "hospital-park": [92, 62],
};
/** Metres from one floor to the next. */
const FLOOR = 3.8;

export const isHospital = (style: CampusStyle): boolean => style.startsWith("hospital");

/** Whether it fits here, and where its middle would lie. */
export function campusRoom(
  land: Poly,
  rng: Rng,
  style: CampusStyle,
): [x: number, y: number, ux: number, uy: number, wide: number, deep: number] | null {
  const p = new Plot(null as unknown as Extras, land, () => {}, rng);
  const [w, d] = ROOM[style];
  if (p.half * 2 < w || p.side * 2 < d) return null;
  return [...p.at(0, 0), p.box.ux, p.box.uy, w - 8, d - 8];
}

export function layCampus(
  out: Extras,
  land: Poly,
  raise: Raise,
  rng: Rng,
  { style, levels }: { style: CampusStyle; levels: number },
) {
  const p = new Plot(out, land, raise, rng);
  const high = levels * FLOOR;
  if (isHospital(style)) hospital(p, style, high);
  else school(p, style, high);
}

/** A fence along a line of the plot, open where the gate is. */
function fence(p: Plot, gates: readonly number[]) {
  const [a, b] = [p.half - 1, p.side - 1];
  const stops = [-a, ...gates.flatMap((g) => [g - 4, g + 4]), a];
  for (let k = 0; k + 1 < stops.length; k += 2) {
    const [from, to] = [stops[k] as number, stops[k + 1] as number];
    p.line(
      [
        [from, -b],
        [to, -b],
      ],
      0.3,
      PATH.fence,
    );
  }
  p.line(
    [
      [-a, -b],
      [-a, b],
      [a, b],
      [a, -b],
    ],
    0.3,
    PATH.fence,
  );
}

/** A yard with games painted on it: a court, bright rounds, and a row to jump along. */
function yard(p: Plot, a0: number, a1: number, b0: number, b1: number) {
  const [w, d] = [a1 - a0, b1 - b0];
  if (w < 10 || d < 9) return;
  p.rect(a0, a1, b0, b1, PATH.court, 1.5);
  const [a, b] = [(a0 + a1) / 2, (b0 + b1) / 2];
  const long = Math.min(28, w - 4);
  if (long >= 20 && d >= 13) {
    const { ux, uy } = p.box;
    p.out.field(...p.at(a, b), ux, uy, long, Math.min(15, d - 2), SPORT.basketball);
    for (const s of [-1, 1]) p.put("hoop", a + s * (long / 2 - 1), b, s > 0 ? 2 : 0);
  } else {
    const r = Math.min(w, d) * 0.3;
    p.disc(a, b, r, PATH.rubber);
    p.disc(a, b, r * 0.66, PATH.flowers);
    p.disc(a, b, r * 0.33, PATH.rubber);
  }
  for (const s of [-1, 1]) {
    p.put("bench", a + s * (w / 2 - 1.6), b1 - 2, s > 0 ? 1 : 3);
    p.put("bench", a + s * (w / 2 - 1.6), b0 + 2, s > 0 ? 1 : 3);
  }
}

function pitch(p: Plot, a: number, b: number, w: number, d: number) {
  if (w < 40 || d < 24) return false;
  const { ux, uy } = p.box;
  p.rect(a - w / 2, a + w / 2, b - d / 2, b + d / 2, PATH.pitch);
  p.out.field(...p.at(a, b), ux, uy, w - 6, d - 6, SPORT.football);
  for (const s of [-1, 1]) p.put("goal", a + s * (w / 2 - 3), b, s > 0 ? 2 : 0);
  return true;
}

/** Trees at even distances along both long sides, inside the fence. */
function trees(p: Plot, every = 11) {
  for (let a = -p.half + 5; a < p.half - 4; a += every) {
    for (const s of [-1, 1]) {
      if (Math.abs(a) > 9 || s > 0) p.put("tree", a + p.rng.range(-1.5, 1.5), s * (p.side - 4));
    }
  }
}

function school(p: Plot, style: CampusStyle, high: number) {
  const { half, side, rng } = p;
  p.floor(PATH.clearing);
  // The way in from the street, wide enough to drop somebody off.
  p.keep(0, -side + 6, 9, 14);
  if (style === "school-high") {
    // The big box at one end, cars and buses before it, and the field with its stand at the other.
    const flip = rng.next() < 0.5 ? 1 : -1;
    const w = Math.min(74, half * 0.9);
    const d = Math.min(48, side * 2 - 34);
    const a = flip * (half - w / 2 - 6);
    // Cars come in between the buses and the first row.
    const gate = a - w / 2 + 12;
    fence(p, Math.abs(gate) < 10 ? [gate] : [0, gate].sort((m, n) => m - n));
    p.rect(gate - 3.4, gate + 3.4, -side, -side + 4, PATH.lot);
    p.build("school-high", a, side - d / 2 - 6, w, d, high);
    const front = side - d - 10;
    p.rect(a - w / 2, a + w / 2, -side + 3, front, PATH.lot);
    p.cars(a - w / 2 + 15.5, a + w / 2, -side + 4, front - 4, 0.55);
    for (let k = 0; k < 4; k++) {
      p.put(
        "schoolbus",
        a - w / 2 + 4 + (k % 2) * 4.2,
        -side + 11 + Math.floor(k / 2) * 13,
        1,
        0,
        2,
      );
    }
    const free = half * 2 - w - 20;
    const [fw, fd] = [Math.min(100, free), Math.min(62, side * 2 - 18)];
    const at = -flip * (half - fw / 2 - 6);
    if (pitch(p, at, 0, fw, fd)) {
      for (const s of fw > 70 ? [-0.25, 0.25] : [0])
        p.put("stand", at + s * fw, fd / 2 + 1, 0, 0, 3);
      p.put("scoreboard", at - flip * (fw / 2 + 2), 0, 1);
      for (const s of [-1, 1]) p.put("mast", at + s * fw * 0.4, -fd / 2 - 2);
    }
    trees(p, 13);
    return;
  }
  fence(p, [0]);
  if (style === "school-old") {
    // A closed U of brick with the yard in it, and a tower with a clock.
    const [w, d] = [Math.min(62, half * 2 - 8), Math.min(44, side * 2 - 8)];
    const b = side - d / 2 - 4;
    p.build("school-old", 0, b, w, d, high);
    yard(p, -w * 0.28, w * 0.28, b - d / 2 + 1, b + d * 0.16);
    p.rect(-3, 3, -side, b - d / 2 + 1, PATH.paved);
    for (const s of [-1, 1]) p.put("playset", s * Math.min(half - 7, w * 0.42), -side + 7, 0, 0, 3);
    trees(p, 9);
    return;
  }
  if (style === "school-ring") {
    // Eight wings round a garden. On the inside their corners just touch.
    const r = Math.min(28, half * 0.6, side - 15);
    const deep = 10;
    const wide = 2 * (r - deep / 2) * 0.4142 - 0.3;
    const shift = half > r + 40 ? -(half - r - 14) * 0.6 : 0;
    p.disc(shift, 0, r + deep / 2 + 4, PATH.paved, 32);
    for (let k = 0; k < 8; k++) {
      const angle = (k / 8) * TAU;
      const [c, s] = [cos(angle), sin(angle)];
      const { ux, uy } = p.box;
      // Its front looks outwards.
      const [fx, fy] = [-s, c];
      p.keep(shift + c * r, s * r, wide, deep, fx, fy);
      p.raise(
        ...p.at(shift + c * r, s * r),
        ux * fx - uy * fy,
        uy * fx + ux * fy,
        wide,
        deep,
        high + (k % 2) * 0.5,
        "school-wing",
      );
    }
    p.disc(shift, 0, r - deep / 2 - 0.5, PATH.grass);
    p.disc(shift, 0, 4, PATH.flowers);
    for (let k = 0; k < 5; k++) {
      const t = ((k + 0.5) / 5) * TAU;
      p.put("tree", shift + cos(t) * 10, sin(t) * 10);
    }
    p.rect(shift - 2.5, shift + 2.5, -side, -r - deep / 2, PATH.paved);
    const free = [shift + r + deep / 2 + 8, half - 5] as const;
    if (free[1] - free[0] > 20) {
      const middle = 2;
      yard(p, free[0], Math.min(free[1], free[0] + 34), -side + 8, middle - 1);
      if (!pitch(p, (free[0] + free[1]) / 2, side / 2 + 2, free[1] - free[0], side - 8)) {
        p.put("playset", free[0] + 8, side / 2, 0, 0, 3);
        p.put("playset", free[0] + 19, side / 2, 1, 0, 3);
      }
    }
    trees(p, 12);
    return;
  }
  // A long hall with four wings, a painted yard between them, and a field beside it.
  const w = Math.min(92, half * 2 - 14);
  const d = Math.min(44, side * 2 - 20);
  const a = half * 2 - w > 62 ? -(half - w / 2 - 6) : 0;
  const b = side - d / 2 - 6;
  p.build("school-comb", a, b, w, d, high);
  // The three courts between the wings.
  for (const [k, at] of [0.22, 0.5, 0.78].entries()) {
    const mid = a + (at - 0.5) * w;
    if (k === 1) yard(p, mid - w * 0.055, mid + w * 0.055, b - d / 2 + 2, b + d * 0.2);
    else {
      p.rect(mid - w * 0.05, mid + w * 0.05, b - d / 2 + 2, b + d * 0.2, PATH.grass, 2);
      p.put("tree", mid, b - 2);
    }
  }
  const front = b - d / 2 - 3;
  yard(p, a - w / 2, Math.min(a - 6, a - w / 2 + 36), -side + 8, front);
  p.rect(a - 3, a + 3, -side, front + 3, PATH.paved);
  if (front + side > 14) {
    for (const k of [0, 1]) p.put("playset", a + 14 + k * 11, (front - side) / 2 + 3, k, 0, 3);
  }
  p.put("schoolbus", a + w / 2 - 8, -side + 5, 0, 0, 2);
  const [f0, f1] = [a + w / 2 + 5, half - 4];
  pitch(p, (f0 + f1) / 2, 0, f1 - f0, Math.min(62, side * 2 - 12));
  trees(p, 11);
}

/** On a roof, where a plot itself puts nothing. */
function onRoof(p: Plot, name: SpotName, a: number, b: number, high: number) {
  p.out.spot(SPOT[name], ...p.at(a, b), 1, 0, high);
}

/** From the street to the ambulance bay lies a lane in red, so nobody parks there. */
function lane(p: Plot, a: number, to: number) {
  p.rect(a - 4, a + 4, -p.side, to, PATH.rubber);
  p.keep(a, (to - p.side) / 2, 9, to + p.side);
  for (const s of [-1, 1]) p.put("ambulance", a + s * 7.4, to - 5, 1, 0, 1.5);
}

function hospital(p: Plot, style: CampusStyle, high: number) {
  const { half, side } = p;
  p.floor(PATH.paved);
  if (style === "hospital-tower") {
    // One block downtown: a wide base, two towers with a bridge, and the helipad on the highest.
    const [w, d] = [Math.min(96, half * 2 - 8), Math.min(58, side * 2 - 16)];
    const b = side - d / 2 - 4;
    p.build("hospital-tower", 0, b, w, d, high);
    onRoof(p, "helipad", w * 0.25, b, high + 0.2);
    onRoof(p, "markhospital", -w * 0.25, b, high * 0.82 + 0.2);
    lane(p, -w * 0.32, b - d / 2);
    for (const a of [0.1, 0.3, 0.44]) p.put("tree", w * a, -side + 5);
    p.edge(0.5);
    return;
  }
  const cross = style === "hospital-cross";
  const size = cross ? Math.min(78, side * 2 - 12, half * 1.5) : Math.min(76, half * 1.3);
  const d = cross ? size : Math.min(40, side * 2 - 24);
  const a = half * 2 - size > 40 ? -(half - size / 2 - 6) : 0;
  const b = cross ? 0 : side - d / 2 - 6;
  p.build(style, a, b, size, d, high);
  // On the ground, with room round it: the wind blows hard there.
  const free = half - (a + size / 2);
  lane(p, a - size * (cross ? 0.3 : 0.36), cross ? -size * 0.16 : b - d / 2);
  onRoof(p, "markhospital", a, b, high + (cross ? 3.6 : 0.2));
  if (cross) {
    // Four corners between the wings: a garden in two of them, cars in the third.
    const q = size * 0.34;
    p.rect(a + q - 12, a + q + 12, -q - 12, -q + 12, PATH.grass, 4);
    p.disc(a + q, -q, 5, PATH.water);
    for (let k = 0; k < 6; k++) {
      const t = (k / 6) * TAU;
      p.put(k % 2 ? "bench" : "tree", a + q + cos(t) * 8.6, -q + sin(t) * 8.6, (k / 6) * 4 + 1);
    }
    p.rect(a - q - 12, a - q + 12, q - 12, q + 12, PATH.grass, 4);
    for (const [x, y] of [
      [-6, -6],
      [5, -4],
      [-3, 6],
      [7, 6],
    ] as const) {
      p.put("tree", a - q + x, q + y);
    }
  }
  if (free > 26) {
    const from = a + size / 2 + 6;
    const mid = (from + half - 4) / 2;
    p.rect(mid - 12, mid + 12, side - 32, side - 8, PATH.grass, 3);
    p.put("helipad", mid, side - 20, 0, 0, 8);
    p.keep(mid, side - 20, 20, 20);
    p.cars(from, half - 4, -side + 4, side - 36, 0.7);
  } else if (!cross) {
    onRoof(p, "helipad", a + size * 0.3, b, high + 0.2);
  }
  if (!cross) {
    p.rect(a - size * 0.1, a + size * 0.45, -side + 5, b - d / 2 - 4, PATH.grass, 3);
    for (let k = 0; k < 6; k++)
      p.put(k % 3 === 1 ? "bench" : "tree", a + size * (k * 0.09), -side + 10);
  }
  p.edge(0.6);
}

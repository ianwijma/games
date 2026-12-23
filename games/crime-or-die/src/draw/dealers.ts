/** The mats of who buys stolen things in the harbour, the press, and the cubes it made. */
import { CLOSE, type Dealer, MAT, type Pad } from "../play/dealers";
import type { World } from "../play/world";
import type { Life } from "./life";
import { dotsOf } from "./signs";
import { type Colour, PATTERN, type Solids } from "./solids";

const LOOK: Record<Dealer, { word: string; colour: Colour }> = {
  export: { word: "EXPORT", colour: [90, 220, 255] },
  press: { word: "CRUSH", colour: [255, 110, 80] },
  loads: { word: "LOADS", colour: [255, 206, 80] },
};
const STEEL: Colour = [122, 126, 140];
const DARK: Colour = [52, 52, 62];
const YELLOW: Colour = [236, 186, 50];
/** From how far they are drawn, in metres. */
const SEEN = 95;

export function drawDealers(life: Life, world: World, clock: number) {
  const { hero, dealers } = world;
  for (const p of dealers.all) {
    if (Math.hypot(p.x - hero.x, p.y - hero.y) > SEEN) continue;
    const s = life.solids;
    mat(s, p, clock);
    if (p.what === "press") press(s, p, world);
    life.glow(p.x, p.y, 13, [...LOOK[p.what].colour, 60 + 70 * life.dark]);
  }
  for (const c of dealers.cubes) {
    if (Math.hypot(c.x - hero.x, c.y - hero.y) > SEEN) continue;
    cube(life.solids.at(c.x, c.y, Math.cos(c.turn), Math.sin(c.turn)), c.colour as Colour, 0);
  }
}

/** A frame of light with an arrow that runs into it, and one word before it. */
function mat(s: Solids, p: Pad, clock: number) {
  const { word, colour } = LOOK[p.what];
  const o = s.at(p.x, p.y, p.dx, p.dy);
  const [a, b] = [MAT + 0.6, 2.2];
  o.box([-a, a], [-b, b], [0.02, 0.04], [40, 38, 48]);
  for (const side of [-1, 1]) {
    o.box([-a, a], [side * b - 0.12, side * b + 0.12], [0.04, 0.08], colour, PATTERN.light);
    // Black and yellow at both ends, and posts at the corners.
    for (let k = 0; k < 7; k++) {
      const q = -b + (k + 0.5) * ((2 * b) / 7);
      o.box(
        [side * a - 0.2, side * a + 0.2],
        [q - 0.3, q + 0.3],
        [0.04, 0.07],
        k % 2 ? DARK : YELLOW,
      );
    }
  }
  const run = (clock * 0.7) % 1;
  for (let k = 0; k < 3; k++) {
    const t = -a - 4.2 + ((k + run) / 3) * 3.6;
    for (const side of [-0.7, 0.7]) {
      o.beam([t - 0.5, side, 0.08], [t + 0.2, 0, 0.08], 0.24, colour, PATTERN.light, 0.06);
    }
  }
  // The word, the right way up on the screen.
  const rows = dotsOf(word);
  const across = Math.max(...rows.map((r) => r.length));
  const dot = 0.2;
  const [x, y] = [p.x - p.dx * (a + 6.4), p.y - p.dy * (a + 6.4)];
  const flat = s.at(x, y);
  flat.box(
    [(-across / 2) * dot - 0.3, (across / 2) * dot + 0.3],
    [-1.2, 1.2],
    [0.02, 0.05],
    [30, 28, 38],
  );
  rows.forEach((row, j) => {
    for (const m of row.matchAll(/#+/g)) {
      const u = (m.index - across / 2) * dot;
      const v = (j - rows.length / 2) * dot * 1.3;
      flat.box([u, u + m[0].length * dot], [v, v + dot * 1.3], [0.05, 0.08], colour, PATTERN.light);
    }
  });
}

/** Two jaws of steel, before and behind the car. They close on it, and leave a cube. */
function press(s: Solids, p: Pad, world: World) {
  const { now } = world.dealers;
  const deal = now?.pad === p ? now : null;
  const gap = deal?.gap ?? 7;
  const o = s.at(p.x, p.y, p.dx, p.dy);
  // The jaw at the back only comes up when it works, so you can drive in.
  for (const side of deal ? [-1, 1] : [1]) {
    const from = side * (gap / 2);
    const [a0, a1] = [Math.min(from, from + side * 0.8), Math.max(from, from + side * 0.8)];
    o.box([a0, a1], [-1.9, 1.9], [0, 1.9], STEEL);
    o.box([a0 + 0.1, a1 - 0.1], [-1.7, 1.7], [1.9, 1.95], YELLOW);
    const rest = side * 6.4;
    for (const b of [-1, 1]) {
      const [q0, q1] = [Math.min(rest, from + side * 0.8), Math.max(rest, from + side * 0.8)];
      o.box([q0, q1], [b - 0.17, b + 0.17], [0.8, 1.15], [190, 194, 206]);
    }
    o.box(
      [Math.min(rest, rest + side * 1.6), Math.max(rest, rest + side * 1.6)],
      [-1.9, 1.9],
      [0, 2.3],
      [150, 60, 50],
    );
    o.box(
      [rest + side * 0.8 - 0.3, rest + side * 0.8 + 0.3],
      [-0.3, 0.3],
      [2.3, 2.5],
      [255, 90, 60],
      deal ? PATTERN.light : 0,
    );
  }
  if (deal && deal.t > CLOSE * 0.75)
    cube(o.at(p.x, p.y, p.dx, p.dy), deal.car.colour as Colour, 0.05);
}

/** A car of one cubic metre and a bit. */
function cube(o: Solids, c: Colour, z: number) {
  const less = (k: number): Colour => [c[0] * k, c[1] * k, c[2] * k];
  o.box([-0.8, 0.8], [-0.75, 0.75], [z, z + 1.3], less(0.8));
  for (let k = 0; k < 6; k++) {
    const [a, b] = [-0.55 + (k % 3) * 0.5, k < 3 ? -0.35 : 0.35];
    const tone = k % 3 === 1 ? ([150, 156, 170] as Colour) : less(0.65 + (k % 4) * 0.16);
    o.box([a - 0.24, a + 0.22], [b - 0.33, b + 0.3], [z + 1.3, z + 1.34 + (k % 2) * 0.07], tone);
  }
  o.round(0.45, 0.5, 0.2, [z + 1.3, z + 1.42], [26, 24, 30]);
}

/** While the press closes, the car in it is not drawn any more. */
export const isCube = (world: World, car: unknown): boolean => {
  const { now } = world.dealers;
  return now?.car === car && now?.pad.what === "press" && now.t > CLOSE * 0.75;
};

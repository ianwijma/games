/**
 * What the police bring into the picture: their lights on the street, a phone over the head of who calls them, spikes on the
 * road, and what those do to a car.
 */
import type { Strip } from "../play/blocks";
import type { Loose } from "../play/town";
import type { World } from "../play/world";
import type { Life } from "./life";
import type { Mark } from "./minimap";
import { type Colour, PATTERN, type Solids } from "./solids";

const [RED, BLUE]: [Colour, Colour] = [
  [255, 60, 56],
  [70, 120, 255],
];
/** The blue of the police on the minimap: their circle, and where they are. */
export const LAW: Colour = [96, 156, 255];

/** Their lights on a loose car, as `Life.car` does it for what drives in the traffic. */
export function drawSiren(life: Life, { x, y, dir, h }: Loose, clock: number) {
  const red = Math.sin(clock * 11) > 0;
  const [dx, dy] = [Math.cos(dir), Math.sin(dir)];
  const [r, g, b] = red ? RED : BLUE;
  life.glow(x + dx * 1.5, y + dy * 1.5, 15, [r, g, b, red ? 150 : 170], h);
}

/** A phone in the air over somebody who calls. It lies flat: you look at it from above. `z`: metres above the ground. */
export function drawCall(s: Solids, x: number, y: number, z: number, clock: number) {
  const up = z + Math.sin(clock * 5) * 0.1;
  const o = s.at(x, y, 1, 0);
  const flat = (a: number, b: number, a1: number, b1: number, k: number, c: Colour) =>
    o.box([a, a1], [b, b1], [up + k * 0.05, up + k * 0.05 + 0.05], c, PATTERN.light);
  flat(-0.78, -0.78, 0.78, 0.78, 0, [23, 16, 31]);
  // It rings: from red to dark and back, slower than three times in a second.
  const dim = 0.72 + 0.28 * Math.sin(clock * 9);
  flat(-0.64, -0.64, 0.64, 0.64, 1, [235 * dim, 52 * dim, 50 * dim]);
  const white: Colour = [255, 246, 240];
  flat(-0.48, -0.24, 0.48, 0, 2, white);
  flat(-0.48, -0.24, -0.2, 0.3, 2, white);
  flat(0.2, -0.24, 0.48, 0.3, 2, white);
}

const [RUBBER, STEEL, AMBER]: [Colour, Colour, Colour] = [
  [30, 26, 38],
  [214, 220, 232],
  [255, 176, 40],
];
/** Spikes across the road, with a lamp at both ends. Before that they lie rolled up at the kerb. */
export function drawStrip(life: Life, { x, y, dir, long, out }: Strip, clock: number) {
  const s = life.solids.at(x, y, Math.cos(dir), Math.sin(dir));
  const half = long / 2;
  if (!out) {
    s.round(0, half + 0.5, 0.34, [0, 0.4], RUBBER);
    s.round(0, half + 0.5, 0.16, [0.4, 0.43], STEEL);
    return;
  }
  s.box([-0.34, 0.34], [-half, half], [0.01, 0.06], RUBBER);
  // Teeth in two rows, and between those in the other.
  const count = Math.floor(long / 0.42);
  for (let k = 0; k < count; k++) {
    const b = -half + 0.21 + (k * long) / count;
    const a = k % 2 ? 0.13 : -0.13;
    s.box([a - 0.1, a + 0.1], [b - 0.06, b + 0.06], [0.06, 0.16], STEEL);
  }
  const lit = Math.sin(clock * 9) > 0;
  for (const side of [-1, 1]) {
    const lamp: Colour = lit ? AMBER : [120, 78, 30];
    s.round(0, side * half, 0.2, [0, 0.3], lamp, PATTERN.light);
    if (!lit) continue;
    const [ox, oy] = [-Math.sin(dir) * side * half, Math.cos(dir) * side * half];
    life.glow(x + ox, y + oy, 5, [...AMBER, 130]);
  }
}
/** Sparks off the rims of a car with flat tyres, all four of them. Never the same twice, and always on every page. */
export function drawRims(s: Solids, { x, y, dir, h, vx, vy, long, wide }: Loose, clock: number) {
  const v = Math.hypot(vx, vy);
  if (v < 3) return;
  const [c, d] = [Math.cos(dir), Math.sin(dir)];
  const [ux, uy] = [vx / v, vy / v];
  for (let k = 0; k < 12; k++) {
    const t = (clock * 5 + k * 0.37) % 1;
    const [a, b] = [(k % 2 ? 0.33 : -0.33) * long, (k % 4 < 2 ? 0.46 : -0.46) * wide];
    const off = Math.sin(k * 12.9 + Math.floor(clock * 5 + k * 0.37) * 7.1) * 0.7 * t;
    const back = t * Math.min(3, v * 0.18);
    const px = x + c * a - d * b - ux * back - uy * off;
    const py = y + d * a + c * b - uy * back + ux * off;
    const size = 0.1 * (1 - t) + 0.03;
    const high = h + 0.1 + t * (1 - t) * 1.2;
    s.at(px, py, 1, 0).box(
      [-size, size],
      [-size, size],
      [high, high + size],
      t < 0.4 ? [255, 236, 150] : [255, 150, 50],
      PATTERN.light,
    );
  }
}

/** The bridges they closed, wherever those are: whoever flees wants to know before they get there. */
export const shutMarks = ({ town }: World): Mark[] =>
  town.closed.map(({ x, y }) => ({ x, y, colour: [232, 62, 58], kind: "shut" }));

/** Everybody of the police that whoever plays can see close by, for the minimap, and the spikes on the road. */
export function lawMarks({ town, flow, loose }: World): Mark[] {
  const at = (o: { x: number; y: number }): Mark => ({ x: o.x, y: o.y, colour: LAW, kind: "law" });
  return [
    ...loose.filter((c) => town.hasSiren(c)).map(at),
    ...flow.bodies.filter((b) => b.vehicle?.name === "patrol" && b.stop !== null).map(at),
    ...flow.people.walkers
      .filter((w) => w.kind.name === "officer" && (w.state === "work" || w.state === "fight"))
      .map((w) => at(w)),
    ...town.strips
      .filter((o) => o.out)
      .map(({ x, y }): Mark => ({ x, y, colour: AMBER, kind: "spikes" })),
  ];
}

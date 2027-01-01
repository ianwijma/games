/**
 * What the police bring into the picture: their lights on the street, a phone over the head of who calls them, spikes on the
 * road, and what those do to a car. What the maps show of them is in `mapmarks/police.ts`.
 */
import { shooterFor } from "../play/army";
import type { Strip } from "../play/blocks";
import type { Loose } from "../play/loose";
import { outOf, trace } from "../play/shots";
import type { World } from "../play/world";
import { AMBER, BLUE, RED, RUBBER, STEEL } from "./lawcolours";
import type { Layers } from "./layers";
import { type Colour, PATTERN, type Solids } from "./solids";

/** Their lights on a loose car, as `Life.car` does it for what drives in the traffic. */
export function drawSiren(life: Layers, { x, y, dir, h }: Loose, clock: number) {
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
/** Spikes across the road, with a lamp at both ends. Before that they lie rolled up at the kerb. */
export function drawStrip(life: Layers, { x, y, dir, long, out }: Strip, clock: number) {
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

/**
 * The red line of a sharpshooter who aims (feedback 232): it says that a shot comes, and where from. It stops at the first wall,
 * and at whoever stands in it.
 */
export function drawLasers(life: Layers, world: World, clock: number) {
  const { flow, hero, shop } = world;
  const { far } = shooterFor("sharpshooter");
  for (const w of flow.people.walkers) {
    const aims = w.state === "fight" && w.kind.name === "sharpshooter";
    if (!aims || (w.indoors?.id ?? 0) !== shop) continue;
    const dir = Math.atan2(w.dy, w.dx);
    const [c, s] = [w.dx, w.dy];
    const from = { x: w.x + c * 1.7, y: w.y + s * 1.7, h: w.low, dir };
    const stop = w.indoors ? far * 0.3 : trace(world, from, far, [hero]).far;
    // It trembles a bit, and the end of it is a spot.
    const thick = 0.06 + Math.sin(clock * 23) * 0.012;
    const o = life.roomAt(flow, from.x, from.y, from.h).at(from.x, from.y, c, s, from.h);
    o.box([0, stop], [-thick, thick], [1.18, 1.21], [255, 44, 40], PATTERN.light);
    o.box([stop - 0.2, stop + 0.1], [-0.16, 0.16], [1.95, 2.02], [255, 90, 80], PATTERN.light);
  }
  // The same for a tank (feedback 230): wider, and only while its turret holds still, because then a shell comes.
  if (shop !== 0) return;
  for (const c of world.loose) {
    if (!c.locks) continue;
    const dir = c.dir + (c.arm ?? 0);
    const from = outOf(c, { x: c.x, y: c.y, h: c.h, dir }, 40);
    const stop = trace(world, from, from.far, [hero], c).far;
    const o = life.roomAt(flow, from.x, from.y, c.h);
    o.at(from.x, from.y, Math.cos(dir), Math.sin(dir), c.h);
    const wide = 0.13 + Math.sin(clock * 30) * 0.05;
    o.box([0, stop], [-wide, wide], [1.86, 1.9], [255, 52, 40], PATTERN.light);
  }
}

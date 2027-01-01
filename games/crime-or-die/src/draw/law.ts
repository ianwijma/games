/**
 * What of the police is drawn together with a car or somebody on the street: the lights of their cars, a phone over the head of who calls them,
 * and sparks from the rims of a car with flat tyres. The spikes are in `features/police/draw.ts`, and the maps in `mapmarks/police.ts`.
 */
import type { Loose } from "../play/loose";
import { BLUE, RED } from "./lawcolours";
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

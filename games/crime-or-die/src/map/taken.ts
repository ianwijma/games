/** Remembers what stands where, on a grid, so ten thousand towels stay fast. */
import { holder, type Poly } from "./poly";
import { Stream } from "./stream";
import type { Bridge, Coast, Water } from "./types";

/** Points in pairs as one shape. */
export const outline = (points: Float32Array): Poly => ({
  x: Array.from({ length: points.length / 2 }, (_, i) => points[i * 2] as number),
  y: Array.from({ length: points.length / 2 }, (_, i) => points[i * 2 + 1] as number),
  tag: [],
});

/** The land of a few islands, to keep ships and piers off it. */
export class Land {
  private readonly all: {
    isOn: (x: number, y: number) => boolean;
    x: number;
    y: number;
    r: number;
  }[];
  constructor(coasts: Coast[], own: number) {
    // Only what lies close enough to matter.
    const me = coasts[own] as Coast;
    const shapes = coasts.map(({ shore, x, y }) => {
      let r = 0;
      for (let i = 0; i < shore.length; i += 2) {
        const [dx, dy] = [(shore[i] as number) - x, (shore[i + 1] as number) - y];
        r = Math.max(r, dx * dx + dy * dy);
      }
      return { shore, x, y, r: Math.sqrt(r) };
    });
    const mine = shapes[own] as (typeof shapes)[number];
    this.all = shapes
      .filter((s) => {
        const [dx, dy] = [s.x - me.x, s.y - me.y];
        return Math.sqrt(dx * dx + dy * dy) < s.r + mine.r + 1200;
      })
      .map(({ shore, x, y, r }) => ({ isOn: holder(outline(shore)), x, y, r }));
  }
  /** Is there land here, of this island or of another one? */
  at(x: number, y: number): boolean {
    return this.all.some((s) => {
      const [dx, dy] = [x - s.x, y - s.y];
      return dx * dx + dy * dy < s.r * s.r && s.isOn(x, y);
    });
  }
}

export class Taken {
  /** Bigger than any two radii together. */
  private static readonly CELL = 60;
  private readonly cells = new Map<number, { x: number; y: number; r: number }[]>();
  private static key(i: number, j: number) {
    return i * 1_000_003 + j;
  }
  add(x: number, y: number, r: number) {
    const key = Taken.key(Math.floor(x / Taken.CELL), Math.floor(y / Taken.CELL));
    const list = this.cells.get(key);
    if (list) list.push({ x, y, r });
    else this.cells.set(key, [{ x, y, r }]);
  }
  free(x: number, y: number, r: number): boolean {
    const [ci, cj] = [Math.floor(x / Taken.CELL), Math.floor(y / Taken.CELL)];
    for (let i = ci - 1; i <= ci + 1; i++) {
      for (let j = cj - 1; j <= cj + 1; j++) {
        for (const t of this.cells.get(Taken.key(i, j)) ?? []) {
          const reach = t.r + r;
          if ((t.x - x) * (t.x - x) + (t.y - y) * (t.y - y) < reach * reach) return false;
        }
      }
    }
    return true;
  }
}

/** The river and the storm channel, out to sea. In between they can run along the coast too. */
export function riversTaken(waters: Water[]): Taken {
  const taken = new Taken();
  for (const water of waters) {
    const s = new Stream(water);
    // Every 14 metres, so the circles leave no gaps.
    for (let at = 0; at < s.count - 1; at += Math.min(0.5, 14 / s.step(Math.floor(at)))) {
      const wide = s.half(at) + 8;
      const across = Math.max(1, Math.ceil(wide / 11));
      for (let k = -across; k <= across; k++) {
        taken.add(...s.spot(at, ((wide - 11) * k) / across), 14);
      }
    }
  }
  return taken;
}

/**
 * Everything under or against a bridge is taken, and so is the kerb of the coast road, and the mouth
 * of a river.
 */
export function roadsTaken(bridges: Bridge[], { index, city }: Coast, waters: Water[]): Taken {
  const taken = riversTaken(waters);
  const points = city.length / 2;
  for (let i = 0; i < points; i++) {
    const [x, y] = [city[i * 2] as number, city[i * 2 + 1] as number];
    const j = (i + 1) % points;
    const [ex, ey] = [(city[j * 2] as number) - x, (city[j * 2 + 1] as number) - y];
    const steps = Math.max(1, Math.ceil(Math.sqrt(ex * ex + ey * ey) / 4));
    for (let k = 0; k < steps; k++) taken.add(x + (ex * k) / steps, y + (ey * k) / steps, 1.7);
  }
  for (const { line, from, to } of bridges) {
    if (from !== index && to !== index) continue;
    for (let i = 0; i + 3 < line.length; i += 3) {
      const [ax, ay, half] = [0, 1, 2].map((k) => line[i + k] as number) as [
        number,
        number,
        number,
      ];
      const [ex, ey] = [(line[i + 3] as number) - ax, (line[i + 4] as number) - ay];
      const steps = Math.max(1, Math.ceil(Math.sqrt(ex * ex + ey * ey) / 10));
      for (let k = 0; k <= steps; k++) {
        taken.add(ax + (ex * k) / steps, ay + (ey * k) / steps, half + 6);
      }
    }
  }
  return taken;
}

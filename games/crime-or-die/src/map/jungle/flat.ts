/**
 * All that lies flat in a square of the jungle: water, beach, the floor of the forest and its rivers. **What comes later lies on top.**
 *
 * The coast, the beach and the pools are numbers that go through zero at their edge. Those are asked at the corners of a net over the square,
 * and where one goes through zero between two corners the ground is cut. A river is thinner than that net from far away, so that is drawn
 * along its own line.
 */
import { type Land, type LandPart, SOILS, type Soil } from "../land";
import { cos, sin, TAU } from "../num";
import { inlandAt } from "./coast";
import { CELL, CELLS, HALF } from "./net";
import { BANK, beachAt, type JunglePlan, poolAt, SHALLOW, thickAt } from "./plan";

/** Cells of that net to a side of a square, at every level. */
const NET = 32;
/** From fewer metres than this to the side of a cell you can see that a hill is round, so there the ground needs its corners. */
const ROUND = 140;
const NOTHING = { spots: new Float32Array(0), spotKind: new Uint8Array(0) };

type Point = readonly [x: number, y: number];

class Flat {
  private readonly ground: number[] = [];
  private readonly soil: number[] = [];
  private readonly clear: number[] = [];
  /** The points go round it. `clear`: how clearly it is there at each of them, from 0 to 255. */
  put(points: readonly Point[], soil: Soil, clear?: readonly number[]) {
    const number = SOILS.indexOf(soil);
    for (let k = 1; k + 1 < points.length; k++) {
      this.soil.push(number);
      for (const n of [0, k, k + 1]) {
        const [x, y] = points[n] as Point;
        this.ground.push(x, y);
        this.clear.push(clear?.[n] ?? 255);
      }
    }
  }
  done(): Pick<LandPart, "ground" | "soil" | "clear"> {
    return {
      ground: Float32Array.from(this.ground),
      soil: Uint8Array.from(this.soil),
      clear: Uint8Array.from(this.clear),
    };
  }
}

/** A number at every corner of the net, `many` cells to a side of `step` metres. */
class Field {
  private readonly all: Float64Array;
  constructor(
    private readonly x0: number,
    private readonly y0: number,
    readonly step: number,
    readonly many: number,
    of: (x: number, y: number) => number,
  ) {
    const wide = many + 1;
    this.all = new Float64Array(wide * wide);
    for (let k = 0; k < this.all.length; k++) {
      this.all[k] = of(x0 + (k % wide) * step, y0 + Math.floor(k / wide) * step);
    }
  }
  at(i: number, j: number): number {
    return this.all[j * (this.many + 1) + i] as number;
  }
  place(i: number, j: number): Point {
    return [this.x0 + i * this.step, this.y0 + j * this.step];
  }
  /** Lays this soil wherever the number is above zero. `whole`: a row of full cells is one long one. Not on a hill. */
  lays(out: Flat, soil: Soil, whole: boolean) {
    const { many } = this;
    for (let j = 0; j < many; j++) {
      for (let i = 0; i < many; i++) {
        const round: readonly [number, number][] = [
          ...([
            [i, j],
            [i + 1, j],
          ] as const),
          ...([
            [i + 1, j + 1],
            [i, j + 1],
          ] as const),
        ].map(([a, b]) => [a, b]);
        const values = round.map(([a, b]) => this.at(a, b));
        if (values.every((v) => v <= 0)) continue;
        if (values.every((v) => v > 0)) {
          let to = i + 1;
          while (whole && to < many && this.at(to + 1, j) > 0 && this.at(to + 1, j + 1) > 0) to++;
          out.put(
            [this.place(i, j), this.place(to, j), this.place(to, j + 1), this.place(i, j + 1)],
            soil,
          );
          i = to - 1;
          continue;
        }
        const points: Point[] = [];
        for (let n = 0; n < 4; n++) {
          const [p, q] = [round[n], round[(n + 1) % 4]] as [[number, number], [number, number]];
          const [v, w] = [values[n], values[(n + 1) % 4]] as [number, number];
          const [a, b] = [this.place(...p), this.place(...q)];
          if (v > 0) points.push(a);
          if (v > 0 !== w > 0) {
            // Far from the coast there is no number, and then the edge is right beside the corner that has one.
            const t = !Number.isFinite(v) ? 1 : !Number.isFinite(w) ? 0 : v / (v - w);
            points.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
          }
        }
        out.put(points, soil);
      }
    }
  }
  /** Shallow water: clear at the coast, and gone where the sea gets deep. */
  shoals(out: Flat) {
    const { many } = this;
    const clearAt = (v: number) =>
      v >= 0 ? 215 : v > -25 ? 215 + v * 5 : Math.max(0, 90 + ((v + 25) * 90) / (SHALLOW - 25));
    for (let j = 0; j < many; j++) {
      for (let i = 0; i < many; i++) {
        const round = [
          [i, j],
          [i + 1, j],
          [i + 1, j + 1],
          [i, j + 1],
        ] as const;
        const values = round.map(([a, b]) => this.at(a, b));
        if (values.every((v) => v <= -SHALLOW) || values.every((v) => v > 0)) continue;
        out.put(
          round.map(([a, b]) => this.place(a, b)),
          "shallow",
          values.map(clearAt),
        );
      }
    }
  }
}

/** A band along the rivers that come through this box, so many metres wider than the water on each side. `least`: thinner ones are left out. */
function bands(
  out: Flat,
  { rivers: { points, starts, near }, coast }: JunglePlan,
  [x0, y0, x1, y1]: readonly [number, number, number, number],
  { more, soil, least }: { more: number; soil: Soil; least: number },
) {
  const clip = (v: number) => Math.min(CELLS - 1, Math.max(0, Math.floor((v + HALF) / CELL)));
  const found = new Set<number>();
  for (let j = clip(y0); j <= clip(y1); j++) {
    for (let i = clip(x0); i <= clip(x1); i++) {
      const c = j * CELLS + i;
      for (let n = near.start[c] as number; n < (near.start[c + 1] as number); n++) {
        found.add(near.items[n] as number);
      }
    }
  }
  const at = (k: number, n: number) => points[k * 3 + n] as number;
  const isFirst = new Set(starts);
  const side = (k: number, s: number): Point => {
    // Which way it goes at this point, by the one before it and the one after it on the same river.
    const [a, b] = [isFirst.has(k) ? k : k - 1, isFirst.has(k + 1) ? k : k + 1];
    const [dx, dy] = [at(b, 0) - at(a, 0), at(b, 1) - at(a, 1)];
    const long = Math.sqrt(dx * dx + dy * dy) || 1;
    const half = (at(k, 2) + more) * s;
    return [at(k, 0) - (dy / long) * half, at(k, 1) + (dx / long) * half];
  };
  // At sea the water of a river is gone within forty metres. A bank ends where the land does.
  const clearAt = ([x, y]: Point) => {
    const v = inlandAt(coast, x, y);
    return v >= 0 ? 255 : Math.max(0, 255 + v * 6.4);
  };
  const lay = (points: readonly Point[]) => {
    const clear = points.map(clearAt);
    if (soil === "river" ? clear.some((v) => v > 0) : clear.every((v) => v === 255)) {
      out.put(points, soil, clear);
    }
  };
  /** Round where it begins, and where it bends. With so many corners that none of its edge is missing: a lake is two hundred metres wide. */
  const disc = (k: number) => {
    const [x, y, r] = [at(k, 0), at(k, 1), at(k, 2) + more];
    const many = Math.min(56, Math.max(10, Math.ceil(Math.sqrt(r) * 4.2)));
    const round = Array.from({ length: many }, (_, n): Point => {
      const a = (n / many) * TAU;
      return [x + cos(a) * r, y + sin(a) * r];
    });
    lay(round);
  };
  for (const k of [...found].sort((a, b) => a - b)) {
    const half = Math.max(at(k, 2), at(k + 1, 2));
    if (half < least) continue;
    const room = half + more;
    if (
      Math.max(at(k, 0), at(k + 1, 0)) < x0 - room ||
      Math.min(at(k, 0), at(k + 1, 0)) > x1 + room
    )
      continue;
    if (
      Math.max(at(k, 1), at(k + 1, 1)) < y0 - room ||
      Math.min(at(k, 1), at(k + 1, 1)) > y1 + room
    )
      continue;
    lay([side(k, -1), side(k + 1, -1), side(k + 1, 1), side(k, 1)]);
    disc(k + 1);
    if (isFirst.has(k)) disc(k);
  }
}

/** The ground of a square of the land, from its middle. `size`: metres to a side. `roofed`: seen from so far above that you see only leaves. */
export function groundOf(
  { seed }: Land,
  plan: JunglePlan,
  [x0, y0]: readonly [number, number],
  { size, many = NET, roofed }: { size: number; many?: number; roofed: boolean },
): Omit<LandPart, "from" | "plants" | "plantKind"> {
  const out = new Flat();
  const step = size / many;
  const { hill, coast } = plan;
  const field = (of: (x: number, y: number) => number) => new Field(x0, y0, step, many, of);
  const isHill =
    step < ROUND &&
    Math.abs(x0 + size / 2 - hill.x) < hill.reach + size / 2 &&
    Math.abs(y0 + size / 2 - hill.y) < hill.reach + size / 2;
  const dry = field((x, y) => inlandAt(coast, x, y));
  dry.shoals(out);
  dry.lays(out, "sand", !isHill);
  const inland = field((x, y) => {
    const v = inlandAt(coast, x, y);
    return Number.isFinite(v) ? v - beachAt(seed, x, y) : v;
  });
  inland.lays(out, "jungle", !isHill);
  // Under high trees and in dense forest lies the same. From above you see which is which.
  if (roofed)
    field((x, y) => Math.min(inlandAt(coast, x, y) - 20, thickAt(seed, x, y))).lays(
      out,
      "dense",
      !isHill,
    );
  field((x, y) =>
    Math.min(inlandAt(coast, x, y) - beachAt(seed, x, y) - 8, poolAt(seed, x, y)),
  ).lays(out, "flooded", !isHill);
  const box = [x0, y0, x0 + size, y0 + size] as const;
  // What is thinner than half a cell only flickers.
  const least = step > 16 ? step * 0.07 : 0;
  if (step < 10) bands(out, plan, box, { more: BANK, soil: "mud", least });
  bands(out, plan, box, { more: 0, soil: "river", least });
  return { ...out.done(), ...NOTHING, roofed };
}

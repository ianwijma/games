/**
 * What lies flat in a square of a land, as triangles: water, beach, and all that somebody lays on it. **What comes later lies on top.**
 *
 * A coast or the edge of a forest is a number that goes through zero there. That is asked at the corners of a net over the square, and where it
 * goes through zero between two corners the ground is cut: a `Field`. A river is thinner than that net from far away, so that is drawn along its
 * own line: `bands`.
 */
import { type LandPart, SOILS, type Soil } from "../land";
import { cos, sin, TAU } from "../num";
import { type Coast, inlandAt, SHALLOW } from "./coast";
import { type Box, CELLS, clip, type Filed } from "./net";

type Point = readonly [x: number, y: number];

export class Flat {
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

/** The corners of a cell of the net, one after the other round it. */
const roundOf = (i: number, j: number): [number, number][] => [
  [i, j],
  [i + 1, j],
  [i + 1, j + 1],
  [i, j + 1],
];
/** A number at every corner of the net, `many` cells to a side of `step` metres. */
export class Field {
  private readonly all: Float64Array;
  constructor(
    private readonly x0: number,
    private readonly y0: number,
    readonly step: number,
    readonly many: number,
    /** `dry`: what the field of the coast says there, for the ones after that. */
    of: (x: number, y: number, dry: number) => number,
    coast?: Field,
  ) {
    const wide = many + 1;
    this.all = new Float64Array(wide * wide);
    for (let k = 0; k < this.all.length; k++) {
      const [x, y] = [x0 + (k % wide) * step, y0 + Math.floor(k / wide) * step];
      this.all[k] = of(x, y, coast ? (coast.all[k] as number) : 0);
    }
  }
  at(i: number, j: number): number {
    return this.all[j * (this.many + 1) + i] as number;
  }
  place(i: number, j: number): Point {
    return [this.x0 + i * this.step, this.y0 + j * this.step];
  }
  /** How many of the four corners of a cell are above this. */
  private above(i: number, j: number, than: number): number {
    const k = j * (this.many + 1) + i;
    const { all, many } = this;
    return (
      ((all[k] as number) > than ? 1 : 0) +
      ((all[k + 1] as number) > than ? 1 : 0) +
      ((all[k + many + 1] as number) > than ? 1 : 0) +
      ((all[k + many + 2] as number) > than ? 1 : 0)
    );
  }
  /** Lays this soil wherever the number is above zero. A row of full cells is one long one, but not where `isBumpy`: on a hill. */
  lays(out: Flat, soil: Soil, isBumpy: (i: number, j: number) => boolean) {
    const { many } = this;
    for (let j = 0; j < many; j++) {
      for (let i = 0; i < many; i++) {
        const up = this.above(i, j, 0);
        if (up === 0) continue;
        if (up === 4) {
          let to = i + 1;
          while (
            to < many &&
            !isBumpy(to - 1, j) &&
            !isBumpy(to, j) &&
            this.above(to, j, 0) === 4
          ) {
            to++;
          }
          out.put(
            [this.place(i, j), this.place(to, j), this.place(to, j + 1), this.place(i, j + 1)],
            soil,
          );
          i = to - 1;
          continue;
        }
        const round = roundOf(i, j);
        const values = round.map(([a, b]) => this.at(a, b));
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
        if (this.above(i, j, -SHALLOW) === 0 || this.above(i, j, 0) === 4) continue;
        const round = roundOf(i, j);
        out.put(
          round.map(([a, b]) => this.place(a, b)),
          "shallow",
          round.map(([a, b]) => clearAt(this.at(a, b))),
        );
      }
    }
  }
}

/**
 * What of it lies in this box. **A piece never paints over its edge:** who comes first differs, and then the bank in one piece would lie over
 * the water in the piece beside it. It has no dents.
 */
function cutTo(points: readonly Point[], [x0, y0, x1, y1]: Box): readonly Point[] {
  let own = points;
  /** How far inside of each side of the box a point is. */
  const sides: readonly ((p: Point) => number)[] = [
    (p) => p[0] - x0,
    (p) => x1 - p[0],
    (p) => p[1] - y0,
    (p) => y1 - p[1],
  ];
  for (const inside of sides) {
    if (own.every((p) => inside(p) >= 0)) continue;
    own = own.flatMap((a, k): Point[] => {
      const b = own[(k + 1) % own.length] as Point;
      const [v, w] = [inside(a), inside(b)];
      const t = v / (v - w);
      const cut: Point[] =
        v >= 0 === w >= 0 ? [] : [[a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]];
      return v >= 0 ? [a, ...cut] : cut;
    });
  }
  return own;
}

/** Lines over a land with a width, such as its rivers. */
export interface Lines {
  /** x, y and half its width at every point of all lines. */
  readonly points: Float64Array;
  /** The first point of every line, and behind the last one how many there are. */
  readonly starts: Uint32Array;
  /** By the number of the point where a piece begins. */
  readonly near: Filed;
}
/** A band along the lines that come through this box, so many metres wider than they are on each side. `least`: thinner ones are left out. */
export function bands(
  out: Flat,
  { lines: { points, starts, near }, coast }: { lines: Lines; coast: Coast },
  [x0, y0, x1, y1]: Box,
  { more, soil, least, rough }: { more: number; soil: Soil; least: number; rough: boolean },
) {
  const { net } = coast;
  const found = new Set<number>();
  for (let j = clip(net, y0); j <= clip(net, y1); j++) {
    for (let i = clip(net, x0); i <= clip(net, x1); i++) {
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
  const lay = (whole: readonly Point[]) => {
    const points = cutTo(whole, [x0, y0, x1, y1]);
    if (points.length < 3) return;
    const clear = points.map(clearAt);
    if (soil === "river" ? clear.some((v) => v > 0) : clear.every((v) => v === 255)) {
      out.put(points, soil, clear);
    }
  };
  /** Round where it begins, and where it bends. With so many corners that none of its edge is missing: a lake is two hundred metres wide. */
  const disc = (k: number) => {
    const [x, y, r] = [at(k, 0), at(k, 1), at(k, 2) + more];
    const many = Math.min(
      56,
      Math.max(rough ? 6 : 10, Math.ceil(Math.sqrt(r) * (rough ? 1.8 : 4.2))),
    );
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

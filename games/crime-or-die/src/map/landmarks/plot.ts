/** One whole block with the directions of its longest side, and how things are put on it. For landmarks, malls, schools and hospitals. */
import type { Raise } from "../airport";
import { circle, type Extras, type Point, rounded } from "../extras";
import { cos, type Rng, sin, TAU } from "../num";
import { type Box, extent, holder, inset, type Poly, tightBox } from "../poly";
import { edgePoint, type RingLook, ringFence } from "../ringfence";
import { PARKING, PATH, SPORT, SPOT, type SpotName } from "../types";

/** `a` runs along the long side from the middle of the plot, `b` across. */
export class Plot {
  readonly box: Box;
  readonly x: number;
  readonly y: number;
  /** Half of the biggest rectangle round the middle. */
  half: number;
  side: number;
  private readonly isLand: (x: number, y: number) => boolean;
  constructor(
    readonly out: Extras,
    readonly land: Poly,
    readonly raise: Raise,
    readonly rng: Rng,
  ) {
    this.box = tightBox(land);
    this.isLand = holder(land);
    const { ux, uy } = this.box;
    const e = extent(land, ux, uy);
    // The spot with the most room round it, on a coarse grid.
    let best: [number, number, number, number] = [(e.u0 + e.u1) / 2, (e.v0 + e.v1) / 2, 0, 0];
    const [wide, deep] = [(e.u1 - e.u0) / 2, (e.v1 - e.v0) / 2];
    for (let i = 3; i <= 9; i++) {
      for (let k = 3; k <= 9; k++) {
        const [u, v] = [e.u0 + (wide * i) / 6, e.v0 + (deep * k) / 6];
        for (const [long, flat] of [
          [1, 1],
          [1, 0.72],
          [0.72, 1],
          [1, 0.5],
        ] as const) {
          for (let t = 1; t > 0.2; t *= 0.92) {
            const [half, side] = [wide * long * t, deep * flat * t];
            // It only gets smaller from here.
            if (half * side <= best[2] * best[3]) break;
            if (!this.fits(u, v, half, side)) continue;
            best = [u, v, half, side];
            break;
          }
        }
      }
    }
    const [u, v, half, side] = best;
    [this.x, this.y] = [u * ux - v * uy, u * uy + v * ux];
    [this.half, this.side] = [half, side];
  }
  private fits(u: number, v: number, half: number, side: number): boolean {
    const { ux, uy } = this.box;
    for (const s of [-1, 0, 1]) {
      for (const t of [-1, 0, 1]) {
        const [p, q] = [u + s * half, v + t * side];
        if (!this.isLand(p * ux - q * uy, p * uy + q * ux)) return false;
      }
    }
    return true;
  }

  /** What stands or lies here already: middle, half sizes, and the direction of the first. */
  private readonly taken: { a: number; b: number; w: number; d: number; c: number; s: number }[] =
    [];
  /** The designs that were put up here, in order. */
  readonly built: string[] = [];
  /** Nothing comes here any more. */
  keep(a: number, b: number, w: number, d: number, c = 1, s = 0) {
    this.taken.push({ a, b, w: w / 2, d: d / 2, c, s });
  }
  private clear(a: number, b: number, r: number): boolean {
    return this.taken.every((t) => {
      const [x, y] = [a - t.a, b - t.b];
      return Math.abs(x * t.c + y * t.s) > t.w + r || Math.abs(y * t.c - x * t.s) > t.d + r;
    });
  }

  at(a: number, b: number): Point {
    const { ux, uy } = this.box;
    return [this.x + a * ux - b * uy, this.y + a * uy + b * ux];
  }
  has(a: number, b: number, r = 1): boolean {
    return [-1, 1].every(
      (s) => this.isLand(...this.at(a + s * r, b)) && this.isLand(...this.at(a, b + s * r)),
    );
  }
  /** `turn` in quarters: 0 looks along `a`, 1 along `b`. */
  put(name: SpotName, a: number, b: number, turn = 0, floor = 0, r = 1): boolean {
    if (!this.has(a, b, r) || !this.clear(a, b, Math.min(r, 2))) return false;
    const angle = (turn / 4) * TAU;
    const [c, s] = [cos(angle), sin(angle)];
    const { ux, uy } = this.box;
    this.out.spot(SPOT[name], ...this.at(a, b), ux * c - uy * s, uy * c + ux * s, floor);
    return true;
  }
  /** Colours the whole block. */
  floor(kind: number, room = 0) {
    const p = room > 0 ? inset(this.land, () => room) : this.land;
    if (p.x.length > 2) this.out.path({ x: [...p.x], y: [...p.y], tag: p.x.map(() => 0) }, kind);
  }
  /** Only the part that lies on the block, so give it a rectangle inside `half` and `side`. */
  rect(a0: number, a1: number, b0: number, b1: number, kind: number, round = 0) {
    const points = [this.at(a0, b0), this.at(a1, b0), this.at(a1, b1), this.at(a0, b1)];
    this.out.path(round > 0 ? rounded(points, round) : points, kind);
  }
  disc(a: number, b: number, r: number, kind: number, corners = 28) {
    this.out.path(circle(...this.at(a, b), r, corners), kind);
  }
  line(points: Point[], wide: number, kind: number, closed = false) {
    this.out.stroke(
      points.map(([a, b]) => this.at(a, b)),
      closed,
      wide / 2,
      kind,
    );
  }
  /** `turn` in quarters like `put`: which way the long side runs. Its front looks to -b at 0. */
  build(
    design: string,
    a: number,
    b: number,
    wide: number,
    deep: number,
    high: number,
    turn = 0,
  ): boolean {
    const angle = (turn / 4) * TAU;
    const [c, s] = [cos(angle), sin(angle)];
    const free = [-0.5, 0, 0.5].every((p) =>
      [-0.5, 0, 0.5].every((q) => {
        const [u, v] = [p * wide, q * deep];
        const [x, y] = [a + u * c - v * s, b + u * s + v * c];
        return this.isLand(...this.at(x, y)) && this.clear(x, y, 0);
      }),
    );
    if (!free) return false;
    const { ux, uy } = this.box;
    this.keep(a, b, wide, deep, c, s);
    this.built.push(design);
    this.raise(...this.at(a, b), ux * c - uy * s, uy * c + ux * s, wide, deep, high, design);
    return true;
  }
  /** Rows of parked cars in a rectangle. */
  cars(a0: number, a1: number, b0: number, b1: number, full: number) {
    const { rng } = this;
    const places = Math.floor((a1 - a0 - 1) / PARKING.wide);
    const rows = Math.floor((b1 - b0) / PARKING.row);
    if (places < 2 || rows < 1) return;
    const [w, d] = [places * PARKING.wide, rows * PARKING.row];
    const [a, b] = [(a0 + a1) / 2, (b0 + b1) / 2];
    this.rect(a - w / 2 - 1, a + w / 2 + 1, b - d / 2 - 1, b + d / 2 + 1, PATH.lot);
    this.out.field(...this.at(a, b), this.box.ux, this.box.uy, w, d, SPORT.parking);
    for (let r = 0; r < rows; r++) {
      const top = b - d / 2 + r * PARKING.row;
      for (let k = 0; k < places; k++) {
        for (const t of [PARKING.place / 2, PARKING.row - PARKING.place / 2]) {
          if (rng.next() < full)
            this.put(
              "car",
              a - w / 2 + (k + 0.5) * PARKING.wide,
              top + t,
              rng.next() < 0.5 ? 1 : 3,
            );
        }
      }
      if (r % 2 === 0) for (const s of [-0.5, 0.5]) this.put("lamp", a + s * w, top + 8, 1);
    }
  }
  /** The first of these designs that would not be the third of its kind in a row. */
  fresh(designs: string[]): string {
    const [a, b] = this.built.slice(-2);
    return designs.find((d) => d !== a || d !== b) ?? (designs[0] as string);
  }
  /**
   * Closes off a square that is too big with a building on each side, until about `room` metres are
   * left from the middle. What comes after this has only that room.
   */
  frame(designs: string[], high: number, room = 46) {
    let turn = this.rng.int(designs.length);
    // Each in its turn.
    const name = (): string => {
      const from = turn++ % designs.length;
      return this.fresh([...designs.slice(from), ...designs.slice(0, from)]);
    };
    for (const across of [false, true]) {
      const [far, wide] = across ? [this.side, this.half] : [this.half, this.side];
      const deep = Math.min(36, far - room - 4);
      if (deep < 14) continue;
      const count = Math.max(1, Math.round((wide * 2) / 62));
      const each = (wide * 2) / count;
      for (const s of [-1, 1]) {
        for (let k = 0; k < count; k++) {
          const along = -wide + (k + 0.5) * each;
          const off = s * (far - deep / 2 - 1.5);
          // Their fronts look at the square.
          const way = across ? (s > 0 ? 0 : 2) : s > 0 ? 3 : 1;
          const h = high * this.rng.range(0.75, 1.15);
          if (across) this.build(name(), along, off, each - 5, deep, h, way);
          else this.build(name(), off, along, each - 5, deep, h, way);
        }
      }
      if (across) this.side = far - deep - 4;
      else this.half = far - deep - 4;
    }
  }
  /** How far the block reaches from the middle in this direction. */
  reach(angle: number): number {
    const [c, s] = [cos(angle), sin(angle)];
    let r = 10;
    while (r < 900 && this.has(c * r, s * r, 0)) r += 6;
    return r - 6;
  }
  /** The same thing at regular distances round the middle. */
  round(name: SpotName, r: number, count: number, turn = 0, start = 0) {
    for (let k = 0; k < count; k++) {
      const angle = ((k + start) / count) * TAU;
      this.put(name, cos(angle) * r, sin(angle) * r, (angle / TAU) * 4 + turn);
    }
  }
  /** Where the block ends when you go from the middle in this direction. */
  way(a: number, b: number): Point {
    const [x, y] = this.at(a, b);
    return edgePoint(this.land, this.x, this.y, x - this.x, y - this.y);
  }
  /** A fence round the whole block, with one gate: in the direction of (a, b) from the middle. */
  enclose(look: RingLook, a: number, b: number, gap: number) {
    ringFence(this.out, this.land, [this.way(a, b)], gap, look);
  }
  /** Lamps, benches and trees along the edge of a paved plot. */
  edge(trees = 0.6) {
    const line = inset(this.land, () => 3.5);
    const n = line.x.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const [ax, ay] = [line.x[i] as number, line.y[i] as number];
      const [ex, ey] = [(line.x[j] as number) - ax, (line.y[j] as number) - ay];
      const len = Math.sqrt(ex * ex + ey * ey);
      const count = Math.floor(len / 10);
      for (let k = 0; k < count; k++) {
        const t = (k + 0.5) / count;
        const kind = k % 3 === 1 ? SPOT.lamp : this.rng.next() < trees ? SPOT.tree : SPOT.bench;
        const [x, y] = [ax + ex * t, ay + ey * t];
        const { ux, uy } = this.box;
        const [dx, dy] = [x - this.x, y - this.y];
        if (!this.clear(dx * ux + dy * uy, dy * ux - dx * uy, 1.5)) continue;
        this.out.spot(kind, x, y, -ey / len, ex / len);
      }
    }
  }
}

/**
 * The plot a district is known by. One whole block, laid out round one thing you recognise from far
 * away: a dome, a giant sign, a racecourse, a pit.
 */
import type { Raise } from "./airport";
import { blob, circle, type Extras, type Point, rounded } from "./extras";
import { clamp, cos, type Rng, sin, TAU } from "./num";
import { type Box, extent, holds, inset, type Poly, tightBox } from "./poly";
import { edgePoint, type RingLook, ringFence } from "./ringfence";
import type { LandmarkName } from "./themes";
import { PARKING, PATH, SPORT, SPOT, type SpotName } from "./types";

/** `a` runs along the long side from the middle of the plot, `b` across. */
export class Plot {
  readonly box: Box;
  readonly x: number;
  readonly y: number;
  /** Half of the biggest rectangle round the middle. */
  half: number;
  side: number;
  constructor(
    readonly out: Extras,
    readonly land: Poly,
    readonly raise: Raise,
    readonly rng: Rng,
  ) {
    this.box = tightBox(land);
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
        if (!holds(this.land, p * ux - q * uy, p * uy + q * ux)) return false;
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
      (s) =>
        holds(this.land, ...this.at(a + s * r, b)) && holds(this.land, ...this.at(a, b + s * r)),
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
        return holds(this.land, ...this.at(x, y)) && this.clear(x, y, 0);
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

/** Which corner of the quarry its first ramp starts at. */
const FIRST_RAMP = 4;

type Layout = (p: Plot) => void;
const LAYOUTS: Record<LandmarkName, Layout> = {
  obelisk: (p) => {
    p.floor(PATH.paved);
    p.frame(["stepped-tower", "office-court", "slab-tower"], 62);
    const r = Math.min(p.half, p.side) * 0.8;
    p.disc(0, 0, r, PATH.alley);
    p.disc(0, 0, r * 0.62, PATH.flowers);
    p.disc(0, 0, r * 0.5, PATH.paved);
    p.put("obelisk", 0, 0);
    p.round("bench", r * 0.84, 10, 1);
    p.round("lamp", r * 0.93, 5, 0, 0.5);
    for (const s of [-1, 1]) if (p.half > r + 14) p.put("fountain", s * (r + (p.half - r) / 2), 0);
    p.edge();
  },
  "big-sign": (p) => {
    p.floor(PATH.paved);
    p.frame(["cinema", "arcade", "department-store"], 15);
    const a = -p.half * 0.45;
    p.put("bigsign", a, 0, 0, 0, 4);
    p.rect(a + 14, p.half - 2, -p.side + 4, p.side - 4, PATH.alley, 6);
    for (let k = 0; k < 16; k++) {
      const [u, v] = [p.rng.range(a + 18, p.half - 6), p.rng.range(-p.side + 8, p.side - 8)];
      if (p.put("table", u, v)) p.put("parasol", u, v);
    }
    for (const s of [-1, 1]) p.put("kiosk", p.half - 9, s * p.side * 0.55, 2);
    p.edge(0.3);
  },
  "customs-dome": (p) => {
    p.floor(PATH.paved);
    p.frame(["loft", "warehouse", "warehouse-row"], 17);
    p.disc(0, 0, Math.min(p.half, p.side) * 0.95, PATH.alley);
    p.put("customsdome", 0, 0, 0, 0, 12);
    for (const s of [-1, 1]) {
      if (p.half > 42) p.put("statue", s * (p.half - 12), 0);
      p.put("fountain", s * 24, -p.side * 0.7);
    }
    p.edge();
  },
  "lantern-gate": (p) => {
    // A gate over a street of stalls, with lamps on both sides.
    p.floor(PATH.paved);
    p.frame(["lantern-block", "shop-row", "food-hall"], 14, 34);
    p.rect(-p.half + 2, p.half - 2, -5, 5, PATH.alley);
    for (const s of [-1, 1]) {
      p.put("lanterngate", s * Math.min(p.half - 6, 26), 0, 0, 0, 7);
      for (let a = -p.half + 9; a < p.half - 7; a += 6.4) {
        if (p.rng.next() < 0.85) p.put("stall", a, s * 8, s > 0 ? 0 : 2);
        p.put("lamp", a + 3.2, s * 5.4);
      }
    }
    p.edge(0.2);
  },
  "glass-dome": (p) => {
    // A dome of glass with a jungle in it, in a garden with water round it.
    p.floor(PATH.clearing);
    const r = Math.min(p.half, p.side, 46);
    p.disc(0, 0, r * 0.92, PATH.paved);
    p.disc(0, 0, r * 0.64, PATH.grass);
    const ring = Array.from({ length: 28 }, (_, k): Point => {
      const a = (k / 28) * TAU;
      return [cos(a) * r * 0.71, sin(a) * r * 0.71];
    });
    p.line(ring, r * 0.17, PATH.water, true);
    p.put("glassdome", 0, 0, 0, 0, 12);
    for (const s of [-1, 1]) {
      p.rect(s > 0 ? 0 : -p.half, s > 0 ? p.half : 0, -2, 2, PATH.paved);
      for (let a = r + 8; a < p.half - 6; a += 9) {
        for (const t of [-1, 1]) p.put("palm", s * a, t * 6);
        p.disc(s * a, p.side * 0.6, 3.4, PATH.flowers);
      }
    }
    p.round("bench", r * 0.87, 12, 1);
    p.edge();
  },
  "clock-hall": (p) => {
    p.floor(PATH.quay);
    p.frame(["warehouse-row", "market-hall", "warehouse"], 11, 38);
    p.put("clockhall", 0, 0, 0, 0, 10);
    for (const s of [-1, 1]) {
      for (let a = -p.half + 8; a < p.half - 6; a += 6.4) {
        const b = s * Math.min(p.side - 6, 21);
        if (p.rng.next() < 0.75) p.put("stall", a, b, s > 0 ? 0 : 2);
        if (p.rng.next() < 0.4) p.put("crate", a + 2.6, b + s * 3);
      }
    }
    p.edge(0.15);
  },
  "domed-villa": (p) => {
    p.floor(PATH.grass);
    p.put("domedvilla", 0, p.side * 0.25, 0, 0, 12);
    p.line(
      [
        [0, p.side * 0.25 - 10],
        [0, -p.side],
      ],
      7,
      PATH.paved,
    );
    p.disc(0, -p.side * 0.45, Math.min(10, p.side * 0.3), PATH.paved);
    p.put("fountain", 0, -p.side * 0.45);
    for (const s of [-1, 1]) {
      const a = s * Math.min(p.half * 0.62, 40);
      p.rect(a - 11, a + 11, -p.side * 0.75, -p.side * 0.1, PATH.flowers, 3);
      p.put("statue", a, -p.side * 0.42);
      for (let b = -p.side + 6; b < p.side - 4; b += 8) p.put("tree", s * (p.half - 5), b);
      p.put("car", s * 5, -p.side * 0.8, 1);
    }
    // The drive goes on to the street, through the only gap in the hedge.
    p.out.stroke([p.at(0, 2 - p.side), p.way(0, -1)], false, 3.5, PATH.paved);
    p.enclose({ kind: PATH.hedge, half: 0.8, off: 1.4 }, 0, -1, 5);
  },
  library: (p) => {
    p.floor(PATH.clearing);
    for (const s of [-1, 1]) {
      p.line(
        [
          [-p.half, s * p.side],
          [p.half, -s * p.side],
        ],
        4,
        PATH.paved,
      );
      for (const t of [-1, 1]) {
        const [w, d] = [Math.min(40, p.half * 0.62), Math.min(26, p.side * 0.56)];
        p.build(
          p.fresh(["courtyard-block", "office-court"]),
          s * (p.half - w / 2 - 3),
          t * (p.side - d / 2 - 3),
          w,
          d,
          14,
          t > 0 ? 2 : 0,
        );
      }
    }
    const r = Math.min(20, p.side * 0.5);
    p.disc(0, 0, r, PATH.paved);
    p.put("library", 0, 0, 0, 0, 8);
    p.round("tree", r + 5, 10);
    p.round("bench", r - 2, 8, 1, 0.5);
  },
  "market-roof": (p) => {
    p.floor(PATH.paved);
    p.frame(["terrace", "brick-block", "tenement"], 14);
    p.put("marketroof", 0, 0, 0, 0, 14);
    for (let a = -p.half + 5; a < p.half - 4; a += 6) {
      for (let b = -p.side + 5; b < p.side - 4; b += 7.5) {
        if (p.rng.next() < 0.7) p.put("stall", a, b, Math.round(b / 7.5) % 2 === 0 ? 0 : 2);
        else if (p.rng.next() < 0.5) p.put("crate", a, b);
      }
    }
    p.edge(0.2);
  },
  viaduct: (p) => {
    p.floor(PATH.lot);
    for (const s of [-1, 1]) {
      const deep = p.side - 24;
      if (deep <= 11) continue;
      for (const t of [-0.5, 0.5]) {
        const [w, turn] = [p.half * 0.8, s > 0 ? 2 : 0];
        p.build(
          p.fresh(["warehouse", "warehouse-row"]),
          t * p.half,
          s * (p.side - deep / 2 - 2),
          w,
          deep,
          7,
          turn,
        );
      }
    }
    // From one end of the block to the other, as if the rest was torn down long ago.
    for (let a = -p.half * 1.05 + 6; a < p.half * 1.05 - 5; a += 12) {
      p.put("archway", a, 0, 0, 0, 5);
      for (const s of [-1, 1]) {
        const roll = p.rng.next();
        const name: SpotName =
          roll < 0.3
            ? "car"
            : roll < 0.45
              ? "wreck"
              : roll < 0.6
                ? "tyres"
                : roll < 0.8
                  ? "pallet"
                  : "barrel";
        p.put(name, a + p.rng.range(-3, 3), s * p.rng.range(10, 15), p.rng.int(4));
      }
    }
  },
  "painted-slab": (p) => {
    p.floor(PATH.clearing);
    p.frame(["slab-flats", "parking-garage"], 26, 54);
    p.put("paintedslab", 0, p.side * 0.35, 0, 0, 7);
    p.cars(-p.half + 3, p.half * 0.1, -p.side + 3, -p.side + 21, 0.6);
    const a = p.half * 0.55;
    p.rect(a - 13, a + 13, -p.side * 0.75, -p.side * 0.05, PATH.rubber, 4);
    for (const s of [-1, 1]) p.put("playset", a + s * 6, -p.side * 0.4, s > 0 ? 1 : 0);
    p.line(
      [
        [0, p.side * 0.35 - 7],
        [0, -p.side],
      ],
      3,
      PATH.paved,
    );
    for (let k = 0; k < 9; k++)
      p.put("tree", p.rng.range(-p.half + 4, p.half - 4), -p.side * p.rng.range(0, 0.2));
  },
  "car-on-a-pole": (p) => {
    p.floor(PATH.lot);
    const a = -p.half * 0.5;
    p.put("carpole", a, -p.side * 0.4, 0, 0, 3);
    p.build(
      p.fresh(["warehouse", "distribution-hall"]),
      p.half * 0.35,
      p.side * 0.5,
      p.half * 1.05,
      Math.min(22, p.side * 0.8),
      8,
    );
    // Nothing lies behind the gate.
    p.keep(0, -p.side * 0.6, 8, p.side * 0.8);
    for (let k = 0; k < (p.half * p.side) / 60; k++) {
      const roll = p.rng.next();
      p.put(
        roll < 0.45 ? "wreck" : roll < 0.7 ? "tyres" : roll < 0.85 ? "car" : "barrel",
        p.rng.range(-p.half + 4, p.half - 4),
        p.rng.range(-p.side + 4, -p.side * 0.02),
        p.rng.int(4),
      );
    }
    p.enclose({ kind: PATH.fence, half: 0.2, off: 1 }, 0, -1, 5);
  },
  bandstand: (p) => {
    p.floor(PATH.clearing);
    p.frame(["terrace", "twin-house"], 8, 44);
    const r = Math.min(p.half, p.side) * 0.82;
    for (const s of [-1, 1])
      p.line(
        [
          [-p.half, s * p.side],
          [p.half, -s * p.side],
        ],
        3,
        PATH.paved,
      );
    p.disc(0, 0, r, PATH.paved);
    p.disc(0, 0, r - 3.2, PATH.grass);
    p.disc(0, 0, r * 0.55, PATH.flowers);
    p.disc(0, 0, r * 0.4, PATH.paved);
    for (const s of [-1, 1])
      p.line(
        [
          [0, s * r],
          [0, 0],
        ],
        3,
        PATH.paved,
      );
    p.put("bandstand", 0, 0, 0, 0, 5);
    p.round("tree", r + 5, 14);
    p.round("bench", r - 4.4, 8, 1, 0.5);
    p.round("lamp", r - 1.6, 6);
  },
  mall: (p) => {
    p.floor(PATH.grass);
    p.floor(PATH.lot, 7);
    const [w, d] = [Math.min(240, p.half * 1.05), Math.min(150, p.side * 0.8)];
    p.build("mall", 0, 0, w, d, 12);
    const [gap, end] = [d / 2 + 12, p.side - 11];
    // The corners that stick out past the biggest rectangle still get cars.
    for (let k = 0; k < 12; k++) {
      const t = (k / 12) * TAU;
      const far = p.reach(t);
      const [a, b] = [cos(t) * (far - 34), sin(t) * (far - 34)];
      const inside = Math.abs(a) < p.half + 20 && Math.abs(b) < p.side + 14;
      if (!inside && p.has(a, b, 26)) p.cars(a - 18, a + 18, b - 9, b + 9, 0.3);
    }
    for (const s of [-1, 1]) {
      const [b0, b1] = s > 0 ? [gap, end] : [-end, -gap];
      p.cars(-p.half + 11, p.half - 11, b0, b1, 0.55);
      // The garages have a flat roof, high enough to land on from the next one.
      p.build(
        "parking-garage",
        s * (w / 2 + (p.half - w / 2) / 2),
        0,
        Math.min(58, p.half - w / 2 - 20),
        Math.min(70, d * 0.8),
        13,
        0,
      );
      p.put("billboard", s * (p.half - 14), -end + 1, 2);
      for (let a = -w / 2; a <= w / 2; a += 12)
        p.put(p.rng.next() < 0.6 ? "tree" : "lamp", a, s * (d / 2 + 7), 1);
    }
  },
  "tower-crane": (p) => {
    p.floor(PATH.dirt);
    const [w, d] = [p.half * 0.7, p.side * 0.5];
    p.rect(-w, w, -d, d, PATH.lot);
    // The foundation: strips of concrete to drive over, not fences.
    for (let a = -w; a <= w; a += w / 3) p.rect(a - 0.4, a + 0.4, -d, d, PATH.paved);
    p.rect(-w, w, -0.4, 0.4, PATH.paved);
    p.put("crane", -w - 5, d * 0.4);
    p.put("crane", w * 0.5, -d - 5);
    // Nothing lies behind the gate.
    p.keep(0, -(p.side + d) / 2, 8, p.side - d);
    for (let k = 0; k < 3; k++)
      p.put("gravel", p.rng.range(-p.half + 14, p.half - 14), p.side - 9, 0, 0, 7);
    for (let k = 0; k < 18; k++) {
      const s = p.rng.next() < 0.5 ? -1 : 1;
      const name = (["digger", "truck", "pallet", "pipes", "container", "pallet"] as const)[
        p.rng.int(6)
      ];
      p.put(
        name as SpotName,
        p.rng.range(-p.half + 6, p.half - 6),
        s * p.rng.range(d + 7, p.side - 4),
        p.rng.int(4),
        0,
        3,
      );
    }
    p.enclose({ kind: PATH.fence, half: 0.25, off: 0.8 }, 0, -1, 5);
  },
  racecourse: (p) => {
    p.floor(PATH.grass);
    const [a, b] = [Math.min(p.half - 14, 250), Math.min(p.side - 30, 130)];
    // Two straights and two half circles.
    const oval = (off: number): Point[] => {
      const r = b - off;
      const s = Math.max(4, a - b);
      const points: Point[] = [];
      for (let k = 0; k <= 12; k++) {
        const t = -TAU / 4 + (k / 12) * (TAU / 2);
        points.push([s + cos(t) * r, sin(t) * r]);
      }
      for (let k = 0; k <= 12; k++) {
        const t = TAU / 4 + (k / 12) * (TAU / 2);
        points.push([-s + cos(t) * r, sin(t) * r]);
      }
      return points;
    };
    const shift = 14;
    const moved = (l: Point[]) => l.map(([u, v]): Point => [u, v + shift]);
    p.line(moved(oval(9)), 17, PATH.dirt, true);
    p.line(moved(oval(0)), 0.4, PATH.picket, true);
    p.line(moved(oval(18)), 0.4, PATH.picket, true);
    p.line(moved(oval(32)), 7, PATH.clearing, true);
    const pond = Math.min(24, b * 0.3);
    p.out.path(blob(...p.at(-a * 0.35, shift), pond, p.rng), PATH.water);
    p.keep(-a * 0.35, shift, pond * 2.3, pond * 2.3);
    const front = -b + shift - 11;
    for (const u of [-34, 34]) p.put("grandstand", u, front, 1, 0, 5);
    for (let u = -a + 30; u < a - 24; u += 24) if (Math.abs(u) > 78) p.put("tree", u, front + 2);
    p.cars(-p.half + 5, p.half * 0.3, -p.side + 2, front - 11, 0.5);
    for (let k = 0; k < 3; k++)
      p.build(k === 1 ? "farmhouse" : "barn", p.half * 0.55 + k * 26 - 10, -p.side + 13, 22, 12, 5);
    for (let k = 0; k < 14; k++)
      p.put(
        p.rng.next() < 0.5 ? "bush" : "tree",
        p.rng.range(-a * 0.5, a * 0.7),
        shift + p.rng.range(-b * 0.5, b * 0.5),
      );
    p.out.along(
      moved(oval(-5)).map(([u, v]) => p.at(u, v)),
      true,
      46,
      0,
      SPOT.lamp,
    );
  },
  "film-tank": (p) => {
    p.floor(PATH.lot);
    p.put("filmtank", 0, 0, 0, 0, 6);
    const [w, d] = [p.half * 0.72, p.side * 0.78];
    for (const s of [-1, 1]) {
      for (const t of [-1, 1]) {
        p.build(
          p.fresh(["distribution-hall", "saw-tooth-hall"]),
          s * (p.half - w / 2 - 3),
          t * (p.side - d / 2 - 3),
          w,
          d,
          13,
          t > 0 ? 2 : 0,
        );
      }
    }
    for (let k = 0; k < 14; k++) {
      const name = (["truck", "car", "crate", "spool", "car"] as const)[p.rng.int(5)] as SpotName;
      p.put(
        name,
        p.rng.range(-p.half + 5, p.half - 5),
        p.rng.range(-4, 4) * (p.side / 40),
        p.rng.int(4),
        0,
        3,
      );
    }
  },
  goliath: (p) => {
    p.floor(PATH.lot);
    p.put("goliath", 0, 0, 0, 0, 8);
    for (let a = -p.half + 9; a < p.half - 7; a += 13.4) {
      let row = 0;
      for (let b = -p.side + 6; b < p.side - 5; b += 2.8) {
        row++;
        if (row % 6 === 0) {
          b += 6;
          continue;
        }
        if (Math.abs(a) < 6 || p.rng.next() < 0.2) continue;
        p.put("container", a, b);
      }
    }
    for (const s of [-1, 1]) p.put("mast", s * (p.half - 4), p.side - 4);
    for (let k = 0; k < 4; k++) p.put("truck", 0, p.rng.range(-p.side + 8, p.side - 8), 1);
  },
  "big-wheel": (p) => {
    p.floor(PATH.planks);
    p.frame(["arcade", "motel"], 8, 50);
    p.put("wheel", 0, 0, 0, 0, 10);
    const rides: SpotName[] = ["carousel", "swings", "droptower", "carousel"];
    rides.forEach((name, k) => {
      const s = k % 2 === 0 ? -1 : 1;
      p.put(name, s * p.half * (k < 2 ? 0.62 : 0.34), (k < 2 ? 1 : -1) * p.side * 0.55, 0, 0, 6);
    });
    for (let a = -p.half + 6; a < p.half - 5; a += 7) {
      if (p.rng.next() < 0.7) p.put(p.rng.next() < 0.6 ? "stall" : "icecream", a, -p.side + 5, 0);
    }
    for (const s of [-1, 1]) p.put("tickets", s * 9, -p.side * 0.75);
    p.edge(0.2);
  },
  lighthouse: (p) => {
    p.floor(PATH.grass);
    p.out.path(blob(...p.at(0, 0), Math.min(p.side * 0.7, 26), p.rng), PATH.rock);
    p.put("lighthouse", 0, 0);
    p.line(
      [
        [0, 0],
        [0, -p.side],
      ],
      3,
      PATH.planks,
    );
    for (const s of [-1, 1]) {
      p.rect(
        s * p.half * 0.62 - 13,
        s * p.half * 0.62 + 13,
        -p.side * 0.8,
        p.side * 0.8,
        PATH.quay,
        5,
      );
      for (let b = -p.side * 0.62; b < p.side * 0.7; b += 8) {
        p.put(
          p.rng.next() < 0.7 ? "boat" : "cabin",
          s * p.half * 0.62 + p.rng.range(-4, 4),
          b,
          0,
          0,
          4,
        );
      }
      for (let k = 0; k < 4; k++) p.put("boulder", s * p.rng.range(9, 24), p.rng.range(-16, 16));
    }
  },
  windmill: (p) => {
    p.floor(PATH.clearing);
    const kinds = [PATH.wheat, PATH.rapeseed, PATH.tulips, PATH.crops];
    // Narrow fields one above the other, each held up by a low wall.
    const rows = Math.max(3, Math.floor((p.side * 2) / 22));
    const step = (p.side * 2) / rows;
    for (let k = 0; k < rows; k++) {
      const b = -p.side + k * step;
      for (const s of [-1, 1]) {
        const [a0, a1] = s < 0 ? [-p.half + 2, -16] : [16, p.half - 2];
        if (a1 - a0 < 12) continue;
        p.rect(
          a0,
          a1,
          b + 1.5,
          b + step - 1,
          kinds[(k + (s > 0 ? 2 : 0)) % kinds.length] as number,
        );
        p.rect(a0, a1, b, b + 0.9, PATH.rock);
      }
    }
    p.line(
      [
        [0, -p.side],
        [0, p.side],
      ],
      5,
      PATH.dirt,
    );
    // One mill for every hundred metres.
    const mills = clamp(Math.round(p.side / 50), 1, 4);
    for (let k = 0; k < mills; k++) {
      const b = mills === 1 ? 0 : -p.side * 0.7 + (k * p.side * 1.4) / (mills - 1);
      p.disc(0, b, 13, PATH.dirt);
      p.put("windmill", 0, b, 3, 0, 6);
    }
    for (let k = 0; k < 6; k++) p.put("bales", p.rng.range(-11, 11), p.rng.range(-11, 11));
  },
  quarry: (p) => {
    p.floor(PATH.dirt);
    // As big as the block lets it be in every direction, without sharp corners.
    const least = Math.min(p.half, p.side);
    const corners = 36;
    const rays = Array.from({ length: corners }, (_, k) =>
      clamp(p.reach((k / corners) * TAU) - 20, 30, least * 1.7),
    );
    const far = rays.map((_, k) => {
      const near = [-2, -1, 0, 1, 2].map((d) => rays[(k + d + corners) % corners] as number);
      return (
        Math.min(rays[k] as number, near.reduce((a, b) => a + b, 0) / 5) * p.rng.range(0.94, 1)
      );
    });
    const [r, squeeze] = [least - 9, clamp(p.half / p.side, 1, 1.5)];
    // The same uneven edge at every level, smaller each time.
    const ring = (part: number): Point[] =>
      far.map((d, k) => {
        const t = (k / corners) * TAU;
        return p.at(cos(t) * d * part, sin(t) * d * part);
      });
    const deep = 4.8;
    const levels = 3;
    for (let k = 0; k < levels; k++) {
      const [top, foot] = [ring(1 - k * 0.24), ring(1 - k * 0.24 - 0.045)];
      const [d0, d1] = [Math.round(k * deep * 4), Math.round((k + 1) * deep * 4)];
      p.out.path(
        { x: foot.map((q) => q[0]), y: foot.map((q) => q[1]), tag: foot.map(() => d1) },
        PATH.pit,
      );
      top.forEach((q, i) => {
        const j = (i + 1) % top.length;
        const quad = [q, top[j], foot[j], foot[i]] as Point[];
        p.out.path(
          { x: quad.map((c) => c[0]), y: quad.map((c) => c[1]), tag: [d0, d0, d1, d1] },
          PATH.pitwall,
        );
      });
      // A ramp down for trucks, each time a bit further round.
      const turn = FIRST_RAMP + k * 7;
      const t = (turn / corners) * TAU;
      const spot = (part: number, off: number): Point => {
        const [c, s] = [cos(t), sin(t)];
        const d = (far[turn % corners] as number) * part;
        return p.at(c * d - s * off, s * d + c * off);
      };
      const [from, to] = [1.02 - k * 0.24, 1 - k * 0.24 - 0.17];
      const way = [spot(from, -5), spot(from, 5), spot(to, 5), spot(to, -5)];
      p.out.path(
        { x: way.map((c) => c[0]), y: way.map((c) => c[1]), tag: [d0, d0, d1, d1] },
        PATH.pit,
      );
    }
    const bottom = -levels * deep;
    p.put("bucketwheel", 0, 0, 1, bottom, 8);
    for (let k = 0; k < 14; k++) {
      const t = p.rng.next() * TAU;
      const level = 1 + p.rng.int(levels);
      const part = level === levels ? p.rng.range(0.12, 0.4) : 1 - level * 0.24 + 0.09;
      const roll = p.rng.next();
      const name: SpotName =
        roll < 0.34 ? "truck" : roll < 0.6 ? "digger" : roll < 0.8 ? "boulder" : "gravel";
      if (level < levels && name === "gravel") continue;
      p.put(name, cos(t) * r * part * squeeze, sin(t) * r * part, p.rng.int(4), -level * deep, 3);
    }
    // Open where the first ramp goes down.
    const gate = (FIRST_RAMP / corners) * TAU;
    p.enclose({ kind: PATH.fence, half: 0.2, off: 2 }, cos(gate), sin(gate), 8);
  },
};

export function layLandmark(
  out: Extras,
  land: Poly,
  name: LandmarkName,
  raise: Raise,
  rng: Rng,
  /** The designs of the two buildings before this plot, the oldest first. */
  before: string[],
) {
  const plot = new Plot(out, land, raise, rng);
  plot.built.push(...before);
  LAYOUTS[name](plot);
}

/** What to look for on the map: the thing itself, for the tools and the checks. */
export const LANDMARK_SPOT: Record<LandmarkName, SpotName | null> = {
  "lantern-gate": "lanterngate",
  "glass-dome": "glassdome",
  obelisk: "obelisk",
  "big-sign": "bigsign",
  "customs-dome": "customsdome",
  "clock-hall": "clockhall",
  "domed-villa": "domedvilla",
  library: "library",
  "market-roof": "marketroof",
  viaduct: "archway",
  "painted-slab": "paintedslab",
  "car-on-a-pole": "carpole",
  bandstand: "bandstand",
  mall: null,
  "tower-crane": "crane",
  racecourse: "grandstand",
  "film-tank": "filmtank",
  goliath: "goliath",
  "big-wheel": "wheel",
  lighthouse: "lighthouse",
  windmill: "windmill",
  quarry: "bucketwheel",
};

/**
 * The highways on legs as something you can stand on, bump into and fall off. Everything is cut into
 * short straight pieces, sorted into squares.
 */
import type { Surface } from "../drive/surface";
import { pointAt } from "../map/along";
import { inCutting, onMap } from "../map/stations";
import { SEA_BRIDGE } from "../map/trainstation";
import { type City, LEG_STRIDE, RAIL_STRIDE, type Span, type Transit } from "../map/types";
import { Highline, RAMP_HALF } from "../map/viaducts";

/** The bridge of the railway begins where its rails lie this high, and its deck is never lower than that. */
const [ENDS, LEAST] = [-0.45, 0.12];
/** Metres that it lies over the end of the cutting. */
const OVER = 4;
/** So many metres from where a ramp begins there is no wall between it and the deck. */
const OPENING = 27;
/** The underside of the deck, and from this height a car fits below it. */
const [THIN, FITS] = [0.4, 4.8];
/** Below this a slope needs no wall: you drive over its side. */
const SILL = 0.35;
const CELL = 60;

interface Slab {
  x: number;
  y: number;
  dx: number;
  dy: number;
  long: number;
  half: number;
  z0: number;
  z1: number;
}
/** A wall as a box, for who is at height `h`. */
export interface HighWall {
  x: number;
  y: number;
  dir: number;
  long: number;
  wide: number;
  h: number;
}

export class Overpasses {
  private readonly slabs = new Map<string, Slab[]>();
  private readonly walls = new Map<string, HighWall[]>();
  constructor(city: City) {
    for (const { viaducts } of city.islands) {
      for (const v of viaducts) {
        const line = new Highline(v.line);
        const steps = Math.max(2, Math.round(line.long / 6));
        const at = (k: number) => (line.long * k) / steps;
        for (let k = 0; k < steps; k++) {
          const [a, b] = [at(k), at(k + 1)];
          this.lay(line, a, b, v.half);
          this.wall(line, a, b, 0, true, false);
          for (const side of [1, -1] as const) {
            const open = v.ramps.some((r) => {
              if (r.way !== side) return false;
              const way = r.off === r.way > 0 ? 1 : -1;
              const nose = way > 0 ? r.from : r.to;
              const [p, q] = [(a - nose) * way, (b - nose) * way];
              return Math.max(p, q) > 0 && Math.min(p, q) < OPENING;
            });
            this.wall(line, a, b, side * v.half, !open, true);
          }
          this.face(line, a, b, v.half);
        }
        for (const r of v.ramps) {
          const own = new Highline(r.path);
          const parts = Math.round(own.long / 6);
          for (let k = 0; k < parts; k++) {
            const [a, b] = [(own.long * k) / parts, (own.long * (k + 1)) / parts];
            this.lay(own, a, b, RAMP_HALF);
            const p = own.spot((a + b) / 2);
            const near = line.nearest(p.x, p.y, 20);
            const apart = near !== null && Math.abs(near.off) > v.half + RAMP_HALF;
            for (const side of [1, -1]) {
              const outside = side === r.way;
              this.wall(own, a, b, side * RAMP_HALF, outside || apart, true);
            }
            this.face(own, a, b, RAMP_HALF);
          }
        }
        for (let i = 0; i < v.legs.length; i += 5) {
          const [x, y, dx, dy] = [0, 1, 2, 3].map((k) => v.legs[i + k] as number) as [
            number,
            number,
            number,
            number,
          ];
          this.stand({ x, y, dir: Math.atan2(dy, dx), long: 1.8, wide: 1.5, h: 0 });
        }
      }
    }
    for (const { transit } of city.islands) this.railway(transit);
  }

  /** The railway: its bridge over the sea, the decks of its stations, and the platforms down in its cutting. */
  private railway({ lines, stations }: Transit) {
    for (const { system, path, rails, legs = new Float32Array(0) } of lines) {
      if (system !== "train") continue;
      const points: number[] = [];
      const add = (d: number, high: number) => {
        const [x, y] = pointAt(path, d);
        points.push(x, y, Math.max(LEAST, high));
      };
      for (let i = RAIL_STRIDE; i < rails.length; i += RAIL_STRIDE) {
        const [d, high] = [rails[i] as number, rails[i + 1] as number];
        if (high < ENDS) continue;
        if (points.length === 0) {
          // It begins where the cutting ends, between two spots of the rails, and a bit over it.
          const before = i - RAIL_STRIDE;
          const [d0, low] = [rails[before] as number, rails[before + 1] as number];
          const begins = d0 + ((ENDS - low) / (high - low || 1)) * (d - d0) - OVER;
          add(begins, ENDS);
        }
        add(d, high);
      }
      const deck = new Highline(Float32Array.from(points));
      const steps = Math.max(2, Math.round(deck.long / 8));
      for (let k = 0; k < steps; k++) {
        const [a, b] = [(deck.long * k) / steps, (deck.long * (k + 1)) / steps];
        this.lay(deck, a, b, SEA_BRIDGE);
        for (const side of [1, -1]) this.wall(deck, a, b, side * SEA_BRIDGE, true, true);
      }
      for (let i = 0; i < legs.length; i += LEG_STRIDE) {
        const [x, y, dx, dy] = legs.subarray(i, i + 4) as unknown as [
          number,
          number,
          number,
          number,
        ];
        // Where the bridge is low, its sides stop who comes by water. A pier would stop who walks on it.
        const high = this.surfaces(x, y).reduce((z, s) => Math.max(z, s.z), 0);
        if (high < FITS) continue;
        this.stand({ x, y, dir: Math.atan2(dy, dx), long: 2.4, wide: SEA_BRIDGE * 2, h: 0 });
      }
    }
    for (const s of stations) {
      if (!inCutting(s)) continue;
      /** Something to drive into down there. In pieces, because a wall is looked up by its middle. */
      const block = (a: Span, b: Span) => {
        const long = a[1] - a[0];
        const parts = Math.ceil(long / 8);
        for (let k = 0; k < parts; k++) {
          const [x, y] = onMap(s, a[0] + (long * (k + 0.5)) / parts, (b[0] + b[1]) / 2);
          const box = { long: long / parts, wide: b[1] - b[0], dir: Math.atan2(s.dy, s.dx) };
          this.stand({ x, y, ...box, h: s.rails });
        }
      };
      for (const { kind, a, b } of s.things) if (kind === "coach" || kind === "wagon") block(a, b);
      for (const { kind, a, b } of s.floors) {
        const [long, wide] = [a[1] - a[0], b[1] - b[0]];
        if (kind === "platform") {
          block(a, b);
          continue;
        }
        // From the one side of the cutting to the other, and a bit onto the street.
        const [x, y] = onMap(s, (a[0] + a[1]) / 2, b[0] - 3);
        const slab = { x, y, dx: -s.dy, dy: s.dx, long: wide + 6, half: long / 2, z0: 0, z1: 0 };
        const [mx, my] = onMap(s, (a[0] + a[1]) / 2, (b[0] + b[1]) / 2);
        this.add(this.slabs, mx, my, wide / 2 + long / 2 + 4, slab);
      }
    }
  }

  private add<T>(map: Map<string, T[]>, x: number, y: number, reach: number, thing: T) {
    const cell = (v: number) => Math.floor(v / CELL);
    for (let i = cell(x - reach); i <= cell(x + reach); i++) {
      for (let j = cell(y - reach); j <= cell(y + reach); j++) {
        const list = map.get(`${i},${j}`);
        if (list) list.push(thing);
        else map.set(`${i},${j}`, [thing]);
      }
    }
  }
  private stand(w: HighWall) {
    this.add(this.walls, w.x, w.y, 0, w);
  }

  private lay(line: Highline, a: number, b: number, half: number) {
    const [p, q] = [line.spot(a), line.spot(b)];
    if (Math.max(p.z, q.z) < 0.02) return;
    const [ex, ey] = [q.x - p.x, q.y - p.y];
    const long = Math.hypot(ex, ey) || 1;
    const own = { x: p.x, y: p.y, dx: ex / long, dy: ey / long, long, half, z0: p.z, z1: q.z };
    this.add(this.slabs, (p.x + q.x) / 2, (p.y + q.y) / 2, long / 2 + half + 1, own);
  }

  /** A wall along the line: `above` for who drives on it, `below` for who comes from the street. */
  private wall(line: Highline, a: number, b: number, off: number, above: boolean, below: boolean) {
    const [p, q] = [line.spot(a, off), line.spot(b, off)];
    const [ex, ey] = [q.x - p.x, q.y - p.y];
    const z = (p.z + q.z) / 2;
    if (z < SILL) return;
    const own = {
      x: (p.x + q.x) / 2,
      y: (p.y + q.y) / 2,
      dir: Math.atan2(ey, ex),
      long: Math.hypot(ex, ey) + 0.2,
      wide: THIN,
    };
    if (above) this.stand({ ...own, h: z });
    // On a slope that is still low one wall does for both.
    if (below && z < FITS && (z > 1.2 || !above)) this.stand({ ...own, h: 0 });
  }

  /** Where the space below a slope becomes too low to drive into. */
  private face(line: Highline, a: number, b: number, half: number) {
    const [p, q] = [line.spot(a), line.spot(b)];
    if (Math.min(p.z, q.z) >= FITS || Math.max(p.z, q.z) < FITS) return;
    const m = line.spot((a + b) / 2);
    this.stand({ x: m.x, y: m.y, dir: Math.atan2(m.dy, m.dx), long: 1, wide: half * 2, h: 0 });
  }

  /** Everything you could stand on at a spot, from the lowest deck to the highest. */
  surfaces(x: number, y: number): Surface[] {
    const list = this.slabs.get(`${Math.floor(x / CELL)},${Math.floor(y / CELL)}`);
    if (!list) return [];
    const out: Surface[] = [];
    for (const s of list) {
      const [ex, ey] = [x - s.x, y - s.y];
      const [a, b] = [ex * s.dx + ey * s.dy, ey * s.dx - ex * s.dy];
      // A bit longer than it is, so there is no hole in a bend.
      if (a < -0.8 || a > s.long + 0.8 || Math.abs(b) > s.half) continue;
      const rise = (s.z1 - s.z0) / s.long;
      out.push({ z: Math.max(0, s.z0 + a * rise), gx: rise * s.dx, gy: rise * s.dy });
    }
    return out;
  }
  /** Whether a deck or a ramp carries whoever is at this height here. */
  carries(x: number, y: number, h: number): boolean {
    return this.surfaces(x, y).some((s) => s.z > 0.1 && Math.abs(s.z - h) < 1);
  }
  /** Which way the deck runs there, for who is on it. */
  way(x: number, y: number, h: number): number | null {
    const s = this.slabs
      .get(`${Math.floor(x / CELL)},${Math.floor(y / CELL)}`)
      ?.find(({ x: px, y: py, dx, dy, long, half, z0 }) => {
        const [ex, ey] = [x - px, y - py];
        const [a, b] = [ex * dx + ey * dy, ey * dx - ex * dy];
        return a > 0 && a < long && Math.abs(b) < half && Math.abs(z0 - h) < 1.5;
      });
    return s ? Math.atan2(s.dy, s.dx) : null;
  }

  wallsNear(x: number, y: number, reach: number): HighWall[] {
    const out: HighWall[] = [];
    const cell = (v: number) => Math.floor(v / CELL);
    for (let i = cell(x - reach); i <= cell(x + reach); i++) {
      for (let j = cell(y - reach); j <= cell(y + reach); j++) {
        for (const w of this.walls.get(`${i},${j}`) ?? []) {
          if (Math.abs(w.x - x) < reach && Math.abs(w.y - y) < reach) out.push(w);
        }
      }
    }
    return out;
  }
}

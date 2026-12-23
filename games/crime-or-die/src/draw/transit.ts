/**
 * Everything of trams, elevated trains, the metro and buses that you see on the street: tracks,
 * platforms, the steel railway over the road, stairs, shelters, and what drives there.
 */
import {
  along,
  EXPRESS_HIGH,
  heightAt,
  LEG_STRIDE,
  PART_STRIDE,
  STOP_LONG,
  type System,
  type Terrain,
  TRAM_HALF,
  type Transit,
  type TransitLine,
} from "../map/index";
import { type Bounds, Packer } from "./gl";
import { CONCRETE, DARK, GLASS, PAPER, STEEL, WARM } from "./palette";
import { type Colour, PATTERN, Solids } from "./solids";

/** The colours of the lines, in the order of their numbers. */
const LINES: Record<System, Colour[]> = {
  tram: [
    [246, 178, 62],
    [124, 206, 106],
    [240, 120, 78],
    [226, 214, 110],
    [92, 196, 168],
  ],
  express: [
    [94, 190, 255],
    [150, 150, 255],
    [84, 224, 214],
  ],
  metro: [
    [255, 92, 160],
    [188, 116, 255],
    [255, 128, 96],
    [116, 226, 150],
    [250, 214, 90],
  ],
  bus: [
    [214, 72, 66],
    [232, 168, 78],
    [104, 148, 206],
    [120, 176, 120],
  ],
};
/** The line to the next island has a colour of its own, the same on both sides of the water. */
const STRAIT: Colour = [240, 240, 250];

export function lineColour(line: TransitLine, lines: TransitLine[]): Colour {
  if (line.name === "X") return STRAIT;
  const own = lines.filter((l) => l.system === line.system && l.name !== "X").indexOf(line);
  const list = LINES[line.system];
  return list[own % list.length] as Colour;
}

/**
 * How far below the street the rails of a metro line lie. Every line has a depth of its own, so they
 * cross over and under each other. The line to the next island lies as deep on both sides.
 */
export function depthOf(line: TransitLine, lines: TransitLine[]): number {
  const own = lines.filter((l) => l.system === "metro" && l.name !== "X").indexOf(line);
  const level = line.name === "X" ? 1 : own === 0 ? 0 : 2 + ((own - 1) % 4);
  return -7 - level * 5;
}

/** A spot on a line: where, and which way it runs. */
export interface Spot {
  x: number;
  y: number;
  dx: number;
  dy: number;
}

/** The path of a line, to find any spot on it by its distance from the start. */
export class Track {
  private readonly at: number[] = [0];
  readonly long: number;
  constructor(private readonly path: Float32Array) {
    let run = 0;
    for (let i = 2; i < path.length; i += 2) {
      run += Math.hypot(this.px(i) - this.px(i - 2), this.py(i) - this.py(i - 2));
      this.at.push(run);
    }
    this.long = run;
  }
  private px(i: number): number {
    return this.path[i] as number;
  }
  private py(i: number): number {
    return this.path[i + 1] as number;
  }
  spot(d: number): Spot {
    const { at } = this;
    let [lo, hi] = [0, at.length - 2];
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if ((at[mid] as number) <= d) lo = mid;
      else hi = mid - 1;
    }
    const [a, b] = [at[lo] as number, at[lo + 1] as number];
    const t = Math.min(1, Math.max(0, (d - a) / (b - a || 1)));
    const [ex, ey] = [this.px(lo * 2 + 2) - this.px(lo * 2), this.py(lo * 2 + 2) - this.py(lo * 2)];
    const len = Math.hypot(ex, ey) || 1;
    return {
      x: this.px(lo * 2) + ex * t,
      y: this.py(lo * 2) + ey * t,
      dx: ex / len,
      dy: ey / len,
    };
  }
  /** Spots from one distance to another: both ends and every point in between. */
  part(from: number, to: number, most = Infinity): Spot[] {
    const stops = [from, ...this.at.filter((d) => d > from + 0.2 && d < to - 0.2), to];
    const out: Spot[] = [];
    stops.forEach((d, i) => {
      const last = stops[i - 1];
      if (last !== undefined) {
        const parts = Math.ceil((d - last) / most);
        for (let k = 1; k < parts; k++) out.push(this.spot(last + ((d - last) * k) / parts));
      }
      // In a bend the direction lies halfway that of the two pieces, or the strips would not meet.
      const [p, q] = [this.spot(Math.max(0, d - 0.1)), this.spot(Math.min(this.long, d + 0.1))];
      const [dx, dy] = [p.dx + q.dx, p.dy + q.dy];
      const len = Math.hypot(dx, dy) || 1;
      out.push({ ...this.spot(d), dx: dx / len, dy: dy / len });
    });
    return out;
  }
}

const beside = (p: Spot, off: number): [number, number] => [p.x - p.dy * off, p.y + p.dx * off];

/** In the shader of the roads: a strip of tram track, and the place of a bus on the road. */
const [TRACK, BAY] = [5, 6];
/** What lies between the rails. */
const [PAVED, GRASS, BARE] = [0, 1, 2];

/** Tracks and bus places, flat on the road: first the strips, then all rails on top of them. */
export function trackMesh(t: Transit): Uint8Array<ArrayBuffer> {
  const out = new Packer();
  const strip = (spots: Spot[], from: number, half: number, info: [number, number, number]) => {
    let run = from;
    for (let i = 0; i + 1 < spots.length; i++) {
      const [p, q] = [spots[i] as Spot, spots[i + 1] as Spot];
      const next = run + Math.hypot(q.x - p.x, q.y - p.y);
      const point = (s: Spot, off: number, d: number) => {
        out.f(...beside(s, off));
        out.f(d - from, off, 1e6, half, d);
        out.b(info[0], info[1], 0, info[2]);
      };
      point(p, -half, run);
      point(q, -half, next);
      point(q, half, next);
      point(p, -half, run);
      point(q, half, next);
      point(p, half, run);
      run = next;
    }
  };
  const trams = t.lines.filter((l) => l.system === "tram");
  for (const rails of [0, 1]) {
    for (const line of trams) {
      const track = new Track(line.path);
      for (let i = 0; i < line.parts.length; i += PART_STRIDE) {
        const [from, to, half] = line.parts.subarray(i, i + 3) as unknown as [
          number,
          number,
          number,
        ];
        const ground = half === 0 ? BARE : half > 12 ? GRASS : PAVED;
        if (to - from < 0.5 || (rails === 0 && ground === BARE)) continue;
        strip(track.part(from, to, 12), from, TRAM_HALF, [TRACK, ground, rails]);
      }
    }
  }
  for (const k of t.kerbs) {
    if (k.system !== "bus") continue;
    // Next to the kerb, so half of it lies to the right of the kerb.
    const at = (a: number): Spot => ({
      x: k.x + k.dx * a + k.dy * 1.75,
      y: k.y + k.dy * a - k.dx * 1.75,
      dx: k.dx,
      dy: k.dy,
    });
    strip([at(-13), at(13)], 0, 1.45, [BAY, 0, 0]);
  }
  return out.done();
}

const RUST: Colour = [96, 74, 84];
const GIRDER: Colour = [74, 92, 104];
const YELLOW: Colour = [236, 186, 70];

/** `big` you see from far away: the elevated railway. `small` is the rest. */
export function transitSolids(
  t: Transit,
  terrain: Terrain,
): Record<"big" | "small", Uint8Array<ArrayBuffer>> {
  const up = (x: number, y: number) => heightAt(terrain, x, y);
  const [big, small] = [new Solids(), new Solids()];
  /** A bar that follows the line and the ground, `off` metres to its left. */
  const run = (
    s: Solids,
    spots: Spot[],
    off: number,
    [z0, z1]: [number, number],
    width: number,
    colour: Colour,
    pattern: number = PATTERN.plain,
  ) => {
    for (let i = 0; i + 1 < spots.length; i++) {
      const [p, q] = [spots[i] as Spot, spots[i + 1] as Spot];
      const [a, b] = [beside(p, off), beside(q, off)];
      const z = (z0 + z1) / 2;
      s.at(0, 0).beam(
        [...a, up(p.x, p.y) + z],
        [...b, up(q.x, q.y) + z],
        width,
        colour,
        pattern,
        z1 - z0,
      );
    }
  };
  const tracks = t.lines.map((l) => new Track(l.path));

  t.lines.forEach((line, n) => {
    const track = tracks[n] as Track;
    if (line.system === "express") {
      const spots = track.part(0, track.long);
      const z = EXPRESS_HIGH;
      run(big, spots, 0, [z - 0.5, z - 0.2], 7.4, RUST, PATTERN.ties);
      for (const side of [-1, 1]) {
        run(big, spots, side * 3.9, [z - 1.6, z + 0.5], 0.5, GIRDER);
        for (const rail of [1.2, 2.6])
          run(big, spots, side * rail, [z - 0.2, z], 0.18, [178, 170, 182]);
      }
      const legs = line.legs ?? new Float32Array(0);
      for (let i = 0; i < legs.length; i += LEG_STRIDE) {
        const [x, y, dx, dy, half] = legs.subarray(i, i + LEG_STRIDE) as unknown as number[];
        const s = big.at(x as number, y as number, dx, dy, up(x as number, y as number));
        for (const b of [-(half as number), half as number]) {
          s.box([-0.45, 0.45], [b - 0.45, b + 0.45], [0, z - 1.6], GIRDER);
          s.box([-0.8, 0.8], [b - 0.8, b + 0.8], [0, 0.7], CONCRETE);
        }
        const wide = Math.max(half as number, 4) + 0.5;
        s.box([-0.5, 0.5], [-wide, wide], [z - 2.5, z - 1.5], GIRDER);
      }
    }
    if (line.system === "tram") {
      // Poles between the tracks with an arm to both sides. The wires are too thin to see.
      for (let i = 0; i < line.parts.length; i += PART_STRIDE) {
        const [from, to, half] = line.parts.subarray(i, i + 3) as unknown as [
          number,
          number,
          number,
        ];
        if (half === 0 || to - from < 12) continue;
        const parts = Math.max(1, Math.round((to - from) / 32));
        for (let k = 0; k <= parts; k++) {
          const p = track.spot(from + 2 + ((to - from - 4) * k) / parts);
          const s = small.at(p.x, p.y, p.dx, p.dy, up(p.x, p.y));
          s.box([-0.14, 0.14], [-0.14, 0.14], [0, 6.2], STEEL);
          s.box([-0.09, 0.09], [-2.6, 2.6], [5.7, 5.9], STEEL);
        }
      }
    }
  });

  for (const stop of t.stops) {
    const track = tracks[stop.line] as Track;
    const long = STOP_LONG[stop.system] / 2;
    const at = (from: number, to: number) => track.part(stop.at + from, stop.at + to, 14);
    if (stop.system === "tram") {
      const wide = Math.min(3, Math.max(1.6, stop.half - TRAM_HALF - 3.2));
      for (const side of [-1, 1]) {
        const off = side * (TRAM_HALF + 0.05 + wide / 2);
        run(small, at(-long, long), off, [0, 0.35], wide, [150, 140, 156]);
        run(small, at(-long, long), side * (TRAM_HALF + 0.3), [0.34, 0.4], 0.3, YELLOW);
        const p = track.spot(stop.at + side * 6);
        const [x, y] = beside(p, off);
        const s = small.at(x, y, p.dx * side, p.dy * side, up(x, y) + 0.35);
        s.box([-4, 4], [wide / 2 - 0.35, wide / 2 - 0.22], [0, 2.3], GLASS);
        s.box([-4.4, 4.4], [-wide / 2 + 0.5, wide / 2 - 0.1], [2.3, 2.5], [92, 86, 116]);
        s.box([-2.5, 1.5], [wide / 2 - 0.9, wide / 2 - 0.5], [0.4, 0.55], PAPER);
        s.box([5.4, 5.6], [-0.1, 0.1], [0, 3], STEEL);
        s.box([5, 6], [-0.12, 0.12], [2.6, 3.5], LINES.tram[0] as Colour, PATTERN.light);
      }
    }
    if (stop.system === "express") {
      const z = EXPRESS_HIGH;
      for (const side of [-1, 1]) {
        run(
          big,
          at(-long, long),
          side * 5.5,
          [z - 0.4, z + 0.8],
          3.8,
          [146, 134, 150],
          PATTERN.planks,
        );
        run(big, at(-long, long), side * 3.75, [z + 0.79, z + 0.85], 0.35, YELLOW);
        run(
          big,
          at(-long * 0.72, long * 0.72),
          side * 5.9,
          [z + 4, z + 4.3],
          3.2,
          [92, 112, 118],
          PATTERN.ribs,
        );
        run(big, at(-long, long), side * 7.3, [z + 0.8, z + 1.8], 0.15, GIRDER);
        for (let k = -3; k <= 3; k++) {
          const p = track.spot(stop.at + (k * long) / 3.4);
          const [x, y] = beside(p, side * 6.4);
          const s = big.at(x, y, p.dx, p.dy, up(p.x, p.y));
          if (Math.abs(k) < 3) s.box([-0.12, 0.12], [-0.12, 0.12], [z + 0.8, z + 4], STEEL);
          if (k % 2 === 0) s.box([-0.35, 0.35], [-0.35, 0.35], [0, z - 0.4], GIRDER);
          if (Math.abs(k) === 1)
            s.box([-1.6, 1.6], [-0.5, 0.5], [z + 3.4, z + 3.6], WARM, PATTERN.light);
        }
      }
    }
  }

  for (const k of t.kerbs) {
    const ground = up(k.x, k.y);
    if (k.system === "metro") {
      const s = small.at(k.x, k.y, k.dx, k.dy, ground);
      const [b0, b1] = [0.75, 2.55];
      // Steps down into the dark.
      for (let i = 0; i < 6; i++) {
        const shade = 150 - i * 25;
        const a = 3 - i * 1.05;
        s.box([a - 1.05, a], [b0, b1], [0, 0.06], [shade, shade * 0.92, shade * 1.02]);
      }
      const c: Colour = [58, 112, 108];
      for (const b of [b0, b1]) s.box([-3.4, 3], [b - 0.08, b + 0.08], [0, 1.05], c);
      s.box([-3.5, -3.3], [b0 - 0.08, b1 + 0.08], [0, 1.05], c);
      s.box([3.1, 3.3], [b0 - 0.1, b0 + 0.1], [0, 3.1], STEEL);
      s.box([2.7, 3.7], [b0 - 0.5, b0 + 0.5], [3.1, 4.1], LINES.metro[0] as Colour, PATTERN.light);
    } else if (k.system === "express") {
      // Up from the pavement, and over the lane to the platform.
      const z = EXPRESS_HIGH + 0.8;
      let half = 14;
      let near = Infinity;
      for (const stop of t.stops) {
        if (stop.system !== "express") continue;
        const d = Math.hypot(stop.x - k.x, stop.y - k.y);
        if (d < near) [near, half] = [d, stop.half];
      }
      const s = big.at(k.x, k.y, k.dx, k.dy, ground);
      s.beam([-9, 1.7, 0.1], [4.5, 1.7, z], 1.9, [138, 126, 142], PATTERN.ties, 0.5);
      for (const b of [0.7, 2.7]) s.beam([-9, b, 0.8], [4.5, b, z + 0.8], 0.15, GIRDER, 0, 0.9);
      const reach = half - 7.4;
      s.box([4.4, 7], [Math.min(0.7, -reach), 2.8], [z - 0.4, z], [146, 134, 150], PATTERN.planks);
      for (const a of [4.4, 7]) s.box([a - 0.1, a + 0.1], [-reach, 2.8], [z, z + 1], GIRDER);
      s.box([4.8, 6.6], [1.2, 2.2], [0, z - 0.4], GIRDER);
      s.box([-10, -9.2], [1.2, 2.2], [2.6, 3.5], LINES.express[0] as Colour, PATTERN.light);
      s.box([-9.7, -9.5], [1.6, 1.8], [0, 2.6], STEEL);
    } else if (k.system === "bus") {
      const [x, y] = [k.x - k.dy * 1.7, k.y + k.dx * 1.7];
      const s = small.at(x, y, k.dx, k.dy, up(x, y));
      s.box([-2, 2], [0.62, 0.74], [0, 2.4], GLASS);
      s.box([-1.4, 1], [0.1, 0.5], [0.4, 0.55], PAPER);
      s.box([1.9, 2.05], [-0.6, 0.7], [0.2, 2.3], [214, 232, 255], PATTERN.light);
      s.box([-2.2, 2.2], [-0.7, 0.85], [2.4, 2.6], [84, 92, 122]);
      s.box([-2.05, 2.05], [-0.55, 0.7], [2.6, 2.66], [116, 134, 168]);
    }
  }
  return { big: big.out.done(), small: small.out.done() };
}

/** The light that signs, shelters and stations throw on the street. */
export function transitGlows(t: Transit): Uint8Array<ArrayBuffer> {
  const out = new Packer();
  const light = (x: number, y: number, c: Colour, strength: number, wide: number) => {
    out.f(x, y, 1, 0, wide, wide, 0);
    out.b(c[0], c[1], c[2], strength);
  };
  for (const k of t.kerbs) {
    const [x, y] = [k.x - k.dy, k.y + k.dx];
    if (k.system === "metro") light(x + k.dx * 3, y + k.dy * 3, LINES.metro[0] as Colour, 130, 14);
    if (k.system === "bus") light(x, y, [190, 214, 255], 80, 9);
    if (k.system === "express")
      light(x - k.dx * 9, y - k.dy * 9, LINES.express[0] as Colour, 110, 14);
  }
  for (const s of t.stops) {
    if (s.system === "tram") light(s.x, s.y, WARM, 90, 26);
    if (s.system === "express") light(s.x, s.y, WARM, 90, 44);
  }
  return out.done();
}

/** Metres per second between stops, seconds at a stop, and seconds from one to the next. */
const DRIVE: Record<System, { speed: number; wait: number; every: number }> = {
  tram: { speed: 11, wait: 9, every: 100 },
  express: { speed: 18, wait: 12, every: 110 },
  metro: { speed: 20, wait: 12, every: 110 },
  bus: { speed: 10, wait: 7, every: 120 },
};

/**
 * How many cars, how long and wide each is, how high its floor lies and its roof above that, and how
 * far it drives from the middle of the line. A bus keeps to the side of the road instead.
 */
const CARS: Record<
  System,
  { cars: number; long: number; wide: number; floor: number; high: number; off: number }
> = {
  tram: { cars: 3, long: 10.5, wide: 2.5, floor: 0.3, high: 3.3, off: 1.68 },
  express: { cars: 4, long: 16, wide: 2.8, floor: EXPRESS_HIGH + 0.3, high: 3.4, off: 1.9 },
  metro: { cars: 5, long: 17, wide: 2.8, floor: 0.4, high: 3.2, off: 2.2 },
  bus: { cars: 1, long: 12, wide: 2.55, floor: 0.3, high: 2.9, off: 0 },
};

/** One line with its timetable: where a tram is at any moment. */
interface Service {
  line: TransitLine;
  track: Track;
  colour: Colour;
  /** Seconds and metres, in turns. There and back again. */
  table: number[];
  round: number;
  count: number;
  ground: (x: number, y: number) => number;
}

/** Examples of what drives on the lines. Only to look at: the game runs its own. */
export class Rides {
  private readonly services: Service[] = [];
  private readonly out = new Solids();

  add(t: Transit, terrain: Terrain) {
    for (const line of t.lines) {
      const track = new Track(line.path);
      const { speed, wait, every } = DRIVE[line.system];
      const low = line.system === "metro" ? depthOf(line, t.lines) : 0;
      const stops = line.stops
        .map((n) => t.stops[n])
        .map((s) => (s ? along(line.path, s.x, s.y) : 0))
        .sort((a, b) => a - b);
      const ends = [stops[0] ?? 0, stops[stops.length - 1] ?? track.long];
      const table: number[] = [];
      let time = 0;
      let last = ends[0] as number;
      for (const d of [...stops, ...stops.slice(0, -1).reverse()]) {
        time += Math.abs(d - last) / speed;
        table.push(time, d);
        time += wait;
        table.push(time, d);
        last = d;
      }
      if (table.length < 8) continue;
      this.services.push({
        line,
        track,
        colour: lineColour(line, t.lines),
        table,
        round: time,
        count: Math.max(1, Math.round(time / every)),
        ground: (x, y) => heightAt(terrain, x, y) + low,
      });
    }
  }

  clear() {
    this.services.length = 0;
  }

  /** Every tram, train and bus on the screen, or every metro. `now` in seconds. */
  at(now: number, view: Bounds, under: boolean): Uint8Array<ArrayBuffer> {
    this.out.out.clear();
    for (const s of this.services) {
      if ((s.line.system === "metro") !== under) continue;
      for (let k = 0; k < s.count; k++) {
        const time = (now + (k * s.round) / s.count) % s.round;
        let i = 0;
        while (i + 4 < s.table.length && (s.table[i + 2] as number) < time) i += 2;
        const [t0, d0, t1, d1] = s.table.slice(i, i + 4) as [number, number, number, number];
        const t = Math.min(1, Math.max(0, (time - t0) / (t1 - t0 || 1)));
        // Slow at both ends, so it does not start with a jolt.
        const soft = t * t * (3 - 2 * t);
        const middle = d0 + (d1 - d0) * (0.35 * soft + 0.65 * t);
        const back = d1 !== d0 ? d1 < d0 : i * 2 >= s.table.length;
        const at = s.track.spot(middle);
        if (at.x < view.x0 - 40 || at.x > view.x1 + 40) continue;
        if (at.y < view.y0 - 40 || at.y > view.y1 + 40) continue;
        this.drive(s, middle, back ? -1 : 1);
      }
    }
    return this.out.out.done();
  }

  private drive(s: Service, middle: number, way: number) {
    const { system } = s.line;
    const { cars, long, wide, floor, high, off } = CARS[system];
    const right = off || roadAt(s.line, middle) - 3.7;
    for (let k = 0; k < cars; k++) {
      const d = middle + (k - (cars - 1) / 2) * long;
      const [p, q] = [
        s.track.spot(Math.min(s.track.long, Math.max(0, d - long * 0.36))),
        s.track.spot(Math.min(s.track.long, Math.max(0, d + long * 0.36))),
      ];
      const [dx, dy] = [(q.x - p.x) * way, (q.y - p.y) * way];
      const len = Math.hypot(dx, dy) || 1;
      const [ux, uy] = [dx / len, dy / len];
      const [x, y] = [(p.x + q.x) / 2 - uy * right, (p.y + q.y) / 2 + ux * right];
      const o = this.out.at(x, y, ux, uy, s.ground(x, y) + floor);
      const half = long / 2 - 0.25;
      const w = wide / 2;
      o.box([-half, half], [-w, w], [0, high - 0.4], s.colour, PATTERN.windows);
      // Mostly seen from above, so the roof has the colour of the line too.
      o.box([-half + 0.2, half - 0.2], [-w + 0.12, w - 0.12], [high - 0.4, high - 0.1], s.colour);
      o.box([-half * 0.5, half * 0.3], [-w * 0.45, w * 0.45], [high - 0.1, high + 0.2], PAPER);
      const front = way > 0 ? k === cars - 1 : k === 0;
      if (!front) continue;
      o.box([half - 1.2, half + 0.05], [-w + 0.1, w - 0.1], [1.1, high - 0.6], DARK);
      for (const b of [-w + 0.4, w - 0.4]) {
        o.box([half, half + 0.12], [b - 0.2, b + 0.2], [0.5, 0.9], [255, 240, 200], PATTERN.light);
      }
    }
  }
}

/** Half the width of the road under a line. On a crossing it lies between that before and after. */
function roadAt(line: TransitLine, d: number): number {
  const { parts } = line;
  const half = (i: number) => parts[i * PART_STRIDE + 2] ?? 0;
  const n = parts.length / PART_STRIDE;
  let i = 0;
  while (i + 1 < n && (parts[i * PART_STRIDE + 1] as number) < d) i++;
  if (half(i) > 0) return half(i);
  const [from, to] = [parts[i * PART_STRIDE] as number, parts[i * PART_STRIDE + 1] as number];
  const [a, b] = [half(i - 1) || half(i + 1) || 9, half(i + 1) || half(i - 1) || 9];
  return a + (b - a) * Math.min(1, Math.max(0, (d - from) / (to - from || 1)));
}

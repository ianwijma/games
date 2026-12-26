/**
 * Everything of trams, elevated trains, the metro and buses that you see on the street: tracks,
 * platforms, the steel railway over the road, stairs and shelters.
 */
import {
  along,
  heightAt,
  LEG_STRIDE,
  onMap,
  PART_STRIDE,
  type Station,
  type System,
  type Terrain,
  TRAM_HALF,
  type Transit,
  type TransitLine,
} from "../map/index";
import { Packer } from "./gl";
import { CONCRETE, GLASS, PAPER, STEEL, WARM } from "./palette";
import { overSwitch } from "./routes";
import { type Colour, PATTERN, Solids } from "./solids";
import { overStation, tramStop } from "./stopworks";
import { bar, beside, type Spot, Track } from "./track";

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
  train: [[226, 58, 78]],
};
/** The line to the next island has a colour of its own, the same on both sides of the water. */
const STRAIT: Colour = [240, 240, 250];

export function lineColour(line: TransitLine, lines: TransitLine[]): Colour {
  if (line.name === "X") return STRAIT;
  const own = lines.filter((l) => l.system === line.system && l.name !== "X").indexOf(line);
  const list = LINES[line.system];
  return list[own % list.length] as Colour;
}

/** In the shader of the roads: a strip of tram track, and the place of a bus on the road. */
const [TRACK, BAY] = [5, 6];
/** What lies between the rails. */
const [PAVED, GRASS, BARE] = [0, 1, 2];
/** Metres from the middle to each track, on a street where the two lie next to each other. */
const APART = 1.68;
/** A bed of its own for the tram is at least this long, in metres. */
const SHORT = 30;

/** Tracks and bus places, flat on the road: first the strips, then all rails on top of them. */
export function trackMesh(t: Transit): Uint8Array<ArrayBuffer> {
  const out = new Packer();
  /** `middle`: how far it lies from the line. The shader gets the same numbers as when that is 0. */
  const strip = (
    spots: Spot[],
    from: number,
    half: number,
    info: [number, number, number],
    middle: (p: Spot) => number = () => 0,
    shift = 0,
    grow: (p: Spot) => number = () => 1,
  ) => {
    let run = from;
    for (let i = 0; i + 1 < spots.length; i++) {
      const [p, q] = [spots[i] as Spot, spots[i + 1] as Spot];
      const next = run + Math.hypot(q.x - p.x, q.y - p.y);
      const point = (s: Spot, off: number, d: number) => {
        out.f(...beside(s, middle(s) + off * grow(s)));
        out.f(d - from, off + shift, 1e6, half, d);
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
      const track = new Track(line);
      for (let i = 0; i < line.parts.length; i += PART_STRIDE) {
        const [from, to, half] = partOf(line, i);
        // Between two crossings close to each other the rails just lie in the road.
        const ground = half === 0 || to - from < SHORT ? BARE : half > 12 ? GRASS : PAVED;
        if (to - from < 0.5 || (rails === 0 && ground === BARE)) continue;
        const spots = track.part(from, to, 12);
        if (rails === 0) {
          // Where the tracks bend apart for a platform, the strip gets wider with them.
          const wide = TRAM_HALF + 0.65;
          const grow = (p: Spot) => (p.apart + wide - APART) / wide;
          strip(spots, from, wide, [TRACK, ground, rails], undefined, 0, grow);
          continue;
        }
        for (const side of [-1, 1]) {
          strip(spots, from, 1.3, [TRACK, ground, rails], (p) => side * p.apart, APART);
        }
      }
      if (rails === 0) continue;
      line.ends.forEach((e, n) => {
        if (e.kind !== "switch") return;
        const way = n === 0 ? 1 : -1;
        const over = (p: Spot) => way * p.apart * overSwitch(line, p.d, way);
        strip(track.part(e.from, e.to, 3), e.from, 1.3, [TRACK, PAVED, rails], over, APART);
      });
    }
  }
  for (const k of t.kerbs) {
    if (k.system !== "bus") continue;
    // Next to the kerb, so half of it lies to the right of the kerb.
    const at = (a: number): Spot => ({
      d: a,
      x: k.x + k.dx * a + k.dy * 1.75,
      y: k.y + k.dy * a - k.dx * 1.75,
      dx: k.dx,
      dy: k.dy,
      high: 0,
      apart: 0,
    });
    strip([at(-13), at(13)], 0, 1.45, [BAY, 0, 0]);
  }
  return out.done();
}

const partOf = (line: TransitLine, i: number) =>
  line.parts.subarray(i, i + PART_STRIDE) as unknown as [from: number, to: number, half: number];

const RUST: Colour = [96, 74, 84];
const GIRDER: Colour = [74, 92, 104];

/** What stands on one floor. `big` you see from far away: the elevated railway. `small` is the rest. */
export class Floor {
  readonly big = new Solids();
  readonly small = new Solids();
  constructor(readonly floor: number) {}
}

/** Everything you see from the street up, per floor: 0 the street, 1 halls, 2 trains, 3 roofs. */
export function transitSolids(
  t: Transit,
  terrain: Terrain,
): { floor: number; big: Uint8Array<ArrayBuffer>; small: Uint8Array<ArrayBuffer> }[] {
  const up = (x: number, y: number) => heightAt(terrain, x, y);
  const floors = [0, 1, 2, 3].map((n) => new Floor(n)) as [Floor, Floor, Floor, Floor];
  const { small } = floors[0];
  t.lines.forEach((line, n) => {
    if (line.system === "express") viaduct(floors[2].big, floors[0].big, line, t.stations, up);
    if (line.system !== "tram") return;
    // Poles between the tracks with an arm to both sides. The wires are too thin to see.
    const track = new Track(line);
    const stops = t.stations.filter((s) => s.line === n && s.plan === "island-stop");
    for (let i = 0; i < line.parts.length; i += PART_STRIDE) {
      const [from, to, half] = partOf(line, i);
      if (half === 0 || to - from < 12) continue;
      const parts = Math.max(1, Math.round((to - from) / 32));
      for (let k = 0; k <= parts; k++) {
        const p = track.spot(from + 2 + ((to - from - 4) * k) / parts);
        if (stops.some((s) => Math.hypot(s.x - p.x, s.y - p.y) < 30)) continue;
        // Nor in the switch, or a tram would drive through it.
        if (line.ends.some((e) => e.kind === "switch" && p.d > e.from && p.d < e.to)) continue;
        const s = small.at(p.x, p.y, p.dx, p.dy, up(p.x, p.y));
        s.box([-0.14, 0.14], [-0.14, 0.14], [0, 6.2], STEEL);
        s.box([-0.09, 0.09], [-p.apart - 0.95, p.apart + 0.95], [5.7, 5.9], STEEL);
      }
    }
  });
  for (const o of t.stations) {
    const line = t.lines[o.line] as TransitLine;
    const colour = lineColour(line, t.lines);
    if (line.system === "express") overStation(floors, o, colour, terrain);
    else if (line.system === "tram") tramStop(small, o, colour, terrain);
    // The stations of the railway are in `railway.ts`.
    else if (line.system === "metro") entrances(small, o, colour);
  }
  for (const k of t.kerbs) {
    if (k.system !== "bus") continue;
    const [x, y] = [k.x - k.dy * 1.7, k.y + k.dx * 1.7];
    const s = small.at(x, y, k.dx, k.dy, up(x, y));
    s.box([-2, 2], [0.62, 0.74], [0, 2.4], GLASS);
    s.box([-1.4, 1], [0.1, 0.5], [0.4, 0.55], PAPER);
    s.box([1.9, 2.05], [-0.6, 0.7], [0.2, 2.3], [214, 232, 255], PATTERN.light);
    s.box([-2.2, 2.2], [-0.7, 0.85], [2.4, 2.6], [84, 92, 122]);
    s.box([-2.05, 2.05], [-0.55, 0.7], [2.6, 2.66], [116, 134, 168]);
  }
  return floors.map((f) => ({ floor: f.floor, big: f.big.out.done(), small: f.small.out.done() }));
}

/** The rails of a switch, from one track to the other. */
function switches(s: Solids, line: TransitLine, track: Track, z: readonly [number, number]) {
  line.ends.forEach((e, n) => {
    if (e.kind !== "switch") return;
    const way = n === 0 ? 1 : -1;
    const spots = track.part(e.from, e.to, 4);
    for (const rail of [-0.7, 0.7]) {
      const off = (p: Spot) => way * p.apart * overSwitch(line, p.d, way) + rail;
      bar(s, spots, off, z, 0.18, [178, 170, 182]);
    }
  });
}

/** The loop at the end of an elevated line: one track on single legs, over the next block. */
function overLoop(
  s: Solids,
  below: Solids,
  { path, high, legs }: { path: Float32Array; high: number; legs: Float32Array },
  up: (x: number, y: number) => number,
) {
  const track = new Track({ path, rails: Float32Array.of(0, high, 0, 1e5, high, 0) });
  const spots = track.part(0, track.long);
  bar(s, spots, 0, [-0.5, -0.2], 3.7, RUST, PATTERN.ties);
  for (const rail of [-0.7, 0.7]) bar(s, spots, rail, [-0.2, 0], 0.18, [178, 170, 182]);
  for (const side of [-2, 2]) bar(s, spots, side, [-1.2, 0.5], 0.4, GIRDER);
  for (let i = 0; i < legs.length; i += 4) {
    const [x, y, dx, dy] = legs.subarray(i, i + 4) as unknown as [number, number, number, number];
    const ground = up(x, y);
    const top = high - ground - 1.2;
    below.at(x, y, dx, dy, ground);
    below.box([-0.5, 0.5], [-0.5, 0.5], [0, top], GIRDER);
    below.box([-0.9, 0.9], [-0.9, 0.9], [0, 0.7], CONCRETE);
    s.at(x, y, dx, dy, ground).box([-0.45, 0.45], [-2.4, 2.4], [top - 0.7, top + 0.1], GIRDER);
  }
}

/** The steel railway over the road. Before an island platform its two tracks part. */
function viaduct(
  s: Solids,
  /** Its legs stand on the street. */
  below: Solids,
  line: TransitLine,
  stations: Station[],
  up: (x: number, y: number) => number,
) {
  const track = new Track(line);
  const spots = track.part(0, track.long, 60);
  for (const side of [-1, 1]) {
    bar(s, spots, (p) => side * p.apart, [-0.5, -0.2], 3.7, RUST, PATTERN.ties);
    for (const rail of [-0.7, 0.7]) {
      bar(s, spots, (p) => side * p.apart + rail, [-0.2, 0], 0.18, [178, 170, 182]);
    }
    // Between the tracks it is only there where those lie apart.
    bar(
      s,
      spots,
      (p) => side * (p.apart - 2),
      [-1.2, 0.3],
      (p) => (p.apart > 2.4 ? 0.4 : 0),
      GIRDER,
    );
  }
  switches(s, line, track, [-0.2, 0]);
  for (const end of line.ends) if (end.kind === "loop") overLoop(s, below, end, up);
  // Over a hall there is no room for beams that hang down, so there they stand up.
  const halls = stations
    .filter((o) => o.plan === "hall-below")
    .map((o) => ({ o, at: along(line.path, o.x, o.y) }))
    .filter(({ o, at }) => {
      const p = track.spot(at);
      return Math.hypot(p.x - o.x, p.y - o.y) < 2;
    })
    .map(({ at }) => at)
    .sort((a, b) => a - b);
  let from = 0;
  for (const at of [...halls, Number.POSITIVE_INFINITY]) {
    const parts: [number, number, readonly [number, number]][] = [
      [from, Math.min(track.long, at - 13), [-1.6, 0.5]],
      [at - 13, Math.min(track.long, at + 13), [-0.6, 0.9]],
    ];
    for (const [a, b, z] of parts) {
      if (!(b - a > 0.5) || a > track.long) continue;
      const part = track.part(Math.max(0, a), b, 60);
      for (const side of [-1, 1]) bar(s, part, (p) => side * (p.apart + 2), z, 0.5, GIRDER);
    }
    from = at + 13;
  }
  const legs = line.legs ?? new Float32Array(0);
  for (let i = 0; i < legs.length; i += LEG_STRIDE) {
    const [x, y, dx, dy, half] = legs.subarray(i, i + LEG_STRIDE) as unknown as [
      number,
      number,
      number,
      number,
      number,
    ];
    const p = track.spot(along(line.path, x, y));
    const ground = up(x, y);
    const top = p.high - ground - 1.6;
    below.at(x, y, dx, dy, ground);
    for (const b of [-half, half]) {
      below.box([-0.45, 0.45], [b - 0.45, b + 0.45], [0, top], GIRDER);
      below.box([-0.8, 0.8], [b - 0.8, b + 0.8], [0, 0.7], CONCRETE);
    }
    // Close to a bend the tracks do not lie in the middle of the road.
    const off = (p.y - y) * dx - (p.x - x) * dy;
    const beam: [number, number] = [
      Math.min(-half, off - p.apart - 2.1) - 0.5,
      Math.max(half, off + p.apart + 2.1) + 0.5,
    ];
    s.at(x, y, dx, dy, ground).box([-0.5, 0.5], beam, [top - 0.9, top + 0.1], GIRDER);
  }
}

/** The stairs into the ground, with a sign at the open end. Every station has its own make. */
function entrances(s: Solids, o: Station, line: Colour) {
  const kind = o.look % 3;
  const steel: Colour = (
    [
      [58, 112, 108],
      [120, 124, 142],
      [146, 84, 66],
    ] as const
  )[kind] as Colour;
  for (const w of o.ways) {
    if (w.kerb === undefined) continue;
    const [x, y] = onMap(o, w.from[0], w.from[1]);
    const [ex, ey] = onMap(o, w.to[0], w.to[1]);
    const long = Math.hypot(ex - x, ey - y) || 1;
    // From the deep end to the open end.
    const [ux, uy] = [(x - ex) / long, (y - ey) / long];
    s.at(x, y, ux, uy, o.ground + w.from[2]);
    const half = w.wide / 2;
    // Steps down into the dark.
    for (let i = 0; i < 6; i++) {
      const shade = 158 - i * 27;
      s.box(
        [-1.05 * (i + 1), -1.05 * i],
        [-half, half],
        [0, 0.06],
        [shade, shade * 0.92, shade * 1.02],
      );
    }
    for (const b of [-half, half]) s.box([-6.4, 0], [b - 0.08, b + 0.08], [0, 1.05], steel);
    s.box([-6.5, -6.3], [-half - 0.08, half + 0.08], [0, 1.05], steel);
    if (kind === 1) {
      // A roof of glass over the deep half.
      for (const b of [-half, half]) s.box([-6.6, -2.4], [b - 0.1, b + 0.1], [2.3, 2.5], steel);
      for (let a = -6.6; a <= -2.3; a += 1.4)
        s.box([a - 0.08, a + 0.08], [-half, half], [2.3, 2.5], steel);
      s.box([-6.5, -2.5], [-half, half], [2.35, 2.42], [120, 168, 190], PATTERN.lattice);
    } else if (kind === 2) {
      // A small house of stone.
      s.box([-6.8, -3], [-half - 0.35, half + 0.35], [0, 2.6], steel);
      s.box([-7, -2.8], [-half - 0.55, half + 0.55], [2.6, 2.85], [92, 84, 104]);
      s.box([-3.02, -2.96], [-half + 0.2, half - 0.2], [0.1, 2.1], WARM, PATTERN.light);
    }
    s.box([0.5, 0.7], [half + 0.05, half + 0.25], [0, 3.1], STEEL);
    s.box([0.1, 1.1], [half - 0.35, half + 0.65], [3.1, 4.1], line, PATTERN.light);
  }
}

/** The light that signs, shelters and stations throw on the street. */
export function transitGlows(t: Transit): Uint8Array<ArrayBuffer> {
  const out = new Packer();
  const light = (x: number, y: number, c: Colour, strength: number, wide: number) => {
    out.f(x, y, 1, 0, wide, wide, 0);
    out.b(c[0], c[1], c[2], strength);
  };
  for (const k of t.kerbs) {
    if (k.system === "bus") light(k.x - k.dy, k.y + k.dx, [190, 214, 255], 80, 9);
  }
  for (const o of t.stations) {
    const line = t.lines[o.line] as TransitLine;
    if (line.system === "tram") light(o.x, o.y, WARM, 90, 26);
    if (line.system === "express") light(o.x, o.y, WARM, 90, 44);
    if (line.system === "train") light(o.x, o.y, WARM, 100, 70);
    for (const w of o.ways) {
      if (w.kerb === undefined || w.kind === "crossing") continue;
      light(...onMap(o, w.from[0], w.from[1]), lineColour(line, t.lines), 120, 14);
    }
  }
  return out.done();
}

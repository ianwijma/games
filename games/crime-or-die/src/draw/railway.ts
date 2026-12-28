/**
 * The railway between two islands: the tracks on the floor of the cutting, the wires over them, the low bridge over the sea
 * and the stations. What lies below the street is a list of its own, because the roads that go over it are only painted on
 * the ground. `lids` are those roads: they have no colour, they only hide what is under them.
 */
import {
  along,
  COACH,
  type Crossing,
  heightAt,
  LEG_STRIDE,
  PLATFORM,
  SEA_BRIDGE,
  type Span,
  STATION_LOOKS,
  type Station,
  type StationThing,
  Stream,
  type Terrain,
  type Transit,
  type TransitLine,
  type Water,
  type Widths,
} from "../map/index";
import { Packer } from "./gl";
import { CONCRETE, PAPER, STEEL, WARM } from "./palette";
import { overSwitch } from "./routes";
import { type Colour, PATTERN, Solids } from "./solids";
import { shade } from "./stationlooks";
import { plank, rims, slab, stairs, thing } from "./stationparts";
import { bar, type Spot, Track } from "./track";

const [SLEEPERS, RAIL]: [Colour, Colour] = [
  [104, 84, 74],
  [188, 182, 194],
];
const YELLOW: Colour = [236, 186, 70];
/** A parked train has another colour than those that drive, so nobody waits for it. And what goods wagons carry. */
const NIGHT: Colour = [66, 88, 138];
const BOXES: readonly Colour[] = [
  [186, 92, 62],
  [72, 122, 118],
  [204, 158, 74],
  [112, 96, 140],
  [94, 130, 84],
];
/** Metres of one piece of the deck: two squares of its pattern, so that goes on from piece to piece. */
const TILE = 4.4;
/** What lies deeper than this is drawn with the cutting, and the rest with everything on the street. */
export const SUNK = -0.6;

interface Look {
  wall: Colour;
  floor: Colour;
  frame: Colour;
  roof: Colour;
}
const LOOKS: Record<(typeof STATION_LOOKS.train)[number], Look> = {
  "red-brick": {
    ...{ wall: [150, 76, 64], floor: [176, 160, 150] },
    ...{ frame: [70, 74, 92], roof: [120, 134, 150] },
  },
  sandstone: {
    ...{ wall: [196, 168, 122], floor: [188, 178, 164] },
    ...{ frame: [96, 82, 66], roof: [104, 134, 118] },
  },
  "iron-and-glass": {
    ...{ wall: [108, 126, 142], floor: [172, 172, 184] },
    ...{ frame: [52, 92, 96], roof: [142, 176, 190] },
  },
};

/** Metres between two portals that carry the wires, and over how many the tracks of the big station join the line. */
const [PORTALS, JOINS] = [42, 170];

export interface RailwaySolids {
  sunk: Solids;
  lids: Solids;
  /** On the street, or over the sea. */
  open: Solids;
  /** The roof over the hall: you see it from the air, and not when you are in there. */
  roofs: Solids;
}

export function railwaySolids(
  t: Transit,
  waters: readonly Water[],
  crossings: readonly Crossing[],
  widths: Widths,
  terrain: Terrain,
  colourOf: (line: TransitLine) => Colour,
): RailwaySolids {
  const out = { sunk: new Solids(), lids: new Solids(), open: new Solids(), roofs: new Solids() };
  const own = crossings.filter((c) => waters[c.water]?.kind === "railway");
  for (const c of own) lid(out.lids, c, widths);
  t.lines.forEach((line, n) => {
    if (line.system !== "train") return;
    const stations = t.stations.filter((s) => s.line === n);
    tracks(out, line, stations, own);
    for (const s of stations) station(out, s, colourOf(line), terrain);
  });
  return out;
}

/** The top of every cutting, as flat ground. From above it is painted there. Who stands on the street has to look into it. */
export function openingMesh(waters: readonly Water[]): Uint8Array<ArrayBuffer> {
  const out = new Packer();
  for (const w of waters) {
    if (w.kind !== "railway") continue;
    const s = new Stream(w);
    for (let i = 0; i + 1 < s.count; i++) {
      const [p, q] = [i, i + 1].map((k) => [s.spot(k, s.half(k)), s.spot(k, -s.half(k))] as const);
      if (!p || !q) continue;
      for (const [x, y] of [p[0], p[1], q[1], p[0], q[1], q[0]]) {
        out.f(x, y);
        out.b(0, 0, 0, 0);
      }
    }
  }
  return out.done();
}

/** The deck of a road that goes over the cutting. */
function lid(s: Solids, c: Crossing, widths: Widths) {
  const [ex, ey] = [c.bx - c.ax, c.by - c.ay];
  const len = Math.hypot(ex, ey) || 1;
  const edge = (widths[c.road] as number) / 2 + 2.9;
  const parts = Math.max(1, Math.ceil(edge));
  // When the road comes in at an angle its deck is slanted, so it is made of strips.
  for (let k = -parts; k < parts; k++) {
    const [b0, b1] = [(edge * k) / parts, (edge * (k + 1)) / parts];
    const shift = ((b0 + b1) / 2) * c.skew;
    s.at(c.ax + (ex / len) * shift, c.ay + (ey / len) * shift, ex / len, ey / len);
    s.box([-1, len + 1], [b0, b1], [-0.5, -0.05], CONCRETE);
  }
}

/** Two rails on sleepers. */
function lay(s: Solids, spots: Spot[], off: (p: Spot) => number, bed = true) {
  if (spots.length < 2) return;
  if (bed) bar(s, spots, off, [-0.32, -0.14], 2.7, SLEEPERS, PATTERN.ties);
  for (const rail of [-0.72, 0.72]) bar(s, spots, (p) => off(p) + rail, [-0.14, 0.03], 0.17, RAIL);
}

function tracks(out: RailwaySolids, line: TransitLine, stations: Station[], roads: Crossing[]) {
  const track = new Track(line);
  const { long } = track;
  // Where it comes out of the cutting.
  let shore = 0;
  while (shore < long && track.spot(shore).high < SUNK) shore += 2;
  const [low, high] = [track.part(0, shore, 12), track.part(shore, long, 24)];
  for (const side of [-1, 1]) {
    lay(out.sunk, low, (p) => side * p.apart);
    lay(out.open, high, (p) => side * p.apart);
  }
  line.ends.forEach((e, n) => {
    if (e.kind !== "switch") return;
    const way = n === 0 ? 1 : -1;
    const over = (p: Spot) => way * p.apart * overSwitch(line, p.d, way);
    lay(out.sunk, track.part(e.from, e.to, 5), over, false);
  });
  // The spare tracks of the big station, the outer ones the longest.
  const from = PLATFORM.train.half * 2 + 14;
  for (const b of stations.flatMap((s) => s.sidings ?? [])) {
    const to = from + JOINS * Math.min(1, 0.3 + Math.abs(b) / 30);
    const off = (p: Spot) => {
      const t = Math.min(1, Math.max(0, (p.d - from) / (to - from)));
      return b + (Math.sign(b) * p.apart - b) * t * t * (3 - 2 * t);
    };
    lay(out.sunk, track.part(0, to, 6), off);
  }
  wires(out, track, shore, stations, roads);

  // Over the sea: a deck of concrete on piers, with a low wall on both sides.
  bar(out.open, high, 0, [-1.5, -0.3], SEA_BRIDGE * 2, shade(CONCRETE, 0.86));
  for (const side of [-1, 1]) {
    bar(out.open, high, side * SEA_BRIDGE, [-1.5, 0.6], 0.35, CONCRETE);
  }
  const { legs = new Float32Array(0), path } = line;
  for (let i = 0; i < legs.length; i += LEG_STRIDE) {
    const [x, y, dx, dy] = legs.subarray(i, i + 4) as unknown as [number, number, number, number];
    const top = track.spot(along(path, x, y)).high - 1.4;
    const s = out.open.at(x, y, dx, dy);
    s.box([-1, 1], [-3.4, 3.4], [-3, top], shade(CONCRETE, 0.72));
    s.box([-1.8, 1.8], [-4.4, 4.4], [-3, -0.9], shade(CONCRETE, 0.6));
  }
}

/** Portals over both tracks, with a wire above each. */
function wires(
  out: RailwaySolids,
  track: Track,
  shore: number,
  stations: Station[],
  roads: Crossing[],
) {
  for (let d = PORTALS / 2; d < track.long; d += PORTALS) {
    const p = track.spot(d);
    const inTheWay =
      stations.some((s) => Math.hypot(s.x - p.x, s.y - p.y) < 30) ||
      roads.some((c) => Math.hypot((c.ax + c.bx) / 2 - p.x, (c.ay + c.by) / 2 - p.y) < 22);
    if (inTheWay) continue;
    const s = (d < shore ? out.sunk : out.open).at(p.x, p.y, p.dx, p.dy, p.high);
    const half = p.apart + 2.2;
    for (const side of [-half, half]) {
      s.box([-0.14, 0.14], [side - 0.14, side + 0.14], [-0.3, 5.7], STEEL);
    }
    s.box([-0.12, 0.12], [-half, half], [5.4, 5.7], STEEL, PATTERN.lattice);
  }
}

/** The body of one car of a train, round the middle of its floor. Mostly seen from above, so the roof has its colour too. */
export function coach(o: Solids, high: number, a: Span, b: Span, colour: Colour) {
  const [half, w] = [(a[1] - a[0]) / 2, (b[1] - b[0]) / 2];
  o.box([-half, half], [-w, w], [0, high - 0.4], colour, PATTERN.windows);
  o.box([-half + 0.2, half - 0.2], [-w + 0.12, w - 0.12], [high - 0.4, high - 0.1], colour);
  o.box([-half * 0.5, half * 0.3], [-w * 0.45, w * 0.45], [high - 0.1, high + 0.2], PAPER);
}
/** A flat wagon with a container on it. Every one has another colour. */
function wagon(s: Solids, { a, b, z }: StationThing) {
  s.box([a[0], a[1]], [b[0] + 0.2, b[1] - 0.2], [z + 0.5, z + 0.95], STEEL);
  for (const end of [a[0] + 1.6, a[1] - 1.6]) {
    s.box([end - 1, end + 1], [b[0] + 0.5, b[1] - 0.5], [z + 0.05, z + 0.5], shade(STEEL, 0.6));
  }
  const colour = BOXES[Math.abs(Math.round(a[0] / (a[1] - a[0]))) % BOXES.length] as Colour;
  const box = [b[0] + 0.15, b[1] - 0.15] as const;
  s.box([a[0] + 0.5, a[1] - 0.5], box, [z + 0.95, z + 3.5], colour, PATTERN.ribs);
}

function station(out: RailwaySolids, o: Station, line: Colour, terrain: Terrain) {
  const look = LOOKS[STATION_LOOKS.train[o.look] ?? "red-brick"];
  const at = (s: Solids) => s.at(o.x, o.y, o.dx, o.dy, o.ground);
  /** On the deck, or down at the trains. */
  const on = (z: number) => (z < SUNK ? out.sunk : out.open);
  for (const f of o.floors) {
    if (f.kind === "platform") {
      slab(out.sunk, o, f, 0.85, look.floor, PATTERN.tiles);
      for (const [b, t] of [
        [f.b[1], -1],
        [f.b[0], 1],
      ] as const) {
        const edge = [b + t * 0.25, b + t * 0.6].sort((p, q) => p - q) as [number, number];
        at(out.sunk).box(f.a, edge, [f.z, f.z + 0.04], YELLOW);
      }
      continue;
    }
    slab(out.open, o, f, 0.5, shade(look.floor, 0.94), PATTERN.check, TILE);
    rims(out.open, o, f, look.frame);
  }
  for (const w of o.ways) {
    if (w.kind === "stairs") {
      // They hang from the deck, so from the street you look down on them.
      stairs(out.open, o, w, {
        ...{ step: shade(look.floor, 0.86), side: look.frame },
        ...{ high: 1.1, thick: 0.14 },
      });
      continue;
    }
    plank(out.open, o, w, shade(look.floor, 0.9), PATTERN.check, 0.4);
    // A gate at the street, with the name of the line over it in light.
    const [a, b] = w.from;
    const half = w.wide / 2;
    const up = heightAt(terrain, o.x, o.y) - o.ground;
    for (const end of [a - half, a + half]) {
      at(out.open).box([end - 0.35, end + 0.35], [b - 0.35, b + 0.35], [up, 3.6], look.wall);
    }
    at(out.open).box([a - half, a + half], [b - 0.25, b + 0.25], [3, 3.6], look.wall);
    const sign = Math.min(2.2, half - 0.4);
    at(out.open).box([a - sign, a + sign], [b - 0.32, b + 0.32], [3.1, 3.5], line, PATTERN.light);
  }
  const things = { frame: look.frame, seat: [150, 108, 70] as Colour, line, wall: look.wall };
  for (const t of o.things) {
    if (t.kind === "roof") {
      const over = t.z < 1 ? out.sunk : out.roofs;
      const s = at(over);
      // Glass between bars, so the platform shows through.
      for (const b of t.b) s.box(t.a, [b - 0.15, b + 0.15], [t.z, t.z + 0.3], look.frame);
      for (let a = t.a[0]; a <= t.a[1] + 0.01; a += 3) {
        s.box([a - 0.12, a + 0.12], t.b, [t.z, t.z + 0.25], look.frame);
        if (a + 3 > t.a[1] + 0.01 || Math.round((a - t.a[0]) / 3) % 2 === 1) continue;
        const pane = [t.b[0] + 0.2, t.b[1] - 0.2] as const;
        s.box([a + 0.2, a + 2.8], pane, [t.z + 0.05, t.z + 0.12], look.roof, PATTERN.lattice);
      }
    } else if (t.kind === "coach") {
      const z = t.z + COACH.floor;
      const m = [(t.a[0] + t.a[1]) / 2, (t.b[0] + t.b[1]) / 2] as const;
      const [x, y] = [o.x + m[0] * o.dx - m[1] * o.dy, o.y + m[0] * o.dy + m[1] * o.dx];
      coach(out.sunk.at(x, y, o.dx, o.dy, o.ground + z), COACH.high, t.a, t.b, NIGHT);
    } else if (t.kind === "wagon") {
      wagon(at(out.sunk), t);
    } else if (t.kind === "column") {
      const s = at(on(t.z));
      s.box(t.a, t.b, [t.z, t.z + (t.z < SUNK ? 3.3 : 4.6)], look.frame);
      const [a, b] = [(t.a[0] + t.a[1]) / 2, (t.b[0] + t.b[1]) / 2];
      s.box([a - 0.9, a + 0.9], [b - 0.2, b + 0.2], [t.z + 2.9, t.z + 3.05], WARM, PATTERN.light);
    } else thing(on(t.z), o, t, things);
  }
}

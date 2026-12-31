/**
 * Walking through a station: which floor, stairs or passage is under your feet, and where you cannot go.
 * All lines at one stop are one place, because their passages join. It is made from the floors and ways
 * of the map, so whatever the map maker builds can be walked. No screen.
 */
import { holesIn, inCutting, inStation, onMap, PLATFORM, piecesOf } from "../map/stations";
import { heightAt } from "../map/terrain";
import type { City, Span, Station, StationThing, StationWay } from "../map/types";

/** What somebody stands on. A floor is its place in `Station.floors`. */
export type Footing =
  | { kind: "floor"; station: Station; floor: number }
  | { kind: "way"; station: Station; way: StationWay }
  | { kind: "rails"; station: Station; side: 1 | -1 }
  | { kind: "street" };
export interface Stand {
  on: Footing;
  /** Counted from the sea. */
  z: number;
}

/** A straight piece you can stand on, level or sloping along its length. */
interface Strip {
  on: Footing;
  x: number;
  y: number;
  ux: number;
  uy: number;
  long: number;
  half: number;
  z0: number;
  z1: number;
  /** How far it goes on past its two ends, to join what comes next. */
  before: number;
  after: number;
}
interface Block {
  kind: StationThing["kind"];
  station: Station;
  a: Span;
  b: Span;
  z: number;
}

/** Up or down in one step, the same between a platform and the rails, and half of a body. */
const [STEP_UP, JUMP, BODY] = [0.6, 1.3, 0.28];
/** Room over your head below stairs, and how deep a stair still is a hole in the pavement. */
const [HEAD, PIT] = [2.1, 3.3];
/** This far below the top of the stairs to the pavement you can still step off them. */
const TOP = 1.5;
/** Metres of the squares the station is looked up in. */
const CELL = 6;
/** From the middle of a track to the side. */
const TRACK = 1.86;
/** You can walk through or below these. */
const OPEN = new Set(["roof", "gates", "shelter"]);
/** Along a wall you slide: these turns are tried one after the other. */
const TURNS = [0, 0.45, -0.45, 0.9, -0.9, 1.3, -1.3];

const walks = new WeakMap<City, Map<string, StationWalk>>();
/**
 * Where you can walk at a stop: all its lines together. Made when somebody comes near, once for everybody on this device.
 * `below`: metres that the ground lies below the street somewhere, as in the cutting of the railway.
 */
export function walkAt(
  city: City,
  island: number,
  stop: number,
  below: (x: number, y: number) => number,
): StationWalk {
  const own = walks.get(city) ?? new Map<string, StationWalk>();
  walks.set(city, own);
  const key = `${island}:${stop}`;
  let walk = own.get(key);
  if (!walk) {
    const { terrain, islands } = city;
    const stations = (islands[island]?.transit.stations ?? []).filter((s) => s.stop === stop);
    const cut = stations.some(inCutting);
    walk = new StationWalk(stations, (x, y) => heightAt(terrain, x, y) - (cut ? below(x, y) : 0));
    own.set(key, walk);
  }
  return walk;
}

export class StationWalk {
  private readonly strips: Strip[] = [];
  private readonly blocks: Block[] = [];
  /** The part of the map it takes. */
  readonly box: readonly [number, number, number, number];

  constructor(
    readonly stations: readonly Station[],
    private readonly street: (x: number, y: number) => number,
  ) {
    for (const s of stations) this.add(s);
    const box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const p of this.strips) {
      for (const d of [0, p.long]) {
        const [x, y] = [p.x + p.ux * d, p.y + p.uy * d];
        const r = p.half + 2;
        [box[0], box[1]] = [Math.min(box[0], x - r), Math.min(box[1], y - r)];
        [box[2], box[3]] = [Math.max(box[2], x + r), Math.max(box[3], y + r)];
      }
    }
    this.box = box;
  }

  private readonly cells = new Map<number, { strips: Strip[]; blocks: Block[] }>();
  /** Only what lies round a spot, so nobody has to look at the whole station in every step. */
  private near(x: number, y: number): { strips: Strip[]; blocks: Block[] } {
    const [i, j] = [Math.floor(x / CELL), Math.floor(y / CELL)];
    const key = i * 100_003 + j;
    let own = this.cells.get(key);
    if (!own) {
      const [cx, cy, r] = [(i + 0.5) * CELL, (j + 0.5) * CELL, CELL * 0.71 + 0.1];
      own = {
        strips: this.strips.filter((p) => {
          const [ex, ey] = [cx - p.x, cy - p.y];
          const d = ex * p.ux + ey * p.uy;
          if (d < -p.before - r || d > p.long + p.after + r) return false;
          return Math.abs(ey * p.ux - ex * p.uy) < p.half + r;
        }),
        blocks: this.blocks.filter((t) => {
          const [a, b] = inStation(t.station, cx, cy);
          const more = r + BODY;
          return a > t.a[0] - more && a < t.a[1] + more && b > t.b[0] - more && b < t.b[1] + more;
        }),
      };
      this.cells.set(key, own);
    }
    return own;
  }

  private add(s: Station) {
    const level = (on: Footing, a: Span, b: Span, z: number) => {
      const [x, y] = onMap(s, a[0], (b[0] + b[1]) / 2);
      const high = s.ground + z;
      const size = { long: a[1] - a[0], half: (b[1] - b[0]) / 2 };
      const flat = { z0: high, z1: high, before: 0, after: 0 };
      this.strips.push({ on, x, y, ux: s.dx, uy: s.dy, ...size, ...flat });
    };
    s.floors.forEach((f, floor) => {
      for (const p of piecesOf(f, holesIn(f, s.ways))) {
        level({ kind: "floor", station: s, floor }, p.a, p.b, f.z);
      }
    });
    for (const way of s.ways) {
      // A zebra is the road itself.
      if (way.kind === "crossing") continue;
      const [x, y] = onMap(s, way.from[0], way.from[1]);
      const [ex, ey] = onMap(s, way.to[0], way.to[1]);
      const long = Math.hypot(ex - x, ey - y) || 1;
      this.strips.push({
        on: { kind: "way", station: s, way },
        x,
        y,
        ux: (ex - x) / long,
        uy: (ey - y) / long,
        long,
        half: way.wide / 2,
        z0: s.ground + way.from[2],
        z1: s.ground + way.to[2],
        // At the kerb the street begins.
        before: way.kerb === undefined ? 0.7 : 0,
        after: 0.7,
      });
    }
    const platform = s.floors.find((f) => f.kind === "platform");
    if (platform) {
      const system = inCutting(s) ? "train" : s.rails < 0 ? "metro" : "express";
      const { half } = PLATFORM[system];
      const tracks = [s.apart, -s.apart, ...(s.sidings ?? [])];
      for (const b of tracks) {
        const on: Footing = { kind: "rails", station: s, side: b > 0 ? 1 : -1 };
        level(on, [-half, half], [b - TRACK, b + TRACK], s.rails + 0.12);
      }
    }
    for (const { kind, a, b, z } of s.things) {
      if (!OPEN.has(kind)) this.blocks.push({ kind, station: s, a, b, z: s.ground + z });
    }
  }

  /** How high a strip is at a spot, or null beside it. `d` is how far along it. */
  private on(p: Strip, x: number, y: number): { z: number; d: number } | null {
    const [ex, ey] = [x - p.x, y - p.y];
    const d = ex * p.ux + ey * p.uy;
    if (d < -p.before - 0.02 || d > p.long + p.after + 0.02) return null;
    if (Math.abs(ey * p.ux - ex * p.uy) > p.half + 0.02) return null;
    const t = Math.min(1, Math.max(0, d / p.long));
    return { z: p.z0 + (p.z1 - p.z0) * t, d };
  }

  /** What is under somebody there, who comes from a height. The street too, where it is open. */
  under(x: number, y: number, from: Stand, reach = STEP_UP): Stand | null {
    let [best, least] = [null as Stand | null, Infinity];
    const low = (on: Footing) =>
      on.kind === "rails" ||
      (on.kind === "floor" && on.station.floors[on.floor]?.kind === "platform");
    /** The underside of the lowest stairs over their head. */
    let above = Infinity;
    for (const p of this.near(x, y).strips) {
      const here = this.on(p, x, y);
      if (!here) continue;
      const far = Math.abs(here.z - from.z);
      const sloping = p.z0 !== p.z1;
      // Onto the rails and back is a big step, but you can take it.
      const both = low(p.on) && low(from.on) && p.on.kind !== from.on.kind;
      if (far > Math.max(reach, both ? JUMP : 0)) {
        if (sloping && here.z > from.z) above = Math.min(above, here.z - from.z);
        continue;
      }
      // Where stairs begin the floor goes on below them: then you take the stairs.
      const score = far + (sloping ? 0 : 1) + (p.on.kind === "rails" ? 1 : 0);
      if (score >= least) continue;
      [best, least] = [{ on: p.on, z: here.z }, score];
    }
    if (best && (above > HEAD || best.on.kind === "way")) return best;
    if (best) return null;
    if (!this.leads(from)) return null;
    const z = this.street(x, y);
    return Math.abs(z - from.z) <= reach && this.open(x, y) ? { on: { kind: "street" }, z } : null;
  }

  /**
   * Whether you can step onto the street from there. Below a hill the street can be as low as a hall deep
   * under the top, so from underground only the first steps of the stairs to the pavement lead out.
   */
  private leads({ on, z }: Stand): boolean {
    if (on.kind === "street" || on.station.rails >= 0 || inCutting(on.station)) return true;
    if (on.kind !== "way" || on.way.kerb === undefined) return false;
    return on.station.ground + on.way.from[2] - z < TOP;
  }

  /** Whether you can stand on the street there: not in a stairwell, nor where stairs are too low. */
  open(x: number, y: number): boolean {
    const [x0, y0, x1, y1] = this.box;
    if (x < x0 || x > x1 || y < y0 || y > y1) return true;
    const street = this.street(x, y);
    return !this.near(x, y).strips.some((p) => {
      if (p.on.kind !== "way" || p.on.way.kerb === undefined) return false;
      const here = this.on(p, x, y);
      if (!here || here.d < 0.3) return false;
      // Deep below a hill they are no hole in the street, however low that lies there.
      if (p.on.station.ground + p.on.way.from[2] - here.z > PIT) return false;
      const up = here.z - street;
      return up < HEAD && up > -PIT;
    });
  }

  /**
   * Somebody on the street who steps onto the first stair, or onto a hall at the level of the street. Down in the cutting
   * of the railway: onto the tracks beside a platform, or up on it.
   */
  enter(x: number, y: number): Stand | null {
    const [x0, y0, x1, y1] = this.box;
    if (x < x0 || x > x1 || y < y0 || y > y1) return null;
    const street = this.street(x, y);
    for (const p of this.near(x, y).strips) {
      const { on } = p;
      if (on.kind === "street" || (on.kind === "way" && on.way.kerb === undefined)) continue;
      const cut = inCutting(on.station);
      if (on.kind === "rails" && !cut) continue;
      const here = this.on(p, x, y);
      if (!here || Math.abs(here.z - street) > (cut && on.kind === "floor" ? 1 : 0.5)) continue;
      if (on.kind === "way" && here.d < 0.12) continue;
      const at = { on, z: here.z };
      if (!this.leads(at)) continue;
      return at;
    }
    return null;
  }

  private blocked(x: number, y: number, z: number): boolean {
    return this.things(x, y, z, BODY).length > 0;
  }
  /** Whether one of these stands on a spot of the floor there. */
  stands(x: number, y: number, z: number, kinds: ReadonlySet<StationThing["kind"]>): boolean {
    return this.things(x, y, z, 0).some((t) => kinds.has(t.kind));
  }
  /** What stands within so many metres of a spot, no more than a few. */
  things(x: number, y: number, z: number, reach: number): Block[] {
    return this.near(x, y).blocks.filter((t) => {
      if (Math.abs(t.z - z) > 1.2) return false;
      const [a, b] = inStation(t.station, x, y);
      return a > t.a[0] - reach && a < t.a[1] + reach && b > t.b[0] - reach && b < t.b[1] + reach;
    });
  }

  /** Whether somebody fits there, with something under both feet. */
  fits(x: number, y: number, from: Stand): Stand | null {
    const at = this.under(x, y, from);
    if (!at) return null;
    if (at.on.kind === "street") return at;
    if (this.blocked(x, y, at.z)) return null;
    for (const [dx, dy] of [
      [BODY, 0],
      [-BODY, 0],
      [0, BODY],
      [0, -BODY],
    ] as const) {
      if (!this.under(x + dx, y + dy, at, 0.9)) return null;
    }
    return at;
  }

  /** One step in a direction. Along a wall you slide on, and a corner stops you. */
  walk(
    x: number,
    y: number,
    from: Stand,
    [ax, ay]: readonly [number, number],
    far: number,
  ): { x: number; y: number; at: Stand } | null {
    for (const turn of TURNS) {
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      const d = far * c;
      const [px, py] = [x + (ax * c - ay * s) * d, y + (ay * c + ax * s) * d];
      const at = this.fits(px, py, from);
      if (at) return { x: px, y: py, at };
    }
    return null;
  }

  /** A free spot on a platform, as close as can be to one on the map. */
  onPlatform(
    station: Station,
    floor: number,
    x: number,
    y: number,
  ): { x: number; y: number; at: Stand } {
    const f = station.floors[floor] as Station["floors"][0];
    const [a, b] = inStation(station, x, y);
    const clamp = (v: number, [lo, hi]: Span) => Math.max(lo + 0.5, Math.min(hi - 0.5, v));
    const at: Stand = { on: { kind: "floor", station, floor }, z: station.ground + f.z };
    const pb = clamp(b, f.b);
    for (let k = 0; k < 60; k++) {
      const off = (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * 0.7;
      const [px, py] = onMap(station, clamp(a + off, f.a), pb);
      const free = this.fits(px, py, at);
      if (free?.on.kind === "floor" && free.on.floor === floor) return { x: px, y: py, at: free };
    }
    const [px, py] = onMap(station, clamp(a, f.a), pb);
    return { x: px, y: py, at };
  }
}

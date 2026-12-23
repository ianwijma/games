/**
 * How the stations of the elevated railway are built over the road. Which plan fits depends on how wide
 * the road is and where there is pavement for the stairs. Plans E1 to E5 of
 * docs/crime-or-die/research/26-stations-metro-and-elevated.md, section 10.
 */
import type { Rng } from "./num";
import { Build, INLAND, inStation, onMap, PLATFORM, SIDES, span, stairLong } from "./stations";
import { heightAt } from "./terrain";
import type { Kerbside, Station, StationPlan, Terrain } from "./types";

/** The height of the rails of an elevated railway above the street. */
export const EXPRESS_HIGH = 7.6;

const HALF = PLATFORM.express.half;
/** From the middle of a line to the edge and the back of a platform beside it. */
const [EDGE, BACK] = [3.6, 7.4];
/** A road needs this much on both sides of the middle for a hall or stairs between the lanes. */
const WIDE = 13.5;

export type Pavement = Pick<Kerbside, "x" | "y" | "dx" | "dy" | "block">;
export interface OverSite {
  base: Pick<Station, "stop" | "line" | "x" | "y" | "dx" | "dy" | "ground">;
  /** Metres from the middle of the road to the kerb, and to the first side street. */
  half: number;
  clear: number;
  /** The pavement next to a spot, `a` metres along the line, on one side. */
  find: (a: number, side: 1 | -1) => Pavement | null;
}

interface Way {
  pavement: Pavement;
  serves: -1 | 0 | 1;
}
interface Plan {
  build: Build;
  exits: Way[];
  rails: number;
  apart: number;
}

class Raiser {
  readonly o = new Build();
  readonly exits: Way[] = [];
  constructor(
    readonly site: OverSite,
    private readonly terrain: Terrain,
  ) {}

  /** How high the street is there, seen from the middle of the station. */
  street(a: number, b: number): number {
    const { base } = this.site;
    return heightAt(this.terrain, ...onMap(base, a, b)) - base.ground;
  }

  /** Stairs along the kerb up to `z`, which end `top` metres from the middle, and a bridge from there. */
  climb(s: 1 | -1, side: 1 | -1, top: number, z: number, to: number, serves: -1 | 0 | 1): boolean {
    // Where the street goes up or down, the stairs are shorter or longer.
    let long = stairLong(z);
    const near = side * (this.site.half + INLAND);
    for (let k = 0; k < 3; k++) long = stairLong(z - this.street(s * (top + long), near));
    const rise = z - this.street(s * (top + long), near);
    if (long < 4 || long > 26 || rise / long > 0.58) return false;
    const p = this.site.find(s * (top + long / 2), side);
    if (!p) return false;
    const { base } = this.site;
    const b = inStation(base, p.x - p.dy * INLAND, p.y + p.dx * INLAND)[1];
    const kerb = this.exits.length;
    this.exits.push({ pavement: p, serves });
    const foot = s * (top + long);
    this.o.way("stairs", [foot, b, this.street(foot, b)], [s * top, b, z], 1.8, kerb);
    const middle = s * (top - 1.5);
    this.o.way("bridge", [middle, b + side * 0.9, z], [middle, side * to, z], 3);
    return true;
  }

  /** A zebra from the pavement to the middle of the road, up to a floor there or just to the street. */
  cross(s: 1 | -1, side: 1 | -1, a: number, to: number, level?: number): boolean {
    const p = this.site.find(s * a, side);
    const b = side * (this.site.half + 1.2);
    if (!p || Math.abs(this.street(s * a, b)) > 1.2) return false;
    const kerb = this.exits.length;
    this.exits.push({ pavement: p, serves: 0 });
    const z = level ?? this.street(s * a, 0) + 0.15;
    this.o.way("crossing", [s * a, b, this.street(s * a, b)], [s * a, side * to, z], 4, kerb);
    return true;
  }

  /** The platforms beside the tracks, with a roof over a part of them. */
  platforms(z: number, roof: [number, number], taken: (a: number) => boolean) {
    for (const side of SIDES) {
      this.o.floor("platform", [-HALF, HALF], span(side * EDGE, side * BACK), z);
      this.o.thing("roof", roof, span(side * (EDGE + 0.5), side * (BACK + 0.2)), z + 3.2);
      this.o.row(
        "column",
        side * (BACK - 0.7),
        [roof[0] + 1.5, roof[1] - 1.5],
        9,
        z,
        [0.3, 0.3],
        (a) => !taken(a),
      );
      for (const a of [-27, -9, 9, 27]) {
        if (!taken(a + 3)) this.o.put("bench", a + 3, side * (BACK - 0.6), z, 2.6, 0.7);
      }
      this.o.put("board", side * (HALF - 3), side * (BACK - 0.25), z, 2.6, 0.3);
    }
  }
}

/** E1 and its brother with a bridge over the trains. */
function straight(r: Raiser, bridge: boolean): Plan | null {
  const { o } = r;
  const z = EXPRESS_HIGH + PLATFORM.express.high;
  let count = 0;
  for (const side of SIDES) {
    // The two stairs do not mirror each other, so both start where you would look for them.
    if (r.climb(side, side, 12, z, BACK - 0.6, bridge ? 0 : side)) count++;
  }
  if (count === 0 || (!bridge && count < 2)) return null;
  for (const w of o.ways.filter((v) => v.kind === "bridge")) {
    const b = (w.from[1] + w.to[1]) / 2;
    o.put("gates", w.from[0], b, z, 2.8, 1.2);
  }
  if (bridge) {
    const [from, to, over] = [-12.4, -12.4 - stairLong(4), z + 4];
    for (const side of SIDES) {
      o.way("stairs", [from, side * 6.4, z], [to, side * 6.4, over], 1.6);
    }
    o.way("bridge", [to - 1.5, -BACK, over], [to - 1.5, BACK, over], 3);
    r.platforms(z, [-9, 33], (a) => a < -11 && a > to - 3);
  } else {
    r.platforms(z, [-30, 30], () => false);
  }
  return { build: o, exits: r.exits, rails: EXPRESS_HIGH, apart: 1.9 };
}

/** E2: the hall stands on the street under the tracks, with a zebra to the pavements. */
function streetHall(r: Raiser): Plan | null {
  const { o, site } = r;
  if (site.half < WIDE || site.clear < 34) return null;
  // The hall is level, so the road has to be nearly level too.
  if (Math.abs(r.street(22, 0) - r.street(-22, 0)) > 0.8) return null;
  const z = EXPRESS_HIGH + PLATFORM.express.high;
  const long = stairLong(z);
  for (const s of SIDES) for (const side of SIDES) r.cross(s, side, 24.4, BACK - 1, 0.1);
  if (r.exits.length < 2) return null;
  o.floor("hall", [-22, 22], [-BACK, BACK], 0.1);
  for (const s of SIDES) {
    o.floor("refuge", span(s * 21.98, s * 26.6), [-BACK, BACK], 0.1);
    o.thing("gates", [s * 8 - 0.7, s * 8 + 0.7], [-2.75, 2.75], 0.1);
    for (const side of SIDES) {
      o.way("stairs", [s * 3, side * 6.4, 0.1], [s * (3 + long), side * 6.4, z], 1.6);
      o.thing("fence", [s * 8 - 0.1, s * 8 + 0.1], span(side * 2.75, side * 5.5), 0.1);
    }
    o.put("machine", s * 11, 4.6, 0.1, 2.4, 0.9);
    o.put("board", s * 11, -5, 0.1, 2.6, 0.3);
  }
  o.put("kiosk", 0, 0, 0.1, 5, 2.6);
  r.platforms(z, [-32, 32], (a) => Math.abs(a) > 12 && Math.abs(a) < 23);
  return { build: o, exits: r.exits, rails: EXPRESS_HIGH, apart: 1.9 };
}

/** E4: one platform between the tracks, with stairs at both ends that stand between the lanes. */
function middle(r: Raiser): Plan | null {
  const { o, site } = r;
  if (site.half < WIDE || site.clear < 52) return null;
  const z = EXPRESS_HIGH + PLATFORM.express.high;
  for (const s of SIDES) for (const side of SIDES) r.cross(s, side, 47, 3.4);
  const ends = SIDES.filter((s) => o.ways.some((w) => w.kind === "crossing" && w.from[0] * s > 0));
  if (ends.length === 0) return null;
  o.floor("platform", [-HALF, HALF], [-4, 4], z);
  for (const s of ends) {
    const low = r.street(s * 47, 0) + 0.15;
    const long = stairLong(z - low);
    o.floor("refuge", span(s * 39.98, s * 50), [-4, 4], low);
    o.way("stairs", [s * 40, 0, low], [s * (40 - long), 0, z], 3);
    o.put("gates", s * 42, 0, low, 1.4, 5.4);
    o.put("machine", s * 44.6, 3.2, low, 2.4, 0.9);
    o.put("board", s * 44.6, -3.5, low, 2.6, 0.3);
  }
  o.thing("roof", [-34, 34], [-3.4, 3.4], z + 3.2);
  o.row("column", 0, [-15, 15], 7.5, z, [0.4, 0.4], (a) => Math.abs(a) > 4);
  o.put("kiosk", 0, 0, z, 5, 2.4);
  for (const a of [-11, 11]) o.put("bench", a, 0, z, 2.6, 1.2);
  return { build: o, exits: r.exits, rails: EXPRESS_HIGH, apart: 5.7 };
}

/** E5: a hall one floor up, under the tracks. The railway lies a bit higher here, or trucks get stuck. */
function hallBelow(r: Raiser): Plan | null {
  const { o } = r;
  const rails = EXPRESS_HIGH + 1.3;
  const [z, hall] = [rails + PLATFORM.express.high, rails - 3];
  for (const s of SIDES) for (const side of SIDES) r.climb(s, side, 12, hall, 8.6, 0);
  if (r.exits.length < 2) return null;
  o.floor("hall", [-12, 12], [-9, 9], hall);
  const long = stairLong(z - hall);
  for (const s of SIDES) {
    o.thing("gates", [s * 7.4 - 0.7, s * 7.4 + 0.7], [-2.75, 2.75], hall);
    for (const side of SIDES) {
      o.way("stairs", [s, side * 6.4, hall], [s * (1 + long), side * 6.4, z], 1.6);
      o.thing("fence", [s * 7.4 - 0.1, s * 7.4 + 0.1], span(side * 2.75, side * 5.5), hall);
    }
    o.put("machine", s * 10, 3.6 * s, hall, 0.9, 2.2);
  }
  o.put("board", 0, 8.7, hall, 2.6, 0.3);
  o.put("kiosk", 0, 0, hall, 5, 2.6);
  r.platforms(z, [-28, 28], (a) => Math.abs(a) < 12);
  return { build: o, exits: r.exits, rails, apart: 1.9 };
}

/** How often each comes up: on a narrow road, and on a wide one. */
const OFTEN: Partial<Record<StationPlan, [narrow: number, wide: number]>> = {
  straight: [1, 0.6],
  footbridge: [0.9, 0.7],
  "street-hall": [0, 1.4],
  middle: [0, 3],
  "hall-below": [1.3, 0.9],
};

/** One elevated station, and the spots on the pavement where its stairs and zebras come out. */
export function raiseStation(
  site: OverSite,
  terrain: Terrain,
  rng: Rng,
  before: StationPlan | undefined,
): { station: Station; exits: Way[] } | null {
  // On a steep bit of road no level platform fits.
  const flat = new Raiser(site, terrain);
  for (const a of [-45, -22, 0, 22, 45]) {
    for (const b of [-1, 0, 1]) {
      if (Math.abs(flat.street(a, b * (site.half + 1.5))) > 3) return null;
    }
  }
  const make: Partial<Record<StationPlan, () => Plan | null>> = {
    straight: () => straight(new Raiser(site, terrain), false),
    footbridge: () => straight(new Raiser(site, terrain), true),
    "street-hall": () => streetHall(new Raiser(site, terrain)),
    middle: () => middle(new Raiser(site, terrain)),
    "hall-below": () => hallBelow(new Raiser(site, terrain)),
  };
  const order = (Object.keys(make) as StationPlan[])
    .map((plan) => {
      const often = (OFTEN[plan] as [number, number])[site.half < WIDE ? 0 : 1];
      return { plan, score: rng.next() / Math.max(0.001, plan === before ? often * 0.08 : often) };
    })
    .sort((a, b) => a.score - b.score);
  for (const { plan } of order) {
    const made = make[plan]?.();
    if (!made) continue;
    const { floors, ways, things } = made.build;
    const { rails, apart, exits } = made;
    const station: Station = { ...site.base, plan, look: 0, rails, apart, floors, ways, things };
    return { station, exits };
  }
  return null;
}

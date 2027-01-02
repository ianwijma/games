/**
 * The water that boats sail on (row 467): waves that follow from the weather and the clock of the room, so every page has the
 * same ones without anything over the wire, and the wakes that boats leave behind, which push whoever crosses them. Behind the
 * shore, in rivers and in harbours it is nearly flat. See docs/crime-or-die/boats.md. No screen and no dice.
 */
import { afloat, bobs, type Float, type Hull, hullOf, type Wind, wakeOf } from "../drive/boat";
import { type Car, STEP } from "../drive/car";
import { ON_ROUND, vehicleOf } from "../drive/vehicles";
import { type KnownLand, type Lands, landsOf } from "../map/lands";
import { squareKey } from "../map/num";
import type { City } from "../map/types";
import type { Weather } from "../sky/weather";
import { CRAFT, type Sailing } from "../traffic/ferries";
import type { Rounder } from "../traffic/rounds";

const { abs, atan2, cos, exp, floor, hypot, max, min, sin, sqrt } = Math;
const G = 9.81;
const TAU = Math.PI * 2;

// --- Waves ---

/** A few long waves over each other: how high, how long, and which way, compared with the biggest of them. */
const PARTS = [
  [1, 1, 0],
  [0.62, 0.63, 0.42],
  [0.48, 1.42, -0.33],
  [0.3, 0.41, -0.8],
] as const;
/**
 * Where they run to: with the wind (row 481). They cannot turn themselves: one degree would move a wave far from the middle of the
 * map by five of its own lengths. So there is a fan of the same waves in fixed directions, so many radians apart, and only the two
 * closest to the wind are not flat. Then nothing jumps, because only heights change.
 */
const [WAY, FAN, APART_BY] = [0.47, 7, Math.PI / 9] as const;
const MIDDLE = (FAN - 1) / 2;
/** Metres from one top to the next: in a breeze, and in a storm. */
const APART = [11, 17] as const;
/** Metres from the lowest to the highest spot in a storm, and with how much of that the long waves begin. */
const [STORM, BREEZE] = [0.8, 0.35] as const;
/** Metres per second that the wind of a storm blows. And how much harder it feels out at sea than the clouds go. */
const [BLOWS, OPEN] = [6.7, 1.5] as const;

export interface Swell {
  /** Radians per metre along x and y, and per second. */
  kx: number;
  ky: number;
  om: number;
  at: number;
}
/** Always the same waves. Only how high they are changes, or the whole sea would jump when the wind does. */
export const SWELLS: readonly Swell[] = Array.from({ length: FAN }, (_, d) =>
  APART.flatMap((apart, set) =>
    PARTS.map(([, wide, off], n) => {
      const k = TAU / (apart * wide);
      // Long waves run faster than short ones. That is what makes a sea look like one.
      const way = WAY + off + (d - MIDDLE) * APART_BY;
      const at = n * 1.9 + set * 0.7 + (d - MIDDLE) * 2.3;
      return { kx: k * cos(way), ky: k * sin(way), om: sqrt(G * k), at };
    }),
  ),
).flat();
/** The most of them that are not flat at one moment: those of two directions. */
export const MOST_SWELLS = PARTS.length * APART.length * 2;
/** How high all waves together are in this weather, in metres, and which way they run. */
export function sizeOf({ wind, swell = wind }: Pick<Weather, "wind" | "swell">): number {
  return STORM * min(1, hypot(swell[0], swell[1]) / BLOWS) ** 0.9;
}
export const wayOf = ({ wind, swell = wind }: Pick<Weather, "wind" | "swell">): number =>
  atan2(swell[1], swell[0]);
/** Of every one of `SWELLS` how high it is, in metres. */
export function heightsOf(size: number, way: number = WAY): number[] {
  const long = min(1, max(0, (size - BREEZE) / (STORM - BREEZE)));
  const sets = [min(size, BREEZE) * (1 - long), STORM * long];
  // Further round than the fan goes they stay as they are.
  const at = min(FAN - 1, max(0, MIDDLE + (way - WAY) / APART_BY));
  return Array.from({ length: FAN }, (_, d) => {
    const off = abs(at - d);
    // Together two of them are as high as one alone, wherever in between the wind is.
    const much = off >= 1 ? 0 : cos((off * Math.PI) / 2);
    return sets.flatMap((s) => PARTS.map(([high]) => s * high * 0.29 * much));
  }).flat();
}

// --- Shelter ---

/** What is left of the waves right at the shore, in a river and in a harbour, and metres from the shore where all of them are. */
const [LEFT, FULL] = [0.08, 75] as const;
const CELL = 60;
/** What is left of the waves so many metres out of the shore. */
function out(metres: number): number {
  const t = min(1, max(0, metres / FULL));
  return LEFT + (1 - LEFT) * t * t * (3 - 2 * t);
}

/** Where it is open sea, and where the land keeps the waves away. */
export class Shelter {
  /** Pieces of the shores by the cells they are close to. */
  private readonly cells = new Map<number, number[]>();
  private readonly shores: { shore: ArrayLike<number>; box: [number, number, number, number] }[] =
    [];
  /**
   * The other lands. Who of them says how far its shore is (`offShore`) is asked, however long its coast. For one that only has its shores they
   * are filed here, from the moment that somebody sails there. That one counts from their middle.
   */
  private readonly lands: Lands;
  private readonly many: number;
  private readonly there = new Map<KnownLand, Shelter>();
  constructor(city: { readonly islands: readonly { readonly shore: ArrayLike<number> }[] }) {
    this.lands = landsOf(city);
    this.many = this.lands.all.length;
    for (const { shore } of city.islands) {
      const box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
      for (let i = 0; i < shore.length; i += 2) {
        const [x, y] = [shore[i] as number, shore[i + 1] as number];
        const j = (i + 2) % shore.length;
        const piece = [x, y, shore[j] as number, shore[j + 1] as number];
        this.file(piece);
        [box[0], box[1]] = [min(box[0], x), min(box[1], y)];
        [box[2], box[3]] = [max(box[2], x), max(box[3], y)];
      }
      this.shores.push({ shore, box });
    }
  }
  /** Another land came after this was made, so what it remembers of the sea there is not true any more. */
  get isOld(): boolean {
    return this.many !== this.lands.all.length;
  }
  private file([ax = 0, ay = 0, bx = 0, by = 0]: number[]) {
    const cell = (v: number) => floor(v / CELL);
    for (let i = cell(min(ax, bx) - FULL); i <= cell(max(ax, bx) + FULL); i++) {
      for (let j = cell(min(ay, by) - FULL); j <= cell(max(ay, by) + FULL); j++) {
        const key = squareKey(i, j);
        const list = this.cells.get(key) ?? [];
        if (list.length === 0) this.cells.set(key, list);
        list.push(ax, ay, bx, by);
      }
    }
  }
  /** Inside the line of a shore: on land, on a river or in a harbour. */
  private inland(x: number, y: number): boolean {
    return this.shores.some(({ shore, box }) => {
      if (x < box[0] || x > box[2] || y < box[1] || y > box[3]) return false;
      let inside = false;
      for (let i = 0, j = shore.length - 2; i < shore.length; j = i, i += 2) {
        const [ax, ay] = [shore[i] as number, shore[i + 1] as number];
        const [bx, by] = [shore[j] as number, shore[j + 1] as number];
        if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
      }
      return inside;
    });
  }
  private exactly(x: number, y: number): number {
    const known = this.lands.at(x, y);
    if (known) {
      const off = known.offShore(x, y);
      if (off !== null) return out(off);
      const { middle } = known.land;
      const own =
        this.there.get(known) ??
        new Shelter({ islands: known.plan.shores.map((shore) => ({ shore })) });
      this.there.set(known, own);
      return own.exactly(x - middle.x, y - middle.y);
    }
    if (this.inland(x, y)) return LEFT;
    const near = this.cells.get(squareKey(floor(x / CELL), floor(y / CELL)));
    if (!near) return 1;
    let least = FULL * FULL;
    for (let k = 0; k < near.length; k += 4) {
      const [ax, ay] = [near[k] as number, near[k + 1] as number];
      const [ex, ey] = [(near[k + 2] as number) - ax, (near[k + 3] as number) - ay];
      const long = ex * ex + ey * ey || 1;
      const t = min(1, max(0, ((x - ax) * ex + (y - ay) * ey) / long));
      least = min(least, (x - ax - ex * t) ** 2 + (y - ay - ey * t) ** 2);
    }
    return out(sqrt(least));
  }

  private readonly known = new Map<number, number>();
  /** The same on a grid, so the picture and the boats agree. From `LEFT` at the shore to 1. */
  corner(i: number, j: number): number {
    const key = squareKey(i, j);
    const old = this.known.get(key);
    if (old !== undefined) return old;
    if (this.known.size > 2e4) this.known.clear();
    const much = this.exactly(i * GRID, j * GRID);
    this.known.set(key, much);
    return much;
  }
  at(x: number, y: number): number {
    const [gx, gy] = [x / GRID, y / GRID];
    const [i, j] = [floor(gx), floor(gy)];
    const [u, v] = [gx - i, gy - j];
    const top = this.corner(i, j) * (1 - u) + this.corner(i + 1, j) * u;
    const low = this.corner(i, j + 1) * (1 - u) + this.corner(i + 1, j + 1) * u;
    return top * (1 - v) + low * v;
  }
}
/** Metres between two points of that grid. */
export const GRID = 12;

// --- Wakes ---

export interface Crest {
  x: number;
  y: number;
  /** Across the way it went. */
  nx: number;
  ny: number;
  high: number;
  /** Metres from one top to the next, from the middle of the boat to where it begins, and how fast it runs outwards. */
  apart: number;
  from: number;
  runs: number;
  born: number;
  /** How fast the boat went, and how wide it is: for the white water right behind it. */
  v: number;
  wide: number;
  /** The one that this boat left before this. None: here it begins, or the boat flew. */
  before: Crest | null;
}
/** Seconds that a wake stays, and metres between two of its points. */
export const [LASTS, EVERY] = [15, 1.5] as const;
/** How much of a wake is left after so many seconds. */
export const fades = (t: number): number => (1 + t) ** -0.35 * min(1, (LASTS - t) / 4);
/** Metres from its middle that a wake still does something. */
const REACH = 38;
/** Slower than this a boat leaves nothing behind, in metres per second. */
const SLOW = 1;

/** Something that sails: a boat of its own, or one on its round. */
interface Sailor {
  x: number;
  y: number;
  dir: number;
  vx: number;
  vy: number;
  wide: number;
}
function crestOf(b: Sailor, hull: Hull, every: number, now: number): Crest | null {
  const [c, s] = [cos(b.dir), sin(b.dir)];
  const v = b.vx * c + b.vy * s;
  if (abs(v) < SLOW) return null;
  const way = atan2(b.vy, b.vx);
  return {
    ...{ x: b.x - c * hull.line * 0.4, y: b.y - s * hull.line * 0.4 },
    // Of a long ship they lie further apart, so each does as much more.
    ...{ nx: -sin(way), ny: cos(way), high: wakeOf(hull, v) * (every / EVERY) ** 0.5 },
    ...{ apart: 1.8 + min(9, hull.line) * 0.22, runs: 1.1 + min(12, hull.line) * 0.07 },
    ...{ born: now, from: b.wide / 3, v: abs(v), wide: b.wide, before: null },
  };
}

/** Metres round whoever plays where boats leave a wake, seconds between two looks at those on a round, and how many stay. */
const [NEAR, LOOKS, MOST] = [170, 0.2, 1400] as const;

export class Sea {
  private made: Shelter | null = null;
  /** Made when the first boat asks. */
  get shelter(): Shelter {
    if (!this.made || this.made.isOld) this.made = new Shelter(this.city);
    return this.made;
  }
  readonly crests: Crest[] = [];
  /** Where every wake is now, right behind its boat. That is only to look at: in the next step they are gone. */
  readonly tips: Crest[] = [];
  /** What the weather makes of it, and how hard it blows out there. */
  size = 0;
  way: number = WAY;
  heights = heightsOf(0);
  /** Those that are not flat now, by their number in `SWELLS`. */
  awake: number[] = [];
  wind: Wind = [0, 0];
  /** The same in the city, and without gusts: for who says what the weather is like. */
  air: Wind = [0, 0];
  now = 0;
  private readonly trails = new Map<object | string, { x: number; y: number; last: Crest }>();
  private looked = -1;

  constructor(private readonly city: Pick<City, "islands">) {}

  /** The weather of this moment. */
  blows(weather: Weather) {
    const [size, way] = [sizeOf(weather), wayOf(weather)];
    if (abs(size - this.size) > 0.001 || abs(way - this.way) > 0.002) {
      [this.size, this.way, this.heights] = [size, way, heightsOf(size, way)];
      this.awake = this.heights.flatMap((high, n) => (high > 0 ? [n] : []));
    }
    this.wind = [weather.wind[0] * OPEN, weather.wind[1] * OPEN];
    this.air = weather.swell ?? weather.wind;
  }

  /** How high the waves of the weather are there, before land takes something off them. */
  private swell(x: number, y: number): number {
    let sum = 0;
    const { heights, now } = this;
    for (const n of this.awake) {
      const high = heights[n] as number;
      const w = SWELLS[n] as Swell;
      sum += high * sin(w.kx * x + w.ky * y - w.om * now + w.at);
    }
    return sum;
  }
  /** How high the water is round a boat. Its own wake never lifts it: that is behind it. */
  round(b: Sailor & { long: number }): (x: number, y: number) => number {
    const reach = REACH + b.long / 2;
    const near = this.crests.filter((k) => abs(k.x - b.x) < reach && abs(k.y - b.y) < reach);
    const open = this.shelter.at(b.x, b.y);
    const { now } = this;
    return (x, y) => {
      let sum = this.swell(x, y) * open;
      for (const k of near) {
        const [ex, ey] = [x - k.x, y - k.y];
        const along = ex * k.ny - ey * k.nx;
        if (abs(along) > EVERY * 2.2) continue;
        const t = now - k.born;
        const out = abs(ex * k.nx + ey * k.ny) - k.from - k.runs * t;
        if (abs(out) > k.apart * 1.7) continue;
        const part = out / k.apart;
        const much = k.high * 0.56 * exp(-((along / EVERY) ** 2)) * fades(t);
        sum += much * cos(part * TAU) * exp(-1.3 * part * part);
      }
      return sum;
    };
  }
  /** How hard it blows there: hardly behind the houses. `least`: which part of it is left there at least. */
  windAt(x: number, y: number, least = 0): Wind {
    const open = max(least, this.shelter.at(x, y));
    return [this.wind[0] * open, this.wind[1] * open];
  }

  /** What this one leaves behind. `who`: the boat itself, or the name of its round. */
  private trail(who: object | string, b: Sailor, hull: Hull) {
    const old = this.trails.get(who);
    // Something long has a longer wake with as many points.
    const every = EVERY * max(1, min(3, hull.line / 10));
    const last = crestOf(b, hull, every, this.now);
    const far = old ? hypot(b.x - old.x, b.y - old.y) : Number.POSITIVE_INFINITY;
    if (!last) {
      if (far > every) this.trails.delete(who);
      return;
    }
    if (old && far < every * 4) last.before = old.last;
    if (far < every) {
      this.tips.push(last);
      return;
    }
    this.trails.set(who, { x: b.x, y: b.y, last });
    this.crests.push(last);
  }

  /**
   * One step: old wakes go, and every boat close to whoever plays leaves some more behind. `rounds`: who sails a round there.
   * `bobbing`: those that nobody steers on this device, and that somebody can see. They only go up and down.
   */
  step(
    time: number,
    boats: readonly (Car & { float?: Float })[],
    near: (x: number, y: number, far: number) => boolean,
    rounds: () => readonly Rounder[],
    steered: (car: Car) => boolean,
    ferries: readonly Sailing[] = [],
  ) {
    // Another day, or the owner's device went on from a save.
    if (time < this.now - 1 || time > this.now + 5) {
      this.crests.length = 0;
      this.trails.clear();
      this.looked = -1;
    }
    this.now = time;
    const { crests, now } = this;
    let old = max(0, crests.length - MOST);
    while (old < crests.length && now - (crests[old] as Crest).born > LASTS) old++;
    // Nothing may hold on to what is gone, or a boat would keep all it ever left behind.
    for (const k of crests.splice(0, old)) k.before = null;
    this.tips.length = 0;
    for (const b of boats) {
      if (!near(b.x, b.y, NEAR)) continue;
      const hull = hullOf(b.vehicle);
      if (!steered(b)) {
        b.float ??= afloat();
        bobs(b, b.float, STEP, this.round(b));
      }
      if ((b.float?.air ?? 0) > 0) this.trails.delete(b);
      else this.trail(b, b, hull);
    }
    if (now - this.looked < LOOKS) return;
    this.looked = now;
    for (const [who, { last }] of this.trails) if (now - last.born > LASTS) this.trails.delete(who);
    for (const r of rounds()) {
      if (!r.boat || !near(r.x, r.y, NEAR)) continue;
      const dir = atan2(r.dy, r.dx);
      const vehicle = vehicleOf(ON_ROUND[r.boat] ?? "debtor");
      const moves = { x: r.x, y: r.y, dir, vx: r.dx * r.v, vy: r.dy * r.v };
      this.trail(r.id, { ...moves, wide: vehicle.wide }, hullOf(vehicle));
    }
    const ferry = vehicleOf(CRAFT.name);
    for (const { n, x, y, dir, v } of ferries) {
      if (abs(v) < 1 || !near(x, y, NEAR)) continue;
      // It never turns round: on the way back its other end is the bow.
      const moves = { x, y, dir: v < 0 ? dir + Math.PI : dir, vx: cos(dir) * v, vy: sin(dir) * v };
      this.trail(`ferry:${n}`, { ...moves, wide: ferry.wide }, hullOf(ferry));
    }
  }
}

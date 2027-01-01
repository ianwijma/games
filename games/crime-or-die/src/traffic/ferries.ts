/**
 * The ferries of a city (rows 493 to 495). They sail by a timetable, so where one is follows from the clock alone: every device
 * works it out by itself, for any moment. What stands on its deck is told in metres of that deck, and never slides or lags behind.
 * It has two bows and never turns round: `dir` looks from the first landing to the second one, also on the way back.
 * See docs/crime-or-die/ferry.md. No screen.
 */
import type { Point } from "../map/extras";
import type { End, Sails } from "../map/journey";
import { SAILS, STRAIGHT } from "../map/landings";
import { ferriesOf } from "../map/quays";
import type { Ferry } from "../map/quays/kinds";
import type { City } from "../map/types";

/** Metres of the ship, and from the water to the deck with the cars. */
export const CRAFT = { long: 62, wide: 17, deck: 1.2, name: "godmother" } as const;
/** Its colour on signs and for a trip, with white letters on it. On the sea of a map that would be hard to see: there it is `FOAM`. */
export const LIVERY = [28, 158, 158] as const;
export const FOAM = [236, 242, 250] as const;
/** Metres between the ship and the front of a landing. Its ramp lies over that: so long, half as wide, and seconds to come down. */
const GAP = 1;
export const RAMP = { long: 8, half: 7.8, takes: 3 } as const;
/** How far the ramp at each end is down, from 0 to 1, that of the first landing first. */
export function rampsOf({ at, left }: Pick<Sailing, "at" | "left">): [number, number] {
  if (at === null) return [0, 0];
  const down = Math.max(0, Math.min(1, left / RAMP.takes, (LIES - left) / RAMP.takes));
  return at === 0 ? [down, 0] : [0, down];
}
/** Metres per second that it gets faster in every second, and slower again before it is there. */
const GAIN = 2;
/** Seconds that it lies at a landing, and between two of them at most. */
export const [LIES, WAITS] = [35, 135] as const;
/** Metres that one keeps to the right of the middle, so two can pass, and over how many metres it gets there. */
const [ASIDE, SWERVES] = [18, 260] as const;
/** Metres before a bend where it begins to turn, and after it where it is done. */
const ROUND = STRAIGHT / 2;
/** It lies in line with its way so many metres before and behind its middle. */
const LOOKS = 14;

/** Where one is, and what it does. */
export interface Sailing {
  /** Which one of the line. */
  n: number;
  x: number;
  y: number;
  dir: number;
  /** Metres per second towards the second landing. Below 0 on the way back. */
  v: number;
  /** The landing where it lies now, or null at sea. And the one it goes to next. */
  at: 0 | 1 | null;
  to: 0 | 1;
  /** Seconds until it leaves, or until it is there. */
  left: number;
}
export type Pose = Pick<Sailing, "x" | "y" | "dir">;
export interface Shifted {
  x: number;
  y: number;
  /** Radians. */
  turned: number;
}
/** What a message says about somebody or something: where it was at the moment `t`, and how high. */
export interface Told {
  t: number;
  x: number;
  y: number;
  h: number;
  dir: number;
  vx?: number;
  vy?: number;
}

/** Seconds from the one landing to the other, and how far it is after so many of them. Slowly off, and as slowly in again. */
function sailTime(metres: number): number {
  const top = Math.min(SAILS, Math.sqrt(metres * GAIN));
  return metres / top + top / GAIN;
}
function sailed(metres: number, seconds: number): number {
  const top = Math.min(SAILS, Math.sqrt(metres * GAIN));
  const ramp = top / GAIN;
  const all = metres / top + ramp;
  const t = Math.max(0, Math.min(all, seconds));
  /** Metres in the first seconds: the speed goes up like an S. */
  const start = (s: number) => {
    const u = s / ramp;
    return top * ramp * (u ** 3 - u ** 4 / 2);
  };
  if (t < ramp) return start(t);
  if (t > all - ramp) return metres - start(all - t);
  return start(ramp) + top * (t - ramp);
}
const ease = (t: number) => {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
};

/** A line of points, with the metres up to each. */
class Track {
  private readonly at: number[] = [0];
  readonly long: number;
  constructor(readonly points: readonly Point[]) {
    const { at } = this;
    for (let k = 1; k < points.length; k++) {
      at.push((at[k - 1] as number) + far(points[k - 1] as Point, points[k] as Point));
    }
    this.long = at[at.length - 1] as number;
  }
  /**
   * The same way with round bends: every spot is the average of what lies up to `ROUND` metres before and after it. So a turn of any
   * angle is spread evenly over that. At a landing it stays straight: the first bend is twice as far out.
   */
  round(): Track {
    const { long } = this;
    const many = Math.ceil(long / 8);
    const points = Array.from({ length: many + 1 }, (_, k): Point => {
      const s = (long * k) / many;
      const wide = Math.min(ROUND, s, long - s);
      let [x, y] = [0, 0];
      const parts = 120;
      for (let n = -parts; n <= parts; n++) {
        const [px, py] = this.spot(s + (wide * n) / parts);
        [x, y] = [x + px, y + py];
      }
      return [x / (parts * 2 + 1), y / (parts * 2 + 1)];
    });
    return new Track(points);
  }
  spot(s: number): Point {
    const { at, points } = this;
    let [lo, hi] = [0, at.length - 1];
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if ((at[mid] as number) <= s) lo = mid;
      else hi = mid;
    }
    const [p, q] = [points[lo] as Point, points[hi] as Point];
    const [s0, s1] = [at[lo] as number, at[hi] as number];
    const t = s1 > s0 ? (s - s0) / (s1 - s0) : 0;
    return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  }
}
const far = (p: Point, q: Point) => Math.hypot(q[0] - p[0], q[1] - p[1]);

/** One line: the ferries between two landings, with a timetable of their own. Every ship has a number that no ship of another line has. */
export class FerryLine {
  /** How many there are, seconds between two of them, and seconds of a whole round. */
  readonly many: number;
  readonly every: number;
  readonly cycle: number;
  /** Seconds of one crossing, and metres. */
  readonly takes: number;
  readonly long: number;
  /** What each landing is called, and where who comes on foot waits. */
  readonly ends: readonly [End, End];
  private readonly track: Track;

  constructor(
    readonly ferry: Ferry,
    /** The number of its first ship. */
    readonly first: number,
    { islands }: Pick<City, "islands">,
    private readonly gone: ReadonlySet<number>,
  ) {
    this.track = new Track(ferry.path).round();
    this.long = this.track.long - (CRAFT.long + GAP * 2);
    this.takes = sailTime(this.long);
    this.cycle = (this.takes + LIES) * 2;
    this.many = Math.max(1, Math.ceil(this.cycle / WAITS));
    this.every = this.cycle / this.many;
    const isFar = ferry.landings.some((l) => islands[l.island]?.far);
    const ends = ferry.landings.map(({ island, stop: [x, y] }, e) => {
      // Of two landings on one island each has a name that says where it goes.
      const [own, other] = [islands[island], islands[ferry.landings[1 - e]?.island ?? -1]];
      const name = isFar && !own?.far ? `Ferry to ${other?.name}` : `${own?.name} landing`;
      return { island, name, x, y };
    });
    this.ends = ends as [End, End];
  }
  /** Whether a ship sails on this line. */
  has(n: number): boolean {
    return n >= this.first && n < this.first + this.many;
  }
  /** How many of its ships somebody took. */
  get missing(): number {
    return [...this.gone].filter((n) => this.has(n)).length;
  }

  /** So many metres from the first landing. `side`: 1 on the way there, -1 on the way back. */
  private pose(s: number, side: 1 | -1): Pose {
    const { track, long } = this;
    const first = CRAFT.long / 2 + GAP;
    const spot = (o: number): Point => {
      const at = first + o;
      const [p, q] = [track.spot(at - LOOKS), track.spot(at + LOOKS)];
      const gap = far(p, q) || 1;
      // Not right away, or it would already lie a bit askew at the landing.
      const aside = (metres: number) => ease((metres - LOOKS) / SWERVES);
      const off = side * ASIDE * aside(o) * aside(long - o);
      const [x, y] = track.spot(at);
      return [x - ((q[1] - p[1]) / gap) * off, y + ((q[0] - p[0]) / gap) * off];
    };
    const [x, y] = spot(s);
    const [p, q] = [spot(s - LOOKS), spot(s + LOOKS)];
    return { x, y, dir: Math.atan2(q[1] - p[1], q[0] - p[0]) };
  }

  /** Where one of them is at a moment. The time is in seconds. */
  at(n: number, now: number): Sailing {
    const { cycle, takes, long } = this;
    const phase = (((now + (n - this.first) * this.every) % cycle) + cycle) % cycle;
    const isBack = phase >= takes + LIES;
    const t = isBack ? phase - takes - LIES : phase;
    const [here, there] = isBack ? ([1, 0] as const) : ([0, 1] as const);
    const side = isBack ? -1 : 1;
    const along = (seconds: number) => {
      const s = sailed(long, seconds - LIES);
      return isBack ? long - s : s;
    };
    const s = along(t);
    if (t < LIES) return { n, ...this.pose(s, side), v: 0, at: here, to: there, left: LIES - t };
    const v = (along(t + 0.05) - along(t - 0.05)) / 0.1;
    return { n, ...this.pose(s, side), v, at: null, to: there, left: takes + LIES - t };
  }
  /** The numbers of those that sail by the timetable now. */
  private get sailing(): number[] {
    const { first, many, gone } = this;
    return Array.from({ length: many }, (_, k) => first + k).filter((n) => !gone.has(n));
  }
  all(now: number): Sailing[] {
    return this.sailing.map((n) => this.at(n, now));
  }
  /** Its way from the front of the first landing to that of the second, for a map. */
  get way(): readonly Point[] {
    return this.track.points;
  }
  /** For who plans a trip. Whoever comes when its ramp goes up is too late. */
  get sails(): Sails {
    const { ends, every, cycle: round, takes } = this;
    const comes = [0, LIES + takes] as const;
    const leaves = [LIES - RAMP.takes, LIES * 2 + takes - RAMP.takes] as const;
    const path = Float32Array.from(this.way.flat());
    return { ends, path, every, round, comes, leaves };
  }
  /** For who waits at a landing: whether one lies there, how long until it leaves or until it comes in, and until the one after it. */
  next(landing: 0 | 1, now: number): { here: boolean; seconds: number; after: number } {
    const [left, next] = this.leaves(landing, now);
    // Not when its ramp goes up already.
    if (left > RAMP.takes && left <= LIES) return { here: true, seconds: left, after: next - left };
    // Then it is about the one after it.
    const passed = left <= RAMP.takes ? left + 0.01 : 0;
    const [first, second] = this.leaves(landing, now + passed);
    const comes = Math.max(0, first + passed - LIES);
    return { here: false, seconds: comes, after: comes + second - first };
  }
  /** Seconds until one leaves from this landing, and until the one after it. It can lie there already. */
  leaves(landing: 0 | 1, now: number): [first: number, next: number] {
    const { every, takes, cycle } = this;
    const first = LIES + (landing === 1 ? takes + LIES : 0);
    // One by one: with one of them gone there is a hole.
    const all = this.sailing.map((n) => {
      return (((first - now - (n - this.first) * every) % cycle) + cycle) % cycle;
    });
    const [left = Infinity, next = left + cycle] = all.sort((a, b) => a - b);
    return [left, next];
  }
}

/** All the ferries of a city, line by line. */
export class Ferries {
  /** The one between two islands with bridges comes first, when there is one. */
  readonly lines: readonly FerryLine[];
  /** How many ships there are on all lines together. Their numbers run from 0 to that. */
  readonly many: number;
  /** Those that somebody took the wheel of: they do not sail by the timetable now. */
  readonly taken = new Set<number>();

  constructor(city: City) {
    let many = 0;
    this.lines = ferriesOf(city).map((ferry) => {
      const line = new FerryLine(ferry, many, city, this.taken);
      many += line.many;
      return line;
    });
    this.many = many;
  }
  /** The line that a ship belongs to. */
  lineOf(n: number): FerryLine {
    return (this.lines.find((l) => l.has(n)) ?? this.lines[0]) as FerryLine;
  }
  /** Where one of them is at a moment. The time is in seconds. */
  at(n: number, now: number): Sailing {
    return this.lineOf(n).at(n, now);
  }
  all(now: number): Sailing[] {
    return this.lines.flatMap((l) => l.all(now));
  }
  /** The landing with this name, as a trip knows it. */
  called(name: string): { line: FerryLine; end: 0 | 1 } | null {
    for (const line of this.lines) {
      const end = line.ends.findIndex((e) => e.name === name);
      if (end >= 0) return { line, end: end === 0 ? 0 : 1 };
    }
    return null;
  }
  /** For who plans a trip. */
  get sails(): readonly Sails[] {
    return this.lines.map((l) => l.sails);
  }
  /**
   * Something was there at one moment, `h` metres up. When that was on a deck: where the same spot of that deck is at another moment, and
   * how far it turned in between. Null: it was on none. So nobody lags behind who is told about over the wire.
   */
  shift(x: number, y: number, h: number, from: number, to: number): Shifted | null {
    // Nearly everything stands on the ground, and then this costs nothing.
    if (this.many === 0 || h < CRAFT.deck / 2 || h > CRAFT.deck + 2) return null;
    for (let n = 0; n < this.many; n++) {
      if (this.taken.has(n)) continue;
      const was = this.at(n, from);
      if (Math.abs(was.x - x) > CRAFT.long || Math.abs(was.y - y) > CRAFT.long) continue;
      const [a, b] = onDeckFrom(was, x, y);
      if (Math.abs(a) > CRAFT.long / 2 + 1 || Math.abs(b) > CRAFT.wide / 2 + 0.5) continue;
      const is = this.at(n, to);
      const [px, py] = onMapFrom(is, a, b);
      return { x: px, y: py, turned: is.dir - was.dir };
    }
    return null;
  }
  /** What was told about something at the moment `t`, as it is at the moment `to` when it stood on a deck. Otherwise as it was. */
  sailed<S extends Told>(s: S, to: number): S {
    const at = this.shift(s.x, s.y, s.h, s.t, to);
    if (!at) return s;
    const { x, y, turned } = at;
    const [c, n] = [Math.cos(turned), Math.sin(turned)];
    const { vx = 0, vy = 0 } = s;
    const goes = s.vx === undefined ? {} : { vx: vx * c - vy * n, vy: vx * n + vy * c };
    return { ...s, x, y, dir: s.dir + turned, ...goes };
  }
}

/** From metres of its deck to the map, and back: `a` towards the second landing, `b` to the right of that. */
export function onMapFrom({ x, y, dir }: Pose, a: number, b: number): Point {
  const [c, s] = [Math.cos(dir), Math.sin(dir)];
  return [x + c * a - s * b, y + s * a + c * b];
}
export function onDeckFrom({ x, y, dir }: Pose, px: number, py: number): Point {
  const [c, s, ex, ey] = [Math.cos(dir), Math.sin(dir), px - x, py - y];
  return [ex * c + ey * s, ey * c - ex * s];
}

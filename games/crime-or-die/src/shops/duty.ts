/**
 * What people do who have work to do: a round of places, with something to do at each of them. Where somebody is
 * follows from the clock alone, so they are at the same place on every device, and nobody has to look for a way while
 * the game runs. No screen.
 */
import type { Item } from "../people/look";
import type { Point, Stand } from "./spots";

/** Metres per second of who has work to do. */
export const PACE = 1.25;
/** Metres they keep to the right of the middle of a corridor, so two of them can pass. */
const LANE = 0.22;

/**
 * How somebody stands, sits or lies at a stop. `bed`: under the blanket of a hospital bed. On an operating table there is
 * only a green `cloth`, or also a small red `spot`, or they are `open` (row 318). `gone`: nobody sees them there.
 */
export type Pose =
  | "stand"
  | "busy"
  | "cross"
  | "hands"
  | "phone"
  | "cuffs"
  | "sit"
  | "desk"
  | "sleep"
  | "bed"
  | "cloth"
  | "spot"
  | "open"
  | "gone";
/** Whoever lies does not look up when something bangs. */
export const LIES: ReadonlySet<Pose | "cower" | undefined> = new Set<Pose>([
  "sleep",
  "bed",
  "cloth",
  "spot",
  "open",
]);
export interface Stop extends Stand {
  pose: Pose;
  /** Seconds they stay. In a round with a clock: the second of the round at which they go on. */
  secs: number;
  /** What they have in their hands from here on. */
  item?: Item | undefined;
}
/** Where somebody is at one moment. */
export interface Moment extends Stand {
  pose: Pose;
  v: number;
  /** Metres walked. */
  steps: number;
  /** Which stop they are at or on their way to. */
  stop: number;
}
/** `clear`: whether no wall stands between two spots, for who can stand right beside one. Without it the closest floor counts. */
export type FindWay = (from: Point, to: Point, clear?: (p: Point, q: Point) => boolean) => Point[];

interface Leg {
  /** Seconds into the round: when they leave for this stop, when they get there, and when they go on. */
  from: number;
  there: number;
  till: number;
  path: Point[];
  /** How far every point of the path lies along it. */
  far: number[];
  /** Metres of the round before this leg. */
  before: number;
}

export class Round {
  readonly long: number;
  private readonly legs: Leg[] = [];
  private readonly metres: number;
  /**
   * `late`: how many seconds they are ahead of the clock, so not everybody does the same at once. `clock`: how long a
   * round takes in which every stop has its own second. Then more than one can play a scene together.
   */
  constructor(
    readonly stops: readonly Stop[],
    way: FindWay,
    private readonly late: number,
    readonly clock: number | null = null,
    private readonly pace = PACE,
  ) {
    const [first] = stops;
    if (!first) throw new Error("A round without stops");
    let [now, before] = [0, 0];
    const go = (n: number, stay: (there: number) => number) => {
      const [was, stop] = [stops[(n + stops.length - 1) % stops.length] as Stop, stops[n] as Stop];
      // Nobody walks to or from a place where they are not.
      const hidden = was.pose === "gone" && stop.pose === "gone";
      const still = hidden || Math.hypot(was.a - stop.a, was.b - stop.b) < 0.05;
      const path = still ? [stop] : way(was, stop);
      const far = lengths(path);
      const all = far[far.length - 1] as number;
      const there = now + all / this.pace;
      const till = Math.max(there, stay(there));
      this.legs.push({ from: now, there, till, path, far, before });
      [now, before] = [till, before + all];
    };
    // The way back to the first stop is the end of the round. It begins there.
    this.legs.push({
      from: 0,
      there: 0,
      till: first.secs,
      path: [first],
      far: [0],
      before: 0,
    });
    now = first.secs;
    for (let n = 1; n < stops.length; n++) {
      const { secs } = stops[n] as Stop;
      go(n, (there) => (clock === null ? there + secs : secs));
    }
    if (stops.length > 1) go(0, () => clock ?? 0);
    this.long = Math.max(1, clock ?? now);
    this.metres = before;
  }

  /** The most seconds somebody is late for a stop of a round with a clock. For the test. */
  get worst(): number {
    return Math.max(0, ...this.legs.map((l, n) => l.there - (this.stops[n]?.secs ?? this.long)));
  }

  /** How often they have been round. */
  turn(time: number): number {
    return Math.floor((time + this.late) / this.long);
  }

  at(time: number): Moment {
    const turn = this.turn(time);
    const t = time + this.late - turn * this.long;
    const { legs, stops } = this;
    let n = legs.length - 1;
    while (n > 0 && t < (legs[n] as Leg).from) n--;
    const leg = legs[n] as Leg;
    const [at, was] = [n % stops.length, (n + stops.length - 1) % stops.length];
    const stop = stops[at] as Stop;
    const all = leg.far[leg.far.length - 1] as number;
    const steps = turn * this.metres + leg.before;
    if (t >= leg.there) {
      const { a, b, da, db, pose } = stop;
      return { a, b, da, db, pose, v: 0, steps: steps + all, stop: at };
    }
    const done = (t - leg.from) * this.pace;
    const own = walk(leg.path, leg.far, done);
    // To the right side of the way, but at both ends of it in the middle.
    const aside = LANE * Math.min(1, done, all - done);
    // Whoever is brought somewhere keeps their hands behind their back.
    const pose = (stops[was] as Stop).pose === "cuffs" ? "cuffs" : "stand";
    return {
      a: own.a - own.db * aside,
      b: own.b + own.da * aside,
      da: own.da,
      db: own.db,
      pose,
      v: this.pace,
      steps: steps + done,
      stop: at,
    };
  }

  /** What they have in their hands at that moment. Undefined: what they always have. */
  holds(time: number): Item | undefined {
    const t = time + this.late - this.turn(time) * this.long;
    let n = this.legs.length - 1;
    while (n > 0 && t < (this.legs[n] as Leg).from) n--;
    // On the way to a stop they have what the one before gave them.
    for (let k = 0; k < this.stops.length; k++) {
      const at = (n - 1 - k + this.stops.length * 2) % this.stops.length;
      const { item } = this.stops[at] as Stop;
      if (item) return item;
    }
    return undefined;
  }
}

function lengths(path: readonly Point[]): number[] {
  const out = [0];
  for (let k = 1; k < path.length; k++) {
    const [p, q] = [path[k - 1] as Point, path[k] as Point];
    out.push((out[k - 1] as number) + Math.hypot(q.a - p.a, q.b - p.b));
  }
  return out;
}
/** So many metres along a path. */
function walk(path: readonly Point[], far: readonly number[], done: number): Stand {
  let k = 1;
  while (k < path.length - 1 && done > (far[k] as number)) k++;
  const [p, q] = [path[k - 1] as Point, path[k] as Point];
  const long = (far[k] as number) - (far[k - 1] as number) || 1;
  const part = Math.max(0, Math.min(1, (done - (far[k - 1] as number)) / long));
  const [da, db] = [(q.a - p.a) / long, (q.b - p.b) / long];
  return { a: p.a + (q.a - p.a) * part, b: p.b + (q.b - p.b) * part, da, db };
}

/** Hours of the day, from and to. It may go past midnight. */
export type Hours = readonly [from: number, to: number];
export const isDue = (hours: readonly Hours[] | undefined, hour: number): boolean =>
  !hours ||
  hours.some(([from, to]) => (from <= to ? hour >= from && hour < to : hour >= from || hour < to));

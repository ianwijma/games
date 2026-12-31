/**
 * Planes that come and go. Now and then one is pushed back from its stand, taxis to the runway and takes
 * off. A while later another one lands, taxis to that stand and parks. Only one moves at a time, so they
 * never meet. Where they are follows from the clock alone, as with the herds: nobody keeps it up to date.
 * The ways come from `map/airroutes.ts`, the speeds from research 43.
 */
import { deckHigh } from "../map/airground";
import { hash, unit } from "../map/num";
import { heightAt } from "../map/terrain";
import type { Airfield, City, Gate } from "../map/types";

export interface Plane {
  small: boolean;
  x: number;
  y: number;
  /** Where the nose points. */
  dx: number;
  dy: number;
  /** Metres above the ground of the airport, and that ground. */
  z: number;
  ground: number;
  /** Metres per second over the ground. Below zero it is pushed back. */
  v: number;
  dice: number;
  what: "parked" | "push" | "taxi" | "takeoff" | "climb" | "approach" | "land";
}

interface Speeds {
  push: number;
  taxi: number;
  /** When it leaves the ground, when it touches down, and in the air. */
  lift: number;
  touch: number;
  /** Metres it climbs or sinks for every metre forward, and from how far away you see it. */
  slope: number;
  far: number;
}
const JET: Speeds = { push: 2.2, taxi: 11, lift: 68, touch: 60, slope: 0.09, far: 2400 };
const PROP: Speeds = { push: 1.6, taxi: 6, lift: 27, touch: 24, slope: 0.12, far: 1100 };
/** Seconds: the tug lets go and the plane turns, it waits at the start, and nothing happens at all. */
const [TURN, LINE_UP, QUIET] = [7, 5, [22, 55]] as const;
/** Where on the runway it is off the ground, and where it touches down, as a part of its length. */
const [LIFTS, TOUCHES] = [0.62, 0.1];

/** A way as a line you can walk along by metres. */
class Way {
  readonly long: number;
  private readonly at: number[] = [0];
  constructor(
    private readonly xy: ArrayLike<number>,
    /** Metres between the wheels at the nose and those under the wings. */
    private readonly wheels: number,
  ) {
    let sum = 0;
    for (let k = 2; k < xy.length; k += 2) {
      sum += Math.hypot(this.x(k) - this.x(k - 2), this.x(k + 1) - this.x(k - 1));
      this.at.push(sum);
    }
    this.long = sum;
  }
  private x(k: number): number {
    return this.xy[k] as number;
  }
  spot(s: number): [x: number, y: number, dx: number, dy: number] {
    const d = Math.max(0, Math.min(this.long, s));
    let i = 1;
    while (i < this.at.length - 1 && (this.at[i] as number) < d) i++;
    const [from, to] = [this.at[i - 1] as number, this.at[i] as number];
    const t = to > from ? (d - from) / (to - from) : 0;
    const k = i * 2;
    const [ax, ay, bx, by] = [this.x(k - 2), this.x(k - 1), this.x(k), this.x(k + 1)];
    const l = Math.hypot(bx - ax, by - ay) || 1;
    const [dx, dy] = [(bx - ax) / l, (by - ay) / l];
    // Past the end it goes straight on.
    const over = s - d;
    return [ax + (bx - ax) * t + dx * over, ay + (by - ay) * t + dy * over, dx, dy];
  }
  /** A plane on it: both wheels follow the line, so in a corner it turns bit by bit. */
  ride(s: number): [x: number, y: number, dx: number, dy: number] {
    const [fx, fy, ux, uy] = this.spot(s + this.wheels / 2);
    const [rx, ry] = this.spot(s - this.wheels / 2);
    const l = Math.hypot(fx - rx, fy - ry);
    const at: [number, number] = [(fx + rx) / 2, (fy + ry) / 2];
    return l > 0.1 ? [...at, (fx - rx) / l, (fy - ry) / l] : [...at, ux, uy];
  }
}

/** One event: a plane leaves or comes, and how long that takes. */
interface Trip {
  gate: number;
  leaves: boolean;
  from: number;
  long: number;
}
interface Schedule {
  field: Airfield;
  seed: number;
  ground: number;
  speeds: Speeds;
  ways: { out: Way; into: Way; push: number }[];
  trips: Trip[];
  /** Seconds until it all begins again, with other planes. */
  round: number;
  runway: number;
}

function scheduleOf(city: City, field: Airfield, seed: number): Schedule {
  const speeds = field.small ? PROP : JET;
  const runway = Math.hypot(field.bx - field.ax, field.by - field.ay);
  const wheels = field.small ? 4 : 18;
  const ways = field.gates.map((g) => {
    const out = new Way(g.out, wheels);
    const [x, y] = out.spot(0);
    return { out, into: new Way(g.into, wheels), push: Math.hypot(x - g.x, y - g.y) };
  });
  const trips: Trip[] = [];
  let at = 0;
  const quiet = (k: number) => QUIET[0] + (QUIET[1] - QUIET[0]) * unit(hash(seed, k, 3, 1));
  field.gates.forEach((_, gate) => {
    for (const leaves of [true, false]) {
      const own = { field, seed, ground: 0, speeds, ways, trips, round: 1, runway };
      const long = leaves ? leaving(own, gate).total : coming(own, gate).total;
      trips.push({ gate, leaves, from: at, long });
      at += long + quiet(trips.length);
    }
  });
  const ground = heightAt(city.terrain, field.ax, field.ay);
  return { field, seed, ground, speeds, ways, trips, round: Math.max(1, at), runway };
}

/** The seconds every part of leaving takes. */
function leaving({ ways, speeds: s, runway }: Schedule, gate: number) {
  const { out, push } = ways[gate] as Schedule["ways"][0];
  const back = push / s.push;
  const taxi = out.long / s.taxi;
  // From where it lines up. The run is as long as the runway allows.
  const [ux, uy] = [0, 0];
  const run = runway * LIFTS;
  const roll = (2 * run) / s.lift;
  const climb = s.far / s.lift;
  return {
    back,
    taxi,
    run,
    roll,
    climb,
    ux,
    uy,
    total: back + TURN + taxi + LINE_UP + roll + climb,
  };
}
function coming({ field, ways, speeds: s, runway }: Schedule, gate: number) {
  const { into } = ways[gate] as Schedule["ways"][0];
  const [ex, ey] = into.spot(0);
  const [ux, uy] = [(field.bx - field.ax) / runway, (field.by - field.ay) / runway];
  const exit = (ex - field.ax) * ux + (ey - field.ay) * uy;
  const touch = Math.min(runway * TOUCHES, exit * 0.4);
  const air = s.far / s.touch;
  // It brakes evenly until it is slow enough to turn off.
  const roll = (2 * (exit - touch)) / (s.touch + s.taxi);
  const taxi = into.long / s.taxi + 6;
  return { exit, touch, air, roll, taxi, total: air + roll + taxi };
}

const known = new WeakMap<City, Schedule[]>();
function schedules(city: City): Schedule[] {
  let all = known.get(city);
  if (!all) {
    all = city.islands.flatMap(({ airfields }, n) =>
      (airfields ?? []).map((f, k) => scheduleOf(city, f, hash(city.thingSeed, n, k, 970))),
    );
    known.set(city, all);
  }
  return all;
}

/** Turns from one direction to another by the short way, `t` from 0 to 1. */
function turned(ax: number, ay: number, bx: number, by: number, t: number): [number, number] {
  const from = Math.atan2(ay, ax);
  let by_ = Math.atan2(by, bx) - from;
  if (by_ > Math.PI) by_ -= Math.PI * 2;
  if (by_ < -Math.PI) by_ += Math.PI * 2;
  const s = t * t * (3 - 2 * t);
  return [Math.cos(from + by_ * s), Math.sin(from + by_ * s)];
}

function planeAt(s: Schedule, gate: number, time: number): Plane | null {
  const g = s.field.gates[gate] as Gate;
  const { out, into, push } = s.ways[gate] as Schedule["ways"][0];
  const round = Math.floor(time / s.round);
  const now = time - round * s.round;
  const [leave, come] = s.trips.filter((t) => t.gate === gate) as [Trip, Trip];
  // Who comes back is another one than who left.
  const own = now < leave.from + leave.long + 1 ? round : round + 1;
  const dice = unit(hash(s.seed, gate, own & 1023, 5));
  const base = { small: s.field.small, ground: s.ground, dice, z: 0 };
  const parked: Plane = { ...base, x: g.x, y: g.y, dx: g.dx, dy: g.dy, v: 0, what: "parked" };
  if (now < leave.from || now >= come.from + come.long) return parked;

  const { field, speeds, runway } = s;
  const [ux, uy] = [(field.bx - field.ax) / runway, (field.by - field.ay) / runway];
  const onRunway = (d: number, z: number, v: number, what: Plane["what"]): Plane => ({
    ...base,
    x: field.ax + ux * d,
    y: field.ay + uy * d,
    dx: ux,
    dy: uy,
    z,
    v,
    what,
  });
  if (now < leave.from + leave.long) {
    const p = leaving(s, gate);
    let t = now - leave.from;
    if (t < p.back) {
      const d = push * (t / p.back);
      const at = { x: g.x - g.dx * d, y: g.y - g.dy * d };
      return { ...parked, ...at, v: -speeds.push, what: "push" };
    }
    t -= p.back;
    const [sx, sy, wx, wy] = out.ride(0);
    if (t < TURN) {
      const [dx, dy] = turned(g.dx, g.dy, wx, wy, t / TURN);
      return { ...parked, x: sx, y: sy, dx, dy, what: "taxi" };
    }
    t -= TURN;
    if (t < p.taxi) {
      const [x, y, dx, dy] = out.ride(t * speeds.taxi);
      return { ...parked, x, y, dx, dy, v: speeds.taxi, what: "taxi" };
    }
    t -= p.taxi;
    const [ex, ey, fx, fy] = out.ride(out.long);
    if (t < LINE_UP) {
      const [dx, dy] = turned(fx, fy, ux, uy, t / LINE_UP);
      return { ...parked, x: ex, y: ey, dx, dy, what: "taxi" };
    }
    t -= LINE_UP;
    const start = (ex - field.ax) * ux + (ey - field.ay) * uy;
    if (t < p.roll) {
      const k = t / p.roll;
      return onRunway(start + p.run * k * k, 0, speeds.lift * k, "takeoff");
    }
    t -= p.roll;
    const d = t * speeds.lift;
    // The nose comes up bit by bit.
    const z = speeds.slope * (d - 90 * (1 - Math.exp(-d / 90)));
    return onRunway(start + p.run + d, z, speeds.lift, "climb");
  }
  if (now < come.from) return null;
  const p = coming(s, gate);
  let t = now - come.from;
  if (t < p.air) {
    const left = speeds.far - t * speeds.touch;
    const z = speeds.slope * (left - 60 * (1 - Math.exp(-left / 60)));
    return onRunway(p.touch - left, z, speeds.touch, "approach");
  }
  t -= p.air;
  if (t < p.roll) {
    const v = speeds.touch + ((speeds.taxi - speeds.touch) * t) / p.roll;
    return onRunway(p.touch + ((speeds.touch + v) / 2) * t, 0, v, "land");
  }
  t -= p.roll;
  // The last metres to the stand it creeps.
  const slow = 12 * speeds.taxi * 0.5;
  const fast = (into.long - slow) / speeds.taxi;
  const k = Math.min(1, Math.max(0, (t - fast) / 12));
  const d = t < fast ? t * speeds.taxi : into.long - slow + slow * (2 * k - k * k);
  const [x, y, dx, dy] = into.ride(d);
  const v = t < fast ? speeds.taxi : speeds.taxi * (1 - k);
  return { ...parked, x, y, dx, dy, v, what: "taxi" };
}

/** How high the deck is under a plane that taxis over the water. */
function onBridge(field: Airfield, x: number, y: number): number {
  let high = 0;
  for (const b of field.bridges) {
    const [ax, ay, bx, by] = b as unknown as [number, number, number, number];
    const long = Math.hypot(bx - ax, by - ay) || 1;
    const [ux, uy] = [(bx - ax) / long, (by - ay) / long];
    const [ex, ey] = [x - ax, y - ay];
    const t = (ex * ux + ey * uy) / long;
    if (t > 0 && t < 1 && Math.abs(ey * ux - ex * uy) < 14)
      high = Math.max(high, deckHigh(t, long));
  }
  return high;
}

/** Every plane of these stands that is in an area now, standing or moving. */
export function planesAt(
  city: City,
  time: number,
  [x0, y0, x1, y1]: readonly [number, number, number, number],
): Plane[] {
  const out: Plane[] = [];
  for (const s of schedules(city)) {
    s.field.gates.forEach((_, gate) => {
      const p = planeAt(s, gate, time);
      if (!p || p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1) return;
      if (p.what === "taxi" && s.field.bridges.length > 0) p.z = onBridge(s.field, p.x, p.y);
      out.push(p);
    });
  }
  return out;
}
/** Metres of its body, for who bumps into it. */
export const BODY_OF = { big: [36, 4.4], small: [7, 1.6] } as const;
/** How long everything at an airport takes, and what happens when. For tests and pictures. */
export const airTimes = (city: City) =>
  schedules(city).map(({ field, trips, round }) => ({ field, trips, round }));

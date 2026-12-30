/**
 * Who is in a station of the metro or the elevated train (feedback 199 and 200): they come down the stairs, wait on a
 * platform, get on a train and off it, and leave by an exit. A blow or a bang does to them what it does to people in a
 * shop. Every page lets its own people walk, from the same dice. No screen.
 */
import {
  hash,
  inStation,
  onMap,
  Rng,
  type Station,
  type StationThing,
  type System,
} from "../map/index";
import type { Pose } from "../shops/duty";
import type { Person } from "../shops/inside";
import type { Point } from "../shops/layout";
import { FOLK, type Item, lookOf } from "../traffic/folk";
import { reactionTo, type Trouble } from "../traffic/temper";
import type { Company } from "./company";
import { APART } from "./height";
import { THING } from "./ragdoll";
import { roundAhead, type Stop } from "./shots";
import type { Solid } from "./solid";
import type { Stand, StationWalk } from "./stationwalk";

/** Metres between two spots they walk over, and spots worked out in one step: a whole station at once takes too long. */
const [CELL, MOST] = [0.6, 120];
/** From one spot to the next the floor never rises more than this. */
const STAIR = 0.75;
const WAYS = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
  [1, 1],
  [-1, 1],
  [-1, -1],
  [1, -1],
] as const;
/** Square metres for one of them when it is busy, and the most there are in one station. */
const [ROOM, CROWD] = [17, 46];
/** Metres per second: walking, and running for their life. */
const [PACE, FLEES] = [1.45, 4.4];
/** Metres they stay behind each other. */
const SPACE = 0.72;
/** Seconds on the floor after a punch, and after something worse. The same as in a shop. */
const [DAZED, HURT] = [5, 300];
/** Seconds they go on running, and that nobody new comes in after a bang. */
const [RUSH, QUIET] = [40, 25];
/** Metres from the edge of a platform where they wait. */
const EDGE: readonly [number, number] = [0.9, 3.2];
/** From the edge of a platform to the middle of the track beside it, at most. */
const BESIDE = 2.6;
/** Seconds between two looks at which trains are in. */
const LOOKS = 0.4;
/** Metres somebody is wide for who walks into them. */
const WIDE = 0.55;
/** What a bullet does not go over. */
const TALL: ReadonlySet<StationThing["kind"]> = new Set([
  "column",
  "pylon",
  "kiosk",
  "machine",
  "board",
  "coach",
  "wagon",
]);
/** Metres somebody is wide for a bullet, and how far it goes between two looks at the floor below it. */
const [BROAD, STRIDE] = [0.45, 0.35];
/** What people have on them who take a train. */
const CARRIES: ReadonlySet<Item> = new Set<Item>([
  "none",
  "case",
  "phone",
  "backpack",
  "bags",
  "cup",
  "suitcase",
  "guitar",
]);
const KINDS = FOLK.filter((k) => CARRIES.has(k.item) && !k.runs && k.group === 1 && !k.rain);

/** A spot somebody can stand on, and where they can go from there. */
interface Spot {
  x: number;
  y: number;
  at: Stand;
  next: number[];
  /** The street begins right behind it. */
  out: boolean;
}
interface Exit {
  spot: number;
  /** From every spot the next one on the way there, or -1, and how many spots that way has. */
  way: Int32Array;
  long: Int32Array;
}
/** The side of a platform where a train stops. */
interface Berth {
  station: Station;
  floor: number;
  /** Where the edge is, across the station. */
  b: number;
  /** Where they wait, and where the doors of a train are. */
  waits: number[];
  doors: number[];
  /** Seconds that a train stands there already, or -1. */
  open: number;
}
/** What somebody there is doing. "gone": in a train or on the street. */
type Job = "comes" | "waits" | "boards" | "leaves" | "gone";
export interface Commuter extends Person {
  at: Stand;
  job: Job;
  berth: number;
  /** Seconds until they come back, and whether they get off a train then. */
  back: number;
  rides: boolean;
  /** The one of the spots they went by last. */
  last: number;
  /** Something bad happened and they do not run: seconds they still look at it, or do not dare to move. */
  still?: { left: number; at: Point; pose: Person["pose"] } | undefined;
}
/** Metres from which somebody in a station notices something, and in which it is right beside them. */
const NOTICES = {
  blow: [7, 5],
  gun: [11, 6],
  kill: [12, 8],
  shot: [34, 10],
  blast: [60, 45],
} as const;

/** How busy it is, from 0 to 1. */
export function busyAt(hour: number): number {
  if (hour < 5) return 0.2;
  if ((hour >= 7 && hour < 9.5) || (hour >= 16 && hour < 19)) return 1;
  return hour < 7 || hour > 22 ? 0.45 : 0.7;
}

export interface Trains {
  standing(x: number, y: number, reach: number, now: number, systems: readonly System[]): unknown;
}

export class Concourse implements Company {
  readonly people: Commuter[] = [];
  private readonly rng: Rng;
  private readonly spots: Spot[] = [];
  /** By cell: how high the floors there are, and which spot that is. */
  private readonly known = new Map<number, { z: number; n: number }[]>();
  /** How many of the spots had a look round them. */
  private done = 0;
  private readonly berths: Berth[] = [];
  private readonly exits: Exit[] = [];
  private looks = 0;
  /** Seconds that nobody dares to come in, because something banged. */
  private quiet = 0;
  /** Everybody is there. */
  ready = false;

  constructor(
    readonly id: number,
    readonly walk: StationWalk,
    private readonly system: System,
    private readonly trains: Trains,
    /** How high the street is there. */
    private readonly street: (x: number, y: number) => number,
  ) {
    this.rng = new Rng(hash(id, 3, 7, 97), 5);
    for (const s of walk.stations) {
      s.floors.forEach((f, floor) => {
        if (f.kind !== "platform") return;
        const free = walk.onPlatform(s, floor, s.x, s.y);
        const { a, b } = this.cellOf(free.x, free.y);
        for (const [da, db] of [[0, 0], ...WAYS] as const) this.add(a + da, b + db, free.at);
        for (const edge of f.b) {
          if (Math.abs(Math.abs(edge) - s.apart) > BESIDE) continue;
          this.berths.push({ station: s, floor, b: edge, waits: [], doors: [], open: -1 });
        }
      });
    }
  }

  // --- The place itself ---

  /** Below the street, with rock around it. An elevated station stands in the open air. */
  get deep(): boolean {
    return this.system === "metro";
  }
  toRoom(x: number, y: number): Point {
    return { a: x, b: y };
  }
  toMap(a: number, b: number): [number, number] {
    return [a, b];
  }
  wayOnMap(da: number, db: number): [number, number] {
    return [da, db];
  }
  covers(x: number, y: number): boolean {
    const [x0, y0, x1, y1] = this.walk.box;
    return x > x0 && x < x1 && y > y0 && y < y1;
  }
  heightOf(p: Person): number {
    return (p as Commuter).at.z - this.street(p.a, p.b);
  }

  // --- Where they can walk ---

  private get axis(): Station {
    return this.walk.stations[0] as Station;
  }
  private cellOf(x: number, y: number): Point {
    const { x: sx, y: sy, dx, dy } = this.axis;
    const [ex, ey] = [x - sx, y - sy];
    return {
      a: Math.round((ex * dx + ey * dy) / CELL),
      b: Math.round((ey * dx - ex * dy) / CELL),
    };
  }
  /** The spot in a cell, for who comes from beside it. -1: nobody can stand there. -2: that is the street. */
  private add(i: number, j: number, from: Stand): number {
    const { x: sx, y: sy, dx, dy } = this.axis;
    const [x, y] = [sx + (i * dx - j * dy) * CELL, sy + (i * dy + j * dx) * CELL];
    // Most of them were found from the other side already, and to look at the floor is what costs time.
    const key = keyOf(i, j);
    const cell = this.known.get(key) ?? [];
    for (const found of cell) if (Math.abs(found.z - from.z) < STAIR) return found.n;
    const at = this.walk.fits(x, y, from);
    let n = this.spots.length;
    if (!at || at.on.kind === "rails") n = -1;
    else if (at.on.kind === "street") n = -2;
    else this.spots.push({ x, y, at, next: [], out: false });
    cell.push({ z: n < 0 ? from.z : (at as Stand).z, n });
    this.known.set(key, cell);
    return n;
  }
  /** Looks round so many spots more, until the whole station is known. */
  private explore(many: number) {
    for (let k = 0; k < many && this.done < this.spots.length; k++) {
      const spot = this.spots[this.done++] as Spot;
      const { a, b } = this.cellOf(spot.x, spot.y);
      for (const [da, db] of WAYS) {
        const to = this.add(a + da, b + db, spot.at);
        if (to >= 0) spot.next.push(to);
        else if (to === -2) spot.out = true;
      }
    }
    if (this.done < this.spots.length) return;
    // Then the way to one exit in every step, and after that the rest.
    this.outs ??= this.doors();
    const next = this.outs.shift();
    if (next === undefined) this.open();
    else this.exits.push({ spot: next, ...this.wayTo(next) });
  }
  /** Exits that still need their ways. Null: nobody looked for them yet. */
  private outs: number[] | null = null;
  /** One spot for every exit, not for every step at the top of its stairs. */
  private doors(): number[] {
    const out: number[] = [];
    this.spots.forEach(({ x, y, out: leads }, n) => {
      if (!leads) return;
      const again = out.some((k) => {
        const o = this.spots[k] as Spot;
        return Math.hypot(o.x - x, o.y - y) < 5;
      });
      if (!again) out.push(n);
    });
    return out;
  }
  /** The station is known: where they wait, and who is there now. */
  private open() {
    this.ready = true;
    this.spots.forEach(({ x, y, at }, n) => {
      const { on } = at;
      if (on.kind !== "floor") return;
      for (const berth of this.berths) {
        if (berth.station !== on.station || berth.floor !== on.floor) continue;
        const [a, b] = inStation(on.station, x, y);
        const span = on.station.floors[on.floor]?.a ?? [0, 0];
        // A platform is a bit longer than a train.
        if (a < span[0] + 12 || a > span[1] - 12) continue;
        const off = Math.abs(b - berth.b);
        if (off < CELL * 1.2) berth.doors.push(n);
        else if (off > EDGE[0] && off < EDGE[1]) berth.waits.push(n);
      }
    });
    // Nobody can get anywhere without a way out or a platform.
    const able = this.exits.length > 0 && this.berths.some((b) => b.waits.length > 0);
    const size = this.spots.length * CELL * CELL;
    const many = able ? Math.min(CROWD, Math.max(6, Math.round(size / ROOM))) : 0;
    for (let n = 0; n < many; n++) this.people.push(this.somebody(n));
  }
  /** From everywhere the next spot on the shortest way to this one, and how many of them that way has. */
  private wayTo(goal: number): Omit<Exit, "spot"> {
    const way = new Int32Array(this.spots.length).fill(-1);
    const long = new Int32Array(this.spots.length);
    way[goal] = goal;
    const queue = [goal];
    for (let head = 0; head < queue.length; head++) {
      const n = queue[head] as number;
      for (const m of (this.spots[n] as Spot).next) {
        if (way[m] !== -1) continue;
        way[m] = n;
        long[m] = (long[n] as number) + 1;
        queue.push(m);
      }
    }
    return { way, long };
  }

  private pick(list: readonly number[]): number {
    return list[this.rng.int(Math.max(1, list.length))] ?? 0;
  }
  private somebody(n: number): Commuter {
    const { rng } = this;
    const seed = hash(this.id, n, 11, 53);
    const kind = KINDS[seed % KINDS.length] as (typeof KINDS)[number];
    const well = { down: 0, va: 0, vb: 0, rush: 0, burns: 0, hurt: false };
    const own = { staff: false, post: null, path: [] as Point[], wait: 0 };
    const p: Commuter = {
      ...{ a: 0, b: 0, da: 1, db: 0, v: 0, steps: rng.next() * 9, look: lookOf(kind, seed) },
      ...own,
      ...well,
      goal: { a: 0, b: 0, da: 1, db: 0 },
      ...{ at: (this.spots[0] as Spot).at, job: "gone", berth: 0, back: 0, rides: false, last: 0 },
    };
    // Most of them stand there already, and the others are on their way in or out.
    const roll = rng.next();
    if (roll < 0.62) {
      this.waitsAt(p);
      this.put(p, p.last);
      p.job = "waits";
    } else {
      this.comesIn(p);
      for (let k = Math.floor(rng.next() * p.path.length); k > 0; k--) this.jump(p);
      if (roll > 0.82) this.heads(p, this.pick([...this.exits.keys()]));
    }
    return p;
  }
  /** Puts them on a spot. */
  private put(p: Commuter, n: number) {
    const { x, y, at } = this.spots[n] as Spot;
    Object.assign(p, { a: x, b: y, at, last: n });
  }
  private jump(p: Commuter) {
    const to = p.path.shift();
    if (to) this.put(p, (to as Step).n);
  }

  // --- What they do ---

  /** A place on a platform to wait. `last` is where that is. */
  private waitsAt(p: Commuter) {
    const able = [...this.berths.keys()].filter((k) => (this.berths[k] as Berth).waits.length > 0);
    p.berth = this.pick(able);
    const { waits } = this.berths[p.berth] as Berth;
    let n = this.pick(waits);
    const taken = (k: number) => {
      const { x, y } = this.spots[k] as Spot;
      return this.people.some((o) => o !== p && Math.hypot(o.goal.a - x, o.goal.b - y) < 0.9);
    };
    for (let k = 0; k < 6 && taken(n); k++) n = this.pick(waits);
    const { station, b } = this.berths[p.berth] as Berth;
    const { x, y } = this.spots[n] as Spot;
    // With their face to the rails.
    const [, own] = inStation(station, x, y);
    const side = b > own ? 1 : -1;
    p.goal = { a: x, b: y, da: -station.dy * side, db: station.dx * side };
    p.last = n;
    p.pose = WAITING[Math.floor(p.look.dice * 97) % WAITING.length] as Pose;
  }
  private step_(n: number): Step {
    const { x, y } = this.spots[n] as Spot;
    return { a: x, b: y, n };
  }
  /** Down the stairs, or up them, to a platform. */
  private comesIn(p: Commuter) {
    const exit = this.exits[this.rng.int(this.exits.length)] as Exit;
    this.waitsAt(p);
    // The way out from there, the other way round.
    const path: Step[] = [];
    let n = p.last;
    for (let k = 0; k < 4000 && n !== exit.spot; k++) {
      path.push(this.step_(n));
      n = exit.way[n] as number;
      if (n === -1) break;
    }
    if (n !== exit.spot) {
      Object.assign(p, { job: "gone", back: 5 });
      return;
    }
    this.put(p, exit.spot);
    p.path = path.reverse();
    p.job = "comes";
    p.v = PACE;
  }
  /** To that exit. */
  private heads(p: Commuter, k: number) {
    const exit = this.exits[k];
    const path: Step[] = [];
    let n = this.spotOf(p);
    for (let i = 0; exit && i < 4000 && n !== exit.spot && n !== -1; i++) {
      n = exit.way[n] as number;
      if (n !== -1) path.push(this.step_(n));
    }
    p.path = path;
    p.job = "leaves";
  }
  /** The spot they are on. */
  private spotOf(p: Commuter): number {
    const { a, b } = this.cellOf(p.a, p.b);
    for (const [da, db] of [[0, 0], ...WAYS] as const) {
      for (const { z, n } of this.known.get(keyOf(a + da, b + db)) ?? []) {
        if (n >= 0 && Math.abs(z - p.at.z) < STAIR) return n;
      }
    }
    return p.last;
  }
  private leaves(p: Commuter, seconds: number, rides: boolean) {
    Object.assign(p, { job: "gone", pose: "gone", path: [], v: 0, rush: 0, back: seconds, rides });
    // Nobody bumps into them, or sees them.
    [p.a, p.b] = [-1e6, -1e6];
  }
  private returns(p: Commuter, n: number, hour: number) {
    if (this.quiet > 0) {
      p.back = this.quiet + this.rng.next() * 20;
      return;
    }
    if (n >= this.people.length * busyAt(hour)) {
      p.back = 12 + this.rng.next() * 12;
      return;
    }
    p.pose = "stand";
    if (!p.rides) {
      this.comesIn(p);
      return;
    }
    // Out of a train that just came in.
    const k = this.berths.findIndex((b) => b.open >= 0 && b.open < 5 && b.doors.length > 0);
    if (k < 0) {
      p.back = 0.5;
      // On this line nothing comes any more.
      if (this.rng.next() < 0.004) p.rides = false;
      return;
    }
    this.put(p, this.pick((this.berths[k] as Berth).doors));
    this.heads(p, this.rng.int(this.exits.length));
  }

  /** One step of `dt` seconds. `hero`: somebody they walk round, `h` metres above the street. */
  step(dt: number, hero: (Point & { h: number }) | null, now: number, hour: number) {
    if (!this.ready) {
      this.explore(MOST);
      return;
    }
    this.quiet = Math.max(0, this.quiet - dt);
    this.looks -= dt;
    if (this.looks <= 0) {
      this.looks = LOOKS;
      for (const b of this.berths) {
        const [a0, a1] = b.station.floors[b.floor]?.a ?? [0, 0];
        const [x, y] = onMap(b.station, (a0 + a1) / 2, b.b);
        const stands = this.trains.standing(x, y, 2, now, [this.system]) !== null;
        b.open = stands ? Math.max(0, b.open) + (b.open >= 0 ? LOOKS : 0) : -1;
      }
    }
    // Only who is on their floor is in their way.
    const z = hero ? hero.h + this.street(hero.a, hero.b) : 0;
    this.people.forEach((p, n) => {
      p.burns = Math.max(0, p.burns - dt);
      if (p.job === "gone") {
        p.back -= dt;
        if (p.back <= 0) this.returns(p, n, hour);
        return;
      }
      if (p.down > 0) {
        this.lies(p, dt);
        return;
      }
      this.moves(p, dt, hero && Math.abs(p.at.z - z) < 1.2 ? hero : null);
    });
  }

  private moves(p: Commuter, dt: number, hero: Point | null) {
    const { rng } = this;
    p.rush = Math.max(0, p.rush - dt);
    if (p.still) {
      const { at, left, pose } = p.still;
      p.v = 0;
      p.still.left = left - dt;
      const off = Math.hypot(at.a - p.a, at.b - p.b);
      if (off > 0.1) turn(p, (at.a - p.a) / off, (at.b - p.b) / off, dt);
      if (left > dt) return;
      [p.still, p.pose] = [undefined, pose];
    }
    const next = p.path[0];
    if (!next) {
      p.v = 0;
      p.wait -= dt;
      if (p.job === "leaves") {
        if (p.wait > 0) return;
        const on = this.spots[this.spotOf(p)] as Spot;
        // Out by the stairs. Whoever ends up somewhere else tries another way.
        if (on.out || this.exits.some((e) => near(this.spots[e.spot] as Spot, p, 1.5))) {
          this.leaves(p, 6 + rng.next() * 25, rng.next() < 0.5);
        } else this.heads(p, rng.int(this.exits.length));
        return;
      }
      if (p.job === "boards") {
        this.leaves(p, 8 + rng.next() * 30, rng.next() < 0.5);
        return;
      }
      if (p.job === "comes") [p.job, p.wait] = ["waits", 0.4 + rng.next() * 2.4];
      turn(p, p.goal.da, p.goal.db, dt);
      const berth = this.berths[p.berth];
      // Not all of them at the same moment, and a few wait for the next one.
      if (!berth || berth.open < 0) {
        if (p.wait < 0) p.wait = 0.4 + rng.next() * 2.4;
        return;
      }
      if (p.wait > 0) return;
      p.wait = 30;
      if (rng.next() < 0.2) return;
      const { doors } = berth;
      const far = (n: number) => {
        const { x, y } = this.spots[n] as Spot;
        return Math.hypot(x - p.a, y - p.b);
      };
      const door = doors.reduce((best, n) => (far(n) < far(best) ? n : best), doors[0] ?? -1);
      if (door < 0) return;
      p.path = [this.step_(door)];
      p.job = "boards";
      return;
    }
    const [da, db] = [next.a - p.a, next.b - p.b];
    const far = Math.hypot(da, db);
    if (far < 0.12) {
      p.last = (next as Step).n;
      p.path.shift();
      if (p.rush <= 0) this.cutsCorners(p);
      return;
    }
    const ahead = (q: Point) => {
      const [ea, eb] = [q.a - p.a, q.b - p.b];
      const off = Math.hypot(ea, eb);
      return off < SPACE && ea * da + eb * db > 0.4 * off * far;
    };
    const runs = p.rush > 0;
    const inWay = (q: Commuter) =>
      q !== p && q.down <= 0 && Math.abs(q.at.z - p.at.z) < 1.2 && ahead(q);
    const blocked = !runs && (this.people.some(inWay) || (hero !== null && ahead(hero)));
    // Nobody waits for ever: after a moment they squeeze past.
    p.wait = blocked ? p.wait - dt : Math.max(1.6, p.wait);
    const goal = blocked && p.wait > 0 ? 0 : runs ? FLEES : PACE * (0.85 + p.look.dice * 0.3);
    p.v += Math.max(-6 * dt, Math.min((runs ? 14 : 4) * dt, goal - p.v));
    const move = Math.min(far, p.v * dt);
    [p.a, p.b] = [p.a + (da / far) * move, p.b + (db / far) * move];
    p.steps += move;
    this.lands(p);
    turn(p, da / far, db / far, dt);
  }
  /** The floor that is under them now. */
  private lands(p: Commuter) {
    const at = this.walk.under(p.a, p.b, p.at);
    if (at && at.on.kind !== "street" && at.on.kind !== "rails") p.at = at;
  }
  /** The spots lie in rows. Where nothing stands in between, they go straight on to a later one. */
  private cutsCorners(p: Commuter) {
    for (let k = Math.min(9, p.path.length - 1); k > 1; k--) {
      const to = p.path[k] as Point;
      const far = Math.hypot(to.a - p.a, to.b - p.b);
      const looks = Math.ceil(far / 0.45);
      let at: Stand | null = p.at;
      for (let i = 1; i <= looks && at; i++) {
        const [x, y] = [p.a + ((to.a - p.a) * i) / looks, p.b + ((to.b - p.b) * i) / looks];
        at = this.walk.fits(x, y, at);
        if (at?.on.kind === "street" || at?.on.kind === "rails") at = null;
      }
      if (!at) continue;
      p.path.splice(0, k);
      return;
    }
  }

  // --- When somebody gets violent ---

  floor(n: number, vx: number, vy: number, hurts: boolean, burns: boolean) {
    const p = this.people[n];
    if (!p || p.down > 0 || p.job === "gone") return;
    const down = hurts ? HURT : DAZED;
    const thrown = { va: vx * 0.8, vb: vy * 0.8, v: 0, path: [], rush: 0, pose: "stand" };
    Object.assign(p, { down, hurt: hurts, still: undefined, ...thrown });
    if (burns) p.burns = 5;
    this.panic(p, hurts ? "kill" : "blow");
  }
  stagger(n: number, vx: number, vy: number) {
    const p = this.people[n];
    if (!p || p.down > 0 || p.job === "gone") return;
    const v = Math.hypot(vx, vy) || 1;
    [p.da, p.db] = [-vx / v, -vy / v];
    this.flees(p, { a: p.a - vx, b: p.b - vy });
    // First they look at who did it.
    [p.v, p.wait] = [0, 0.5];
    this.panic(p, "blow");
  }
  /** From a fire everybody runs. Of anything else only who is close enough notices it, and not all of them run (decision 560). */
  panic(at: Point, what: Trouble | "fire" = "shot") {
    if (what !== "blow" && what !== "kill") this.quiet = QUIET;
    for (const p of this.people) {
      if (p === at || p.down > 0 || p.job === "gone" || p.rush > RUSH - 1.5) continue;
      if (what !== "fire") {
        const off = Math.hypot(p.a - at.a, p.b - at.b);
        const [far, near] = NOTICES[what];
        if (off > far) continue;
        const does = reactionTo(p.look, what, off < near, null);
        if (does !== "runs" && p.rush === 0) {
          this.stills(p, at, does === "freezes");
          continue;
        }
      }
      this.flees(p, at);
    }
  }
  private stills(p: Commuter, at: Point, scared: boolean) {
    const pose = p.still ? p.still.pose : p.pose;
    p.still = { left: (scared ? 4 : 2) + p.look.dice * 3, at: { a: at.a, b: at.b }, pose };
    p.pose = scared ? "cower" : "stand";
  }
  /** To the closest exit, but rather one that is not where it happens. */
  private flees(p: Commuter, at: Point) {
    const here = this.spotOf(p);
    const cost = ({ spot, way, long }: Exit) => {
      if (way[here] === -1) return Number.POSITIVE_INFINITY;
      const { x, y } = this.spots[spot] as Spot;
      return (long[here] as number) * CELL - 0.7 * Math.min(60, Math.hypot(x - at.a, y - at.b));
    };
    let [best, least] = [0, Number.POSITIVE_INFINITY];
    this.exits.forEach((e, k) => {
      const own = cost(e);
      if (own < least) [best, least] = [k, own];
    });
    [p.still, p.pose, p.rush] = [undefined, "stand", RUSH];
    this.heads(p, best);
  }
  private lies(p: Commuter, dt: number) {
    p.down = Math.max(0, p.down - dt);
    const v = Math.hypot(p.va, p.vb);
    if (v > 0) {
      const at = this.walk.fits(p.a + p.va * dt, p.b + p.vb * dt, p.at);
      const free = at !== null && at.on.kind !== "street" && at.on.kind !== "rails";
      if (free) [p.a, p.b, p.at] = [p.a + p.va * dt, p.b + p.vb * dt, at];
      const keep = free ? Math.max(0, v - 7 * dt) / v : 0;
      [p.va, p.vb] = [p.va * keep, p.vb * keep];
    }
    if (p.down > 0) return;
    [p.va, p.vb] = [0, 0];
    if (p.hurt) {
      // Not the same one: somebody else comes in, and has not seen a thing.
      p.hurt = false;
      this.leaves(p, 2, false);
    } else this.flees(p, p);
  }

  // --- Whoever plays there ---

  /**
   * Out of everybody on their feet there. Who they walk into goes aside a bit, and never off the platform. How far they
   * have to go back themselves.
   */
  shoulder(x: number, y: number, h: number): Point {
    const z = h + this.street(x, y);
    let [a, b] = [x, y];
    for (const q of this.people) {
      const [ea, eb] = [a - q.a, b - q.b];
      const far = Math.hypot(ea, eb);
      if (far >= WIDE || far === 0 || q.down > 0 || Math.abs(q.at.z - z) > 1.2) continue;
      for (const aside of [0, 0.9, -0.9]) {
        const [c, s] = [Math.cos(aside), Math.sin(aside)];
        const [ua, ub] = [(-ea * c + eb * s) / far, (-eb * c - ea * s) / far];
        const at = this.walk.fits(q.a + ua * 0.07, q.b + ub * 0.07, q.at);
        if (!at || at.on.kind === "street" || at.on.kind === "rails") continue;
        [q.a, q.b, q.at] = [q.a + ua * 0.07, q.b + ub * 0.07, at];
        break;
      }
      [a, b] = [q.a + (ea / far) * WIDE, q.b + (eb / far) * WIDE];
    }
    return { a: a - x, b: b - y };
  }

  /** What stands there, for the limbs of whoever falls over it. */
  solids(x: number, y: number, h: number, reach: number): Solid[] {
    const z = h + this.street(x, y);
    return this.walk.things(x, y, z, reach).map(({ kind, station: s, a, b }) => {
      const [mx, my] = onMap(s, (a[0] + a[1]) / 2, (b[0] + b[1]) / 2);
      const box = { x: mx, y: my, dir: Math.atan2(s.dy, s.dx), vx: 0, vy: 0 };
      const size = { long: a[1] - a[0], wide: b[1] - b[0] };
      const top = h + (TALL.has(kind) ? 3 : 0.8);
      return { box: { ...box, ...size }, what: THING, low: -99, top };
    });
  }

  /**
   * The first thing on the way of a bullet, `h` metres above the street. Over the rails it goes on to the other platform.
   * Under the ground there is a wall around everything, and up on an elevated platform there is only air.
   */
  trace<F extends { x: number; y: number; h: number }>(
    { x, y, h, dir }: { x: number; y: number; h: number; dir: number },
    reach: number,
    friends: readonly F[],
  ): Stop<F> {
    const [c, s] = [Math.cos(dir), Math.sin(dir)];
    const z = h + this.street(x, y);
    let best: Stop<F> = { far: reach };
    let at = this.walk.under(x, y, { on: { kind: "street" }, z }, 1.3);
    for (let d = STRIDE; d < reach && at; d += STRIDE) {
      const [px, py] = [x + c * d, y + s * d];
      const next = this.walk.under(px, py, at);
      const wall = !next || next.on.kind === "street";
      if (wall ? this.deep : this.walk.stands(px, py, next.z, TALL)) {
        best = { far: d, hard: true };
        break;
      }
      if (wall) break;
      at = next;
    }
    const meet = (o: { x: number; y: number }, high: number, what: Omit<Stop<F>, "far">) => {
      if (Math.abs(high - z) > APART) return;
      const far = roundAhead(o, BROAD, x, y, c, s);
      if (far !== null && far < best.far) best = { far, ...what };
    };
    this.people.forEach((p, person) => {
      if (p.down <= 0 && p.job !== "gone") meet({ x: p.a, y: p.b }, p.at.z, { person });
    });
    for (const friend of friends) {
      meet(friend, friend.h + this.street(friend.x, friend.y), { friend });
    }
    return best;
  }
}

const keyOf = (i: number, j: number): number => (i + 4096) * 8192 + j + 4096;
interface Step extends Point {
  /** Which spot it is. */
  n: number;
}
/** What they do while they wait. */
const WAITING: readonly Pose[] = ["stand", "stand", "cross", "phone", "stand", "phone"];

const near = (o: { x: number; y: number }, p: Point, reach: number): boolean =>
  Math.hypot(o.x - p.a, o.y - p.b) < reach;
function turn(p: Person, da: number, db: number, dt: number) {
  const k = 1 - Math.exp(-dt * 9);
  let [a, b] = [p.da + (da - p.da) * k, p.db + (db - p.db) * k];
  // Right about: round one side instead of through the middle.
  if (Math.hypot(a, b) < 0.1) [a, b] = [-p.db, p.da];
  const l = Math.hypot(a, b) || 1;
  [p.da, p.db] = [a / l, b / l];
}

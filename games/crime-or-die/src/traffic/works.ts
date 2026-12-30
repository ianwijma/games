/**
 * Work in the harbour, on building sites and in the quarry: cranes that lift, diggers that dig, tractors
 * that go round between a ship and the stacks, and the people who belong there. Where everything is
 * follows from the clock and the map alone, as in `rounds.ts`: nobody keeps it up to date, everybody sees
 * the same, and what nobody looks at costs nothing.
 */
import {
  type City,
  type Finder,
  hash,
  holds,
  PATH,
  type Poly,
  polyAt,
  SPOT,
  SPOT_STRIDE,
  type SpotName,
  unit,
} from "../map/index";
import { type Haul, type HaulStop, haulOf, spotAt } from "./hauls";
import type { Hollows } from "./hollows";

export type MachineName =
  | "crane"
  | "gantry"
  | "digger"
  | "conveyor"
  | "bucketwheel"
  | "goliath"
  | "gate"
  /** The yard crane that takes boxes from the tractors. The map does not know it. */
  | "strider";
export interface Machine {
  /** That of its spot, `spot:island:number`, so what is broken is gone here too. */
  key: string;
  what: MachineName;
  x: number;
  y: number;
  dx: number;
  dy: number;
  /** How deep it stands, in a quarry. */
  floor: number;
  /** The same dice as its picture has. */
  dice: number;
  /** Seconds its clock runs behind. */
  phase: number;
  /** For a harbour crane: it brings boxes from the ship, takes them there, or works alone. */
  job: "import" | "export" | "alone";
  /** Which tractors it works with, by the seed of their round. */
  seed: number;
  /** It has a grab for coal and ore, instead of a frame for boxes. */
  grab: boolean;
}
/** Where the hook of a crane is, and what hangs on it. */
export interface Hook {
  /** The way its arm looks, from 0 to a whole turn. Only for a tower crane. */
  turn: number;
  /** Metres out along the arm, and metres up. */
  out: number;
  high: number;
  /** The dice of what it carries, or null. */
  load: number | null;
}

export type CrewName =
  | "lasher"
  | "docker"
  | "checker"
  | "foreman"
  | "welder"
  | "builder"
  | "sweeper"
  | "guard";
export interface CrewMember {
  id: number;
  who: CrewName;
  x: number;
  y: number;
  dx: number;
  dy: number;
  floor: number;
  /** Only there by day. */
  day: boolean;
}

/** One vehicle that goes round, at one moment. */
export interface Hauler {
  id: string;
  vehicle: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
  v: number;
  dice: number;
  /** What it pulls: where that is, and the dice of the box on it. */
  trailer: { x: number; y: number; dx: number; dy: number; load: number | null } | null;
  /** What it carries itself: a pallet on the forks. */
  load: boolean;
  h: number;
}

/** How long one box takes, in seconds. */
export const CYCLE = 60;
/** The same for a tower crane, a digger, and the arm of the bucket wheel. */
export const [CRANE_ROUND, DIG_ROUND, SWEEP] = [90, 18, 270];
const CELL = 120;
/** Metres that who works in a yard can be from the middle of it. */
const STRAY = 30;

/** Metres long and wide of what stands in the way of a vehicle. */
const SIZE: Partial<Record<SpotName, readonly [number, number]>> = {
  container: [12.4, 2.8],
  truck: [11, 2.8],
  hall: [60, 24],
  digger: [6, 4],
  wagon: [15, 3],
  loco: [16, 3],
  gantry: [0, 0],
  coal: [30, 26],
  ore: [30, 26],
  gravel: [30, 26],
  scrap: [28, 24],
  bigtank: [29, 29],
  conveyor: [58, 3],
  goliath: [0, 0],
  crane: [5.4, 5.4],
  bucketwheel: [18, 18],
  gate: [0, 0],
  newcars: [15, 6],
  boulder: [3, 3],
  ship: [106, 19],
  barge: [40, 9],
  trawler: [22, 6],
};
const GROUNDS = new Set<number>([PATH.quay, PATH.lot, PATH.dirt, PATH.ballast]);
const NAMES = Object.keys(SPOT) as SpotName[];
interface Spot {
  key: string;
  name: SpotName;
  x: number;
  y: number;
  dx: number;
  dy: number;
  floor: number;
  dice: number;
}
/** From the digger in the middle of the widest quarry to its rim, in metres. */
const QUARRY = 420;
const turnBy = (seed: number, k: number) => unit(hash(seed, k, 3, 881));
/** The same as in the drawing of a spot. */
const diceOf = (spot: number): number => ((spot * 37) % 101) / 101;

/** Tractors that go round between the cranes at a ship and the stacks. */
interface Convoy {
  haul: Haul;
  seed: number;
  /** Seconds after the start of a round at which it stops at each. Null when there is no such crane. */
  takes: number | null;
  gives: number;
}

/**
 * The first one of every city. What stands where follows from the city alone, and working it out takes a good part of a
 * second, so all others of that city look at the same lists. What happened to them each one keeps for itself.
 */
const known = new WeakMap<City, Works>();

export class Works {
  readonly machines: Machine[] = [];
  readonly crew: CrewMember[] = [];
  private readonly hauls: { haul: Haul; convoy: Convoy | null; vehicle: string }[] = [];
  private readonly cells = new Map<string, { machines: Machine[]; crew: CrewMember[] }>();
  private readonly spots = new Map<string, Spot[]>();
  /** Vehicles somebody drove off with or hit, and when. */
  readonly taken = new Map<string, number>();
  /** Which way the wind goes, in radians: at night a crane hangs loose in it. Whoever draws it says so. */
  vane = 0.7;

  constructor(
    readonly city: City,
    private readonly finder: Finder,
    private readonly hollows: Hollows,
  ) {
    const first = known.get(city);
    if (first) {
      this.machines = first.machines;
      this.crew = first.crew;
      this.hauls = first.hauls;
      this.cells = first.cells;
      this.spots = first.spots;
      this.later = first.later;
      this.lands = first.lands;
      this.coasts = first.coasts;
      this.grounds = first.grounds;
      return;
    }
    known.set(city, this);
    this.coasts = city.islands.map(({ shore }) => {
      const shape: Poly = { x: [], y: [], tag: [] };
      const box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
      for (let i = 0; i < shore.length; i += 2) {
        const [x, y] = [shore[i] as number, shore[i + 1] as number];
        shape.x.push(x);
        shape.y.push(y);
        [box[0], box[1]] = [Math.min(box[0], x), Math.min(box[1], y)];
        [box[2], box[3]] = [Math.max(box[2], x), Math.max(box[3], y)];
      }
      return { shape, box };
    });
    const all: Spot[] = [];
    city.islands.forEach((island, n) => {
      this.lay(island);
      const { spots, spotKind } = island;
      for (let s = 0; s < spotKind.length; s++) {
        const at = (k: number) => spots[s * SPOT_STRIDE + k] as number;
        const spot: Spot = {
          key: `spot:${n}:${s}`,
          name: NAMES[spotKind[s] as number] as SpotName,
          x: at(0),
          y: at(1),
          dx: at(2),
          dy: at(3),
          floor: Math.min(0, at(4)),
          dice: diceOf(s),
        };
        if (at(4) > 1) continue;
        all.push(spot);
        const key = cellOf(spot.x, spot.y);
        const list = this.spots.get(key);
        if (list) list.push(spot);
        else this.spots.set(key, [spot]);
      }
    });
    const gantries: Spot[] = [];
    for (const s of all) {
      const seed = hash(city.thingSeed, Math.round(s.x), Math.round(s.y), 882);
      // Who is there is worked out when somebody comes close.
      const later = (make: () => void) => {
        const cell = cellOf(s.x, s.y);
        const list = this.later.get(cell);
        if (list) list.push(make);
        else this.later.set(cell, [make]);
      };
      if (s.name === "gantry") gantries.push(s);
      else if (s.name === "crane") {
        this.machine(s, "crane", seed, unit(seed) * CRANE_ROUND);
        later(() => this.site(s, seed));
      } else if (s.name === "digger") {
        this.machine(s, "digger", seed, unit(seed) * DIG_ROUND);
        later(() => this.around(s, seed, ["foreman", "builder"], [7, 10], 0.55, true));
      } else if (s.name === "bucketwheel" || s.name === "conveyor" || s.name === "goliath") {
        this.machine(s, s.name, seed, unit(seed) * SWEEP);
        const own = city.islands[Number(s.key.split(":")[1])];
        if (s.name === "bucketwheel" && own) later(() => this.pit(s, seed, own));
      } else if (s.name === "gate") {
        this.machine(s, "gate", seed, 0);
        later(() => this.around(s, seed, ["guard", "guard"], [2.5, 6], 0.9, false));
      } else if (s.name === "hall") later(() => this.shed(s, seed));
      else if (s.name === "trawler") {
        later(() => this.around(s, seed, ["docker", "docker"], [4, 9], 0.7, false));
      }
    }
    this.quays(gantries);
  }
  private readonly later = new Map<string, (() => void)[]>();

  private machine(
    s: Spot,
    what: MachineName,
    seed: number,
    phase: number,
    job: Machine["job"] = "alone",
  ) {
    const { key, x, y, dx, dy, floor, dice } = s;
    const heaps = ["coal", "ore", "gravel"];
    const grab =
      what === "gantry" &&
      job === "alone" &&
      [...this.spotsNear(x, y, 70)].some(
        (o) => heaps.includes(o.name) && Math.hypot(o.x - x, o.y - y) < 80,
      );
    const own = { key, what, x, y, dx, dy, floor, dice, phase, job, seed, grab };
    this.machines.push(own);
    this.cell(x, y).machines.push(own);
    return own;
  }

  // --- Building sites ---

  private site(s: Spot, seed: number) {
    const crew: CrewName[] = ["builder", "builder", "welder", "foreman", "builder"];
    this.around(s, seed, crew, [4, 15], 0.8, true);
    this.around(s, seed + 1, ["guard"], [5, 8], 0.5, false);
  }

  // --- The quarry ---

  /**
   * Dumpers go down the ramps to where the stone is dug, and up again full. The way follows from the ground
   * itself: from ramp to ramp over the middle of each floor, as far down as nothing stands in the way.
   */
  private pit(m: Spot, seed: number, island: City["islands"][0]) {
    const ground = this.hollows;
    const ramps: { top: [number, number]; foot: [number, number]; from: number; to: number }[] = [];
    const { paths } = island;
    for (let i = 0; i < paths.kind.length; i++) {
      if (paths.kind[i] !== PATH.pit) continue;
      const { x, y } = polyAt(paths, i);
      if (x.length !== 4) continue;
      const mid = (a: number, b: number): [number, number] => [
        ((x[a] as number) + (x[b] as number)) / 2,
        ((y[a] as number) + (y[b] as number)) / 2,
      ];
      const [top, foot] = [mid(0, 1), mid(2, 3)];
      if (Math.hypot(top[0] - m.x, top[1] - m.y) > QUARRY) continue;
      const deep = (p: [number, number]) => ground.at(...p)?.z ?? 0;
      ramps.push({ top, foot, from: deep(top), to: deep(foot) });
    }
    ramps.sort((a, b) => b.from - a.from);
    const [first] = ramps;
    if (!first) return;
    const angle = (p: [number, number]) => Math.atan2(p[1] - m.y, p[0] - m.x);
    const spot = (turn: number, r: number): [number, number] => [
      m.x + Math.cos(turn) * r,
      m.y + Math.sin(turn) * r,
    ];
    /** The middle of a floor in one direction, between its two walls. */
    const middle = (turn: number, z: number): [number, number] | null => {
      const free: number[] = [];
      for (let r = 20; r < QUARRY; r += 2) {
        if (Math.abs((ground.at(...spot(turn, r))?.z ?? 0) - z) < 0.2) free.push(r);
      }
      return free.length > 6 ? spot(turn, free[free.length >> 1] as number) : null;
    };
    // The middle of the road, from the rim down.
    const road: [number, number][] = [first.top, first.foot];
    let ends = 2;
    ramps.forEach((ramp, k) => {
      if (k > 0) road.push(ramp.top, ramp.foot);
      const next = ramps[k + 1];
      const from = angle(ramp.foot);
      const round = next ? modulo(angle(next.top) - from, Math.PI * 2) : 1.2;
      for (let t = 0.3; t < round - 0.2; t += 0.22) {
        const p = middle(from + t, ramp.to);
        if (p) road.push(p);
      }
      ends = road.length;
    });
    for (; ends > 4; ends--) {
      const way = road.slice(0, ends);
      // Down on the one side, up on the other.
      const side = (list: [number, number][], off: number) =>
        list.map((p, i): [number, number] => {
          const [a, b] = [list[Math.max(0, i - 1)], list[Math.min(list.length - 1, i + 1)]] as [
            [number, number],
            [number, number],
          ];
          const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          return [p[0] - ((b[1] - a[1]) / len) * off, p[1] + ((b[0] - a[0]) / len) * off];
        });
      const points = [...side(way, 2.8), ...side([...way].reverse(), 2.8)];
      const ring = between([...points, points[0] as [number, number]], 3);
      if (!ring.every(([x, y]) => this.isClear(x, y, 1.6, m))) continue;
      const stops: HaulStop[] = [
        { near: points[0] as [number, number], wait: 7, load: false },
        { near: points[way.length - 1] as [number, number], wait: 12, load: true },
      ];
      const haul = haulOf(`pit:${m.key}`, points, 4, 6.5, stops, 4, seed);
      this.hauls.push({ haul, convoy: null, vehicle: "earthmaw" });
      return;
    }
  }

  /** A forklift that goes out by one door of a shed and in by the other, and who works there. */
  private shed(s: Spot, seed: number) {
    this.around(s, seed, ["docker", "checker", "docker", "sweeper"], [14, 19], 0.6, false);
    const vehicle = "prongs";
    for (const side of [1, -1]) {
      const from = turnBy(seed, 7) < 0.5 ? -24 : 0;
      for (const out of [18, 16, 15]) {
        const at = (a: number, b: number): [number, number] => {
          const [p, q] = [a, b * side];
          return [s.x + p * s.dx - q * s.dy, s.y + p * s.dy + q * s.dx];
        };
        const points = [at(from, 7), at(from, out), at(from + 24, out), at(from + 24, 7)];
        const line = [points[1], points[2]] as [number, number][];
        const door = [at(from, 13), at(from + 24, 13)];
        if (![...door, ...between(line, 2)].every(([x, y]) => this.isClear(x, y, 1.1, s))) continue;
        const stops: HaulStop[] = [
          // Inside, where nobody sees how it loads.
          { at: 0, wait: 6 + turnBy(seed, 2) * 6, load: true },
          { at: 0.5, wait: 4, load: false },
        ];
        const haul = haulOf(`${s.key}:${side}`, points, 2.4, 3.4, stops, 1, seed, s.floor);
        this.hauls.push({ haul, convoy: null, vehicle });
        break;
      }
      // Only at one of its long sides is there room, or on both.
      if (turnBy(seed, 3) < 0.5) break;
    }
  }

  // --- The quay ---

  /** Cranes in pairs: the first takes a box off a tractor, the second puts one on. */
  private quays(all: Spot[]) {
    const left = new Set(all);
    for (const a of all) {
      if (!left.delete(a)) continue;
      const seed = hash(this.city.thingSeed, Math.round(a.x), Math.round(a.y), 883);
      // Along the quay, with the sea to the left or the right.
      const mate = [...left].find((b) => {
        const [ex, ey] = [b.x - a.x, b.y - a.y];
        const along = Math.abs(ey * a.dx - ex * a.dy);
        return Math.abs(ex * a.dx + ey * a.dy) < 1 && along > 20 && along < 34;
      });
      const way = mate ? Math.sign((mate.y - a.y) * a.dx - (mate.x - a.x) * a.dy) : 1;
      const [ux, uy] = [-a.dy * way, a.dx * way];
      const gap = mate ? Math.hypot(mate.x - a.x, mate.y - a.y) : 0;
      const convoy = this.convoy(a, [ux, uy], gap, seed);
      if (mate) left.delete(mate);
      // Without tractors each does the same, a bit later than the one beside it.
      const phaseOf = (at: number) => (convoy ? convoy.haul.phase + at : unit(seed) * CYCLE);
      const first = this.machine(
        a,
        "gantry",
        seed,
        phaseOf(convoy?.takes ?? convoy?.gives ?? 0) - 31,
        !convoy ? "alone" : mate ? "export" : "import",
      );
      this.under(first, [ux, uy], seed);
      if (mate) {
        const second = this.machine(
          mate,
          "gantry",
          seed,
          phaseOf(convoy?.gives ?? 23) - 31,
          convoy ? "import" : "alone",
        );
        this.under(second, [ux, uy], seed + 1);
      }
      // On the ship somebody loosens the boxes, and on the quay somebody looks after it all.
      this.around(a, seed, ["checker", "foreman", "docker"], [9, 16], 0.75, false);
    }
  }

  private readonly ways: [number, number][] = [];
  /** The round of the tractors below the cranes, when nothing stands in the way. */
  private convoy(a: Spot, [ux, uy]: [number, number], gap: number, seed: number): Convoy | null {
    // Metres from the crane to the lane along the stacks.
    const back = 23.5;
    const at = (u: number, w: number): [number, number] => [
      a.x + u * ux - w * a.dx,
      a.y + u * uy - w * a.dy,
    ];
    for (const [from, to] of [
      [-26, 20],
      [-30, 22],
      [-26, 26],
      [-34, 18],
      [-24, 32],
    ] as const) {
      const points = [at(from, 0), at(gap + to, 0), at(gap + to, back), at(from, back)];
      const ring = [...points, points[0] as [number, number]];
      const way = between(ring, 3);
      if (!way.every(([x, y]) => this.isClear(x, y, 1.7))) continue;
      // Not through the round of the next pair of cranes.
      const meets = (p: [number, number]) =>
        this.ways.some((q) => Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) < 9);
      if (way.some(meets)) continue;
      // The yard crane stands over the way back, with its legs between the masts.
      const mid = [6, 0, 12, -5]
        .map((k) => (gap + from + to) / 2 + k)
        .find((u) => [-7.6, 0, 7.6].every((k) => this.isClear(...at(u + k, back + 4.2), 0.6)));
      if (mid === undefined) continue;
      this.ways.push(...way);
      // A tractor stops that far past the hook, because the box lies on what it pulls.
      const pulls = 6.7;
      const spots = [
        at(-20, 0),
        at(pulls, 0),
        ...(gap ? [at(gap + pulls, 0)] : []),
        at(mid - pulls, back),
      ];
      const haul = haulOf(
        `quay:${a.key}`,
        points,
        5.5,
        5,
        spots.map((p, k) => ({
          near: p,
          // The rest of two minutes they wait in line.
          wait: k === 0 ? null : k === spots.length - 1 ? 34 : 9,
          load: false,
        })),
        2,
        seed,
        0,
        2 * CYCLE,
      );
      const stops = haul.stops.map((s) => s.from);
      const convoy: Convoy = {
        haul,
        seed,
        takes: gap ? (stops[1] as number) : null,
        gives: (gap ? stops[2] : stops[1]) as number,
      };
      this.hauls.push({ haul, convoy, vehicle: "quayhopper" });
      const [sx, sy] = at(mid, back);
      const strider: Spot = {
        key: `strider:${a.key}`,
        name: "gantry",
        x: sx,
        y: sy,
        // It looks at the stacks.
        dx: -a.dx,
        dy: -a.dy,
        floor: 0,
        dice: turnBy(seed, 5),
      };
      const phase = haul.phase + (stops[stops.length - 1] as number);
      this.machine(strider, "strider", seed, phase, gap ? "export" : "import");
      return convoy;
    }
    return null;
  }

  /** Two who take the locks off while the box hangs. */
  private under(m: Machine, [ux, uy]: [number, number], seed: number) {
    for (const s of [-1, 1]) {
      const [x, y] = [m.x + ux * s * 7.4 + m.dx * 3.2, m.y + uy * s * 7.4 + m.dy * 3.2];
      if (!this.isClear(x, y, 0.5)) continue;
      this.person(x, y, -m.dx, -m.dy, "lasher", seed * 2 + s, m.floor, false);
    }
  }

  // --- Who is there ---

  /** People round something, each where nothing stands and not on the street. */
  private around(
    s: Spot,
    seed: number,
    who: readonly CrewName[],
    [near, far]: readonly [number, number],
    odds: number,
    day: boolean,
  ) {
    who.forEach((name, k) => {
      if (turnBy(seed, k * 5 + 20) > odds) return;
      for (let n = 0; n < 4; n++) {
        const roll = (q: number) => turnBy(seed, k * 40 + n * 4 + q + 60);
        const [c, d] = [roll(0) * 2 - 1, roll(1) * 2 - 1];
        const len = Math.hypot(c, d) || 1;
        const r = near + roll(2) * (far - near);
        const [x, y] = [s.x + (c / len) * r, s.y + (d / len) * r];
        if (!this.isClear(x, y, 0.7)) continue;
        if (Math.abs((this.hollows.at(x, y)?.z ?? 0) - s.floor) > 0.5) continue;
        this.person(x, y, -c / len, -d / len, name, hash(seed, k, n, 884), s.floor, day);
        return;
      }
    });
  }

  private person(
    x: number,
    y: number,
    dx: number,
    dy: number,
    who: CrewName,
    seed: number,
    floor: number,
    day: boolean,
  ) {
    const id = -(8e9 + (Math.abs(hash(seed, Math.round(x), Math.round(y), 885)) % 9e8));
    const own = { id, who, x, y, dx, dy, floor, day };
    this.crew.push(own);
    this.cell(x, y).crew.push(own);
  }

  // --- What stands where ---

  /** Whether there is room for something round, `r` metres from its middle. On land, and not in a house. */
  isClear(x: number, y: number, r: number, but: { key: string } | null = null): boolean {
    if (!this.finder.blockAt(x, y) && !this.onQuay(x, y)) return false;
    for (const s of this.spotsNear(x, y, 58)) {
      if (s.key === but?.key) continue;
      const [long, wide] = SIZE[s.name] ?? [0.9, 0.9];
      if (long === 0) continue;
      const [ex, ey] = [x - s.x, y - s.y];
      const a = Math.abs(ex * s.dx + ey * s.dy) - long / 2;
      const b = Math.abs(ey * s.dx - ex * s.dy) - wide / 2;
      if (Math.max(a, b) < r) return false;
    }
    for (const h of this.finder.housesIn(x - r, y - r, x + r, y + r)) {
      const [ex, ey] = [x - h.x, y - h.y];
      if (Math.abs(ex * h.ux + ey * h.uy) > h.width / 2 + r) continue;
      if (Math.abs(ey * h.ux - ex * h.uy) < h.depth / 2 + r) return false;
    }
    return true;
  }

  /** The harbour is no block of streets: its ground lies in the map as paths, with basins in it. */
  private onQuay(x: number, y: number): boolean {
    const list = this.grounds.get(cellOf(x, y));
    if (!list) return false;
    let dry = this.onLand(x, y);
    for (const { shape, wet } of list) {
      if ((wet || !dry) && holds(shape, x, y)) {
        if (wet) return false;
        dry = true;
      }
    }
    return dry;
  }
  /** Whether a spot lies inside a coast. A coast has thousands of points, so it is asked once per 4 m. */
  private onLand(x: number, y: number): boolean {
    const [i, j] = [Math.round(x / 4), Math.round(y / 4)];
    const key = `${i},${j}`;
    let own = this.lands.get(key);
    if (own === undefined) {
      own = this.coasts.some(
        ({ shape, box }) =>
          x > box[0] && y > box[1] && x < box[2] && y < box[3] && holds(shape, i * 4, j * 4),
      );
      this.lands.set(key, own);
    }
    return own;
  }
  private readonly lands = new Map<string, boolean>();
  private readonly coasts: { shape: Poly; box: [number, number, number, number] }[];
  private readonly grounds = new Map<string, { shape: Poly; wet: boolean }[]>();
  private lay({ paths }: City["islands"][0]) {
    for (let i = 0; i < paths.kind.length; i++) {
      const kind = paths.kind[i] as number;
      if (!GROUNDS.has(kind) && kind !== PATH.basin) continue;
      const shape = polyAt(paths, i);
      const own = { shape, wet: kind === PATH.basin };
      const [x0, x1] = [Math.min(...shape.x), Math.max(...shape.x)];
      const [y0, y1] = [Math.min(...shape.y), Math.max(...shape.y)];
      for (let p = Math.floor(x0 / CELL); p <= Math.floor(x1 / CELL); p++) {
        for (let q = Math.floor(y0 / CELL); q <= Math.floor(y1 / CELL); q++) {
          const list = this.grounds.get(`${p},${q}`);
          if (list) list.push(own);
          else this.grounds.set(`${p},${q}`, [own]);
        }
      }
    }
  }

  private *spotsNear(x: number, y: number, far: number): Iterable<Spot> {
    for (let i = Math.floor((x - far) / CELL); i <= Math.floor((x + far) / CELL); i++) {
      for (let j = Math.floor((y - far) / CELL); j <= Math.floor((y + far) / CELL); j++) {
        yield* this.spots.get(`${i},${j}`) ?? [];
      }
    }
  }

  private cell(x: number, y: number) {
    const key = cellOf(x, y);
    let cell = this.cells.get(key);
    if (!cell) {
      cell = { machines: [], crew: [] };
      this.cells.set(key, cell);
    }
    return cell;
  }

  /** All that is left to work out, a small part of the city at a time. */
  *work(): Generator<void> {
    for (const [key, later] of this.later) {
      this.later.delete(key);
      for (const make of later) make();
      yield;
    }
  }

  /** The machines and the people in a rectangle. */
  near(x0: number, y0: number, x1: number, y1: number) {
    const [machines, crew]: [Machine[], CrewMember[]] = [[], []];
    const inside = (p: { x: number; y: number }) => p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1;
    // From high up nobody asks for people, and working them all out at once would take a while.
    const close = x1 - x0 < 2200 && this.later.size > 0;
    // Somebody here can belong to a yard that lies just outside.
    const [first, top] = [Math.floor((x0 - STRAY) / CELL), Math.floor((y0 - STRAY) / CELL)];
    for (let i = first; close && i <= Math.floor((x1 + STRAY) / CELL); i++) {
      for (let j = top; j <= Math.floor((y1 + STRAY) / CELL); j++) {
        const later = this.later.get(`${i},${j}`);
        this.later.delete(`${i},${j}`);
        for (const make of later ?? []) make();
      }
    }
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) {
      for (let j = Math.floor(y0 / CELL); j <= Math.floor(y1 / CELL); j++) {
        const cell = this.cells.get(`${i},${j}`);
        if (!cell) continue;
        for (const m of cell.machines) if (inside(m)) machines.push(m);
        for (const c of cell.crew) if (inside(c)) crew.push(c);
      }
    }
    return { machines, crew };
  }

  // --- What the clock says ---

  /** Every vehicle that goes round in a rectangle, at a moment in seconds. */
  haulers(now: number, x0: number, y0: number, x1: number, y1: number): Hauler[] {
    const out: Hauler[] = [];
    for (const { haul, convoy, vehicle } of this.hauls) {
      const [bx0, by0, bx1, by1] = haul.box;
      if (bx1 < x0 || bx0 > x1 || by1 < y0 || by0 > y1) continue;
      for (let k = 0; k < haul.many; k++) {
        const id = `${haul.id}:${k}`;
        const gone = this.taken.get(id);
        // Somebody brings a new one after a few minutes.
        if (gone !== undefined && now - gone < 240 && now >= gone) continue;
        const t = now - haul.phase - (k * haul.round) / haul.many;
        const { s, v, load, turn } = spotAt(haul, t);
        const [x, y, dx, dy] = along(haul, s, 1.8);
        if (x < x0 || x > x1 || y < y0 || y > y1) continue;
        const dice = turnBy(convoy?.seed ?? haul.seed, k + 300);
        // Over a ramp it goes down with the ground.
        const h = vehicle === "earthmaw" ? (this.hollows.at(x, y)?.z ?? 0) : haul.floor;
        const own = { id, vehicle, x, y, dx, dy, v, dice, load, h, trailer: null };
        if (!convoy) out.push(own);
        else {
          const [tx, ty, ex, ey] = along(haul, s - 6.7, 4.2);
          const box = this.boxOn(convoy, t - turn * haul.round, turn * haul.many + k);
          out.push({ ...own, trailer: { x: tx, y: ty, dx: ex, dy: ey, load: box } });
        }
      }
    }
    return out;
  }

  /** The dice of the box on a tractor, `t` seconds into its round. Each visit has a number. */
  private boxOn({ seed, takes, gives, haul }: Convoy, t: number, visit: number): number | null {
    const stack = (haul.stops[haul.stops.length - 1] as { from: number }).from;
    if (t >= gives + 4 && t < stack + STRIDER.grab) return boxDice(seed, visit, 0);
    if (takes === null) return null;
    // A box for the ship, that the yard crane put on it.
    if (t >= stack + STRIDER.drop) return boxDice(seed, visit + haul.many, 1);
    return t < takes + 4 ? boxDice(seed, visit, 1) : null;
  }

  /** The hook of a crane, by the clock. `rest`: from 0 to 1 how much nobody works, so the wind has its arm. */
  hookOf(m: Machine, now: number, rest = 0): Hook {
    const mine = this.mine.get(m.key);
    if (!mine) return this.byClock(m, now, rest);
    if (mine.left === null) return mine.hook;
    // Whoever worked it is gone. A while later it goes back to its own work, without a jump.
    const t = (now - mine.left - 6) / 9;
    if (t <= 0) return { ...mine.hook, load: null };
    const own = this.byClock(m, now, rest);
    if (t >= 1) {
      this.mine.delete(m.key);
      return own;
    }
    const part = t * t * (3 - 2 * t);
    const { hook } = mine;
    const far = modulo(own.turn - hook.turn + Math.PI, Math.PI * 2) - Math.PI;
    return {
      turn: hook.turn + far * part,
      out: hook.out + (own.out - hook.out) * part,
      high: hook.high + (own.high - hook.high) * part,
      load: null,
    };
  }
  /** Bars of gates that are up, from 0 to 1, by the key of the gate and the side. */
  readonly bars = new Map<string, number>();
  /** Cranes that somebody works by hand, and since when nobody does any more. */
  readonly mine = new Map<string, { hook: Hook; left: number | null }>();

  private byClock(m: Machine, now: number, rest: number): Hook {
    if (m.what === "crane") {
      const works = craneHook(m, now);
      if (rest <= 0) return works;
      // Loose in the wind, so at night they all look the same way.
      const sway = 0.06 * Math.sin(now * 0.13 + m.phase);
      // Counted from where it begins, or it could suddenly be shorter the other way round.
      const from = m.dice * Math.PI * 2;
      const way = this.vane - Math.atan2(m.dy, m.dx);
      const wind = from + modulo(way - from + Math.PI, Math.PI * 2) - Math.PI;
      const far = wind + sway - works.turn;
      return {
        turn: works.turn + far * rest,
        out: works.out + (9 - works.out) * rest,
        high: works.high + (43 - works.high) * rest,
        load: rest < 0.2 ? works.load : null,
      };
    }
    if (m.what === "strider") return striderHook(m, now);
    return gantryHook(m, now);
  }
}

const cellOf = (x: number, y: number) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
export const boxDice = (seed: number, visit: number, way: number): number =>
  unit(hash(seed, visit, way, 886));

/** Points along a line, at most `step` metres apart. */
function between(line: [number, number][], step: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 1; i < line.length; i++) {
    const [[px, py], [qx, qy]] = [line[i - 1], line[i]] as [[number, number], [number, number]];
    const n = Math.ceil(Math.hypot(qx - px, qy - py) / step);
    for (let k = 0; k <= n; k++) out.push([px + ((qx - px) * k) / n, py + ((qy - py) * k) / n]);
  }
  return out;
}

/** A spot on a round and the way it looks, from its tail to its nose. */
function along(haul: Haul, s: number, reach: number): [number, number, number, number] {
  const [px, py] = haul.line(s - reach);
  const [qx, qy] = haul.line(s + reach);
  const len = Math.hypot(qx - px, qy - py) || 1;
  return [(px + qx) / 2, (py + qy) / 2, (qx - px) / len, (qy - py) / len];
}

/** From 0 to 1, slow at both ends. */
const ease = (t: number, from: number, to: number) => {
  const p = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return p * p * (3 - 2 * p);
};
const modulo = (t: number, round: number) => ((t % round) + round) % round;

/** How high the hook hangs over the ship, over a trailer, and on its way. */
const [ON_SHIP, ON_WHEELS, ON_WAY] = [9.5, 4, 22];
/** Metres from the crane to the middle of the ship. */
const SEA = 23;

/**
 * A ship crane does one box a minute. At second 33 it is at the trailer, and lets go or locks on; at
 * second 2 the same on the ship. It is empty one way and full the other.
 */
function gantryHook(m: Machine, now: number): Hook {
  const at = now - m.phase;
  const t = modulo(at, CYCLE);
  const visit = Math.floor(at / CYCLE);
  const sea = ease(t, 42, 51) + 1 - ease(t, 12, 21);
  const out = SEA * Math.min(1, sea);
  const down =
    t < 12 || t > 51
      ? ON_WAY + (ON_SHIP - ON_WAY) * (t > 51 ? ease(t, 51, 59) : 1 - ease(t, 3, 12))
      : ON_WAY + (ON_WHEELS - ON_WAY) * (ease(t, 21, 31) - ease(t, 36, 43));
  // Nobody loads a ship with what it just brought: with an export box it is the other way round.
  const full = m.job === "export" ? t >= 35 || t < 2 : t >= 2 && t < 35;
  const way = m.job === "export" ? 1 : 0;
  const number = m.job === "export" && t < 2 ? visit - 1 : visit;
  return { turn: 0, out, high: down, load: full ? boxDice(m.seed, number, way) : null };
}

/** Seconds after a tractor stopped at which the yard crane lifts its box, and puts the next one on. */
export const STRIDER = { grab: 5, drop: 30 } as const;
/** Metres from the lane to the first row of the stack, and how high that is. */
const [ROW, TOP] = [9.4, 9];
function striderHook(m: Machine, now: number): Hook {
  const at = now - m.phase;
  const t = modulo(at, CYCLE);
  const visit = Math.floor(at / CYCLE);
  const { grab, drop } = STRIDER;
  const two = m.job === "export";
  // Out to the stack with one box, and back with the other.
  const out = ROW * (ease(t, 10, 14) - (two ? ease(t, 22, 26) : ease(t, 24, 30)));
  const low = (from: number, to: number, z: number) =>
    (z - 13) * (ease(t, from - 4, from) - ease(t, to, to + 4));
  const high =
    13 + low(4, grab, ON_WHEELS) + low(17, 18, TOP) + (two ? low(drop - 1, drop, ON_WHEELS) : 0);
  let load: number | null = null;
  if (t >= grab && t < 18) load = boxDice(m.seed, visit, 0);
  else if (two && t >= 18 && t < drop) load = boxDice(m.seed, visit + 2, 1);
  return { turn: 0, out, high, load };
}

/** What a tower crane does: up from one heap, round, and down on the floor they build. */
function craneHook(m: Machine, now: number): Hook {
  const roll = (k: number) => turnBy(m.seed, k + 400);
  const at = now + m.phase;
  const t = modulo(at, CRANE_ROUND);
  const visit = Math.floor(at / CRANE_ROUND);
  const from = m.dice * Math.PI * 2;
  const far = (roll(1) < 0.5 ? -1 : 1) * (1.2 + roll(2) * 1.4);
  const [r0, r1] = [16 + roll(3) * 18, 12 + roll(4) * 16];
  const over = ease(t, 16, 44) - ease(t, 60, 86);
  const [z0, z1] = [1.6, 3 + Math.floor(roll(5) * 4) * 3];
  const low = (a: number, b: number, z: number) =>
    (z - 30) * (ease(t, a - 9, a) - ease(t, b, b + 9));
  const high = 30 + low(91, 95, z0) + low(1, 6, z0) + low(52, 57, z1);
  const load = t >= 5 && t < 56 ? turnBy(m.seed, visit + 500) : null;
  return { turn: from + far * over, out: r0 + (r1 - r0) * over, high: Math.max(1.6, high), load };
}

/** The arm of a digger: how far its cab has turned, how far out the bucket is, how high, and full or not. */
export function digging(m: Machine, now: number) {
  const t = modulo(now + m.phase, DIG_ROUND);
  const side = m.dice < 0.5 ? -1 : 1;
  const turn = side * 1.7 * (ease(t, 6, 10) - ease(t, 13, 17.5));
  const dig = ease(t, 0, 3) - ease(t, 3.5, 6);
  const out = 5.2 - 1.4 * ease(t, 1, 5) + 1.4 * ease(t, 11, 14);
  const high = 2.3 - 2.1 * dig;
  return { turn, out, high, full: t > 4.5 && t < 11.5, falls: t > 10.8 && t < 12.6 };
}

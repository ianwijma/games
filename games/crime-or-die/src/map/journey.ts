/**
 * Plans a trip from one spot to another, like the transit app on a phone: where to walk, which exit to
 * take, where to get on, change and get off, and how much time you have for that. It goes by the real
 * timetable. The map generator shows it, and the phone in the game can use it as it is.
 */
import { along } from "./along";
import { titleOf } from "./board";
import type { Point } from "./extras";
import { Ways } from "./network";
import { holds, type Poly } from "./poly";
import { rideTime } from "./transit/drive";
import { facing, pieceOf } from "./transit/paths";
import type { City, Island, System, TransitLine, TransitStop } from "./types";

/** Metres per second on foot, from map.md section 9. */
const WALK = 4;
/** Nobody walks further than this to a stop, in metres. */
const FAR = 1500;
/** From one stop to another to change, and over the roads from one to the ferry. */
const [CHANGE, TO_FERRY] = [260, 1000] as const;
/** What you can take. The ferry is no line of an island: see `Sails`. */
export type Kind = System | "ferry";
/** Seconds down or up the stairs of a station. For the metro: as far as the hall. */
const STAIRS: Record<Kind, number> = {
  ...{ metro: 8, express: 9, tram: 1, bus: 1 },
  ...{ train: 8, ferry: 1 },
};
/** Seconds from there onto the vehicle, or off it. Every metro line lies on a floor of its own, and to a ferry goes a ramp. */
const boarding = ({ system, layer }: Pick<Line, "system" | "layer">): number =>
  system === "metro" ? 4 + 3 * layer : system === "ferry" ? 8 : 1;
/** Nobody counts on a change with less time left than this, in seconds. */
const SPARE = 5;
/** Getting on once more has to win at least this many seconds. */
const HASSLE = 30;
/** Nobody gets on more often than this in one trip. */
const MOST = 8;

/** What the lines over the water are called on board, whichever way you go. */
const ISLAND: Partial<Record<Kind, string>> = {
  bus: "Island bus",
  train: "Train",
  ferry: "Ferry",
};

/** Something you walk to: a stop with its best exit, or where you want to be. */
export interface Place {
  name: string;
  x: number;
  y: number;
  /** Which island, and which stop there. -1 for the start and the end of the trip. The landing of a ferry comes after all stops. */
  island: number;
  stop: number;
  /** The letter of the exit to go in or out by, and where it leads. */
  exit?: string;
  leads?: string;
}
export interface Walk {
  kind: "walk";
  from: Place;
  to: Place;
  /** 0 when you change without leaving the stop. */
  metres: number;
  /** With the stairs, from one vehicle to the platform of the next. */
  seconds: number;
  path: Float32Array;
}
export interface Ride {
  kind: "ride";
  from: Place;
  to: Place;
  island: number;
  system: Kind;
  /** A place in `Transit.lines`. For a ferry there is none with this number. */
  line: number;
  title: string;
  /** The name on the front: the last stop in this direction. */
  towards: string;
  /** How many stops further you get off. */
  stops: number;
  /** Seconds you stand on the platform until it leaves, and seconds on board. */
  wait: number;
  seconds: number;
  /** A moment when one leaves here, and how many seconds later the next one does. */
  leaves: number;
  every: number;
  /** The way it goes, one piece per island. */
  paths: Float32Array[];
}
export type Leg = Walk | Ride;
export interface Journey {
  seconds: number;
  /** The same trip on foot all the way, or null when that cannot be done. */
  onFoot: number | null;
  /** You always walk before a ride and after it. The time between two rides is that walk and the wait. */
  legs: Leg[];
}

/** One direction of a line. All in seconds, on the clock of whoever runs the vehicles. */
export interface Run {
  /** From one vehicle to the next, and until one is back where it was. */
  every: number;
  round: number;
  /** Per stop, in the order of `TransitLine.stops`: when the same vehicle comes in, and when it leaves. */
  comes: number[];
  leaves: number[];
}
/** When everything drives. The map page has one, and the game has its own. */
export interface Timetable {
  /** A place in `City.islands` and in the lines there. `way`: 1 along its path, -1 back. */
  run(island: number, line: number, way: 1 | -1): Run | undefined;
  /** Whether a line to another island really drives on there. Otherwise it turns round on this side. */
  crosses(island: number, line: number): boolean;
  /** The ferries, one for every line. Left out: none sails in this city. */
  sails?: readonly Sails[];
}
/** One side of the ferry: the island, what the landing is called, and where you wait. */
export interface End {
  island: number;
  name: string;
  x: number;
  y: number;
}
/** The ferry between two islands (row 495), in seconds on the same clock. */
export interface Sails {
  ends: readonly [End, End];
  /** Over the water, from the first one to the second. */
  path: Float32Array;
  every: number;
  round: number;
  /** When the same ferry comes in at the first one and at the second, and when it leaves there. */
  comes: readonly [number, number];
  leaves: readonly [number, number];
}
/** A line of an island, or this half of the ferry. */
type Line = Pick<TransitLine, "name" | "path" | "stops" | "layer" | "to"> & { system: Kind };
type Halt = Pick<TransitStop, "name" | "x" | "y"> & { system: Kind };
/** Metres round where you wait for the ferry that still belong to the island: its concrete lies in the sea. */
const PIER = 75;

/** What is left of `a` after as many times `b` as fit in it. Never below zero. */
const rest = (a: number, b: number): number => ((a % b) + b) % b;
/** How long you wait for the next one you can really catch, when you get to the platform at `now`. */
const waitFor = ({ leaves, every }: { leaves: number; every: number }, now: number): number =>
  SPARE + rest(leaves - now - SPARE, every);

/** The same trip, when you leave at `now` on the clock of the timetable. */
export function leavingAt(j: Pick<Journey, "legs" | "onFoot">, now: number): Journey {
  let seconds = 0;
  const legs = j.legs.map((leg): Leg => {
    if (leg.kind === "walk") {
      seconds += leg.seconds;
      return leg;
    }
    const wait = waitFor(leg, now + seconds);
    seconds += wait + leg.seconds;
    return { ...leg, wait };
  });
  return { seconds, onFoot: j.onFoot, legs };
}

interface Edge {
  to: number;
  cost: number;
  /** For getting on: you leave when the vehicle does. */
  next?: { leaves: number; every: number };
}
/** A place in the plan: a stop where you stand, or a vehicle of a line at one of its stops. */
interface Node {
  island: number;
  stop: number;
  /** -1 at the stop. Else the line you are in, and which of its stops it is at. */
  line: number;
  at: number;
  way: number;
  /** It drives off from there now. Else it just came in. */
  off: boolean;
}
/** Somewhere on the way: a place in the plan, and how many seconds after the start. */
interface Moment {
  node: number;
  time: number;
}

const between = (a: { x: number; y: number }, b: { x: number; y: number }): number =>
  Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y));

/** A path from its end to its start. */
function pairsBack(path: Float32Array): number[] {
  const out: number[] = [];
  for (let i = path.length - 2; i >= 0; i -= 2) {
    out.push(path[i] as number, path[i + 1] as number);
  }
  return out;
}

/** A landing on an island. */
interface Pier {
  sails: Sails;
  /** Which of its two ends this is, the island on the other side, and the way from here to the middle of the water. */
  e: 0 | 1;
  end: End;
  to: string;
  over: Float32Array;
}

/** Everything about one island that a trip needs. Worked out once. */
class Land {
  readonly ways: Ways;
  /** Those of its transit, and after them the ferry and its landing, when that is here. */
  readonly stops: Halt[];
  readonly lines: Line[];
  /** Per stop: the point of the road network next to it. */
  readonly door: number[];
  /** Per line, per stop: how many metres along its path. */
  readonly along: number[][];
  private readonly shore: Poly;
  constructor(
    readonly island: Island,
    readonly piers: readonly Pier[] = [],
  ) {
    const { stops, lines } = island.transit;
    this.stops = [
      ...stops,
      ...piers.map(({ end: { name, x, y } }) => ({ name, x, y, system: "ferry" }) as const),
    ];
    this.lines = [
      ...lines,
      ...piers.map(({ to, over: path }, k): Line => {
        return { name: "Ferry", path, stops: [stops.length + k], layer: 0, to, system: "ferry" };
      }),
    ];
    this.ways = new Ways(island.roads);
    this.door = this.stops.map((s) => this.nearest(s));
    this.along = this.lines.map((l) =>
      l.stops.map((n) => {
        const s = this.stops[n] as Halt;
        return along(l.path, s.x, s.y);
      }),
    );
    this.shore = { x: [], y: [], tag: [] };
    for (let i = 0; i < island.shore.length; i += 2) {
      this.shore.x.push(island.shore[i] as number);
      this.shore.y.push(island.shore[i + 1] as number);
    }
  }
  has(x: number, y: number): boolean {
    if (this.piers.some(({ end }) => between(end, { x, y }) < PIER)) return true;
    return holds(this.shore, x, y);
  }
  /** Metres from the road to a stop. Only a landing lies that far from it that it counts. */
  beside(stop: number): number {
    const s = this.stops[stop] as Halt;
    const k = this.door[stop] as number;
    return s.system === "ferry" && this.ways.count > 0
      ? between(s, { x: this.ways.x(k), y: this.ways.y(k) })
      : 0;
  }
  nearest(spot: { x: number; y: number }): number {
    let [best, least] = [0, Infinity];
    for (let k = 0; k < this.ways.count; k++) {
      const [dx, dy] = [this.ways.x(k) - spot.x, this.ways.y(k) - spot.y];
      const d = dx * dx + dy * dy;
      if (d < least) [least, best] = [d, k];
    }
    return best;
  }
}

export class Trips {
  private readonly lands: Land[];
  private readonly nodes: Node[] = [];
  private readonly edges: Edge[][] = [];
  /** Per island, per stop: its node on the platform. */
  private readonly platform: number[][] = [];

  constructor(city: City, timetable: Timetable) {
    const { sails: ferries = [] } = timetable;
    this.lands = city.islands.map((island, i) => {
      const piers = ferries.flatMap((sails): Pier[] => {
        const { path, ends } = sails;
        const e = ends[0].island === i ? 0 : 1;
        if (ends[e].island !== i) return [];
        const half = Math.ceil(path.length / 4) * 2;
        const back = () => Float32Array.from(pairsBack(path.slice(half)));
        const over = e === 0 ? path.slice(0, half + 2) : back();
        const to = (city.islands[(ends[1 - e] as End).island] as Island).name;
        return [{ sails, e, end: ends[e], to, over }];
      });
      return new Land(island, piers);
    });
    const run = (i: number, l: number, way: 1 | -1): Run | undefined => {
      const land = this.lands[i];
      const pier = land?.piers[l - land.island.transit.lines.length];
      if (!pier) return timetable.run(i, l, way);
      const { e, sails } = pier;
      const { every, round, comes, leaves } = sails;
      return { every, round, comes: [comes[e]], leaves: [leaves[e]] };
    };
    /** At every last stop before the water: where one leaves for the other side, and comes in from there. */
    const [over, back] = [new Map<string, number>(), new Map<string, number>()];
    const add = (n: Node): number => {
      this.nodes.push(n);
      this.edges.push([]);
      return this.nodes.length - 1;
    };
    this.lands.forEach(({ stops, lines }, i) => {
      this.platform.push(
        stops.map((_, stop) => add({ island: i, stop, line: -1, at: 0, way: 0, off: false })),
      );
      // Changing at the same place, or a stop round the corner.
      stops.forEach((a, n) => {
        stops.forEach((b, m) => {
          if (n === m) return;
          const d = between(a, b);
          if (d > CHANGE) return;
          const cost = (d * 1.25) / WALK + STAIRS[a.system] + STAIRS[b.system];
          this.join(this.platform[i]?.[n], this.platform[i]?.[m], cost);
        });
      });
      lines.forEach((line, l) => {
        for (const way of [1, -1] as const) {
          const times = run(i, l, way);
          if (!times) continue;
          const { every, round, comes, leaves } = times;
          const ride = line.stops.map((stop, k) => {
            const own = { island: i, stop, line: l, at: k, way };
            const [here, gone] = [add({ ...own, off: false }), add({ ...own, off: true })];
            const outside = this.platform[i]?.[stop];
            const next = { leaves: leaves[k] as number, every };
            // To stay where you are comes first: getting off and on again wins nothing.
            this.join(here, gone, next.leaves - (comes[k] as number));
            this.join(here, outside, boarding(line));
            this.join(outside, gone, boarding(line), next);
            return [here, gone] as const;
          });
          for (let k = 0; k + 1 < ride.length; k++) {
            const [a, b] = way > 0 ? [k, k + 1] : [k + 1, k];
            const time = rest((comes[b] as number) - (leaves[a] as number), round);
            this.join(ride[a]?.[1], ride[b]?.[0], time);
          }
          const last = ride[ride.length - 1];
          if (last && way > 0) over.set(`${i} ${l}`, last[1]);
          else if (last) back.set(`${i} ${l}`, last[0]);
        }
      });
    });
    // Hardly any landing has a stop round the corner. For a ferry a walk of some minutes is worth it.
    this.lands.forEach((land, i) => {
      land.stops.forEach((own, quay) => {
        // Where no road is there is nothing else to walk to.
        if (own.system !== "ferry" || land.ways.count === 0) return;
        const { far } = land.ways.from(land.door[quay] as number, () => 1);
        land.stops.forEach((s, stop) => {
          const metres = land.beside(quay) + (far[land.door[stop] as number] as number);
          if (stop === quay || metres > TO_FERRY || between(s, own) <= CHANGE) return;
          const cost = metres / WALK + STAIRS[s.system] + STAIRS.ferry;
          for (const [a, b] of [
            [stop, quay],
            [quay, stop],
          ] as const) {
            this.walks.set(`${i} ${a} ${i} ${b}`, { metres });
            this.join(this.platform[i]?.[a], this.platform[i]?.[b], cost);
          }
        });
      });
    });
    // Over the water you stay on board: the line there is the other half of this one.
    this.lands.forEach(({ island, lines }, i) => {
      lines.forEach((line, l) => {
        const { system } = line;
        if (line.to === undefined) return;
        const o = this.lands.findIndex((land) => land.island.name === line.to);
        const there = this.lands[o]?.lines ?? [];
        const m = there.findIndex((b) => b.system === system && b.to === island.name);
        const [out, home] = [run(i, l, 1), run(o, m, -1)];
        if (o < 0 || m < 0 || !out || !home) return;
        const other = there[m] as Line;
        if (system === "ferry" || timetable.crosses(i, l)) {
          // The same train drives on, so its timetable says how long it takes.
          const [leaves, comes] = [
            out.leaves[line.stops.length - 1],
            home.comes[other.stops.length - 1],
          ];
          const time = rest((comes as number) - (leaves as number), out.round);
          this.join(over.get(`${i} ${l}`), back.get(`${o} ${m}`), time);
          return;
        }
        // The bus turns round before the bridge. From its last stop it is a walk to that of the bus there.
        const [ax, ay] = line.path.slice(-2) as unknown as Point;
        const [bx, by] = other.path.slice(-2) as unknown as Point;
        const water = between({ x: ax, y: ay }, { x: bx, y: by });
        const metres = this.beyond(i, l) + water + this.beyond(o, m);
        const [a, b] = [line.stops[line.stops.length - 1], other.stops[other.stops.length - 1]];
        const path = [...this.tail(i, l), ...pairsBack(this.tail(o, m))];
        this.walks.set(`${i} ${a} ${o} ${b}`, { metres, path: Float32Array.from(path) });
        const cost = metres / WALK + 2 * STAIRS[system];
        this.join(this.platform[i]?.[a as number], this.platform[o]?.[b as number], cost);
      });
    });
  }
  /**
   * The long walks from one stop to another: over a bridge, from the last one on one side to that on the other, and between a ferry
   * and what stops closest to it. Without a path that is over the roads.
   */
  private readonly walks = new Map<string, { metres: number; path?: Float32Array }>();

  /** The way of a line from its last stop to where it leaves the island. */
  private tail(island: number, line: number): Float32Array {
    const land = this.lands[island] as Land;
    const { path } = land.island.transit.lines[line] as TransitLine;
    const stops = land.along[line] as number[];
    return pieceOf(path, stops[stops.length - 1] ?? 0, Infinity);
  }

  private join(
    from: number | undefined,
    to: number | undefined,
    cost: number,
    next?: { leaves: number; every: number },
  ) {
    if (from !== undefined && to !== undefined) this.edges[from]?.push({ to, cost, next });
  }

  /** Metres from the last stop of a line to where it leaves the island. */
  private beyond(island: number, line: number): number {
    const land = this.lands[island] as Land;
    const { path } = land.island.transit.lines[line] as TransitLine;
    let long = 0;
    for (let k = 2; k < path.length; k += 2) {
      const [dx, dy] = [
        (path[k] as number) - (path[k - 2] as number),
        (path[k + 1] as number) - (path[k - 1] as number),
      ];
      long += Math.sqrt(dx * dx + dy * dy);
    }
    const stops = land.along[line] as number[];
    return Math.max(0, long - (stops[stops.length - 1] ?? 0));
  }

  /** Which island a spot lies on, or -1 at sea. */
  islandAt(x: number, y: number): number {
    return this.lands.findIndex((l) => l.has(x, y));
  }

  /**
   * The best way from one spot to the other when you leave at `now` on the clock of the timetable, or null
   * when there is none. That is the quickest one, but not with a change that wins next to nothing.
   */
  plan(from: { x: number; y: number }, to: { x: number; y: number }, now: number): Journey | null {
    const [a, b] = [this.islandAt(from.x, from.y), this.islandAt(to.x, to.y)];
    if (a < 0 || b < 0) return null;
    const [here, there] = [this.reach(a, from), this.reach(b, to)];
    const onFoot = a === b ? this.walkable(here, there, from, to) : null;

    // Every place counts once for each number of rides it took to get there.
    const all = this.nodes.length;
    const time = new Float64Array(all * (MOST + 1)).fill(Infinity);
    const by = new Int32Array(time.length).fill(-1);
    /** The least rides anyone got to a place with so far. */
    const fewest = new Uint8Array(all).fill(MOST + 1);
    const todo = new Heap();
    (this.platform[a] as number[]).forEach((node, stop) => {
      const metres = here.metres[stop] as number;
      if (metres > FAR) return;
      time[node] = metres / WALK + STAIRS[this.stop(a, stop).system];
      todo.push(node, time[node] as number);
    });
    const ends = new Map<number, number>();
    (this.platform[b] as number[]).forEach((node, stop) => {
      const metres = there.metres[stop] as number;
      if (metres <= FAR) ends.set(node, metres / WALK + STAIRS[this.stop(b, stop).system]);
    });
    let best = onFoot === null ? Infinity : onFoot / WALK;
    let last = -1;
    for (let next = todo.pop(); next; next = todo.pop()) {
      const [spot, spent] = next;
      if (spent > (time[spot] as number)) continue;
      if (spent >= best) break;
      const node = spot % all;
      const rides = (spot - node) / all;
      // Someone was here sooner, with just as few rides.
      if (rides >= (fewest[node] as number)) continue;
      fewest[node] = rides;
      const more = ends.get(node);
      if (more !== undefined && spent + more + rides * HASSLE < best) {
        [best, last] = [spent + more + rides * HASSLE, spot];
      }
      for (const e of this.edges[node] as Edge[]) {
        const ready = spent + e.cost;
        const then = e.next ? ready + waitFor(e.next, now + ready) : ready;
        const other = e.to + all * (rides + (e.next ? 1 : 0));
        if (other >= time.length || then >= (time[other] as number)) continue;
        time[other] = then;
        by[other] = spot;
        todo.push(other, then);
      }
    }
    if (best === Infinity) return null;
    const start: Place = { name: "Start", ...from, island: a, stop: -1 };
    const end: Place = { name: "Where you want to be", ...to, island: b, stop: -1 };
    const foot = onFoot === null ? null : onFoot / WALK;
    const chain: Moment[] = [];
    for (let n = last; n >= 0; n = by[n] as number) {
      chain.unshift({ node: n % all, time: time[n] as number });
    }
    if (foot !== null && chain.every(({ node }) => (this.nodes[node] as Node).line < 0)) {
      const path = this.walkPath(a, here.door, there.door, from, to);
      const metres = onFoot as number;
      const legs: Leg[] = [{ kind: "walk", from: start, to: end, metres, seconds: foot, path }];
      return { seconds: foot, onFoot: foot, legs };
    }
    const legs = this.legs(chain, start, end, here, there);
    return leavingAt({ legs, onFoot: foot }, now);
  }

  private stop(island: number, stop: number): Halt {
    return (this.lands[island] as Land).stops[stop] as Halt;
  }

  /** How far it is over the roads from a spot to every stop of its island. */
  private reach(island: number, spot: { x: number; y: number }) {
    const land = this.lands[island] as Land;
    // An island without a road: right over the land.
    if (land.ways.count === 0) {
      const metres = land.stops.map((s) => between(spot, s) * 1.25);
      return { door: 0, far: new Float64Array(1), near: Infinity, metres };
    }
    const door = land.nearest(spot);
    const { far } = land.ways.from(door, () => 1);
    const near = between(spot, { x: land.ways.x(door), y: land.ways.y(door) });
    const metres = land.door.map((k, stop) => {
      const direct = between(spot, this.stop(island, stop));
      // Round the corner you do not walk over the middle of the main roads.
      return direct < 120 ? direct * 1.2 : near + (far[k] as number) + land.beside(stop);
    });
    return { door, far, near, metres };
  }

  private walkable(
    here: { far: Float64Array; near: number },
    there: { door: number; near: number },
    from: { x: number; y: number },
    to: { x: number; y: number },
  ): number | null {
    const direct = between(from, to);
    if (direct < 120) return direct * 1.2;
    // Without a road: right over the land.
    if (here.near === Infinity) return direct * 1.25;
    const metres = here.near + (here.far[there.door] as number) + there.near;
    return metres === Infinity ? null : metres;
  }

  private walkPath(
    island: number,
    a: number,
    b: number,
    from: { x: number; y: number },
    to: { x: number; y: number },
  ): Float32Array {
    const { ways } = this.lands[island] as Land;
    const isShort = between(from, to) < 120 || ways.count === 0;
    const way = isShort ? [] : ways.route(a, b, () => 1);
    return Float32Array.from([
      from.x,
      from.y,
      ...way.flatMap((k) => [ways.x(k), ways.y(k)]),
      to.x,
      to.y,
    ]);
  }

  /**
   * A stop as something to walk to or from: at the exit closest to where you come from or go to. Some
   * exits only have the trains of one direction, so it matters which ride comes before or after.
   */
  private placeAt(
    island: number,
    stop: number,
    other: { x: number; y: number },
    ride: Node | undefined,
  ): Place {
    const { kerbs, lines } = (this.lands[island] as Land).island.transit;
    const s = this.stop(island, stop);
    const line = ride && ride.line >= 0 ? lines[ride.line] : undefined;
    const way = ride && line ? ride.way * facing(line, s as TransitStop) : 0;
    const own = kerbs.filter(
      (k) => k.stop === stop && k.exit !== "" && (k.serves === 0 || way === 0 || k.serves === way),
    );
    const place = { name: s.name, x: s.x, y: s.y, island, stop };
    if (own.length === 0) return place;
    const best = own.reduce((p, q) => (between(p, other) <= between(q, other) ? p : q));
    return { ...place, x: best.x, y: best.y, exit: best.exit, leads: best.leads };
  }

  private legs(
    chain: Moment[],
    start: Place,
    end: Place,
    here: { door: number; metres: number[] },
    there: { door: number; metres: number[] },
  ): Leg[] {
    const out: Leg[] = [];
    const nodes = chain.map(({ node }) => this.nodes[node] as Node);
    const timeAt = (k: number) => (chain[k] as Moment).time;
    const first = nodes[0] as Node;
    const final = nodes[nodes.length - 1] as Node;
    const land = (i: number) => this.lands[i] as Land;
    /** The walk you are on. Past a stop where you do not get on it goes on. */
    let way: Walk | null = null;
    const walk = (
      from: Place,
      to: Place,
      metres: number,
      seconds: number,
      doors: [number, number],
      over?: Float32Array,
    ) => {
      const path = over
        ? Float32Array.from([from.x, from.y, ...over, to.x, to.y])
        : this.walkPath(from.island, ...doors, from, to);
      if (way) {
        way.to = to;
        way.metres += metres;
        way.seconds += seconds;
        way.path = Float32Array.from([...way.path.slice(0, -2), ...path.slice(2)]);
        return;
      }
      way = { kind: "walk", from, to, metres, seconds, path };
      out.push(way);
    };
    walk(
      start,
      this.placeAt(first.island, first.stop, start, nodes[1]),
      here.metres[first.stop] as number,
      timeAt(0),
      [here.door, land(first.island).door[first.stop] as number],
    );
    /** Seconds to get off the last vehicle. */
    let steps = 0;
    for (let k = 1; k < nodes.length; k++) {
      const [before, now] = [nodes[k - 1] as Node, nodes[k] as Node];
      if (before.line < 0 && now.line < 0) {
        const [a, b] = [this.stop(before.island, before.stop), this.stop(now.island, now.stop)];
        const doors: [number, number] = [
          land(before.island).door[before.stop] as number,
          land(now.island).door[now.stop] as number,
        ];
        const long = this.walks.get(`${before.island} ${before.stop} ${now.island} ${now.stop}`);
        walk(
          this.placeAt(before.island, before.stop, b, nodes[k - 2]),
          this.placeAt(now.island, now.stop, a, nodes[k + 1]),
          long?.metres ?? between(a, b) * 1.25,
          steps + timeAt(k) - timeAt(k - 1),
          doors,
          long?.path,
        );
        steps = 0;
        continue;
      }
      if (before.line >= 0) continue;
      const line = land(now.island).lines[now.line] as Line;
      if (!way) {
        // From one line to the other without going out.
        const { name, x, y } = this.stop(now.island, now.stop);
        const stay = { name, x, y, island: now.island, stop: now.stop };
        walk(stay, stay, 0, steps, [0, 0]);
      }
      (way as unknown as Walk).seconds += boarding(line);
      way = null;
      // Everything until you stand on a platform again is one ride.
      let e = k;
      while ((nodes[e + 1] as Node).line >= 0) e++;
      steps = timeAt(e + 1) - timeAt(e);
      const off = nodes[e] as Node;
      const ride = nodes.slice(k, e + 1);
      const lastLine = land(off.island).lines[off.line] as Line;
      const ends = off.way > 0 ? lastLine.stops[lastLine.stops.length - 1] : lastLine.stops[0];
      // On the sign of a ferry stands the island, as on whatever else goes there.
      const isFerry = lastLine.system === "ferry";
      const towards = isFerry
        ? land(off.island).island.name
        : off.way > 0 && lastLine.to !== undefined
          ? lastLine.to
          : this.stop(off.island, ends as number).name;
      const paths: Float32Array[] = [];
      for (const i of [...new Set(ride.map((n) => n.island))]) {
        const own = ride.filter((n) => n.island === i);
        const [p, q] = [own[0] as Node, own[own.length - 1] as Node];
        const at = land(i).along[p.line] as number[];
        const { path } = land(i).lines[p.line] as Line;
        // Over the water the line runs on to its end.
        const [from, to] = [at[p.at] as number, at[q.at] as number];
        const [lo, hi] = [Math.min(from, to), i === now.island && i === off.island ? 0 : Infinity];
        paths.push(pieceOf(path, lo, Math.max(from, to, hi)));
      }
      // A bus line stops where the bridge begins, and goes on where it ends.
      const [p, q] = paths;
      if (line.system === "bus" && p && q) {
        paths.push(Float32Array.from([...p.slice(-2), ...q.slice(-2)]));
      }
      // Both halves of the ferry are one line on the map, without a seam at sea.
      if (isFerry && p && q) paths.splice(0, 2, Float32Array.from([...p, ...pairsBack(q)]));
      // How you got on says when it leaves.
      const ways = this.edges[(chain[k - 1] as Moment).node] as Edge[];
      const on = ways.find((o) => o.to === chain[k]?.node) as Edge;
      const { leaves, every } = on.next as NonNullable<Edge["next"]>;
      out.push({
        kind: "ride",
        from: this.placeAt(now.island, now.stop, this.stop(now.island, now.stop), now),
        to: this.placeAt(off.island, off.stop, end, off),
        island: now.island,
        system: line.system,
        line: now.line,
        title:
          line.to === undefined
            ? titleOf(line as TransitLine)
            : (ISLAND[line.system] ?? "Island line"),
        towards,
        stops: ride.filter((n) => !n.off).length,
        // Depends on when you leave: see `leavingAt`.
        wait: 0,
        seconds: timeAt(e) - timeAt(k),
        leaves,
        every,
        paths,
      });
      k = e;
    }
    const metres = there.metres[final.stop] as number;
    walk(
      this.placeAt(final.island, final.stop, end, nodes[nodes.length - 2]),
      end,
      metres,
      steps + metres / WALK + STAIRS[this.stop(final.island, final.stop).system],
      [land(final.island).door[final.stop] as number, there.door],
    );
    return out;
  }
}

/** The cheapest one always comes out first. */
class Heap {
  private readonly items: [node: number, cost: number][] = [];
  push(node: number, cost: number) {
    const { items } = this;
    items.push([node, cost]);
    for (let i = items.length - 1; i > 0; ) {
      const up = (i - 1) >> 1;
      if ((items[up] as [number, number])[1] <= (items[i] as [number, number])[1]) break;
      [items[up], items[i]] = [items[i] as [number, number], items[up] as [number, number]];
      i = up;
    }
  }
  pop(): [number, number] | undefined {
    const { items } = this;
    const top = items[0];
    const end = items.pop();
    if (!top || !end || items.length === 0) return top;
    items[0] = end;
    for (let i = 0; ; ) {
      let m = i;
      for (const c of [i * 2 + 1, i * 2 + 2]) {
        if (
          c < items.length &&
          (items[c] as [number, number])[1] < (items[m] as [number, number])[1]
        )
          m = c;
      }
      if (m === i) return top;
      [items[m], items[i]] = [items[i] as [number, number], items[m] as [number, number]];
      i = m;
    }
  }
}

/**
 * Step 5c: trams, elevated trains, the metro and buses. All but the metro run over the main roads.
 * The numbers come from docs/crime-or-die/research/22 and 23, the rules from map.md section 7.
 */
import { along } from "./along";
import { type Drive, drivable, tooTight } from "./bends";
import type { Point } from "./extras";
import { cityRadiusAt, type Plan } from "./islands";
import { Kerbs } from "./kerbs";
import { layEnds, toPath } from "./lineends";
import { digStation, type Site } from "./metrostation";
import { closest, Ways } from "./network";
import { atan2, clamp, cos, Rng, sin, TAU, turn } from "./num";
import { EXPRESS_HIGH, raiseStation } from "./overstation";
import type { PolySet } from "./poly";
import { numberOf, type Settings, ZONES } from "./settings";
import { depthOf, inStation, railsOf, STATION_LOOKS, stationAt } from "./stations";
import { heightAt } from "./terrain";
import {
  ASHORE,
  digTrainStop,
  piersOf,
  type RailInput,
  stopsAt,
  straightened,
  trainRails,
  type WayIn,
} from "./trainstation";
import { layStop, TRAM_HALF } from "./tramstop";
import {
  type Bridge,
  type District,
  type Kerbside,
  type Network,
  ROAD,
  type Station,
  type StationPlan,
  type System,
  type Terrain,
  type Transit,
  type TransitLine,
  type TransitStop,
  type Widths,
} from "./types";

/**
 * Metres per second between stops, how much faster it gets in every second, and seconds at a stop. A
 * bus is the slowest: it stands in the traffic. How often one comes is a setting: see `Transit.every`.
 */
export const DRIVE: Record<System, { speed: number; gain: number; wait: number }> = {
  tram: { speed: 11, gain: 1, wait: 9 },
  express: { speed: 18, gain: 1, wait: 12 },
  metro: { speed: 20, gain: 1.1, wait: 12 },
  bus: { speed: 9, gain: 1, wait: 8 },
  // Faster than a real one there: nobody likes to wait.
  train: { speed: 38, gain: 2, wait: 14 },
};
/** What runs over the roads. The metro and the railway have a way of their own. */
type OnRoad = Exclude<System, "metro" | "train">;

/** How fast it gets on a ride of this length, and how many seconds it takes to get there. */
function topOf(system: System, metres: number): [speed: number, ramp: number] {
  const { speed, gain } = DRIVE[system];
  // Between two stops close to each other it has to brake before it is at full speed.
  const top = Math.min(speed, Math.sqrt(Math.max(0, metres) * gain));
  return [top, top / gain];
}

/** Seconds from standing still at one stop to standing still at the next. */
export function rideTime(system: System, metres: number): number {
  const [top, ramp] = topOf(system, metres);
  return top > 0 ? metres / top + ramp : 0;
}

/**
 * How far it is after so many seconds. Heavy things start slowly, get up to speed, and brake just as
 * gently before the next stop.
 */
export function rideAt(system: System, metres: number, seconds: number): number {
  const [top, ramp] = topOf(system, metres);
  if (top <= 0) return 0;
  const all = metres / top + ramp;
  const t = clamp(seconds, 0, all);
  /** Metres in the first seconds, when the speed goes up like an S. */
  const start = (s: number) => {
    const u = s / ramp;
    return top * ramp * (u * u * u - (u * u * u * u) / 2);
  };
  if (t < ramp) return start(t);
  if (t > all - ramp) return metres - start(all - t);
  return start(ramp) + top * (t - ramp);
}
/** How wide a bend is. Trams get round tight street corners, an elevated train needs more room. */
const BENDS: Record<OnRoad, Drive> = {
  tram: { spare: TRAM_HALF + 0.2, least: 10, most: 26 },
  express: { spare: 1, least: 14, most: 34 },
  bus: { spare: 1, least: 8, most: 11 },
};
/** No rails go round a corner tighter than this. A bit more than what a tram and a train can take. */
const TIGHTEST = { tram: 6.5, express: 11.5 };
/** How long a stop is, in metres. */
export const STOP_LONG: Record<System, number> = {
  ...{ tram: 36, express: 84, metro: 110, bus: 14 },
  train: 96,
};
/**
 * Metres of straight road between the end of a stop and any crossing, small streets too: what it should
 * be, and the least. A tram also has a ramp and a zebra there.
 */
export const OFF_CROSSING: Record<OnRoad, readonly [far: number, close: number]> = {
  tram: [24, 15],
  express: [12, 5],
  bus: [18, 10],
};
/** A kerb that moves less than this many metres to the side is straight enough for a stop. */
const SWAY = 2;
/** How far a metro tunnel runs on past the middle of the last station. */
const PAST = 66;
/** The numbers in the settings are for an island of this many kilometres. */
const USUAL = 5.5;
/** Buses do not serve every corner: this part of the city lying near a stop is enough. */
const SERVED = 0.93;
/** How far people walk to a bus, in metres. */
const WALK = 360;

/** How often each mix comes up in a hundred: on the main island, and on the others. */
const MIXES: [systems: System[], hub: number, other: number][] = [
  [[], 0, 12],
  [["tram"], 6, 22],
  [["express"], 4, 12],
  [["metro"], 6, 17],
  [["tram", "express"], 17, 10],
  [["tram", "metro"], 24, 13],
  [["express", "metro"], 14, 8],
  [["tram", "express", "metro"], 29, 6],
];

/**
 * Which systems an island has. Not every island has everything: a small one often has one, or only
 * buses, which run everywhere.
 */
export function systemsOf(settings: Settings, seed: number, plan: Plan): System[] {
  const mix = String(settings["transit-mix"]);
  if (mix === "none" || plan.theme >= 0) return [];
  if (mix !== "mixed" && mix !== "one-mix") return mix.split("-and-") as System[];
  const hub = plan.index === 0 || mix === "one-mix";
  let roll = new Rng(seed, 90, mix === "one-mix" ? 0 : plan.index).next() * 100;
  for (const [systems, often, other] of MIXES) {
    roll -= hub ? often : other;
    if (roll < 0) return systems;
  }
  return ["tram"];
}

/** How much a line wants to run over a road, per class, lower is better. */
const TASTE: Record<OnRoad, number[]> = {
  tram: [Infinity, 3.2, 0.8, 1, Infinity],
  express: [Infinity, 0.75, 0.85, 2.4, Infinity],
  // A street here is one along a storm channel. The small streets are no part of the network.
  bus: [Infinity, 2.4, 0.95, 1, 1.8],
};
/** The narrowest road each fits on, in metres. */
const ROOM: Record<OnRoad, number> = { tram: 14, express: 14, bus: 5 };
/** How good a zone is for the end of a line: lower is better. */
const END: Partial<Record<(typeof ZONES)[number], number>> = {
  countryside: 0.9,
  parks: 0.4,
  industry: 0.1,
  "leisure-coast": -0.2,
};
/** How many people want a bus in a zone, compared with the others. */
const RIDERS: Partial<Record<(typeof ZONES)[number], number>> = {
  countryside: 0.06,
  parks: 0.3,
  industry: 0.6,
};

interface Input {
  settings: Settings;
  plan: Plan;
  /** All islands, for the lines that go on to the next one. */
  plans: Plan[];
  net: Network;
  districts: District[];
  /** Per block: its district, or -1. */
  blockDistrict: ArrayLike<number>;
  blocks: PolySet;
  bridges: Bridge[];
  widths: Widths;
  terrain: Terrain;
  /** On the finished map: the middle of the island, the airport and the bus station. */
  middle: Point;
  airport: Point | null;
  station: Point | null;
  /** The cutting of the railway, when this island has one. */
  rails: RailInput | null;
  seed: number;
}

/** A piece of pavement before its stop has a name. */
type Pavement = Omit<Kerbside, "stop" | "exit" | "leads" | "serves">;
type Exits = (Pavement & Partial<Pick<Kerbside, "serves">>)[];

/** Seconds between two vehicles of a line. In the settings that is in minutes. */
const timetable = (settings: Settings): Record<System, number> => {
  const of = (system: System) => numberOf(settings, `${system}-every`) * 60;
  return {
    ...{ tram: of("tram"), express: of("express"), metro: of("metro"), bus: of("bus") },
    train: of("train"),
  };
};

/** An island where nothing runs. */
export const noTransit = (settings: Settings): Transit => ({
  lines: [],
  stops: [],
  kerbs: [],
  stations: [],
  every: timetable(settings),
});

export function layTransit(o: Input): Transit {
  const none = noTransit(o.settings);
  // An islet is a few minutes on foot from end to end.
  if (o.plan.theme >= 0 || o.net.edges.length === 0) return none;
  return new Planner(o).run();
}

/** A stop on a piece of road, so the next line over that piece stops there too. */
interface Known {
  stop: number;
  /** Metres from the first point of the piece. */
  far: number;
}

class Planner {
  private readonly ways: Ways;
  private readonly kerbs: Kerbs;
  private readonly rng: Rng;
  private readonly lines: TransitLine[] = [];
  private readonly stops: TransitStop[] = [];
  private beside: Kerbside[] = [];
  private readonly stations: Station[] = [];
  /** Per line above the ground: the pieces of road it runs over. */
  private readonly shared: { line: TransitLine; pieces: Set<number> }[] = [];
  /** Which way a metro line runs through a stop, by "line stop". */
  private readonly heading = new Map<string, Point>();
  /** For what the stations look like, so that another station does not move the lines. */
  private readonly art: Rng;
  /** Per piece of road, per system: how many lines run over it. */
  private readonly busy: Record<System, Uint8Array>;
  private readonly known = new Map<string, Known[]>();
  /** Per piece: how much steeper roads cost, 1 on flat ground. */
  private readonly steep: Float32Array;
  /** Per point: the zone of the nearest district, which way it lies from the middle and how far. */
  private readonly zone: Uint8Array;
  private readonly angle: Float32Array;
  private readonly far: Float32Array;
  /** The junction in the middle of the city, and which points you can get to from there. */
  private readonly hub: number;
  private readonly open: Uint8Array;
  private readonly size: number;
  private readonly systems: System[];

  constructor(private readonly o: Input) {
    const { plan, net, terrain, districts, middle } = o;
    this.systems = systemsOf(o.settings, o.seed, plan);
    this.ways = new Ways(net);
    this.kerbs = new Kerbs(o.blocks);
    this.rng = new Rng(o.seed, 91, plan.index);
    this.art = new Rng(o.seed, 93, plan.index);
    this.size = (plan.mean * 2.56) / 1000;
    const { count } = this.ways;
    const pieces = this.ways.long.length;
    const list = () => new Uint8Array(pieces);
    this.busy = { tram: list(), express: list(), metro: list(), bus: list(), train: list() };
    const up = Float32Array.from({ length: count }, (_, k) =>
      heightAt(terrain, this.ways.x(k), this.ways.y(k)),
    );
    this.steep = Float32Array.from({ length: pieces }, (_, e) => {
      const [a, b] = [net.edges[e * 3] as number, net.edges[e * 3 + 1] as number];
      const rise = Math.abs((up[a] as number) - (up[b] as number));
      return 1 + Math.max(0, rise / Math.max(1, this.ways.long[e] as number) - 0.03) * 30;
    });
    this.zone = new Uint8Array(count);
    this.angle = new Float32Array(count);
    this.far = new Float32Array(count);
    for (let k = 0; k < count; k++) {
      const [x, y] = [this.ways.x(k), this.ways.y(k)];
      let near = Infinity;
      for (const d of districts) {
        const off = (d.x - x) * (d.x - x) + (d.y - y) * (d.y - y);
        if (off < near) [near, this.zone[k]] = [off, d.zone];
      }
      const [dx, dy] = [x - middle[0], y - middle[1]];
      this.angle[k] = atan2(dy, dx);
      this.far[k] = Math.sqrt(dx * dx + dy * dy) / cityRadiusAt(plan, this.angle[k] as number);
    }
    this.open = new Uint8Array(count).fill(1);
    this.hub = this.junction(middle[0], middle[1], Infinity);
    this.open.fill(0);
    if (this.hub >= 0) {
      const todo = [this.hub];
      this.open[this.hub] = 1;
      for (const k of todo) {
        for (const e of this.ways.of(k)) {
          const next = this.ways.other(e, k);
          if (this.open[next]) continue;
          this.open[next] = 1;
          todo.push(next);
        }
      }
    }
  }

  run(): Transit {
    const { systems } = this;
    const every = timetable(this.o.settings);
    if (this.hub < 0) return { lines: [], stops: [], kerbs: [], stations: [], every };
    // The elevated railway takes the widest roads first. Trams stay out from under it.
    if (systems.includes("express")) this.overground("express", "express-stop-gap", 0.5);
    if (systems.includes("tram")) this.overground("tram", "tram-stop-gap", 0.45);
    if (systems.includes("metro")) this.metro();
    this.buses();
    // Last, so that the other lines are the same with and without it.
    if (this.o.rails) this.railway(this.o.rails);
    const { lines, stops, stations } = this;
    // Where another tram runs on past the end of a line, there are no buffers.
    for (const s of stations) {
      if (s.plan === "end" && lines.filter((l) => l.stops.includes(s.stop)).length > 1) {
        s.plan = (stops[s.stop] as TransitStop).half < 12 ? "thin" : "boulevard";
        s.things = s.things.filter((t) => t.kind !== "buffer");
      }
    }
    nameStops(stops, this.beside, this.o, this.gate() >= 0 ? this.o.airport : null);
    this.paint();
    const transit = { lines, stops, kerbs: this.beside, stations, every };
    lines.forEach((line, n) => {
      if (line.system === "bus" || line.system === "train") return;
      const halts = line.stops.flatMap((stop) => {
        const station = stationAt(transit, stop, n);
        return station ? [{ at: along(line.path, station.x, station.y), station }] : [];
      });
      const high = { metro: depthOf(line), express: EXPRESS_HIGH, tram: 0 }[line.system];
      const long = lengthOf(line.path);
      line.rails = railsOf(line.path, long, halts, line.system, high, this.o.terrain);
    });
    const stationsOf = (n: number) =>
      (lines[n] as TransitLine).stops.flatMap((stop) => stationAt(transit, stop, n) ?? []);
    layEnds(lines, stationsOf, this.o.blocks, this.o.terrain);
    return transit;
  }

  /** Gives every station its colours and materials. None looks like the one before it. */
  private paint() {
    const { art } = this;
    const { plan, middle } = this.o;
    for (const system of ["metro", "express", "tram", "train"] as const) {
      const looks: readonly string[] = STATION_LOOKS[system];
      const own = this.stations.filter((s) => this.stops[s.stop]?.system === system);
      if (system === "tram") {
        // All stops of an island are of one make, as in a real city.
        const look = art.int(looks.length);
        for (const s of own) s.look = look;
        continue;
      }
      const deck = looks.map((_, n) => n);
      for (let k = deck.length - 1; k > 0; k--) {
        const o = art.int(k + 1);
        [deck[k], deck[o]] = [deck[o] as number, deck[k] as number];
      }
      const apart = (a: { x: number; y: number }, x: number, y: number) =>
        (a.x - x) * (a.x - x) + (a.y - y) * (a.y - y);
      // The oldest and proudest one lies in the middle of the main island.
      const palace = looks.indexOf("palace");
      if (palace >= 0 && plan.index === 0)
        deck.splice(0, 0, ...deck.splice(deck.indexOf(palace), 1));
      own.sort((a, b) => apart(a, ...middle) - apart(b, ...middle));
      own.forEach((s, n) => {
        // The one that is used furthest away, or not at all.
        let most = -1;
        for (const look of deck) {
          let near = Infinity;
          for (const o of own.slice(0, n))
            if (o.look === look) near = Math.min(near, apart(o, s.x, s.y));
          if (near > most) [most, s.look] = [near, look];
        }
      });
    }
  }

  /** Adds a stop. Its name comes when all of them are there. */
  private stopAt(s: Omit<TransitStop, "name" | "zone" | "dice">, pavements: Exits): number {
    const stop = this.stops.length;
    this.stops.push({ ...s, name: "", zone: 0, dice: 0 });
    this.beside.push(
      ...pavements.map((p) => ({ serves: 0 as const, ...p, stop, exit: "", leads: "" })),
    );
    return stop;
  }

  /** What every station says of its spot on the map. */
  private baseOf(stop: number, line: number, x: number, y: number, dx: number, dy: number) {
    return { stop, line, x, y, dx, dy, ground: heightAt(this.o.terrain, x, y) };
  }

  /** How many lines: the setting is for an island of the usual size, a bigger one gets more. */
  private count(name: string): number {
    const wanted = numberOf(this.o.settings, name);
    if (wanted <= 0) return 0;
    return clamp(Math.round((wanted * this.size) / USUAL), 1, 40);
  }

  /** The junction closest to a spot. Highways alone make a poor one. */
  private junction(x: number, y: number, most: number, not: number[] = []): number {
    let [best, least] = [-1, most];
    for (let k = 0; k < this.ways.count; k++) {
      if (this.ways.degree(k) < 3 || !this.open[k] || not.includes(k)) continue;
      const [dx, dy] = [this.ways.x(k) - x, this.ways.y(k) - y];
      const roads = [...this.ways.of(k)].map((e) => this.ways.road(e));
      const d = Math.sqrt(dx * dx + dy * dy) + (roads.every((r) => r === ROAD.highway) ? 150 : 0);
      if (d < least) [least, best] = [d, k];
    }
    return best;
  }

  /** The best spot to end a line that runs out of the middle in this direction. */
  private end(angle: number, wide: number, not: number[]): number {
    let [best, least] = [-1, Infinity];
    for (let k = 0; k < this.ways.count; k++) {
      if (!this.open[k] || this.ways.degree(k) < 3) continue;
      const far = this.far[k] as number;
      const off = turn(this.angle[k] as number, angle);
      if (far < 0.45 || far > 1 || off > wide) continue;
      const zone = ZONES[this.zone[k] as number] as (typeof ZONES)[number];
      let score = off * 1.4 + Math.abs(far - 0.8) * 1.6 + (END[zone] ?? 0);
      score += heightAt(this.o.terrain, this.ways.x(k), this.ways.y(k)) * 0.04;
      // Two lines that end next to each other help nobody.
      for (const o of not) {
        const [dx, dy] = [this.ways.x(k) - this.ways.x(o), this.ways.y(k) - this.ways.y(o)];
        score += clamp(1 - Math.sqrt(dx * dx + dy * dy) / (this.o.plan.mean * 0.45), 0, 1);
      }
      if (score < least) [least, best] = [score, k];
    }
    return best;
  }

  /** The junction at the front door of the airport. */
  private gate(): number {
    const { airport } = this.o;
    if (!airport) return -1;
    const k = closest(this.o.net.nodes, airport[0], airport[1], 900);
    return k >= 0 && this.open[k] ? k : -1;
  }

  /** Lines from one side of the city, through the middle, to the other side. */
  private overground(system: "tram" | "express", gap: string, wide: number) {
    const count = this.count(`${system}-lines`);
    const { plan } = this.o;
    const { systems } = this;
    const gate = this.gate();
    // The fastest system there is goes to the airport.
    const fast = systems.includes("metro")
      ? "metro"
      : systems.includes("express")
        ? "express"
        : "tram";
    const out = gate >= 0 && fast === system ? (this.angle[gate] as number) : null;
    const base = out ?? (system === "express" ? plan.working : this.rng.range(0, TAU / 2));
    const ends: number[] = [];
    for (let n = 0; n < count; n++) {
      const angle = base + (n * TAU) / 2 / count;
      const reach = Math.min(wide, TAU / 4 / count + 0.25);
      const a = n === 0 && out !== null ? gate : this.end(angle, reach, ends);
      const b = this.end(angle + TAU / 2, reach, ends);
      const via = a >= 0 && b >= 0 ? [a, this.hub, b] : [a >= 0 ? a : b, this.hub];
      if ((via[0] as number) < 0) continue;
      const path = this.smooth(system, via);
      if (path.length < 6) continue;
      ends.push(a, b);
      this.add(
        system,
        `${system === "tram" ? "T" : "E"}${n + 1}`,
        path,
        numberOf(this.o.settings, gap),
      );
    }
  }

  /** What one metre of this piece of road costs for a line. */
  private cost(system: OnRoad, e: number): number {
    const road = this.ways.road(e);
    if ((this.o.widths[road] as number) < ROOM[system]) return Infinity;
    let cost = (TASTE[system][road] as number) * (this.steep[e] as number);
    // A highway on legs has no room for rails, below it or above it. They only cross it.
    if (system !== "bus" && road === ROAD.highway && this.o.settings.viaducts === true) cost *= 9;
    // Lines share their way through the middle, as in a real city.
    if (system !== "bus" && (this.busy[system][e] as number) > 0) cost *= 0.7;
    if (system === "tram" && (this.busy.express[e] as number) > 0) cost *= 3.5;
    return cost;
  }

  /** The points of the cheapest way along all these points, without going the same way back. */
  private through(system: OnRoad, via: number[], more: (e: number) => number = () => 1): number[] {
    const used = new Set<number>();
    const out: number[] = [];
    for (let i = 0; i + 1 < via.length; i++) {
      const part = this.ways.route(
        via[i] as number,
        via[i + 1] as number,
        (e) => this.cost(system, e) * more(e) * (used.has(e) ? 9 : 1),
      );
      if (part.length === 0) return out;
      for (let k = 0; k + 1 < part.length; k++) {
        used.add(this.ways.between(part[k] as number, part[k + 1] as number));
      }
      out.push(...(out.length > 0 ? part.slice(1) : part));
    }
    // Where it still turns round on the spot, that bit goes.
    for (let i = 1; i + 1 < out.length; ) {
      if (out[i - 1] === out[i + 1]) {
        out.splice(i, 2);
        i = Math.max(1, i - 1);
      } else i++;
    }
    return out;
  }

  /** A way over the roads as vehicles drive it, with a bend on every corner. */
  private driven(system: OnRoad, way: number[]): Point[] {
    const { ways } = this;
    const half = (a: number | undefined, b: number | undefined) =>
      a === undefined || b === undefined
        ? 99
        : (this.o.widths[ways.road(ways.between(a, b))] as number) / 2;
    return drivable(
      way.map((k, i) => ({
        at: [ways.x(k), ways.y(k)],
        half: Math.min(half(way[i - 1], k), half(k, way[i + 1])),
      })),
      BENDS[system],
    );
  }

  /**
   * The cheapest way that rails can follow. Where a corner is too tight for them, the streets at that
   * corner cost more, and it looks for another way round.
   */
  private smooth(system: "tram" | "express", via: number[]): number[] {
    const { ways } = this;
    const dear = new Map<number, number>();
    let [best, widest]: [number[], number] = [[], -1];
    for (let tries = 0; tries < 10; tries++) {
      const way = this.through(system, via, (e) => dear.get(e) ?? 1);
      const tight = tooTight(this.driven(system, way).flat(), TIGHTEST[system]);
      if (!tight) return way;
      if (tight.radius > widest) [best, widest] = [way, tight.radius];
      // The corner it belongs to, and the streets on both sides of it.
      const off = (k: number) => {
        const [dx, dy] = [ways.x(k) - tight.x, ways.y(k) - tight.y];
        return dx * dx + dy * dy;
      };
      let near = 1;
      for (let i = 1; i + 1 < way.length; i++) {
        if (off(way[i] as number) < off(way[near] as number)) near = i;
      }
      for (const i of [near - 1, near]) {
        const [a, b] = [way[i], way[i + 1]];
        if (a === undefined || b === undefined) continue;
        const e = ways.between(a, b);
        dear.set(e, (dear.get(e) ?? 1) * 5);
      }
    }
    return best;
  }

  /** Turns a way over the roads into a line with stops. */
  private add(system: OnRoad, name: string, way: number[], gap: number, to?: string) {
    const { widths } = this.o;
    const { ways } = this;
    const number = this.lines.length;
    const before = {
      stops: this.stops.length,
      beside: this.beside.length,
      stations: this.stations.length,
    };
    const pieces = way.slice(1).map((k, i) => ways.between(way[i] as number, k));
    const at = [0];
    for (const e of pieces) {
      this.busy[system][e] = Math.min(255, (this.busy[system][e] as number) + 1);
      at.push((at[at.length - 1] as number) + (ways.long[e] as number));
    }
    const total = at[at.length - 1] as number;
    const halfOf = (e: number) => (widths[ways.road(e)] as number) / 2;
    const heading = (i: number): Point => {
      const [a, b] = [way[i] as number, way[i + 1] as number];
      const len = (ways.long[pieces[i] as number] as number) || 1;
      return [(ways.x(b) - ways.x(a)) / len, (ways.y(b) - ways.y(a)) / len];
    };
    /** Per point: half the width of the road that crosses there, or 0. And how sharp the corner is. */
    const cross = way.map((k, i) => {
      const own = [pieces[i - 1], pieces[i]];
      const others = [...ways.of(k)].filter((e) => !own.includes(e));
      return others.length === 0 ? 0 : Math.max(...others.map(halfOf));
    });
    const bend = way.map((_, i) => {
      if (i === 0 || i === way.length - 1) return 0;
      const [[ax, ay], [bx, by]] = [heading(i - 1), heading(i)];
      return Math.abs(ax * by - ay * bx) + (ax * bx + ay * by < 0 ? 1 : 0);
    });

    // --- Stops ---
    const long = STOP_LONG[system];
    const room = long / 2;
    const pieceAt = (d: number) => {
      let i = 0;
      while (i + 2 < at.length && (at[i + 1] as number) < d) i++;
      return i;
    };
    const spotAt = (d: number) => {
      const i = pieceAt(d);
      const [dx, dy] = heading(i);
      const far = d - (at[i] as number);
      const k = way[i] as number;
      return { i, far, x: ways.x(k) + dx * far, y: ways.y(k) + dy * far, dx, dy };
    };
    const sides = (d: number): Pavement[] => {
      const s = spotAt(d);
      const half = halfOf(pieces[s.i] as number);
      const deep = system === "express" ? 18 : 12;
      return [1, -1].flatMap((side) => {
        // Up the stairs at one end of an elevated station.
        const more = system === "express" ? (side * long) / 4 : 0;
        const [x, y] = [s.x + s.dx * more, s.y + s.dy * more];
        const found = this.kerbs.beside(x, y, s.dx, s.dy, side, half, deep);
        // Not on top of the stairs of another system.
        if (!found || this.beside.some((k) => near(k, found) < 22)) return [];
        return [{ system, ...found }];
      });
    };
    /**
     * Straight road without any side street for so many metres to both sides, small streets too. Along
     * the water or on a bridge a side without pavement does not count, but one side needs some.
     */
    const quiet = (d: number, need: number, sway = SWAY): boolean => {
      const [s, half] = [spotAt(d), halfOf(pieces[pieceAt(d)] as number)];
      const steps = Math.ceil(need / 7);
      let paved = 0;
      for (const side of [1, -1]) {
        let [block, none] = [-1, 0];
        /** How far the kerb lies from the middle of the road: the least and the most. */
        let [low, high] = [Infinity, -Infinity];
        for (let k = -steps; k <= steps; k++) {
          const [x, y] = [s.x + (s.dx * need * k) / steps, s.y + (s.dy * need * k) / steps];
          const kerb = this.kerbs.beside(x, y, s.dx, s.dy, side, half, 2);
          if (!kerb) {
            none++;
            continue;
          }
          if (block < 0) block = kerb.block;
          // On the other side of a street lies another block.
          if (block !== kerb.block) return false;
          const off = (kerb.y - s.y) * s.dx - (kerb.x - s.x) * s.dy;
          [low, high] = [Math.min(low, off), Math.max(high, off)];
        }
        if (high - low > sway) return false;
        if (none === 0) paved++;
        // A corner or a bend, and not just nothing.
        else if (block >= 0 || this.splits(way, s, side, half + need)) return false;
      }
      return paved > 0;
    };
    const fits = (d: number, pavements: number): boolean => {
      if (d < room + 3 || d > total - room - 3) return false;
      let turned = 0;
      for (let i = 0; i < at.length; i++) {
        const off = Math.abs((at[i] as number) - d);
        if (off > room + 40) continue;
        const wide = cross[i] as number;
        if (wide > 0 && off < room + wide + 3) return false;
        if ((bend[i] as number) > 0.3 && off < room + 24) return false;
        if (off < room) turned += bend[i] as number;
      }
      if (turned > 0.3) return false;
      const road = ways.road(pieces[pieceAt(d)] as number);
      if (system !== "express" && road === ROAD.highway) return false;
      return system === "tram" || sides(d).length >= pavements;
    };
    /** Metres without a side street or a bend: back along the line, and on. */
    const clear = (d: number): [number, number] => {
      // Past the stop itself the road may bend a little. The tracks follow it.
      const open = [80, 72, 64, 58, 52, 46, 40, 34, 28].find((need) => quiet(d, need, 6)) ?? 20;
      const out: [number, number] = [Math.min(open, d), Math.min(open, total - d)];
      for (let i = 0; i < at.length; i++) {
        const wide = Math.max(cross[i] as number, (bend[i] as number) > 0.12 ? 14 : 0);
        if (wide === 0) continue;
        const off = (at[i] as number) - d;
        const side = off < 0 ? 0 : 1;
        out[side] = Math.min(out[side] as number, Math.abs(off) - wide);
      }
      return out;
    };
    const mine: { d: number; stop: number }[] = [];
    pieces.forEach((e, i) => {
      for (const { stop, far } of this.known.get(`${system} ${e}`) ?? []) {
        const back = this.o.net.edges[e * 3] !== way[i];
        const d = (at[i] as number) + (back ? (ways.long[e] as number) - far : far);
        mine.push({ d, stop });
      }
    });
    mine.sort((a, b) => a.d - b.d);
    const fresh: number[] = [];
    /** Per new stop: the piece of road it is on. */
    const pieceOn = new Map<number, number>();
    /** How a stop is built at this spot, or null when nothing can be built there. */
    const build = (d: number): { station?: Station; pavements: Exits } | null => {
      if (system === "bus") return { pavements: sides(d) };
      const s = spotAt(d);
      const half = halfOf(pieces[s.i] as number);
      const base = this.baseOf(this.stops.length, number, s.x, s.y, s.dx, s.dy);
      const before = lastPlan(mine, d, (n) => this.stations.find((o) => o.stop === n)?.plan);
      if (system === "tram") {
        const last = Math.min(d, total - d) < 75;
        const end = !last ? 0 : d < total / 2 ? -1 : 1;
        const old = this.art.next() < 0.12;
        const site = { base, half, clear: clear(d), end, old } as const;
        // On a narrow road nobody parks next to a tram stop.
        return {
          station: layStop(site, this.art, before),
          pavements: half < 11 ? sides(d) : [],
        };
      }
      const find = (a: number, side: 1 | -1) => {
        const [x, y] = [s.x + s.dx * a, s.y + s.dy * a];
        const found = this.kerbs.beside(x, y, s.dx, s.dy, side, half, 14);
        return !found || this.beside.some((k) => near(k, found) < 22) ? null : found;
      };
      const site = { base, half, clear: Math.min(...clear(d)), find };
      const raised = raiseStation(site, this.o.terrain, this.art, before);
      if (!raised) return null;
      // Its stairs count from its own first one.
      const first = this.beside.length;
      for (const w of raised.station.ways) if (w.kerb !== undefined) w.kerb += first;
      return {
        station: raised.station,
        pavements: raised.exits.map(({ pavement, serves }) => ({ system, ...pavement, serves })),
      };
    };
    /**
     * The spot closest to this one where a stop fits. Along the water there is only one pavement. When
     * the blocks are too short to stay well away from a crossing, it comes a bit closer, but never next
     * to one.
     */
    const search = (goal: number, reach: number) => {
      const [far, close] = OFF_CROSSING[system];
      for (const [need, pavements] of [
        [far, 2],
        [far, 1],
        [close, 2],
        [close, 1],
      ] as const) {
        if (system === "tram" && pavements === 1) continue;
        for (let off = 0; off <= reach; off += 4) {
          for (const d of off === 0 ? [goal] : [goal - off, goal + off]) {
            if (mine.some((m) => Math.abs(m.d - d) < gap * 0.5) || !fits(d, pavements)) continue;
            if (!quiet(d, room + need)) continue;
            const made = build(d);
            if (made) return { d, ...made };
          }
        }
      }
      return null;
    };
    const place = (goal: number, reach: number) => {
      const found = search(goal, reach);
      if (!found) return;
      const { d, station, pavements } = found;
      if (station) this.stations.push(station);
      const s = spotAt(d);
      const e = pieces[s.i] as number;
      const half = halfOf(e);
      const own = { system, x: s.x, y: s.y, dx: s.dx, dy: s.dy, half, line: number, at: d };
      const stop = this.stopAt(own, pavements);
      fresh.push(stop);
      pieceOn.set(stop, e);
      const back = this.o.net.edges[e * 3] !== way[s.i];
      const key = `${system} ${e}`;
      const far = back ? (ways.long[e] as number) - s.far : s.far;
      this.known.set(key, [...(this.known.get(key) ?? []), { stop, far }]);
      mine.push({ d, stop });
      mine.sort((a, b) => a.d - b.d);
    };
    // A tram needs room past its last stop for the buffers and a way round them.
    const first = room + (system === "tram" ? 28 : 6);
    if (!mine[0] || mine[0].d > gap * 0.6) place(first, gap * 0.8);
    const last = mine[mine.length - 1];
    if (!last || total - last.d > gap * 0.6) place(total - first, gap * 0.8);
    const fixed = [0, ...mine.map((m) => m.d), total];
    for (let i = 0; i + 1 < fixed.length; i++) {
      const [a, b] = [fixed[i] as number, fixed[i + 1] as number];
      const parts = Math.round((b - a) / gap);
      for (let k = 1; k < parts; k++) place(a + ((b - a) * k) / parts, gap * 0.4);
    }

    // Nobody gets on a line with one stop. What was made for it goes too.
    if (mine.length < 2) {
      this.stops.length = before.stops;
      this.beside.length = before.beside;
      this.stations.length = before.stations;
      for (const [key, list] of this.known) {
        this.known.set(
          key,
          list.filter((k) => k.stop < before.stops),
        );
      }
      return;
    }

    // --- The line itself, with a bend on every corner ---
    const whole = Float32Array.from(this.driven(system, way).flat());
    // The rails stop at the buffers of the first and the last stop.
    const buffers = (stop: number | undefined, side: -1 | 1): number | null => {
      if (stop === undefined || !fresh.includes(stop)) return null;
      const s = this.stations.find((o) => o.stop === stop);
      const wall = s?.things.find((t) => t.kind === "buffer" && t.a[0] * side > 0);
      return s && wall ? along(whole, s.x, s.y) + wall.a[side > 0 ? 1 : 0] : null;
    };
    const start = buffers(mine[0]?.stop, -1) ?? 0;
    const stopAt = buffers(mine[mine.length - 1]?.stop, 1) ?? lengthOf(whole);
    const path = pieceOf(whole, start, stopAt);
    for (const stop of fresh) {
      const s = this.stops[stop] as TransitStop;
      s.at = along(path, s.x, s.y);
    }
    // How wide the road under it is, from crossing to crossing.
    const parts: number[] = [];
    const part = (a: number, b: number, half: number) => {
      const [p, q] = [Math.max(a, start) - start, Math.min(b, stopAt) - start];
      if (q > p) parts.push(p, q, half);
    };
    // The line cuts the corners off, so it is a bit shorter than the roads.
    const shorter = lengthOf(whole) / Math.max(1, total);
    let from = 0;
    way.forEach((k, i) => {
      const wide = cross[i] as number;
      const half = halfOf(pieces[Math.max(0, i - 1)] as number);
      if (wide === 0) {
        // No crossing, but the road can get wider or narrower here.
        const next = pieces[i];
        if (next === undefined || halfOf(next) === half) return;
        const d = along(whole, ways.x(k), ways.y(k), (at[i] as number) * shorter);
        part(from, d, half);
        from = Math.max(from, d);
        return;
      }
      const d = along(whole, ways.x(k), ways.y(k), (at[i] as number) * shorter);
      part(from, d - wide, half);
      part(Math.max(from, d - wide), d + wide, 0);
      from = d + wide;
    });
    part(from, Infinity, halfOf(pieces[pieces.length - 1] as number));
    const line: TransitLine = {
      system,
      name,
      layer: 0,
      path,
      stops: mine.map((m) => m.stop),
      parts: Float32Array.from(parts),
      rails: new Float32Array(0),
      ends: [{ kind: "road" }, { kind: "road" }],
      ...(to === undefined ? {} : { to }),
    };
    if (system === "express") line.legs = this.legs(path, way, pieces, at, cross);
    // A tram that was here before stops at the new stops on the track they share.
    for (const o of system === "bus" ? [] : this.shared) {
      if (o.line.system !== system) continue;
      const more = fresh.filter((n) => o.pieces.has(pieceOn.get(n) as number));
      if (more.length === 0) continue;
      const far = (n: number) => {
        const s = this.stops[n] as TransitStop;
        return along(o.line.path, s.x, s.y);
      };
      o.line.stops = [...o.line.stops, ...more].sort((a, b) => far(a) - far(b));
    }
    this.shared.push({ line, pieces: new Set(pieces) });
    this.lines.push(line);
  }

  /** Whether another road comes close on a side without pavement: the open middle of a Y. */
  private splits(
    way: number[],
    s: { x: number; y: number; dx: number; dy: number },
    side: number,
    reach: number,
  ): boolean {
    for (let k = 0; k < this.ways.count; k++) {
      const [ex, ey] = [this.ways.x(k) - s.x, this.ways.y(k) - s.y];
      if (Math.abs(ex) > reach || Math.abs(ey) > reach) continue;
      if ((ey * s.dx - ex * s.dy) * side > 4 && !way.includes(k)) return true;
    }
    return false;
  }

  /**
   * Where the legs under an elevated railway stand: every 28 m or so, never on a crossing, and not where
   * the railway cuts a corner.
   */
  private legs(
    path: Float32Array,
    way: number[],
    pieces: number[],
    at: number[],
    cross: number[],
  ): Float32Array {
    const out: number[] = [];
    const total = at[at.length - 1] as number;
    const free: [number, number][] = [];
    let from = 1;
    cross.forEach((wide, i) => {
      if (wide === 0) return;
      const d = at[i] as number;
      free.push([from, d - wide - 2]);
      from = d + wide + 2;
    });
    free.push([from, total - 1]);
    for (const [a, b] of free) {
      if (b < a) continue;
      const parts = Math.max(1, Math.round((b - a) / 28));
      const spot = (d: number): [number, number, number, number, number] => {
        let i = 0;
        while (i + 2 < at.length && (at[i + 1] as number) < d) i++;
        const [p, q] = [way[i] as number, way[i + 1] as number];
        const e = pieces[i] as number;
        const len = (this.ways.long[e] as number) || 1;
        const t = (d - (at[i] as number)) / len;
        const [ex, ey] = [this.ways.x(q) - this.ways.x(p), this.ways.y(q) - this.ways.y(p)];
        const half = (this.o.widths[this.ways.road(e)] as number) / 2;
        // Over a wide road they stand between the lanes, over a narrow one on the pavement.
        const apart = half > 10.5 ? 5.2 : half + 0.7;
        return [this.ways.x(p) + ex * t, this.ways.y(p) + ey * t, ex / len, ey / len, apart];
      };
      for (let k = 0; k <= parts; k++) {
        const d = a + ((b - a) * k) / parts;
        // Not in the middle of the stairs of a station: then a bit further.
        let found = spot(d);
        for (const off of [0, 2, -2, 4, -4, 6, -6, 8, -8, 10, -10, 12, -12]) {
          if (d + off < a || d + off > b) continue;
          const own = spot(d + off);
          if (this.inStairs(own)) continue;
          found = own;
          break;
        }
        if (toPath(path, found[0], found[1]).off < found[4] - 0.5) out.push(...found);
      }
    }
    return Float32Array.from(out);
  }

  /** Whether a pair of legs would stand in the stairs from the street to an elevated station. */
  private inStairs([x, y, dx, dy, apart]: [number, number, number, number, number]): boolean {
    return this.stations.some((s) => {
      if (Math.abs(s.x - x) + Math.abs(s.y - y) > 90) return false;
      return [-1, 1].some((side) => {
        const [a, b] = inStation(s, x - dy * side * apart, y + dx * side * apart);
        return s.ways.some(
          ({ kind, from, to, wide, kerb }) =>
            kind === "stairs" &&
            (kerb !== undefined || from[2] < 1) &&
            a > Math.min(from[0], to[0]) - 1 &&
            a < Math.max(from[0], to[0]) + 1 &&
            Math.abs(b - from[1]) < wide / 2 + 0.6,
        );
      });
    });
  }

  // --- The railway ---

  /** One line, from its big station near downtown to the middle of the sea. The other island has the other half. */
  private railway(o: RailInput) {
    const { climbs, half, kerb, real, main, to } = o;
    const line = this.lines.length;
    // The roads beside the cutting are small streets.
    const kerbs = new Kerbs(this.o.blocks, true);
    const at = stopsAt(o);
    const path = straightened(o.path, at);
    const long = lengthOf(path);
    const stops = at.map((d, n): number => {
      const [ax, ay, bx, by] = pieceOf(path, d - 6, d + 6).reduce<number[]>(
        (all, v, i, { length }) => (i < 2 || i >= length - 2 ? all.concat(v) : all),
        [],
      ) as [number, number, number, number];
      const [ex, ey] = [bx - ax, by - ay];
      const len = Math.sqrt(ex * ex + ey * ey) || 1;
      const [dx, dy] = [ex / len, ey / len];
      const [x, y] = [(ax + bx) / 2, (ay + by) / 2];
      const plan = n > 0 ? "halt" : main ? "central" : "terminus";
      const base = this.baseOf(this.stops.length, line, x, y, dx, dy);
      // Both ends of its deck, each on the street beside the cutting.
      const exits: Pavement[] = [];
      const ends: WayIn[] = [];
      const edges = [half * real(d, 1), half * real(d, -1)] as const;
      /** The block right across the street, or a bit further along when a side street begins there. */
      const across = (side: 1 | -1): number | undefined => {
        for (const along of [0, 8, -8, 16, -16, 26, -26, 40, -40, 60, -60]) {
          const [px, py] = [x + dx * along, y + dy * along];
          const found = kerbs.beside(px, py, dx, dy, side, kerb * real(d, side), 0);
          if (found) return found.block;
        }
        return undefined;
      };
      const beside = [across(1), across(-1)] as const;
      // Where nothing is built at all there is still a street, and every station has a way in.
      const alone = beside.every((b) => b === undefined) ? kerbs.closest(x, y) : undefined;
      for (const side of [1, -1] as const) {
        const block = beside[side > 0 ? 0 : 1] ?? alone;
        if (block === undefined) continue;
        const off = side * (edges[side > 0 ? 0 : 1] + ASHORE);
        ends.push({ side, kerb: this.beside.length + exits.length });
        // With its left side to the deck.
        const spot = { x: x - dy * off, y: y + dx * off, dx: -dx * side, dy: -dy * side };
        exits.push({ system: "train", ...spot, block });
      }
      this.stations.push(digTrainStop(plan, base, edges, ends));
      return this.stopAt({ system: "train", x, y, dx, dy, half, line, at: d }, exits);
    });
    const rails = trainRails(long, climbs, at);
    this.lines.push({
      ...{ system: "train", name: "R1", to, layer: 0, path, stops },
      ...{ parts: new Float32Array(0), rails, legs: piersOf(path, rails) },
      ends: [{ kind: "road" }, { kind: "sea" }],
    });
  }

  // --- The metro ---

  /** Straight lines through the middle. Three or more cross each other two by two, not in one spot. */
  private metro() {
    const count = this.count("metro-lines");
    if (count === 0) return;
    const { plan, middle, settings } = this.o;
    const gap = numberOf(settings, "metro-stop-gap");
    const gate = this.gate();
    const base = gate >= 0 ? (this.angle[gate] as number) : this.rng.range(0, TAU);
    const shift = count > 2 ? clamp(plan.mean * 0.11, 130, 330) : 0;
    const angles = Array.from({ length: count }, (_, k) => base + (k * TAU) / 2 / count);
    /** The junction where two lines meet, the same for both. */
    const meets = new Map<string, number>();
    const taken: number[] = [];
    const stations: number[] = [];
    const snap = (x: number, y: number, own: number[]): number => {
      for (const k of stations) {
        const [dx, dy] = [this.ways.x(k) - x, this.ways.y(k) - y];
        if (dx * dx + dy * dy < 300 * 300) return k;
      }
      const best = this.junction(x, y, Math.min(300, gap * 0.45), own);
      if (best >= 0) return best;
      // Without a crossing it lies halfway a road.
      const k = closest(this.o.net.nodes, x, y, gap * 0.4);
      return k >= 0 && this.open[k] && !own.includes(k) ? k : -1;
    };
    const ways = angles.map((angle, n): number[] => {
      const [c, s] = [cos(angle), sin(angle)];
      const [ox, oy] = [middle[0] - s * shift, middle[1] + c * shift];
      const inner: { t: number; k: number }[] = [];
      angles.forEach((other, m) => {
        if (m === n) return;
        const [d, e] = [cos(other), sin(other)];
        const across = c * e - s * d;
        const [px, py] = [middle[0] - e * shift - ox, middle[1] + d * shift - oy];
        const t = (px * e - py * d) / across;
        // Far out they do not really meet.
        if (Math.abs(t) > plan.mean * 0.5) return;
        const key = `${Math.min(n, m)} ${Math.max(n, m)}`;
        let k = meets.get(key);
        if (k === undefined) {
          k = snap(ox + c * t, oy + s * t, []);
          meets.set(key, k);
          if (k >= 0 && !stations.includes(k)) stations.push(k);
        }
        if (k >= 0) inner.push({ t, k });
      });
      if (inner.length === 0) inner.push({ t: 0, k: this.hub });
      inner.sort((a, b) => a.t - b.t);
      const wide = TAU / 4 / count + 0.2;
      const first = this.end(angle + TAU / 2, wide, taken);
      const last = n === 0 && gate >= 0 ? this.junctionNear(gate) : this.end(angle, wide, taken);
      taken.push(first, last);
      return [first, ...inner.map((i) => i.k), last].filter(
        (k, i, all) => k >= 0 && k !== all[i - 1],
      );
    });
    // The depths that the lines through the sea leave free, from the top down.
    const straits = this.straits().filter((s) => s.layer > 0);
    const free = Array.from({ length: count + straits.length }, (_, layer) => layer).filter(
      (layer) => !straits.some((s) => s.layer === layer),
    );
    ways.forEach((fixed, n) => {
      const list: number[] = [];
      fixed.forEach((k, i) => {
        const before = fixed[i - 1];
        if (before !== undefined) {
          const [ax, ay] = [this.ways.x(before), this.ways.y(before)];
          const [ex, ey] = [this.ways.x(k) - ax, this.ways.y(k) - ay];
          const parts = Math.max(1, Math.round(Math.sqrt(ex * ex + ey * ey) / gap));
          for (let p = 1; p < parts; p++) {
            const own = snap(ax + (ex * p) / parts, ay + (ey * p) / parts, [...list, ...fixed]);
            if (own >= 0 && !list.includes(own) && !fixed.includes(own)) list.push(own);
          }
        }
        list.push(k);
      });
      for (const k of list) if (!stations.includes(k)) stations.push(k);
      this.tunnel(`M${n + 1}`, list, free[n] as number);
    });
    // Through the sea to the next island. The one there digs the other half.
    straits.forEach(({ head, half, other, layer }) => {
      let [near, least] = [-1, Infinity];
      for (const k of stations) {
        const [dx, dy] = [this.ways.x(k) - head[0], this.ways.y(k) - head[1]];
        const d = dx * dx + dy * dy;
        if (d < least) [least, near] = [d, k];
      }
      if (near < 0) return;
      // Close to the bridge there are only ramps and highways. It needs pavement for its stairs.
      let last = this.junction(head[0], head[1], 420);
      const bad: number[] = [];
      while (last >= 0 && !stations.includes(last) && this.entrances(last).length === 0) {
        bad.push(last);
        last = this.junction(head[0], head[1], 600, bad);
      }
      const list = last >= 0 && !stations.includes(last) ? [near, last] : [near];
      if (list.length > 1) stations.push(last);
      this.tunnel("X", list, layer, { spot: half, to: other.name });
    });
    this.dig();
  }

  /** Builds the stations of the metro, now that it is known which lines meet where. */
  private dig() {
    const { terrain, middle } = this.o;
    const metros = this.stops.flatMap((s, n) => (s.system === "metro" ? [n] : []));
    const far = (n: number) => {
      const s = this.stops[n] as TransitStop;
      return (s.x - middle[0]) * (s.x - middle[0]) + (s.y - middle[1]) * (s.y - middle[1]);
    };
    const heart = metros.reduce((a, b) => (a < 0 || far(b) < far(a) ? b : a), -1);
    const used = new Map<number, -1 | 0 | 1>();
    for (const stop of metros) {
      const s = this.stops[stop] as TransitStop;
      let before: StationPlan | undefined;
      const sites = this.lines.flatMap((line, l): Site[] => {
        const k = line.system === "metro" ? line.stops.indexOf(stop) : -1;
        if (k < 0) return [];
        for (const o of [line.stops[k - 1], line.stops[k + 1]]) {
          before ??= this.stations.find((t) => t.stop === o)?.plan;
        }
        const [dx, dy] = this.heading.get(`${l} ${stop}`) ?? [s.dx, s.dy];
        const depth = depthOf(line);
        return [
          {
            base: this.baseOf(stop, l, s.x, s.y, dx, dy),
            depth,
            shallow: depth === -11,
            end: line.name !== "X" && (k === 0 || k === line.stops.length - 1),
            busy: stop === heart,
          },
        ];
      });
      const kerbs = this.beside.flatMap((kerb, index) =>
        kerb.stop === stop ? [{ kerb, index }] : [],
      );
      const build = (lines: Site[]) => {
        const stairs = new Map(used);
        const made = digStation(lines, kerbs, terrain, this.art, before, stairs);
        // A line without a stop here, that has too few others left to be of any use.
        const lost = sites.some((s) => needs(s) && !made.some((o) => o.line === s.base.line));
        return { made, stairs, lost };
      };
      const needs = ({ base }: Site): boolean => {
        const line = this.lines[base.line] as TransitLine;
        return line.stops.length <= (line.to === undefined ? 2 : 1);
      };
      let best = build(sites);
      for (const out of best.lost ? sites.filter((s) => !needs(s)) : []) {
        const other = build(sites.filter((s) => s !== out));
        if (other.lost) continue;
        best = other;
        break;
      }
      const dug = best.made;
      for (const [kerb, way] of best.stairs) used.set(kerb, way);
      this.stations.push(...dug);
      // A line for which there is no room goes through without stopping.
      this.lines.forEach((line, l) => {
        if (line.system !== "metro" || dug.some((o) => o.line === l)) return;
        line.stops = line.stops.filter((n) => n !== stop);
      });
    }
    // Only where there are stairs, there is a sign on the pavement.
    const moved = new Map<number, number>();
    this.beside = this.beside.filter((k, index) => {
      if (k.system === "metro" && !used.has(index)) return false;
      moved.set(index, moved.size);
      k.serves = used.get(index) ?? k.serves;
      return true;
    });
    for (const w of this.stations.flatMap((t) => t.ways)) {
      if (w.kerb !== undefined) w.kerb = moved.get(w.kerb) as number;
      if (w.leads !== undefined) w.leads = moved.get(w.leads) as number;
    }
  }

  private junctionNear(k: number): number {
    return this.ways.degree(k) > 2 ? k : this.junction(this.ways.x(k), this.ways.y(k), 500);
  }

  /** One line under the ground through these junctions, and on to a spot at sea. */
  private tunnel(name: string, all: number[], layer: number, out?: { spot: Point; to: string }) {
    // Where nobody can get to the street, no train stops.
    const list = all.filter((k) => {
      const [x, y] = [this.ways.x(k), this.ways.y(k)];
      const known = this.stops.some((s) => s.system === "metro" && s.x === x && s.y === y);
      return known || this.entrances(k).length > 0;
    });
    if (list.length + (out ? 1 : 0) < 2) return;
    const number = this.lines.length;
    const spots = list.map((k): Point => [this.ways.x(k), this.ways.y(k)]);
    const { path, along: at, way } = flowing(out ? [...spots, out.spot] : spots, out ? 1 : 0);
    const stops = list.map((k, i) => {
      const [x, y] = spots[i] as Point;
      const [dx, dy] = way[i] as Point;
      const known = this.stops.findIndex((s) => s.system === "metro" && s.x === x && s.y === y);
      const far = (at[i] as number) + PAST;
      const stop =
        known >= 0
          ? known
          : this.stopAt(
              { system: "metro", x, y, dx, dy, half: 10, line: number, at: far },
              this.entrances(k),
            );
      this.heading.set(`${number} ${stop}`, [dx, dy]);
      return stop;
    });
    // The tunnel runs on past the last station, so a whole platform fits.
    const past = (i: number, side: number): Point => {
      const [[x, y], [dx, dy]] = [spots[i] as Point, way[i] as Point];
      return [x + dx * PAST * side, y + dy * PAST * side];
    };
    const line = Float32Array.from([
      ...past(0, -1),
      ...path,
      ...(out ? [] : past(spots.length - 1, 1)),
    ]);
    this.lines.push({
      system: "metro",
      name,
      layer,
      path: line,
      stops,
      parts: new Float32Array(0),
      rails: new Float32Array(0),
      ends: [{ kind: "road" }, { kind: "road" }],
      ...(out ? { to: out.to } : {}),
    });
  }

  /**
   * Where stairs down can come on the pavements round a junction, on both sides of the roads. More
   * than there will be: the station takes those it can reach with a decent passage.
   */
  private entrances(k: number): Pavement[] {
    const found: Pavement[] = [];
    const roads = [...this.ways.of(k)];
    for (const side of [1, -1]) {
      for (const e of roads) {
        const o = this.ways.other(e, k);
        const len = (this.ways.long[e] as number) || 1;
        const [dx, dy] = [
          (this.ways.x(o) - this.ways.x(k)) / len,
          (this.ways.y(o) - this.ways.y(k)) / len,
        ];
        const half = (this.o.widths[this.ways.road(e)] as number) / 2;
        for (const d of [26, 34, 44, 58, 72]) {
          const [x, y] = [this.ways.x(k) + dx * d, this.ways.y(k) + dy * d];
          const kerb = this.kerbs.beside(x, y, dx, dy, side, half, 9);
          if (!kerb || this.beside.some((f) => near(f, kerb) < 16)) continue;
          found.push({ system: "metro", ...kerb });
        }
      }
    }
    return found;
  }

  /**
   * The straits to the next big islands: where the bridge lands here, and the middle of the water. When
   * both sides have a metro, also how deep its tunnel lies, or else 0. Both islands work out the same
   * depth, and no other line lies at that depth on either of them. The depth right below the street is
   * kept free for a line that stays on the island.
   */
  private straits(): { head: Point; half: Point; other: Plan; layer: number }[] {
    const { bridges, plan, plans, settings, seed } = this.o;
    const taken = plans.map((p) =>
      systemsOf(settings, seed, p).includes("metro") ? new Set([0]) : null,
    );
    const seen = new Set<string>();
    return bridges.flatMap(({ from, to, line, road }) => {
      const key = `${Math.min(from, to)} ${Math.max(from, to)}`;
      if (road !== ROAD.highway || seen.has(key)) return [];
      seen.add(key);
      const [here, there] = [taken[from], taken[to]];
      let layer = 0;
      if (here && there) {
        do layer++;
        while (here.has(layer) || there.has(layer));
        here.add(layer);
        there.add(layer);
      }
      if (from !== plan.index && to !== plan.index) return [];
      const n = line.length / 3;
      const at = (i: number): Point => [line[i * 3] as number, line[i * 3 + 1] as number];
      const head = at(from === plan.index ? 0 : n - 1);
      const other = plans[from === plan.index ? to : from] as Plan;
      return [{ head, half: at(Math.floor(n / 2)), other, layer }];
    });
  }

  // --- Buses ---

  /** One line after the other to where most people still have none, until nearly everyone has. */
  private buses() {
    const wanted = numberOf(this.o.settings, "bus-lines");
    if (wanted <= 0) return;
    const gap = numberOf(this.o.settings, "bus-stop-gap");
    const { ways } = this;
    const { station, middle } = this.o;
    const [sx, sy] = station ?? middle;
    const start = this.junction(sx, sy, Infinity);
    const grow = this.size / USUAL;
    const count = clamp(Math.round(wanted * grow * Math.sqrt(grow)), 1, 70);
    const people = Float32Array.from({ length: ways.count }, (_, k) =>
      this.open[k] ? (RIDERS[ZONES[this.zone[k] as number] as (typeof ZONES)[number]] ?? 1) : 0,
    );
    const all = people.reduce((a, b) => a + b, 0);
    let left = all;
    const cells = new Map<number, number[]>();
    const key = (x: number, y: number) => Math.floor(x / WALK) * 1_000_003 + Math.floor(y / WALK);
    for (let k = 0; k < ways.count; k++) {
      const c = key(ways.x(k), ways.y(k));
      const list = cells.get(c);
      if (list) list.push(k);
      else cells.set(c, [k]);
    }
    const around = (k: number, visit: (o: number) => void) => {
      const [x, y] = [ways.x(k), ways.y(k)];
      for (const i of [-1, 0, 1]) {
        for (const j of [-1, 0, 1]) {
          for (const o of cells.get(key(x + i * WALK, y + j * WALK)) ?? []) {
            const [dx, dy] = [ways.x(o) - x, ways.y(o) - y];
            if (dx * dx + dy * dy < WALK * WALK) visit(o);
          }
        }
      }
    };
    const junctions = Array.from({ length: ways.count }, (_, k) => k).filter(
      (k) => this.open[k] && ways.degree(k) > 2,
    );
    const lay = (name: string, via: number[], to?: string): boolean => {
      const path = this.through("bus", via, (e) => {
        const [a, b] = [this.o.net.edges[e * 3] as number, this.o.net.edges[e * 3 + 1] as number];
        return (people[a] as number) + (people[b] as number) > 0 ? 0.72 : 1;
      });
      if (path.length < 8) return false;
      this.add("bus", name, path, gap, to);
      for (const k of path) {
        around(k, (o) => {
          left -= people[o] as number;
          people[o] = 0;
        });
      }
      return true;
    };
    // Over the bridges first, so you can always get to the next island.
    this.straits().forEach(({ head, other }) => {
      const k = closest(this.o.net.nodes, head[0], head[1], 200);
      if (k >= 0 && this.open[k]) lay("X", [start, k], other.name);
    });
    // Outside the middle, where you get off a train and onto a bus. Trams only where nothing is faster.
    const rail = this.stops.filter((s) => s.system === "metro" || s.system === "express");
    const change = (rail.length > 0 ? rail : this.stops.filter((s) => s.system === "tram"))
      .map((s) => this.junction(s.x, s.y, 300))
      .filter((k) => k >= 0 && (this.far[k] as number) > 0.35);
    for (let n = 0; n < count && left > all * (1 - SERVED); n++) {
      const crowd = junctions.map((k) => {
        let sum = 0;
        around(k, (o) => {
          sum += people[o] as number;
        });
        return sum;
      });
      const pick = (score: (k: number, crowd: number) => number): number => {
        let [best, most] = [-1, 0];
        junctions.forEach((k, i) => {
          const s = score(k, crowd[i] as number);
          if (s > most) [best, most] = [k, s];
        });
        return best;
      };
      const a = pick((k, c) => c * (0.4 + (this.far[k] as number)));
      if (a < 0) break;
      const b = pick((k, c) => {
        const off = turn(this.angle[k] as number, this.angle[a] as number);
        return off < 1.3 ? 0 : c * (0.4 + (this.far[k] as number)) * off;
      });
      // One line runs from side to side through the bus station. The next one goes from a station at
      // the edge of town into the quiet streets round it, where no train comes.
      let [near, least] = [-1, this.o.plan.mean * 0.7];
      for (const k of n % 2 === 1 ? change : []) {
        const [dx, dy] = [ways.x(k) - ways.x(a), ways.y(k) - ways.y(a)];
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > 350 && d < least) [least, near] = [d, k];
      }
      const c =
        near < 0
          ? -1
          : pick((k, crowds) => {
              const [dx, dy] = [ways.x(k) - ways.x(near), ways.y(k) - ways.y(near)];
              const [ex, ey] = [ways.x(k) - ways.x(a), ways.y(k) - ways.y(a)];
              const [d, e] = [Math.sqrt(dx * dx + dy * dy), Math.sqrt(ex * ex + ey * ey)];
              return d < 350 || d > this.o.plan.mean * 0.8 || e < 600 ? 0 : crowds;
            });
      const through = b < 0 ? [a, start] : [a, start, b];
      const via = near < 0 ? through : c < 0 ? [a, near] : [a, near, c];
      if (!lay(String(n + 1), via)) {
        around(a, (o) => {
          left -= people[o] as number;
          people[o] = 0;
        });
      }
    }
  }
}

/** Which way one spot lies from another: "North". y runs south. */
function compass(from: { x: number; y: number }, to: { x: number; y: number }): string {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? "East" : "West";
  return dy > 0 ? "South" : "North";
}

/** What a stop is named after when its district has one already. */
const STREETS =
  "Road Gate Cross Lane Square Bridge Row Street Corner Green Market Hill Walk Place Mill Steps Yard Chapel Arcade Fork".split(
    " ",
  );
/** Metres between two stops where you still call it changing at the same place. */
const CHANGE = 130;

/**
 * Gives every stop a name, and every exit a letter and where it leads. A station is named after its
 * district. A tram or a bus in front of it has the same name, so you know that you can change there.
 */
function nameStops(
  stops: TransitStop[],
  kerbs: Kerbside[],
  { districts, blockDistrict, plan, middle, station, seed }: Input,
  airport: Point | null,
) {
  const apart = (a: { x: number; y: number }, b: { x: number; y: number }) =>
    Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y));
  const rng = new Rng(seed, 92, plan.index);
  const own = stops.map((s, n): District | null => {
    // The district on its pavement, or else the closest one.
    for (const k of kerbs) {
      if (k.stop !== n) continue;
      const found = districts[blockDistrict[k.block] as number];
      if (found) return found;
    }
    let [best, least]: [District | null, number] = [null, Infinity];
    for (const d of districts) if (apart(d, s) < least) [best, least] = [d, apart(d, s)];
    return best;
  });
  stops.forEach((s, n) => {
    s.zone = own[n]?.zone ?? 0;
    s.dice = rng.next();
  });
  const used = new Set<string>();
  /** The stops that got a name of their own. Only those pass it on, or it would wander off. */
  const first: TransitStop[] = [];
  /** The name of the district, or else a street in it: "Rowan Crescent", then "Rowan Gate". */
  const give = (s: TransitStop, base: string) => {
    const trait = base.split(" ").slice(0, -1).join(" ");
    const start = Math.floor(s.dice * STREETS.length);
    let name = base;
    for (let k = 0; used.has(name); k++) {
      const word = STREETS[(start + k) % STREETS.length] as string;
      const round = Math.floor(k / STREETS.length);
      name = `${trait || base} ${word}${round > 0 ? ` ${round + 1}` : ""}`;
    }
    used.add(name);
    s.name = name;
    first.push(s);
  };
  const special: { at: { x: number; y: number }; name: string; reach: number; bus: boolean }[] = [
    { at: { x: middle[0], y: middle[1] }, name: `${plan.name} Central`, reach: 420, bus: false },
  ];
  if (airport) {
    special.push({ at: { x: airport[0], y: airport[1] }, name: "Airport", reach: 700, bus: false });
  }
  if (station) {
    special.push({
      at: { x: station[0], y: station[1] },
      name: "Bus station",
      reach: 170,
      bus: true,
    });
  }
  const order: System[] = ["metro", "express", "tram", "bus", "train"];
  for (const { at, name, reach, bus } of special) {
    for (const system of bus ? (["bus"] as const) : order) {
      const near = stops.filter((s) => s.system === system && apart(s, at) < reach);
      if (near.length === 0) continue;
      const best = near.reduce((a, b) => (apart(a, at) <= apart(b, at) ? a : b));
      if (best.name === "") give(best, name);
      break;
    }
  }
  for (const system of order) {
    const todo = [...stops.keys()]
      .filter((n) => stops[n]?.system === system && stops[n]?.name === "")
      .sort((a, b) => {
        const off = (n: number) =>
          apart(own[n] ?? (stops[n] as TransitStop), stops[n] as TransitStop);
        return off(a) - off(b) || a - b;
      });
    for (const n of todo) {
      const s = stops[n] as TransitStop;
      const known = first.find((o) => o.system !== system && apart(o, s) < CHANGE);
      if (known) {
        s.name = known.name;
        continue;
      }
      give(s, own[n]?.name ?? plan.name);
    }
  }
  // Exits in the order of the clock. A is the one in the north-west, as in many cities.
  stops.forEach((s, n) => {
    if (s.system === "tram" || s.system === "bus") return;
    const turnOf = (k: Kerbside) => {
      const a = atan2(k.x - s.x, s.y - k.y) + TAU / 4;
      return a < 0 ? a + TAU : a;
    };
    const exits = kerbs.filter((k) => k.stop === n).sort((a, b) => turnOf(a) - turnOf(b));
    const leads = exits.map((k) => {
      const d = districts[blockDistrict[k.block] as number];
      return d && d !== own[n] ? d.name : `${compass(s, k)} side`;
    });
    exits.forEach((k, i) => {
      const where = leads[i] as string;
      const same = exits.filter((_, o) => leads[o] === where);
      const mean = (at: (o: Kerbside) => number) =>
        same.reduce((sum, o) => sum + at(o), 0) / same.length;
      const middleOf = { x: mean((o) => o.x), y: mean((o) => o.y) };
      k.exit = "ABCDEFGH"[i] ?? "";
      if (same.length === 1) {
        k.leads = where;
        return;
      }
      // More than one to the same district: seen from the spot between them.
      const way = compass(middleOf, k).toLowerCase();
      const [dx, dy] = [Math.abs(k.x - middleOf.x), Math.abs(k.y - middleOf.y)];
      const corner = `${k.y < middleOf.y ? "north" : "south"}-${k.x < middleOf.x ? "west" : "east"}`;
      const words = dx * 2 < dy || dy * 2 < dx ? [way, corner] : [corner, way];
      const free = [...words, `${way} 2`, `${way} 3`].map((w) => `${where}, ${w}`);
      k.leads = free.find((w) => exits.every((o) => o.leads !== w)) ?? where;
    });
  });
}

/** How the stop closest to this spot on the same line is built. */
function lastPlan(
  line: { d: number; stop: number }[],
  at: number,
  plan: (stop: number) => StationPlan | undefined,
): StationPlan | undefined {
  let [best, least] = [-1, Infinity];
  for (const { d, stop } of line) {
    const off = Math.abs(d - at);
    if (off < least) [least, best] = [off, stop];
  }
  return best < 0 ? undefined : plan(best);
}

/** About how far two spots lie apart. */
const near = (a: { x: number; y: number }, b: { x: number; y: number }): number =>
  Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

function lengthOf(path: Float32Array): number {
  let run = 0;
  for (let i = 0; i + 3 < path.length; i += 2) {
    const ex = (path[i + 2] as number) - (path[i] as number);
    const ey = (path[i + 3] as number) - (path[i + 1] as number);
    run += Math.sqrt(ex * ex + ey * ey);
  }
  return run;
}

/**
 * Two lines can share an elevated station and run through it in opposite ways. 1 when this one runs as
 * the station does, -1 when it runs the other way. Exits for one direction count from the station.
 */
export function facing({ path }: TransitLine, s: TransitStop): 1 | -1 {
  const d = along(path, s.x, s.y);
  const p = pieceOf(path, Math.max(0, d - 4), d + 4);
  const n = p.length;
  const [ex, ey] = [
    (p[n - 2] as number) - (p[0] as number),
    (p[n - 1] as number) - (p[1] as number),
  ];
  return ex * s.dx + ey * s.dy < 0 ? -1 : 1;
}

/** The part of a line from one distance to another. */
export function pieceOf(path: Float32Array, from: number, to: number): Float32Array {
  const out: number[] = [];
  let run = 0;
  for (let i = 0; i + 3 < path.length; i += 2) {
    const [ax, ay] = [path[i] as number, path[i + 1] as number];
    const [ex, ey] = [(path[i + 2] as number) - ax, (path[i + 3] as number) - ay];
    const len = Math.sqrt(ex * ex + ey * ey);
    if (len > 0 && run + len >= from && run <= to) {
      const [t, u] = [Math.max(0, (from - run) / len), Math.min(1, (to - run) / len)];
      if (out.length === 0) out.push(ax + ex * t, ay + ey * t);
      out.push(ax + ex * u, ay + ey * u);
    }
    run += len;
  }
  return Float32Array.from(out);
}

/** Half of the straight piece at every station: a platform never lies in a bend. */
const STRAIGHT = 62;

/** A bend in a tunnel should be at least this wide, in metres. */
const WIDE = 45;

/** The radius of the tightest bend in a line of spots. */
function tightest(points: Point[]): number {
  let least = Infinity;
  for (let i = 1; i + 1 < points.length; i++) {
    const [[px, py], [x, y], [qx, qy]] = points.slice(i - 1, i + 2) as [Point, Point, Point];
    const [ax, ay, bx, by] = [x - px, y - py, qx - x, qy - y];
    const long = Math.sqrt(ax * ax + ay * ay) + Math.sqrt(bx * bx + by * by);
    const angle = Math.abs(atan2(ax * by - ay * bx, ax * bx + ay * by));
    if (long > 0.1 && angle > 0.001) least = Math.min(least, long / 2 / angle);
  }
  return least;
}

/**
 * A smooth line through all these spots, straight at each of them but the last `loose` ones. Also: how
 * far along it each lies, and which way it runs.
 */
function flowing(
  spots: Point[],
  loose: number,
): { path: Float32Array; along: number[]; way: Point[] } {
  const n = spots.length;
  const way = spots.map((_, i): Point => {
    const [a, b] = [spots[Math.max(0, i - 1)] as Point, spots[Math.min(n - 1, i + 1)] as Point];
    const len = Math.sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1])) || 1;
    return [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  });
  const path: number[] = [...(spots[0] as Point)];
  const at = [0];
  for (let i = 0; i + 1 < n; i++) {
    const [[sx, sy], [ex, ey]] = [spots[i] as Point, spots[i + 1] as Point];
    const [[px, py], [qx, qy]] = [way[i] as Point, way[i + 1] as Point];
    const far = Math.sqrt((ex - sx) * (ex - sx) + (ey - sy) * (ey - sy));
    const flat = Math.min(STRAIGHT, far * 0.36);
    const [ax, ay] = [sx + px * flat, sy + py * flat];
    const last = i + 1 >= n - loose ? 0 : flat;
    const [bx, by] = [ex - qx * last, ey - qy * last];
    const long = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
    const steps = Math.max(4, Math.round(long / 16));
    /** The way between the two straight ends. With more swing it leaves wider and comes in wider. */
    const curve = (swing: number): Point[] =>
      Array.from({ length: steps }, (_, k): Point => {
        const t = (k + 1) / steps;
        const [t2, t3] = [t * t, t * t * t];
        const [h0, h1, h2, h3] = [2 * t3 - 3 * t2 + 1, t3 - 2 * t2 + t, 3 * t2 - 2 * t3, t3 - t2];
        const pull = long * swing;
        return [
          ax * h0 + px * pull * h1 + bx * h2 + qx * pull * h3,
          ay * h0 + py * pull * h1 + by * h2 + qy * pull * h3,
        ];
      });
    // Between two stations that look away from each other the train needs a wide turn.
    let best = { points: [] as Point[], round: -1 };
    for (const swing of [1, 1.35, 1.7, 2.1, 2.6]) {
      const points = curve(swing);
      const round = tightest([[sx, sy], [ax, ay], ...points, [ex, ey]]);
      if (round > best.round) best = { points, round };
      if (round >= WIDE) break;
    }
    let run = at[i] as number;
    const to = (x: number, y: number) => {
      const [lx, ly] = [path[path.length - 2] as number, path[path.length - 1] as number];
      const more = Math.sqrt((x - lx) * (x - lx) + (y - ly) * (y - ly));
      if (more < 0.01) return;
      run += more;
      path.push(x, y);
    };
    to(ax, ay);
    for (const p of best.points) to(...p);
    to(ex, ey);
    at.push(run);
  }
  return { path: Float32Array.from(path), along: at, way };
}

/**
 * Step 5c: trams, elevated trains, the metro and buses. All but the metro run over the main roads.
 * The numbers come from docs/crime-or-die/research/22 and 23, the rules from map.md section 7.
 */
import { bendy, type Point } from "./extras";
import { cityRadiusAt, type Plan } from "./islands";
import { Kerbs } from "./kerbs";
import { closest, Ways } from "./network";
import { atan2, clamp, cos, Rng, sin, TAU, turn } from "./num";
import type { PolySet } from "./poly";
import { numberOf, type Settings, ZONES } from "./settings";
import { heightAt } from "./terrain";
import {
  type Bridge,
  type District,
  type Kerbside,
  type Network,
  ROAD,
  type System,
  type Terrain,
  type Transit,
  type TransitLine,
  type TransitStop,
  type Widths,
} from "./types";

/**
 * Metres per second between stops, seconds at a stop, and seconds from one to the next. A bus is the
 * slowest: it stands in the traffic.
 */
export const DRIVE: Record<System, { speed: number; wait: number; every: number }> = {
  tram: { speed: 11, wait: 9, every: 100 },
  express: { speed: 18, wait: 12, every: 110 },
  metro: { speed: 20, wait: 12, every: 110 },
  bus: { speed: 9, wait: 8, every: 120 },
};
/** How long a stop is, in metres. */
export const STOP_LONG: Record<System, number> = { tram: 36, express: 84, metro: 110, bus: 14 };
/** How far a metro tunnel runs on past the middle of the last station. */
const PAST = 66;
/** Half the width of a tram's own strip in the middle of the road. */
export const TRAM_HALF = 3.2;
/** The height of the floor of an elevated railway. */
export const EXPRESS_HIGH = 7.6;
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
const TASTE: Record<Exclude<System, "metro">, number[]> = {
  tram: [Infinity, 3.2, 0.8, 1, Infinity],
  express: [Infinity, 0.75, 0.85, 2.4, Infinity],
  // A street here is one along a storm channel. The small streets are no part of the network.
  bus: [Infinity, 2.4, 0.95, 1, 1.8],
};
/** The narrowest road each fits on, in metres. */
const ROOM: Record<Exclude<System, "metro">, number> = { tram: 14, express: 14, bus: 5 };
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
  seed: number;
}

/** A piece of pavement before its stop has a name. */
type Pavement = Omit<Kerbside, "stop" | "exit" | "leads">;

export function layTransit(o: Input): Transit {
  const none: Transit = { lines: [], stops: [], kerbs: [] };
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
  private readonly beside: Kerbside[] = [];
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
    this.size = (plan.mean * 2.56) / 1000;
    const { count } = this.ways;
    const pieces = this.ways.long.length;
    const list = () => new Uint8Array(pieces);
    this.busy = { tram: list(), express: list(), metro: list(), bus: list() };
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
    if (this.hub < 0) return { lines: [], stops: [], kerbs: [] };
    // The elevated railway takes the widest roads first. Trams stay out from under it.
    if (systems.includes("express")) this.overground("express", "express-stop-gap", 0.5);
    if (systems.includes("tram")) this.overground("tram", "tram-stop-gap", 0.45);
    if (systems.includes("metro")) this.metro();
    this.buses();
    nameStops(this.stops, this.beside, this.o, this.gate() >= 0 ? this.o.airport : null);
    return { lines: this.lines, stops: this.stops, kerbs: this.beside };
  }

  /** Adds a stop. Its name comes when all of them are there. */
  private stopAt(s: Omit<TransitStop, "name" | "zone" | "dice">, pavements: Pavement[]): number {
    const stop = this.stops.length;
    this.stops.push({ ...s, name: "", zone: 0, dice: 0 });
    this.beside.push(...pavements.map((p) => ({ ...p, stop, exit: "", leads: "" })));
    return stop;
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
      const path = this.through(system, via);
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
  private cost(system: Exclude<System, "metro">, e: number): number {
    const road = this.ways.road(e);
    if ((this.o.widths[road] as number) < ROOM[system]) return Infinity;
    let cost = (TASTE[system][road] as number) * (this.steep[e] as number);
    // Lines share their way through the middle, as in a real city.
    if (system !== "bus" && (this.busy[system][e] as number) > 0) cost *= 0.7;
    if (system === "tram" && (this.busy.express[e] as number) > 0) cost *= 3.5;
    return cost;
  }

  /** The points of the cheapest way along all these points, without going the same way back. */
  private through(
    system: Exclude<System, "metro">,
    via: number[],
    more: (e: number) => number = () => 1,
  ): number[] {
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

  /** Turns a way over the roads into a line with stops. */
  private add(
    system: Exclude<System, "metro">,
    name: string,
    way: number[],
    gap: number,
    to?: string,
  ) {
    const { widths } = this.o;
    const { ways } = this;
    const number = this.lines.length;
    const before = { stops: this.stops.length, beside: this.beside.length };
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
    /** The spot closest to this one where a stop fits. Along the water there is only one pavement. */
    const search = (goal: number, reach: number): number | null => {
      for (const pavements of system === "tram" ? [0] : [2, 1]) {
        for (let off = 0; off <= reach; off += 4) {
          for (const d of off === 0 ? [goal] : [goal - off, goal + off]) {
            if (mine.some((m) => Math.abs(m.d - d) < gap * 0.5)) continue;
            if (fits(d, pavements)) return d;
          }
        }
      }
      return null;
    };
    const place = (goal: number, reach: number) => {
      const d = search(goal, reach);
      if (d === null) return;
      const s = spotAt(d);
      const e = pieces[s.i] as number;
      const half = halfOf(e);
      const own = { system, x: s.x, y: s.y, dx: s.dx, dy: s.dy, half, line: number, at: d };
      // On a narrow road nobody parks next to a tram stop.
      const stop = this.stopAt(own, system !== "tram" || half < 11 ? sides(d) : []);
      fresh.push(stop);
      const back = this.o.net.edges[e * 3] !== way[s.i];
      const key = `${system} ${e}`;
      const far = back ? (ways.long[e] as number) - s.far : s.far;
      this.known.set(key, [...(this.known.get(key) ?? []), { stop, far }]);
      mine.push({ d, stop });
      mine.sort((a, b) => a.d - b.d);
    };
    if (!mine[0] || mine[0].d > gap * 0.6) place(room + 6, gap * 0.8);
    const last = mine[mine.length - 1];
    if (!last || total - last.d > gap * 0.6) place(total - room - 6, gap * 0.8);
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
      for (const [key, list] of this.known) {
        this.known.set(
          key,
          list.filter((k) => k.stop < before.stops),
        );
      }
      return;
    }

    // --- The line itself, with a bend on every corner ---
    const reach = system === "tram" ? 24 : system === "express" ? 30 : 12;
    const spare = system === "tram" ? TRAM_HALF + 0.2 : 1;
    const points = bendy(
      way.map((k): Point => [ways.x(k), ways.y(k)]),
      (i) => {
        const half = Math.min(halfOf(pieces[i - 1] as number), halfOf(pieces[i] as number));
        return clamp((1.414 * half - spare) / 0.414, 9, reach);
      },
    );
    const path = Float32Array.from(points.flat());
    for (const stop of fresh) {
      const s = this.stops[stop] as TransitStop;
      s.at = along(path, s.x, s.y);
    }
    // How wide the road under it is, from crossing to crossing.
    const parts: number[] = [];
    let from = 0;
    way.forEach((k, i) => {
      const wide = cross[i] as number;
      if (wide === 0) return;
      const d = along(path, ways.x(k), ways.y(k));
      if (d - wide > from) parts.push(from, d - wide, halfOf(pieces[Math.max(0, i - 1)] as number));
      parts.push(Math.max(from, d - wide), d + wide, 0);
      from = d + wide;
    });
    const end = lengthOf(path);
    if (end > from) parts.push(from, end, halfOf(pieces[pieces.length - 1] as number));
    const line: TransitLine = {
      system,
      name,
      path,
      stops: mine.map((m) => m.stop),
      parts: Float32Array.from(parts),
      ...(to === undefined ? {} : { to }),
    };
    if (system === "express") line.legs = this.legs(way, pieces, at, cross);
    this.lines.push(line);
  }

  /** Where the legs under an elevated railway stand: every 28 m or so, never on a crossing. */
  private legs(way: number[], pieces: number[], at: number[], cross: number[]): Float32Array {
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
      for (let k = 0; k <= parts; k++) {
        const d = a + ((b - a) * k) / parts;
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
        out.push(this.ways.x(p) + ex * t, this.ways.y(p) + ey * t, ex / len, ey / len, apart);
      }
    }
    return Float32Array.from(out);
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
      this.tunnel(`M${n + 1}`, list);
    });
    // Through the sea to the next island. The one there digs the other half, if it has a metro.
    this.straits().forEach(({ head, half, other }) => {
      if (!systemsOf(settings, this.o.seed, other).includes("metro")) return;
      let [near, least] = [-1, Infinity];
      for (const k of stations) {
        const [dx, dy] = [this.ways.x(k) - head[0], this.ways.y(k) - head[1]];
        const d = dx * dx + dy * dy;
        if (d < least) [least, near] = [d, k];
      }
      if (near < 0) return;
      const last = this.junction(head[0], head[1], 420);
      const list = last >= 0 && !stations.includes(last) ? [near, last] : [near];
      if (list.length > 1) stations.push(last);
      this.tunnel("X", list, { spot: half, to: other.name });
    });
  }

  private junctionNear(k: number): number {
    return this.ways.degree(k) > 2 ? k : this.junction(this.ways.x(k), this.ways.y(k), 500);
  }

  /** One line under the ground through these junctions, and on to a spot at sea. */
  private tunnel(name: string, list: number[], out?: { spot: Point; to: string }) {
    if (list.length + (out ? 1 : 0) < 2) return;
    const number = this.lines.length;
    const spots = list.map((k): Point => [this.ways.x(k), this.ways.y(k)]);
    const { path, along: at, way } = flowing(out ? [...spots, out.spot] : spots);
    const stops = list.map((k, i) => {
      const [x, y] = spots[i] as Point;
      const known = this.stops.findIndex((s) => s.system === "metro" && s.x === x && s.y === y);
      if (known >= 0) return known;
      const [dx, dy] = way[i] as Point;
      const far = (at[i] as number) + PAST;
      return this.stopAt(
        { system: "metro", x, y, dx, dy, half: 10, line: number, at: far },
        this.entrances(k),
      );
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
      path: line,
      stops,
      parts: new Float32Array(0),
      ...(out ? { to: out.to } : {}),
    });
  }

  /** Stairs down on the pavements round a junction, on both sides of the roads. */
  private entrances(k: number): Pavement[] {
    const found: Pavement[] = [];
    const roads = [...this.ways.of(k)];
    for (const side of [1, -1]) {
      for (const e of roads) {
        if (found.length >= 4) break;
        const o = this.ways.other(e, k);
        const len = (this.ways.long[e] as number) || 1;
        const [dx, dy] = [
          (this.ways.x(o) - this.ways.x(k)) / len,
          (this.ways.y(o) - this.ways.y(k)) / len,
        ];
        const half = (this.o.widths[this.ways.road(e)] as number) / 2;
        for (const d of [26, 34, 44, 58]) {
          const [x, y] = [this.ways.x(k) + dx * d, this.ways.y(k) + dy * d];
          const kerb = this.kerbs.beside(x, y, dx, dy, side, half, 9);
          if (!kerb || [...found, ...this.beside].some((f) => near(f, kerb) < 16)) continue;
          found.push({ system: "metro", ...kerb });
          break;
        }
      }
    }
    return found;
  }

  /** The straits to the next big islands: where the bridge lands here, and the middle of the water. */
  private straits(): { head: Point; half: Point; other: Plan }[] {
    const { bridges, plan, plans } = this.o;
    const seen = new Set<number>();
    return bridges.flatMap(({ from, to, line, road }) => {
      if (road !== ROAD.highway || (from !== plan.index && to !== plan.index)) return [];
      const other = from === plan.index ? to : from;
      if (seen.has(other)) return [];
      seen.add(other);
      const n = line.length / 3;
      const at = (i: number): Point => [line[i * 3] as number, line[i * 3 + 1] as number];
      const head = at(from === plan.index ? 0 : n - 1);
      return [{ head, half: at(Math.floor(n / 2)), other: plans[other] as Plan }];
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
  const order: System[] = ["metro", "express", "tram", "bus"];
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
      const known = stops.find((o) => o.name !== "" && o.system !== system && apart(o, s) < CHANGE);
      if (known) {
        s.name = known.name;
        continue;
      }
      give(s, own[n]?.name ?? plan.name);
    }
  }
  // Exits in the order of the clock, from the north.
  stops.forEach((s, n) => {
    if (s.system !== "metro" && s.system !== "express") return;
    const turnOf = (k: Kerbside) => {
      const a = atan2(k.x - s.x, s.y - k.y);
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

/** How far along a line the spot on it closest to x, y lies, in metres. */
export function along(path: Float32Array, x: number, y: number): number {
  let [best, least, run] = [0, Infinity, 0];
  for (let i = 0; i + 3 < path.length; i += 2) {
    const [ax, ay] = [path[i] as number, path[i + 1] as number];
    const [ex, ey] = [(path[i + 2] as number) - ax, (path[i + 3] as number) - ay];
    const len = Math.sqrt(ex * ex + ey * ey);
    if (len === 0) continue;
    const t = clamp(((x - ax) * ex + (y - ay) * ey) / (len * len), 0, 1);
    const [dx, dy] = [ax + ex * t - x, ay + ey * t - y];
    const d = dx * dx + dy * dy;
    if (d < least) [least, best] = [d, run + len * t];
    run += len;
  }
  return best;
}

/** A smooth line through all these spots. Also: how far along it each lies, and which way it runs. */
function flowing(spots: Point[]): { path: Float32Array; along: number[]; way: Point[] } {
  const n = spots.length;
  const way = spots.map((_, i): Point => {
    const [a, b] = [spots[Math.max(0, i - 1)] as Point, spots[Math.min(n - 1, i + 1)] as Point];
    const len = Math.sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1])) || 1;
    return [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  });
  const path: number[] = [...(spots[0] as Point)];
  const at = [0];
  for (let i = 0; i + 1 < n; i++) {
    const [[ax, ay], [bx, by]] = [spots[i] as Point, spots[i + 1] as Point];
    const [[px, py], [qx, qy]] = [way[i] as Point, way[i + 1] as Point];
    const long = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
    const steps = Math.max(2, Math.round(long / 30));
    let run = at[i] as number;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const [t2, t3] = [t * t, t * t * t];
      const [h0, h1, h2, h3] = [2 * t3 - 3 * t2 + 1, t3 - 2 * t2 + t, 3 * t2 - 2 * t3, t3 - t2];
      const x = ax * h0 + px * long * h1 + bx * h2 + qx * long * h3;
      const y = ay * h0 + py * long * h1 + by * h2 + qy * long * h3;
      const [lx, ly] = [path[path.length - 2] as number, path[path.length - 1] as number];
      run += Math.sqrt((x - lx) * (x - lx) + (y - ly) * (y - ly));
      path.push(x, y);
    }
    at.push(run);
  }
  return { path: Float32Array.from(path), along: at, way };
}

/**
 * Going by tram, bus, metro and elevated train: what the board at a stop says, going down to a platform,
 * getting on and getting off. No screen. Whoever runs the vehicles tells where they are: see `Vehicles`.
 */
import {
  type City,
  floorOfLine,
  heightAt,
  inStation,
  type Kerbside,
  onMap,
  type Station,
  type StationFloor,
  type System,
  type Timetable,
  type Transit,
  type TransitLine,
  type TransitStop,
  Trips,
  titleOf,
} from "../map/index";
import { type Footing, type Stand, StationWalk } from "./stationwalk";

/** One tram, train or bus: which line, and which one of that line. */
export interface VehicleId {
  service: number;
  number: number;
}
export interface Departure {
  /** "Bus B3", "M1", and where it goes. */
  title: string;
  towards: string;
  system: System;
  colour: readonly [number, number, number];
  /** Seconds until it comes in. 0: it stands here now. And until the one after it. */
  in: number;
  after: number;
  /** The next stops after this one, four at most. */
  via: string[];
}
/** One that stands still and lets people on and off. */
export interface Standing {
  id: VehicleId;
  title: string;
  towards: string;
  system: System;
  island: number;
  /** A place in `Transit.lines`. */
  line: number;
}
export interface Vehicles extends Timetable {
  /** What calls at these stops of an island, the first one first. `side`: only what drives that way. */
  departures(
    island: number,
    stops: readonly number[],
    now: number,
    side?: readonly [number, number],
  ): Departure[];
  /** The closest one that stands still, no more than `reach` metres from its side. */
  standing(
    x: number,
    y: number,
    reach: number,
    now: number,
    systems: readonly System[],
  ): Standing | null;
  /** The one that is over this spot, and how it moves in metres per second. */
  over(x: number, y: number, now: number, system: System): { vx: number; vy: number } | null;
  /** Whether this one stands still now. */
  stands(id: VehicleId, now: number): Standing | null;
  where(
    id: VehicleId,
    now: number,
  ): { x: number; y: number; high: number; dx: number; dy: number } | null;
  /** Where it stops next, and in how many seconds. The closest one first. */
  ahead(id: VehicleId, now: number, many: number): { name: string; seconds: number }[];
}

/** Somewhere in a station, from the first stair to the rails, or on board. */
export type Travel =
  | { kind: "station"; island: number; stop: number; walk: StationWalk; at: Stand }
  | { kind: "ride"; id: VehicleId; title: string; system: System; line: TransitLine };
type InStation = Extract<Travel, { kind: "station" }>;

export interface Choice {
  label: string;
  act: () => void;
}
/** What the choice to get on something says. */
export const getOn = (title: string, towards: string): string =>
  towards ? `Get on ${title} to ${towards}` : `Get on ${title}`;
export interface Traveller {
  x: number;
  y: number;
  dx: number;
  dy: number;
  v: number;
}

const STREET: System[] = ["tram", "bus"];
/** Metres to the doors of a tram, the same from a stop beside the road, and to the stairs of a station. */
const [DOORS, CROSS, STAIRS] = [3.4, 10, 7];
/** From the edge of a platform to the middle of a track beside it, at most. */
const BESIDE = 2.6;
const CELL = 100;

interface Near {
  island: number;
  stop: number;
  kerb: Kerbside | null;
}

export class Travels {
  now: Travel | null = null;
  /** How high the rails lie under the train they are in. */
  private rails = 0;
  /** A train that ran into them in this step: which way and how fast, and to which side they go. */
  hit: { ux: number; uy: number; v: number; side: number } | null = null;
  private readonly cells = new Map<string, Near[]>();

  constructor(
    private readonly city: City,
    private readonly vehicles: Vehicles,
  ) {
    const put = (x: number, y: number, near: Near) => {
      const key = `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
      const list = this.cells.get(key);
      if (list) list.push(near);
      else this.cells.set(key, [near]);
    };
    city.islands.forEach(({ transit }, island) => {
      for (const [stop, s] of transit.stops.entries()) {
        if (s.system === "tram") put(s.x, s.y, { island, stop, kerb: null });
      }
      // A bus stops on one side of the road. A tram has its own platform in the middle.
      for (const kerb of transit.kerbs) {
        if (kerb.system !== "tram") put(kerb.x, kerb.y, { island, stop: kerb.stop, kerb });
      }
      // The stations you can walk into, by the cell their middle is in.
      for (const s of transit.stations) {
        const system = transit.lines[s.line]?.system;
        if (system !== "metro" && system !== "express") continue;
        const key = `${Math.floor(s.x / CELL)},${Math.floor(s.y / CELL)}`;
        const list = this.stations.get(key) ?? [];
        this.stations.set(key, list);
        if (!list.some((o) => o.island === island && o.stop === s.stop)) {
          list.push({ island, stop: s.stop });
        }
      }
    });
  }
  private readonly stations = new Map<string, { island: number; stop: number }[]>();
  private readonly walks = new Map<string, StationWalk>();

  /** Where you can walk at a stop: all its lines together. Made when somebody comes near. */
  walkOf(island: number, stop: number): StationWalk {
    const key = `${island}:${stop}`;
    let walk = this.walks.get(key);
    if (!walk) {
      const { terrain } = this.city;
      const own = this.transit(island).stations.filter((s) => s.stop === stop);
      walk = new StationWalk(own, (x, y) => heightAt(terrain, x, y));
      this.walks.set(key, walk);
    }
    return walk;
  }
  /** The stations somebody on the street could walk into from here. */
  private around(x: number, y: number): { island: number; stop: number; walk: StationWalk }[] {
    const out: ReturnType<Travels["around"]> = [];
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        const key = `${Math.floor(x / CELL) + i},${Math.floor(y / CELL) + j}`;
        for (const s of this.stations.get(key) ?? []) {
          const walk = this.walkOf(s.island, s.stop);
          const [x0, y0, x1, y1] = walk.box;
          if (x > x0 && x < x1 && y > y0 && y < y1) out.push({ ...s, walk });
        }
      }
    }
    return out;
  }

  /** On the street: whether the railing of a stairwell, or a low stair, is in the way there. */
  blocks(x: number, y: number): boolean {
    return this.around(x, y).some(({ walk }) => !walk.open(x, y));
  }
  /** Whether the first stair of a station lies there. */
  leadsIn(x: number, y: number): boolean {
    return this.around(x, y).some(({ walk }) => walk.enter(x, y) !== null);
  }
  /** Somebody walks onto the first stair, down or up. From there on they are in the station. */
  enter(me: Traveller): boolean {
    for (const s of this.around(me.x, me.y)) {
      const at = s.walk.enter(me.x, me.y);
      if (!at) continue;
      this.now = { kind: "station", ...s, at };
      return true;
    }
    return false;
  }

  private transit(island: number): Transit {
    return (this.city.islands[island] as City["islands"][0]).transit;
  }

  /** The stop or the stairs somebody stands at. */
  private at(x: number, y: number): Near | null {
    let [best, least] = [null as Near | null, 1];
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        const key = `${Math.floor(x / CELL) + i},${Math.floor(y / CELL) + j}`;
        for (const near of this.cells.get(key) ?? []) {
          // How far away, compared with how far you may be.
          let far: number;
          const bus = near.kerb?.system === "bus";
          if (near.kerb && !bus) far = Math.hypot(near.kerb.x - x, near.kerb.y - y) / STAIRS;
          else {
            const s = this.transit(near.island).stops[near.stop] as TransitStop;
            const mid = near.kerb ?? s;
            const [ex, ey] = [x - mid.x, y - mid.y];
            const along = Math.abs(ex * mid.dx + ey * mid.dy) / (bus ? 12 : 26);
            const across = Math.abs(ey * mid.dx - ex * mid.dy) / (bus ? 5 : s.half + 6);
            far = Math.max(along, across);
          }
          if (far < least) [best, least] = [near, far];
        }
      }
    }
    return best;
  }

  /** The board of where somebody stands: its name, and what comes. */
  board(me: Traveller, time: number): { name: string; list: Departure[] } | null {
    const { now } = this;
    if (now?.kind === "ride") return null;
    if (now) {
      const { stops, stations, lines } = this.transit(now.island);
      const name = stops[now.stop]?.name ?? "";
      const on = platformBelow(now.at.on);
      if (!on) return { name, list: this.vehicles.departures(now.island, [now.stop], time) };
      // On a platform, or on the stairs to it: only what stops there. The rest is on other signs.
      const others = stations
        .filter((s) => s.stop === now.stop && s.line !== on.station.line)
        .map((s) => titleOf(lines[s.line] as TransitLine));
      const side = wayAt(on.station, on.floor);
      const list = this.vehicles.departures(now.island, [now.stop], time, side);
      return { name, list: list.filter((d) => !others.includes(d.title)) };
    }
    const near = this.at(me.x, me.y);
    if (!near) return null;
    const { stops } = this.transit(near.island);
    const own = stops[near.stop] as TransitStop;
    const { kerb } = near;
    if (kerb && own.system === "bus") {
      // Only what stops on this side of the road.
      const side = [kerb.dx, kerb.dy] as const;
      const list = this.vehicles.departures(near.island, [near.stop], time, side);
      return { name: own.name, list };
    }
    // A big station can be several stops with one name.
    const all = [...stops.keys()].filter((k) => {
      const s = stops[k] as TransitStop;
      return s.system === own.system && s.name === own.name;
    });
    const side = own.system === "tram" ? this.tramSide(near, me) : undefined;
    return { name: own.name, list: this.vehicles.departures(near.island, all, time, side) };
  }

  /** Which way the trams go on the side of the tracks where somebody stands. */
  private tramSide({ island, stop }: Near, me: Traveller): Way | undefined {
    const { stations, stops } = this.transit(island);
    const own = stations.filter((s) => s.stop === stop);
    for (const s of own) {
      const [a, b] = inStation(s, me.x, me.y);
      const floor = s.floors.findIndex(
        (f) => f.kind === "platform" && a > f.a[0] && a < f.a[1] && b > f.b[0] && b < f.b[1],
      );
      if (floor >= 0) return wayAt(s, floor);
    }
    const s = stops[stop] as TransitStop;
    const b = (me.y - s.y) * s.dx - (me.x - s.x) * s.dy;
    return b > 0 ? [s.dx, s.dy] : [-s.dx, -s.dy];
  }

  /** Everything somebody can do here: get on, get off, go down, go up. */
  choices(me: Traveller, time: number): Choice[] {
    const { now, vehicles } = this;
    const board = (s: Standing): Choice => ({
      label: getOn(s.title, s.towards),
      act: () => {
        const line = this.transit(s.island).lines[s.line] as TransitLine;
        this.now = { kind: "ride", id: s.id, title: s.title, system: s.system, line };
      },
    });
    if (now?.kind === "ride") {
      const s = vehicles.stands(now.id, time);
      return s ? [{ label: "Get off", act: () => this.getOff(me, now, s, time) }] : [];
    }
    if (now) return this.beside(me, now, time).map(board);
    const near = this.at(me.x, me.y);
    // Trams often stand in the middle of the road. From their stop you cross over to them.
    const reach = near && !near.kerb ? CROSS : DOORS;
    const tram = vehicles.standing(me.x, me.y, reach, time, STREET);
    if (!tram) return [];
    if (tram.system === "tram" && near && !near.kerb) {
      // Not the one that goes the other way: for that you go to the other side.
      const side = this.tramSide(near, me);
      const at = vehicles.where(tram.id, time);
      if (side && at && at.dx * side[0] + at.dy * side[1] < 0) return [];
    }
    return [board(tram)];
  }

  /** The trains that stand along the platform somebody is on, one on each side at most. */
  private beside(me: Traveller, { island, at }: InStation, time: number): Standing[] {
    if (at.on.kind !== "floor") return [];
    const { station, floor } = at.on;
    const f = station.floors[floor];
    const line = this.transit(island).lines[station.line];
    if (f?.kind !== "platform" || !line) return [];
    const [a] = inStation(station, me.x, me.y);
    // A platform is a bit longer than a train.
    const along = Math.max(f.a[0] + 14, Math.min(f.a[1] - 14, a));
    const out: Standing[] = [];
    for (const edge of f.b) {
      const [x, y] = onMap(station, along, edge);
      const train = this.vehicles.standing(x, y, 2, time, [line.system]);
      const again = out.some(
        (o) => o.id.service === train?.id.service && o.id.number === train.id.number,
      );
      if (train && !again) out.push(train);
    }
    return out;
  }

  /**
   * Whoever flies through a station lands on something: they stop at walls, and can end up on the rails
   * or back on the platform. Gives back how much the floor under them went up.
   */
  fly(me: Traveller, dx: number, dy: number): number | null {
    const { now } = this;
    if (now?.kind !== "station") return null;
    const at = now.walk.under(me.x + dx, me.y + dy, now.at);
    if (!at || at.on.kind === "street") return null;
    const up = at.z - now.at.z;
    [me.x, me.y] = [me.x + dx, me.y + dy];
    this.now = { ...now, at };
    return up;
  }

  /** A train and somebody on the rails: one that stands is a wall, one that drives is worse. */
  private meetTrain(me: Traveller, now: InStation, time: number) {
    const { on } = now.at;
    const line = on.kind === "rails" && this.transit(now.island).lines[on.station.line];
    if (on.kind !== "rails" || !line) return;
    const train = this.vehicles.over(me.x, me.y, time, line.system);
    if (!train) return;
    const { station } = on;
    const [, b] = inStation(station, me.x, me.y);
    const floor = closestPlatform(station, b);
    const v = Math.hypot(train.vx, train.vy);
    if (v < 1.5) {
      // Back up, before the doors close.
      const free = now.walk.onPlatform(station, floor, me.x, me.y);
      [me.x, me.y] = [free.x, free.y];
      this.now = { ...now, at: free.at };
      return;
    }
    const [ux, uy] = [train.vx / v, train.vy / v];
    // Towards the platform, or the next train is there already.
    const f = station.floors[floor] as StationFloor;
    const [ax, ay] = onMap(station, 0, b);
    const [bx, by] = onMap(station, 0, (f.b[0] + f.b[1]) / 2);
    this.hit = { ux, uy, v, side: (by - ay) * ux - (bx - ax) * uy };
  }

  private getOff(me: Traveller, now: Extract<Travel, { kind: "ride" }>, s: Standing, time: number) {
    const at = this.vehicles.where(now.id, time);
    if (!at) return;
    this.now = null;
    const transit = this.transit(s.island);
    if (!STREET.includes(s.system)) {
      const [station] = transit.stations
        .filter((o) => o.line === s.line)
        .sort((p, q) => Math.hypot(p.x - at.x, p.y - at.y) - Math.hypot(q.x - at.x, q.y - at.y));
      if (station) {
        const [, b] = inStation(station, at.x, at.y);
        const walk = this.walkOf(s.island, station.stop);
        // Out through the doors, onto the platform beside this track.
        const free = walk.onPlatform(station, closestPlatform(station, b), at.x, at.y);
        Object.assign(me, { x: free.x, y: free.y, v: 0 });
        this.now = { kind: "station", island: s.island, stop: station.stop, walk, at: free.at };
        return;
      }
    }
    // Out on the right, where the pavement or the platform is.
    Object.assign(me, { x: at.x - at.dy * 2.7, y: at.y + at.dx * 2.7, v: 0 });
  }

  /** One step. True when they travel, so nothing on the street concerns them. */
  step(me: Traveller, walk: { ax: number; ay: number; v: number }, dt: number, time: number) {
    const { now } = this;
    this.hit = null;
    if (!now) return false;
    if (now.kind === "ride") {
      const at = this.vehicles.where(now.id, time);
      // Somebody stole the bus, or it burned out.
      if (!at) {
        this.now = null;
        return false;
      }
      [me.x, me.y, me.dx, me.dy, me.v] = [at.x, at.y, at.dx, at.dy, 0];
      this.rails = at.high;
      return true;
    }
    me.v = walk.v;
    if (walk.v > 0) {
      [me.dx, me.dy] = [walk.ax, walk.ay];
      const to = now.walk.walk(me.x, me.y, now.at, [walk.ax, walk.ay], walk.v * dt);
      if (to) {
        [me.x, me.y] = [to.x, to.y];
        if (to.at.on.kind === "street") {
          // Up the last stair, and out.
          this.now = null;
          return true;
        }
        this.now = { ...now, at: to.at };
      } else me.v = 0;
    }
    if (this.now?.kind === "station") this.meetTrain(me, this.now, time);
    return true;
  }

  /**
   * Which floor of the map they are on, as the setting `show-level`, and how high the platform or the rails
   * are there, counted from the sea. Null on the street.
   */
  get level(): { value: string; high: number } | null {
    const { now } = this;
    if (!now || (now.kind === "ride" && STREET.includes(now.system))) return null;
    const show = (line: TransitLine) => {
      const floor = floorOfLine(line);
      return floor < 0 ? `metro-${-1 - floor}` : "trains";
    };
    if (now.kind === "ride") return { value: show(now.line), high: this.rails };
    const { on, z } = now.at;
    if (on.kind === "street") return null;
    const { station } = on;
    const line = this.transit(now.island).lines[station.line] as TransitLine;
    const low = station.floors.find((f) => f.kind === "platform")?.z ?? 0;
    // On the stairs from the street you see what they lead to.
    const way = on.kind === "way" && on.way.kerb !== undefined ? on.way : null;
    const up = (way && line.system === "metro" ? way.to[2] : z - station.ground) - low;
    // The halls lie well above the platforms, and so does the bridge over the trains.
    if (line.system === "express") return { value: up > 1.9 ? "all" : "trains", high: z };
    return { value: up > 2.4 ? "metro" : show(line), high: z };
  }

  /** Plans trips with the timetable of what really drives here. Made when somebody asks for the first time. */
  private planner: Trips | null = null;
  get trips(): Trips {
    this.planner ??= new Trips(this.city, this.vehicles);
    return this.planner;
  }
  /** The stops the one they are in still comes to, the next one first. Empty when they ride nothing. */
  ahead(time: number, many = 40): { name: string; seconds: number }[] {
    return this.now?.kind === "ride" ? this.vehicles.ahead(this.now.id, time, many) : [];
  }

  /** Where the closest stop of a system is, for who wants to go there. */
  closest(system: System, x: number, y: number): { x: number; y: number } | null {
    let [best, least] = [null as { x: number; y: number } | null, Infinity];
    for (const { transit } of this.city.islands) {
      for (const k of transit.kerbs) {
        if (k.system !== system) continue;
        const far = Math.hypot(k.x - x, k.y - y);
        if (far < 12 || far > least) continue;
        [best, least] = [{ x: k.x - k.dy * 1.6, y: k.y + k.dx * 1.6 }, far];
      }
    }
    return best;
  }
}

const platformsOf = (s: Station): number[] =>
  [...s.floors.keys()].filter((k) => s.floors[k]?.kind === "platform");

/** The platform with an edge closest to a line along the station. */
const closestPlatform = (s: Station, b: number): number => {
  const far = (k: number) => Math.min(...(s.floors[k]?.b ?? [1e9]).map((e) => Math.abs(e - b)));
  return platformsOf(s).sort((p, q) => far(p) - far(q))[0] ?? 0;
};

/** A direction on the map. */
type Way = readonly [number, number];

/** Which way the trains go that stop at a platform. Undefined when it has trains on both sides. */
function wayAt(s: Station, floor: number): Way | undefined {
  const edges = s.floors[floor]?.b ?? [];
  // Trains that run along with the line are on the side of the bigger numbers.
  const sides = ([1, -1] as const).filter((side) =>
    edges.some((b) => Math.abs(side * s.apart - b) < BESIDE),
  );
  const [side] = sides;
  return sides.length === 1 && side ? [s.dx * side, s.dy * side] : undefined;
}

/** The platform somebody is on, or the one the stairs under their feet lead to. */
function platformBelow(on: Footing): { station: Station; floor: number } | null {
  if (on.kind === "floor") {
    return on.station.floors[on.floor]?.kind === "platform" ? on : null;
  }
  if (on.kind === "rails") {
    return { station: on.station, floor: closestPlatform(on.station, on.side * on.station.apart) };
  }
  if (on.kind === "street" || on.way.kerb !== undefined) return null;
  const { station, way } = on;
  for (const [a, b, z] of [way.from, way.to]) {
    const floor = station.floors.findIndex(
      (f) =>
        f.kind === "platform" &&
        Math.abs(f.z - z) < 0.4 &&
        a > f.a[0] - 0.8 &&
        a < f.a[1] + 0.8 &&
        b > f.b[0] - 0.8 &&
        b < f.b[1] + 0.8,
    );
    if (floor >= 0) return { station, floor };
  }
  return null;
}

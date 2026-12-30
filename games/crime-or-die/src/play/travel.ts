/**
 * Going by tram, bus, metro and elevated train: what the board at a stop says, going down to a platform,
 * getting on and getting off. No screen. Whoever runs the vehicles tells where they are: see `Vehicles`.
 */
import {
  type City,
  floorOfLine,
  heightAt,
  inCutting,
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
  type TripKind,
  Trips,
  titleOf,
} from "../map/index";
import { hallId } from "./company";
import { Concourse } from "./concourse";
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
  system: TripKind;
  colour: readonly [number, number, number];
  /** Seconds until it comes in. 0: it stands here now. And until the one after it. */
  in: number;
  after: number;
  /** The next stops after this one, four at most. */
  via: string[];
}
/** What the sign says where somebody waits. */
export interface Board {
  name: string;
  list: Departure[];
  /** The last stop of a line: here they only get off, and it goes back from the other side. */
  ends?: boolean;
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
  /** At the end of its line it goes back, and still stands on the track where it came in. */
  back?: boolean;
}
export interface Passes {
  vx: number;
  vy: number;
  high: number;
}
/** One that drives by: where it is closest, and how many metres it does in a second. */
export interface Passing {
  id: VehicleId;
  x: number;
  y: number;
  v: number;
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
  /** The one that is over this spot, how it moves in metres per second, and how high its rails lie. */
  over(x: number, y: number, now: number, system: System): Passes | null;
  /** The closest one, no more than `reach` metres from any part of it. */
  passing(
    x: number,
    y: number,
    reach: number,
    now: number,
    systems: readonly System[],
  ): Passing | null;
  /** Metres from the front of one to a spot on its way. Null when that is not on it, or further than `most`. */
  nears(id: VehicleId, x: number, y: number, now: number, most: number): number | null;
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
  /** It is a bus at the kerb, and they are not on a platform. */
  bus?: boolean;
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
/** Trains that somebody on the street can see and hear. */
const OPEN_AIR: System[] = ["express", "train"];
/** Metres to the doors of a tram, the same from a stop beside the road, and to the stairs of a station. */
const [DOORS, CROSS, STAIRS] = [3.4, 10, 7];
/** From the edge of a platform to the middle of a track beside it, at most. */
const BESIDE = 2.6;
/** Metres that it has to go down before it is something to jump off. */
const LEDGE = 3;
/** Metres past the edge of a platform of the tram that still count as on it. */
const FOOT = 0.4;
const CELL = 100;

interface Near {
  island: number;
  stop: number;
  kerb: Kerbside | null;
  /** Of a tram: what is built there, one for every line that crosses here. */
  own: readonly Station[];
}
/** One platform of a station. `floor` is its place in `Station.floors`. */
interface Platform {
  station: Station;
  floor: number;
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
    /** Metres that the ground lies below the street there, as in the cutting of the railway. */
    private readonly below: (x: number, y: number) => number = () => 0,
  ) {
    const put = (x: number, y: number, near: Near) => {
      const key = `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
      const list = this.cells.get(key);
      if (list) list.push(near);
      else this.cells.set(key, [near]);
    };
    city.islands.forEach(({ transit }, island) => {
      for (const [stop, s] of transit.stops.entries()) {
        if (s.system !== "tram") continue;
        const own = transit.stations.filter((o) => o.stop === stop);
        put(s.x, s.y, { island, stop, kerb: null, own });
      }
      // A bus stops on one side of the road. A tram has its own platform in the middle.
      for (const kerb of transit.kerbs) {
        if (kerb.system === "tram") continue;
        put(kerb.x, kerb.y, { island, stop: kerb.stop, kerb, own: [] });
      }
      // The stations you can walk into, by the cell their middle is in.
      for (const s of transit.stations) {
        const system = transit.lines[s.line]?.system;
        if (!system || STREET.includes(system)) continue;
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
      const cut = own.some(inCutting);
      walk = new StationWalk(own, (x, y) => heightAt(terrain, x, y) - (cut ? this.below(x, y) : 0));
      this.walks.set(key, walk);
    }
    return walk;
  }
  private readonly halls = new Map<number, Concourse>();
  /** The people of a station you can walk into. Null: at this stop there is only a pavement. */
  private hallAt(island: number, stop: number): Concourse | null {
    const id = hallId(island, stop);
    const old = this.halls.get(id);
    if (old) return old;
    const { stops } = this.transit(island);
    const system = stops[stop]?.system;
    if (!system || STREET.includes(system)) return null;
    const { terrain } = this.city;
    const street = (x: number, y: number) => heightAt(terrain, x, y);
    const hall = new Concourse(id, this.walkOf(island, stop), system, this.vehicles, street);
    this.halls.set(id, hall);
    return hall;
  }
  /** The station somebody is in, with its people. On board of a train they are in none. */
  get hall(): Concourse | null {
    return this.now?.kind === "station" ? this.hallAt(this.now.island, this.now.stop) : null;
  }
  /** The stations so many metres round a spot. */
  hallsNear(x: number, y: number, reach: number): Concourse[] {
    return this.around(x, y, reach).flatMap((s) => this.hallAt(s.island, s.stop) ?? []);
  }
  /** Moves somebody aside in a station, as far as there is a floor. */
  nudge(me: Traveller, dx: number, dy: number) {
    const { now } = this;
    if (now?.kind !== "station" || (dx === 0 && dy === 0)) return;
    const at = now.walk.fits(me.x + dx, me.y + dy, now.at);
    if (!at || at.on.kind === "street") return;
    [me.x, me.y] = [me.x + dx, me.y + dy];
    this.now = { ...now, at };
  }
  /** Metres from the street to the floor they stand on in a station. Null: they are in none. */
  get high(): ((x: number, y: number) => number) | null {
    const { now } = this;
    if (now?.kind !== "station") return null;
    const { z } = now.at;
    return (x, y) => z - heightAt(this.city.terrain, x, y);
  }
  /** On the rails of a station, where a train comes. */
  get onRails(): boolean {
    return this.now?.kind === "station" && this.now.at.on.kind === "rails";
  }

  /** The stations somebody on the street could walk into from here. `more`: metres round them. */
  private around(x: number, y: number, more = 0) {
    const out: { island: number; stop: number; walk: StationWalk }[] = [];
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        const key = `${Math.floor(x / CELL) + i},${Math.floor(y / CELL) + j}`;
        for (const s of this.stations.get(key) ?? []) {
          const walk = this.walkOf(s.island, s.stop);
          const [x0, y0, x1, y1] = walk.box;
          const inside = x > x0 - more && x < x1 + more && y > y0 - more && y < y1 + more;
          if (inside) out.push({ ...s, walk });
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
          const { kerb } = near;
          // Of a tram only the platform itself counts, not the pavement across the road (feedback 167).
          if (!kerb) far = tramPlatform(near.own, x, y) ? 0 : 1;
          else if (kerb.system !== "bus") far = Math.hypot(kerb.x - x, kerb.y - y) / STAIRS;
          else {
            const [ex, ey] = [x - kerb.x, y - kerb.y];
            const along = Math.abs(ex * kerb.dx + ey * kerb.dy) / 12;
            far = Math.max(along, Math.abs(ey * kerb.dx - ex * kerb.dy) / 5);
          }
          if (far < least) [best, least] = [near, far];
        }
      }
    }
    return best;
  }

  /** The board of where somebody stands: its name, and what comes. */
  board(me: Traveller, time: number): Board | null {
    const { now } = this;
    if (now?.kind === "ride") return null;
    if (now) {
      const on = platformBelow(now.at.on);
      if (on) return this.boardOf(now, on, time, this.sideOf(on, me, now.at.on.kind === "way"));
      const name = this.transit(now.island).stops[now.stop]?.name ?? "";
      return { name, list: this.vehicles.departures(now.island, [now.stop], time) };
    }
    const near = this.at(me.x, me.y);
    if (!near) return null;
    const { stops } = this.transit(near.island);
    const own = stops[near.stop] as TransitStop;
    const { kerb } = near;
    const on = tramPlatform(near.own, me.x, me.y);
    if (on) return this.boardOf(near, on, time, this.sideOf(on, me, false));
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
    return { name: own.name, list: this.vehicles.departures(near.island, all, time) };
  }

  /** On a platform, or on the stairs to it: only what stops there. The rest is on other signs. */
  private boardOf(
    { island, stop }: Pick<Near, "island" | "stop">,
    { station, floor }: Platform,
    time: number,
    side: Way | undefined,
  ): Board {
    const { stops, stations, lines } = this.transit(island);
    // The big station has platforms beside tracks that no train of the line stops at.
    if (lines[station.line]?.system === "train" && sidesAt(station, floor).length === 0) {
      return { name: stops[stop]?.name ?? "", list: [] };
    }
    const others = stations
      .filter((s) => s.stop === stop && s.line !== station.line)
      .map((s) => titleOf(lines[s.line] as TransitLine));
    const here = (way?: Way) =>
      this.vehicles.departures(island, [stop], time, way).filter((d) => !others.includes(d.title));
    const [name, list] = [stops[stop]?.name ?? "", here(side)];
    return { name, list, ends: list.length === 0 && here().length > 0 };
  }

  /** On a platform between two tracks: the half they were on last. */
  private half: 1 | -1 = 1;
  /**
   * Which way they go that stop on the side of the platform where somebody stands (feedback 169). `stairs`: still on
   * the way to it. Then it is both sides of a platform between two tracks.
   */
  private sideOf(on: Platform, me: Traveller, stairs: boolean): Way | undefined {
    const { station: s, floor } = on;
    const sides = sidesAt(s, floor);
    let [side] = sides;
    if (sides.length !== 1) {
      if (stairs) return undefined;
      const [, b] = inStation(s, me.x, me.y);
      const [b0, b1] = s.floors[floor]?.b ?? [0, 0];
      // Where nothing is built for the tram they wait on the pavement, on one side of the road.
      const off = sides.length === 0 ? b : b - (b0 + b1) / 2;
      // In the middle it stays what it was, or the board would keep changing.
      if (Math.abs(off) > 0.4) this.half = off > 0 ? 1 : -1;
      side = this.half;
    }
    return side && [s.dx * side, s.dy * side];
  }

  /** Where to stand for one tram: on the right platform, in the middle. Null when it does not stop there. */
  tramSpot(island: number, stop: number, title: string, towards: string, time: number) {
    for (const station of this.transit(island).stations) {
      if (station.stop !== stop) continue;
      for (const floor of waitingAt(station)) {
        const { a, b } = station.floors[floor] as StationFloor;
        const middle = (b[0] + b[1]) / 2;
        const sides = sidesAt(station, floor);
        // Of a platform between two tracks: the half on the right side.
        const spots: [side: 1 | -1, b: number][] =
          sides.length === 2
            ? sides.map((s) => [s, middle + (s * (b[1] - b[0])) / 4])
            : [[sides[0] ?? (middle > 0 ? 1 : -1), middle]];
        for (const [side, at] of spots) {
          const way = [station.dx * side, station.dy * side] as const;
          const { list } = this.boardOf({ island, stop }, { station, floor }, time, way);
          if (!list.some((d) => d.title === title && d.towards === towards)) continue;
          const [x, y] = onMap(station, (a[0] + a[1]) / 2, at);
          return { x, y };
        }
      }
    }
    return null;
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
    const on = near && tramPlatform(near.own, me.x, me.y);
    if (tram.system === "tram" && on) {
      // Not the one that goes the other way: for that you go to the other side.
      const side = this.sideOf(on, me, false);
      const at = vehicles.where(tram.id, time);
      const ahead = side && at ? at.dx * side[0] + at.dy * side[1] : 0;
      if (tram.back ? ahead > 0 : ahead < 0) return [];
    }
    return [{ ...board(tram), bus: tram.system === "bus" }];
  }

  /** The trains that stand along the platform somebody is on, one on each side at most. */
  private beside(me: Traveller, { island, at }: InStation, time: number): Standing[] {
    if (at.on.kind !== "floor") return [];
    const { station, floor } = at.on;
    const f = station.floors[floor];
    const line = this.transit(island).lines[station.line];
    if (f?.kind !== "platform" || !line) return [];
    const [a, b] = inStation(station, me.x, me.y);
    // A platform is a bit longer than a train.
    const along = Math.max(f.a[0] + 14, Math.min(f.a[1] - 14, a));
    const out: Standing[] = [];
    // The one on their own side first.
    for (const edge of [...f.b].sort((p, q) => Math.abs(p - b) - Math.abs(q - b))) {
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

  /**
   * Metres down to the street, for who stands at the edge of an elevated station and wants to go that way (feedback 181).
   * Null: there is something before them, or they are not up there.
   */
  ledge(me: Traveller, dx: number, dy: number): number | null {
    const { now } = this;
    if (now?.kind !== "station" || (now.at.on.kind !== "floor" && now.at.on.kind !== "rails")) {
      return null;
    }
    if (now.at.on.station.rails < 0) return null;
    // Not the stairs, the other track or a roof a bit lower.
    for (const far of [0.7, 1.3, 2]) {
      if (now.walk.under(me.x + dx * far, me.y + dy * far, now.at, LEDGE)) return null;
    }
    const down = now.at.z - heightAt(this.city.terrain, me.x + dx * 2, me.y + dy * 2);
    return down > LEDGE ? down : null;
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
    // The railway lies in the open air. In its station you look below the roof of the hall.
    if (line.system === "train") return { value: show(line), high: z };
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

  /**
   * The closest train that drives by: over the street, down in the cutting of the railway, or in the station they are in.
   * Null in a train, where they only hear their own.
   */
  drivesBy(me: { x: number; y: number }, reach: number, time: number): Passing | null {
    const { now } = this;
    if (now?.kind === "ride") return null;
    const on = now?.at.on;
    const line =
      on && on.kind !== "street" ? this.transit(now.island).lines[on.station.line] : null;
    return this.vehicles.passing(me.x, me.y, reach, time, line ? [line.system] : OPEN_AIR);
  }
  /** Metres until that train is where they stand. Null when they are not on its track. */
  comesAt(id: VehicleId, me: Traveller & { h: number }, time: number, most: number): number | null {
    const { now } = this;
    if (now?.kind === "ride" || (now && now.at.on.kind !== "rails")) return null;
    // On the street above the tracks nothing comes.
    if (!now && Math.abs(me.h) < 0.3) return null;
    return this.vehicles.nears(id, me.x, me.y, time, most);
  }

  /** Where the closest stop of a system is, for who wants to go there. */
  closest(system: System, x: number, y: number): { x: number; y: number } | null {
    let [best, least] = [null as { x: number; y: number } | null, Infinity];
    const look = (at: { x: number; y: number }, far: number) => {
      if (far >= 12 && far < least) [best, least] = [at, far];
    };
    for (const { transit } of this.city.islands) {
      if (system === "tram") {
        for (const s of transit.stations) {
          const [floor] = transit.lines[s.line]?.system === "tram" ? waitingAt(s) : [];
          const f = floor === undefined ? undefined : s.floors[floor];
          if (!f) continue;
          const [px, py] = onMap(s, (f.a[0] + f.a[1]) / 2, (f.b[0] + f.b[1]) / 2);
          look({ x: px, y: py }, Math.hypot(px - x, py - y));
        }
        continue;
      }
      for (const k of transit.kerbs) {
        if (k.system !== system) continue;
        look({ x: k.x - k.dy * 1.6, y: k.y + k.dx * 1.6 }, Math.hypot(k.x - x, k.y - y));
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

/** On which sides of a platform something stops: 1 what runs along with the line, -1 what comes back. */
function sidesAt(s: Station, floor: number): (1 | -1)[] {
  const edges = s.floors[floor]?.b ?? [];
  return ([1, -1] as const).filter((side) =>
    edges.some((b) => Math.abs(side * s.apart - b) < BESIDE),
  );
}

/** Where people wait at a stop of the tram. Where nothing is built for it that is a piece of the pavement. */
const waitingAt = (s: Station): number[] => {
  const kind = s.plan === "road" ? "refuge" : "platform";
  return [...s.floors.keys()].filter((k) => s.floors[k]?.kind === kind);
};
/** The platform of a tram somebody is on, with one foot on its edge at the least. */
function tramPlatform(own: readonly Station[], x: number, y: number): Platform | null {
  for (const station of own) {
    const [a, b] = inStation(station, x, y);
    const floor = waitingAt(station).find((k) => {
      const f = station.floors[k] as StationFloor;
      const within = ([from, to]: readonly [number, number], at: number) =>
        at > from - FOOT && at < to + FOOT;
      return within(f.a, a) && within(f.b, b);
    });
    if (floor !== undefined) return { station, floor };
  }
  return null;
}

/** The platform somebody is on, or the one the stairs under their feet lead to. */
function platformBelow(on: Footing): Platform | null {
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

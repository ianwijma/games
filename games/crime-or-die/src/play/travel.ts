/**
 * Going by tram, bus, metro and elevated train: what the board at a stop says, going down to a platform,
 * getting on and getting off. No screen. Whoever runs the vehicles tells where they are: see `Vehicles`.
 */
import {
  type City,
  floorOfLine,
  inStation,
  type Kerbside,
  onMap,
  type Station,
  type StationFloor,
  type System,
  type Transit,
  type TransitLine,
  type TransitStop,
  titleOf,
} from "../map/index";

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
export interface Vehicles {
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

/** On a platform of a station, or on board. */
export type Travel =
  | { kind: "platform"; island: number; station: Station; line: TransitLine; floor: number }
  | { kind: "ride"; id: VehicleId; title: string; system: System; line: TransitLine };

export interface Choice {
  label: string;
  act: () => void;
}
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
/** How wide the rails beside a platform are, and how far down they lie. */
const [TRACK, DROP] = [3.2, 0.9];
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
  /** How far below the platform they are: on the rails, or 0. */
  private down = 0;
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
    });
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
      const { stop } = now.station;
      const { stops, stations, lines } = this.transit(now.island);
      // What stops at the other platforms of a big station is on the signs there.
      const others = stations
        .filter((s) => s.stop === stop && s.line !== now.station.line)
        .map((s) => titleOf(lines[s.line] as TransitLine));
      const list = this.vehicles.departures(now.island, [stop], time);
      return {
        name: stops[stop]?.name ?? "",
        list: list.filter((d) => !others.includes(d.title)),
      };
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
    return { name: own.name, list: this.vehicles.departures(near.island, all, time) };
  }

  /** Everything somebody can do here: get on, get off, go down, go up. */
  choices(me: Traveller, time: number): Choice[] {
    const { now, vehicles } = this;
    const board = (s: Standing): Choice => ({
      label: s.towards ? `Get on ${s.title} to ${s.towards}` : `Get on ${s.title}`,
      act: () => {
        const line = this.transit(s.island).lines[s.line] as TransitLine;
        this.now = { kind: "ride", id: s.id, title: s.title, system: s.system, line };
      },
    });
    if (now?.kind === "ride") {
      const s = vehicles.stands(now.id, time);
      return s ? [{ label: "Get off", act: () => this.getOff(me, now, s, time) }] : [];
    }
    if (now) {
      const out: Choice[] = [];
      for (const train of this.beside(me, now, time)) out.push(board(train));
      const floors = platformsOf(now.station);
      if (floors.length > 1) {
        const other = floors[(floors.indexOf(now.floor) + 1) % floors.length] as number;
        out.push({ label: "Other platform", act: () => this.stand(me, { ...now, floor: other }) });
      }
      return [...out, { label: "To the street", act: () => this.goUp(me, now) }];
    }
    const out: Choice[] = [];
    const near = this.at(me.x, me.y);
    // Trams often stand in the middle of the road. From their stop you cross over to them.
    const reach = near && !near.kerb ? CROSS : DOORS;
    const tram = vehicles.standing(me.x, me.y, reach, time, STREET);
    if (tram) out.push(board(tram));
    if (near?.kerb) {
      const transit = this.transit(near.island);
      for (const station of transit.stations) {
        const line = transit.lines[station.line];
        if (station.stop !== near.stop || !line || STREET.includes(line.system)) continue;
        const [first] = platformsOf(station);
        if (first === undefined) continue;
        out.push({
          label: `To the platform of ${titleOf(line)}`,
          act: () => {
            const { island } = near;
            this.stand(me, { kind: "platform", island, station, line, floor: first });
          },
        });
      }
    }
    return out;
  }

  /** The trains that stand along the platform somebody is on, one on each side at most. */
  private beside(
    me: Traveller,
    { station, floor, line }: Extract<Travel, { kind: "platform" }>,
    time: number,
  ): Standing[] {
    const f = station.floors[floor];
    if (!f) return [];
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

  /** Puts somebody on a platform, as close as they can be to where they were. */
  private stand(me: Traveller, on: Extract<Travel, { kind: "platform" }>) {
    this.now = on;
    this.keepOn(me);
    me.v = 0;
  }

  /** Puts them on their own platform when they are not on it. */
  private keepOn(me: Traveller) {
    if (this.now?.kind !== "platform") return;
    const { station, floor } = this.now;
    const f = station.floors[floor];
    if (!f) return;
    const [a, b] = inStation(station, me.x, me.y);
    const edge = 0.5;
    const [pa, pb] = [
      Math.max(f.a[0] + edge, Math.min(f.a[1] - edge, a)),
      Math.max(f.b[0] + edge, Math.min(f.b[1] - edge, b)),
    ];
    [me.x, me.y] = onMap(station, pa, pb);
    this.down = 0;
  }

  /** Off the platform lie the rails. You can step onto them, but not out of the station. */
  keepIn(me: Traveller) {
    if (this.now?.kind !== "platform") return;
    const { station } = this.now;
    const floors = platformsOf(station);
    const all = floors.map((k) => station.floors[k] as StationFloor);
    // One platform has rails on both sides, two have them in between.
    const over = all.length === 1 ? TRACK : -0.5;
    const [low, top] = [
      Math.min(...all.map((f) => f.b[0])) - over,
      Math.max(...all.map((f) => f.b[1])) + over,
    ];
    const span = (all[0] as StationFloor).a;
    const [a, b] = inStation(station, me.x, me.y);
    const pa = Math.max(span[0] + 0.5, Math.min(span[1] - 0.5, a));
    const pb = Math.max(low, Math.min(top, b));
    [me.x, me.y] = onMap(station, pa, pb);
    const on = floors.find((k) => {
      const f = station.floors[k] as StationFloor;
      return pb >= f.b[0] && pb <= f.b[1];
    });
    this.down = on === undefined ? DROP : 0;
    if (on !== undefined && on !== this.now.floor) this.now = { ...this.now, floor: on };
  }

  /** A train and somebody on the rails: one that stands is a wall, one that drives is worse. */
  private meetTrain(me: Traveller, now: Extract<Travel, { kind: "platform" }>, time: number) {
    if (this.down === 0) return;
    const train = this.vehicles.over(me.x, me.y, time, now.line.system);
    if (!train) return;
    const v = Math.hypot(train.vx, train.vy);
    if (v < 1.5) return this.keepOn(me);
    const [ux, uy] = [train.vx / v, train.vy / v];
    // Towards the platform, or the next train is there already.
    const f = now.station.floors[now.floor] as StationFloor;
    const [, b] = inStation(now.station, me.x, me.y);
    const [ax, ay] = onMap(now.station, 0, b);
    const [bx, by] = onMap(now.station, 0, (f.b[0] + f.b[1]) / 2);
    this.hit = { ux, uy, v, side: (by - ay) * ux - (bx - ax) * uy };
  }

  private goUp(me: Traveller, now: Extract<Travel, { kind: "platform" }>) {
    const transit = this.transit(now.island);
    const [kerb] = transit.kerbs
      .filter((k) => k.stop === now.station.stop)
      .sort((p, q) => Math.hypot(p.x - me.x, p.y - me.y) - Math.hypot(q.x - me.x, q.y - me.y));
    this.now = null;
    if (!kerb) return;
    // Onto the pavement.
    Object.assign(me, { x: kerb.x - kerb.dy * 1.6, y: kerb.y + kerb.dx * 1.6, v: 0 });
  }

  private getOff(me: Traveller, now: Extract<Travel, { kind: "ride" }>, s: Standing, time: number) {
    const at = this.vehicles.where(now.id, time);
    if (!at) return;
    this.now = null;
    const transit = this.transit(s.island);
    const line = transit.lines[s.line] as TransitLine;
    if (!STREET.includes(s.system)) {
      const [station] = transit.stations
        .filter((o) => o.line === s.line)
        .sort((p, q) => Math.hypot(p.x - at.x, p.y - at.y) - Math.hypot(q.x - at.x, q.y - at.y));
      if (station) {
        const [, b] = inStation(station, at.x, at.y);
        // The platform beside this track.
        const beside = (k: number) => {
          const f = station.floors[k];
          return f ? Math.min(Math.abs(f.b[0] - b), Math.abs(f.b[1] - b)) : Infinity;
        };
        const [floor] = platformsOf(station).sort((p, q) => beside(p) - beside(q));
        if (floor !== undefined) {
          Object.assign(me, { x: at.x, y: at.y });
          this.stand(me, { kind: "platform", island: s.island, station, line, floor });
          return;
        }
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
    if (walk.v > 0) [me.dx, me.dy] = [walk.ax, walk.ay];
    me.x += walk.ax * walk.v * dt;
    me.y += walk.ay * walk.v * dt;
    this.keepIn(me);
    if (this.now?.kind === "platform") this.meetTrain(me, this.now, time);
    return true;
  }

  /**
   * Which floor of the map they are on, as the setting `show-level`, and how high the platform or the rails
   * are there, counted from the sea. Null on the street.
   */
  get level(): { value: string; high: number } | null {
    const { now } = this;
    if (!now || (now.kind === "ride" && STREET.includes(now.system))) return null;
    const floor = floorOfLine(now.line);
    const value = floor < 0 ? `metro-${-1 - floor}` : "trains";
    if (now.kind === "ride") return { value, high: this.rails };
    const { ground, floors } = now.station;
    return { value, high: ground + (floors[now.floor]?.z ?? 0) - this.down };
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

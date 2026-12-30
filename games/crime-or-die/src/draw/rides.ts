/** What drives on the lines: trams, elevated trains, the metro and buses, each with its timetable. */
import {
  type Bridge,
  boardOf,
  type City,
  COACH,
  DRIVE,
  floorOfLine,
  heightAt,
  isSeen,
  type Run,
  rideAt,
  rideTime,
  type Sails,
  type System,
  type Terrain,
  type Timetable,
  type Transit,
  type TransitLine,
  titleOf,
} from "../map/index";
import type { Departure, Passing, Standing, Vehicles } from "../play/travel";
import { Ferries } from "../traffic/ferries";
import type { Flow, Service as StreetLine } from "../traffic/flow";
import type { Bounds } from "./gl";
import { overBridge, Round } from "./overbridge";
import { DARK } from "./palette";
import { coach, SUNK } from "./railway";
import { type Halt, type Leg, legsOf } from "./routes";
import { type Colour, PATTERN, Solids } from "./solids";
import { lineColour } from "./transit";

/** How many cars, how long and wide each is, how high its floor lies and its roof above that. */
const CARS: Record<
  System,
  { cars: number; long: number; wide: number; floor: number; high: number }
> = {
  tram: { cars: 3, long: 10.5, wide: 2.5, floor: 0.3, high: 3.3 },
  express: { cars: 4, long: 16, wide: 2.8, floor: 0.3, high: 3.4 },
  metro: { cars: 5, long: 17, wide: 2.8, floor: 0.4, high: 3.2 },
  bus: { cars: 1, long: 12, wide: 2.55, floor: 0.3, high: 2.9 },
  train: { cars: 4, ...COACH },
};

/**
 * On the street it can go this much faster than its timetable says. So who waited for a red light or a
 * queue is back on time at one of the next stops.
 */
const SPARE: Record<System, number> = { tram: 1.3, express: 1, metro: 1, bus: 1.45, train: 1 };

/** Seconds before its time that one already stands at a stop, at most. */
const ARRIVES = 1;

/** What it does from one moment on: stand at a stop, or ride to the next one. */
export interface Phase {
  /** Seconds since the start of its round. */
  time: number;
  leg: number;
  from: number;
  to: number;
  /** Half a ride: to the middle of the sea at full speed, or from there. */
  half?: "to" | "from";
}

/** It comes in at a stop: a place in `TransitLine.stops`, going there or back, and where on which leg. */
interface Call {
  time: number;
  stop: number;
  way: 1 | -1;
  leg: number;
  at: number;
}

/** What one drives in a round, and when. */
interface Plan {
  line: TransitLine;
  legs: Leg[];
  phases: Phase[];
  /** When it comes in at every stop, in seconds since the start of its round. */
  calls: Call[];
  /** Seconds it drives here. */
  own: number;
}
/** One line with its timetable. */
export interface Service extends Plan {
  /** A place in the list of islands, and in `Transit.lines` there. */
  island: number;
  index: number;
  colour: Colour;
  /** Seconds until it is back where it was. Longer when it goes to the next island in between. */
  round: number;
  /** When in that round the part on this island starts. */
  begin: number;
  /** The other half of a line to another island. The same trains or buses drive there. */
  other?: Service;
  /** For a bus: both halves as the traffic knows them, by the number of the first one. */
  whole?: { id: number; round: Round };
  count: number;
  /** From 0 to 1: how far the first one is on its way to where the next one starts. */
  start: number;
  /** On which floor you see it. See `map/floors.ts`. */
  floor: number;
  /** Where its line ends, for who follows it. */
  towards: string;
  ground: (x: number, y: number) => number;
}

/** One tram, train or bus: which line, and which one of that line. */
export interface RideId {
  service: number;
  number: number;
}
/** Where the middle of one is, how high its rails are, and which way it drives. */
export interface RideSpot {
  x: number;
  y: number;
  high: number;
  dx: number;
  dy: number;
}

/** What is left of `a` after as many times `b` as fit in it. Never below zero. */
const rest = (a: number, b: number): number => ((a % b) + b) % b;

/** Works out what a line drives, and when. Null when it stops nowhere. */
function planOf(t: Transit, line: TransitLine): Plan | null {
  const legs = legsOf(t, line);
  if (legs.some((l) => l.halts.length === 0)) return null;
  const { system } = line;
  const { wait } = DRIVE[system];
  const phases: Phase[] = [];
  const calls: Call[] = [];
  let time = 0;
  legs.forEach((leg, n) => {
    const { halts, route, ring } = leg;
    const [first, last] = [(halts[0] as Halt).at, (halts[halts.length - 1] as Halt).at];
    const stand = ({ at, stop, way }: Halt) => {
      phases.push({ time, leg: n, from: at, to: at });
      calls.push({ time, stop, way, leg: n, at });
      time += wait;
    };
    const ride = (from: number, to: number, half?: Phase["half"]) => {
      phases.push({ time, leg: n, from, to, ...(half ? { half } : {}) });
      const metres = to - from;
      time += (half ? rideTime(system, metres * 2) / 2 : rideTime(system, metres)) * SPARE[system];
    };
    if (leg.from === "sea") ride(0, first, "from");
    halts.forEach((halt, k) => {
      stand(halt);
      const next = halts[k + 1];
      if (next) ride(halt.at, next.at);
    });
    if (leg.to === "sea") ride(last, route.long, "to");
    if (ring) ride(last, first + route.long);
  });
  return { line, legs, phases, calls, own: time };
}
/**
 * Whether it stands on the track of those that come in, while it goes back already. At the end of a line with a switch it
 * leaves from the platform where it came in: the switch lies past it.
 */
function isBack({ ends, stops }: TransitLine, { stop, way }: Pick<Call, "stop" | "way">): boolean {
  const [end, last] = way > 0 ? [ends[0], 0] : [ends[1], stops.length - 1];
  return end.kind === "switch" && stop === last;
}
/** Where a line stops being on this island: in the middle of the sea, or of a bridge. */
const farEnd = (line: TransitLine) => line.path.slice(-2) as unknown as [number, number];

/** Examples of what drives on the lines. Only to look at: the game runs its own. */
export class Rides implements Timetable, Vehicles {
  private readonly services: Service[] = [];
  private readonly out = new Solids();
  /** Trains down in the cutting of the railway. */
  private readonly low = new Solids();
  private islands = 0;
  /** Per island: what every stop is called. */
  private names: string[][] = [];

  /** Everything that drives in a whole city. */
  static of(city: City): Rides {
    const rides = new Rides();
    for (const { transit } of city.islands) rides.add(transit, city.terrain, city.bridges);
    rides.sails = new Ferries(city).sails;
    return rides;
  }
  /** The ferries are no lines of an island. Whoever adds those one by one says here when they sail. */
  sails: readonly Sails[] = [];

  /** Adds the lines of the next island. Without the bridges no bus goes over them. */
  add(t: Transit, terrain: Terrain, bridges: readonly Bridge[] = []) {
    const island = this.islands++;
    this.names[island] = t.stops.map((s) => s.name);
    t.lines.forEach((line, index) => {
      const plan = planOf(t, line);
      if (!plan) return;
      const { system } = line;
      const { own: time } = plan;
      const names = boardOf(t, line.stops[0] as number).lines.find((l) => l.line === index)?.stops;
      const service: Service = {
        ...plan,
        island,
        index,
        colour: lineColour(line, t.lines),
        round: time,
        begin: 0,
        count: Math.max(1, Math.round(time / t.every[system])),
        // Lines that share a road do not all leave at the same moment.
        start: (this.services.length * 0.618) % 1,
        floor: floorOfLine(line),
        towards: names ? `${names[0]?.name} – ${names[names.length - 1]?.name}` : "",
        ground: (x, y) => heightAt(terrain, x, y),
      };
      this.services.push(service);
      const over = overBridge(line, island, bridges);
      const far = over && planOf(t, over);
      if (far) this.meet(service, far, t.every[system]);
      else if (line.ends[1].kind === "sea") {
        const half = this.halfAt(this.services, service);
        if (half) this.join(half, service, t.every[system]);
      }
    });
  }

  /** Another line of the same kind that ends at the same spot at sea, and has no other half yet. */
  private halfAt(all: readonly Service[], { line }: Pick<Service, "line">): Service | undefined {
    const [x, y] = farEnd(line);
    return all.find((o) => {
      if (o.line === line || o.other || o.line.system !== line.system) return false;
      const [ox, oy] = farEnd(o.line);
      return o.line.ends[1].kind === "sea" && Math.hypot(ox - x, oy - y) < 1;
    });
  }
  /** The two halves of a line have the same trains: first here, then there. */
  private join(half: Service, s: Service, every: number) {
    const round = half.own + s.own;
    const count = Math.max(1, Math.round(round / every));
    Object.assign(half, { other: s, round, count });
    Object.assign(s, { other: half, round, count, start: half.start, begin: half.own });
  }

  /** Buses that could go on over a bridge, with what they drive then. They wait for the half over there. */
  private readonly waits: { service: Service; far: Plan }[] = [];
  /** Only when there is a bus on the other side as well they go over. Otherwise they turn round here. */
  private meet(service: Service, far: Plan, every: number) {
    const [x, y] = farEnd(far.line);
    const n = this.waits.findIndex(({ far: { line } }) => {
      const [ox, oy] = farEnd(line);
      return Math.hypot(ox - x, oy - y) < 1;
    });
    const [there] = n < 0 ? [] : this.waits.splice(n, 1);
    if (!there) {
      this.waits.push({ service, far });
      return;
    }
    const { service: half } = there;
    Object.assign(half, there.far);
    Object.assign(service, far);
    this.join(half, service, every);
    const whole = { id: this.services.indexOf(half), round: new Round(half, service) };
    Object.assign(half, { whole });
    Object.assign(service, { whole });
  }

  clear() {
    this.services.length = 0;
    this.waits.length = 0;
    this.sails = [];
    this.names = [];
    this.islands = 0;
  }

  /** When a line is at its stops, for who wants to plan a trip. */
  run(island: number, line: number, way: 1 | -1): Run | undefined {
    const s = this.services.find((o) => o.island === island && o.index === line);
    if (!s) return undefined;
    const every = s.round / s.count;
    const comes = s.line.stops.map((_, stop) => {
      const call = s.calls.find((c) => c.stop === stop && c.way === way);
      return s.begin + (call?.time ?? 0) - s.start * every;
    });
    const { wait } = DRIVE[s.line.system];
    return { every, round: s.round, comes, leaves: comes.map((time) => time + wait) };
  }

  /** Trains go on through the sea, and buses over the bridge, when the line there has another half. */
  crosses(island: number, line: number): boolean {
    return this.services.some((s) => s.island === island && s.index === line && s.other);
  }

  /** Trams and buses near the camera drive for real: then this knows better than the timetable. */
  live: Flow | null = null;

  /** Everything that drives on the street, for the traffic there. */
  street(): StreetLine[] {
    return this.services.flatMap((s, id): StreetLine[] => {
      const { system } = s.line;
      if (system !== "tram" && system !== "bus") return [];
      const { cars, long, wide } = CARS[system];
      const { whole, other } = s;
      if (whole && other) {
        // Both halves are one line there. The other half is in it already.
        if (whole.id !== id) return [];
        const place = (number: number, now: number) => {
          for (const half of [s, other]) {
            const [, at] = this.planned(half, number, now) ?? [];
            if (at !== undefined) return { half, at };
          }
          return null;
        };
        const looks = { id, kind: system, long: cars * long, wide };
        return [whole.round.street(looks, (number, now) => this.timeOf(s, number, now), place)];
      }
      const legs = s.legs.map(({ route, ring }) => ({
        long: route.long,
        ring,
        spot: (at: number) => route.spot(at),
      }));
      const place = (number: number, now: number) => {
        const [leg, at] = this.planned(s, number, now) ?? [];
        return leg && at !== undefined ? { leg: s.legs.indexOf(leg), at } : null;
      };
      const timeOf = (number: number, now: number) => this.timeOf(s, number, now);
      const own = { id, kind: system, long: cars * long, wide, count: s.count, round: s.round };
      return [{ ...own, colour: s.colour, legs, phases: s.phases, timeOf, place }];
    });
  }

  private timeOf(s: Service, number: number, now: number): number {
    return rest(now + ((number + s.start) * s.round) / s.count - s.begin, s.round);
  }

  /** Whether it is not there, because somebody drove off with it. */
  private missing(s: Service, number: number): boolean {
    return this.live?.missing(s.whole?.id ?? this.services.indexOf(s), number) ?? false;
  }
  /** Where it really drives, when it is near the camera. `half`: on which half of the line that is. */
  private real(s: Service, number: number, now: number) {
    const real = this.live?.riding(s.whole?.id ?? this.services.indexOf(s), number, now);
    if (!real) return null;
    return s.whole ? { ...s.whole.round.off(real.at), leg: 0 } : { ...real, half: s };
  }

  /** On which leg one is at this moment, and how far along it. Null when it is on the other island. */
  private state(s: Service, number: number, now: number): [leg: Leg, at: number] | null {
    if (this.missing(s, number)) return null;
    const real = this.real(s, number, now);
    if (real) return real.half === s ? [s.legs[real.leg] as Leg, real.at] : null;
    return this.planned(s, number, now);
  }
  /** The same for who looks at it, or wants to get on: where the traffic drives for real, the timetable says nothing. */
  private shown(s: Service, number: number, now: number): [leg: Leg, at: number] | null {
    const on = this.state(s, number, now);
    const { system } = s.line;
    if (!on || !this.live || (system !== "tram" && system !== "bus")) return on;
    if (this.real(s, number, now)) return on;
    const spot = this.spot(s, ...on);
    return spot && this.live.covers(spot[0], spot[1], now) ? null : on;
  }

  private planned(s: Service, number: number, now: number): [leg: Leg, at: number] | null {
    const time = this.timeOf(s, number, now);
    if (time >= s.own) return null;
    const { phases } = s;
    let [lo, hi] = [0, phases.length - 1];
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if ((phases[mid] as Phase).time <= time) lo = mid;
      else hi = mid - 1;
    }
    const { leg, from, to, half, time: since } = phases[lo] as Phase;
    const { system } = s.line;
    const metres = to - from;
    const seconds = (time - since) / SPARE[system];
    const own = s.legs[leg] as Leg;
    if (half === "to") return [own, from + rideAt(system, metres * 2, seconds)];
    if (half === "from") {
      const later = rideTime(system, metres * 2) / 2;
      return [own, from + rideAt(system, metres * 2, seconds + later) - metres];
    }
    return [own, from + (metres > 0 ? rideAt(system, metres, seconds) : 0)];
  }

  /**
   * Where on its way a car is. In the middle of the sea the first cars are on the other half of the line
   * already. Null past the end of the rails.
   */
  private spot(s: Service, leg: Leg, at: number): [number, number, number] | null {
    const { route, ring } = leg;
    if (ring) return route.spot(rest(at, route.long));
    if (at >= -0.01 && at <= route.long + 0.01) return route.spot(at);
    const there = s.other?.legs ?? [];
    if (at > 0) {
      const on = leg.to === "sea" ? there.find((l) => l.from === "sea") : undefined;
      return on ? on.route.spot(at - route.long) : null;
    }
    const back = leg.from === "sea" ? there.find((l) => l.to === "sea") : undefined;
    return back ? back.route.spot(back.route.long + at) : null;
  }

  /** Every tram, train and bus on the screen, of the floors you ask for. `now` in seconds. */
  at(now: number, view: Bounds, wanted: (floor: number) => boolean): Uint8Array<ArrayBuffer> {
    this.out.out.clear();
    this.low.out.clear();
    for (const s of this.services) {
      if (!wanted(s.floor)) continue;
      for (let k = 0; k < s.count; k++) {
        const [leg, at] = this.shown(s, k, now) ?? [];
        if (!leg || at === undefined) continue;
        const middle = this.spot(s, leg, at);
        if (!middle) continue;
        const [x, y] = middle;
        if (x < view.x0 - 50 || x > view.x1 + 50 || y < view.y0 - 50 || y > view.y1 + 50) continue;
        this.draw(s, leg, at);
      }
    }
    return this.out.out.done();
  }
  /** What of that lies below the street, in the cutting of the railway. */
  below(): Uint8Array<ArrayBuffer> {
    return this.low.out.done();
  }

  /** Where one is now, to keep the camera on it. */
  where(id: RideId, now: number): RideSpot | null {
    const here = this.services[id.service];
    if (!here || id.number >= here.count) return null;
    // Over the sea you stay with it.
    const on = this.state(here, id.number, now);
    const s = on ? here : (here.other ?? here);
    const [leg, at] = on ?? this.state(s, id.number, now) ?? [];
    if (!leg || at === undefined) return null;
    const middle = this.spot(s, leg, at);
    const [p, q] = [this.spot(s, leg, at - 1) ?? middle, this.spot(s, leg, at + 1)];
    if (!p || !middle) return null;
    const [ex, ey] = [(q ?? middle)[0] - p[0], (q ?? middle)[1] - p[1]];
    const len = Math.hypot(ex, ey) || 1;
    return { ...this.lift(s, middle), dx: ex / len, dy: ey / len };
  }

  /** The one closest to a finger, no more than `reach` away. `screen` says where a spot is seen. */
  pick(
    now: number,
    floor: number,
    reach: number,
    screen: (x: number, y: number, high: number) => number,
  ): RideId | null {
    let best: RideId | null = null;
    let least = reach;
    this.services.forEach((s, service) => {
      if (!isSeen(s.floor, floor)) return;
      const { cars, long } = CARS[s.line.system];
      for (let number = 0; number < s.count; number++) {
        const [leg, at] = this.shown(s, number, now) ?? [];
        if (!leg || at === undefined) continue;
        for (let k = 0; k < cars; k++) {
          const spot = this.spot(s, leg, at + (k - (cars - 1) / 2) * long);
          if (!spot) continue;
          const { x, y, high } = this.lift(s, spot);
          const off = screen(x, y, high);
          if (off < least) [least, best] = [off, { service, number }];
        }
      }
    });
    return best;
  }

  // --- For who travels: see `play/travel.ts` ---

  /** Where a service goes from one of its calls. */
  private endOf(s: Service, way: 1 | -1): string {
    const { line } = s;
    if (way > 0 && line.to !== undefined) return line.to;
    const last = line.stops[way > 0 ? line.stops.length - 1 : 0] as number;
    return this.names[s.island]?.[last] ?? "";
  }

  /** Whether it stands on the side of who drives this way, so its doors are on that side of the road. */
  private drives(s: Service, c: Call, [dx, dy]: readonly [number, number]): boolean {
    const leg = s.legs[c.leg] as Leg;
    const [p, q] = [this.spot(s, leg, c.at - 1), this.spot(s, leg, c.at + 1)];
    if (!p || !q) return true;
    const ahead = (q[0] - p[0]) * dx + (q[1] - p[1]) * dy > 0;
    return isBack(s.line, c) ? !ahead : ahead;
  }

  /** What the stops after a call are called, until the end of the line. */
  private after(s: Service, call: Call, many: number): string[] {
    const from = s.calls.indexOf(call);
    const out: string[] = [];
    for (let k = 1; k < s.calls.length && out.length < many; k++) {
      const c = s.calls[(from + k) % s.calls.length] as Call;
      if (c.way !== call.way) break;
      const name = this.names[s.island]?.[s.line.stops[c.stop] as number] ?? "";
      if (name !== out[out.length - 1]) out.push(name);
    }
    // Through the tunnel it goes on, from the last stop of the line over there to its first one.
    const there = call.way > 0 ? s.other : undefined;
    for (const stop of [...(there?.line.stops ?? [])].reverse()) {
      if (there && out.length < many) out.push(this.names[there.island]?.[stop] ?? "");
    }
    return out;
  }

  departures(
    island: number,
    stops: readonly number[],
    now: number,
    side?: readonly [number, number],
  ): Departure[] {
    const out: Departure[] = [];
    for (const s of this.services) {
      if (s.island !== island) continue;
      const own = s.calls.filter(
        (c) => stops.includes(s.line.stops[c.stop] as number) && (!side || this.drives(s, c, side)),
      );
      if (own.length === 0) continue;
      const { wait } = DRIVE[s.line.system];
      const times: number[] = [];
      for (let k = 0; k < s.count; k++) times.push(this.really(s, k, now));
      for (const way of [1, -1] as const) {
        let [first, second] = [Infinity, Infinity];
        let soon: Call | null = null;
        for (const c of own) {
          if (c.way !== way) continue;
          for (const time of times) {
            const comes = rest(c.time - time, s.round);
            // It came in a moment ago and still stands here.
            const seconds = comes > s.round - wait ? 0 : comes;
            if (seconds < first) [first, second, soon] = [seconds, first, c];
            else if (seconds < second) second = seconds;
          }
        }
        const towards = this.endOf(s, way);
        const here = stops.some((n) => this.names[island]?.[n] === towards);
        const via = soon ? this.after(s, soon, 4) : [];
        // Without another stop it ends here, so nobody wants to get on.
        if (via.length === 0 || here) continue;
        out.push({
          title: titleOf(s.line),
          towards,
          system: s.line.system,
          colour: s.colour as [number, number, number],
          in: first,
          after: second === Infinity ? first + s.round : second,
          via,
        });
      }
    }
    return out.sort((a, b) => a.in - b.in);
  }

  /**
   * How far one is in its round, in seconds. On the road it can be late, so there its time follows from
   * where it is. NaN when somebody drove off with it.
   */
  private really(s: Service, number: number, now: number): number {
    if (this.missing(s, number)) return Number.NaN;
    const real = this.real(s, number, now);
    const planned = this.timeOf(s, number, now);
    if (!real) return planned;
    const { half } = real;
    // On the other half: what its clock says, on this one.
    if (half !== s) return rest(this.really(half, number, now) + half.begin - s.begin, s.round);
    const k = s.phases.findIndex(
      (p) => p.leg === real.leg && real.at >= p.from - 0.5 && real.at <= p.to + 0.5,
    );
    const p = s.phases[k];
    if (!p) return planned;
    const end = s.phases[k + 1]?.time ?? s.own;
    // While it stands at a stop it may have been there for a while.
    if (p.to === p.from) return Math.min(end - 0.1, Math.max(p.time, planned));
    return p.time + (end - p.time) * Math.min(1, Math.max(0, (real.at - p.from) / (p.to - p.from)));
  }

  private asStanding(s: Service, number: number, now: number): Standing {
    const { system } = s.line;
    const id = { service: this.services.indexOf(s), number };
    // The call it makes now says which way it goes. It stands a moment before the timetable says so.
    const time = this.really(s, number, now) + ARRIVES;
    let last = s.calls[s.calls.length - 1];
    for (const c of s.calls) if (c.time <= time) last = c;
    let towards = last ? this.endOf(s, last.way) : "";
    // At the end of its line it goes back. So does a bus to another island: it does not go over the bridge.
    const here = last && this.names[s.island]?.[s.line.stops[last.stop] as number];
    const ends = last && last.way > 0 && last.stop === s.line.stops.length - 1 && !s.other;
    if (last && (ends || towards === here)) towards = this.endOf(s, last.way > 0 ? -1 : 1);
    const back = last !== undefined && isBack(s.line, last);
    return { id, title: titleOf(s.line), towards, system, island: s.island, line: s.index, back };
  }

  stands(id: RideId, now: number): Standing | null {
    const here = this.services[id.service];
    if (!here) return null;
    const on = this.state(here, id.number, now);
    const s = on ? here : here.other;
    const [leg, at] = on ?? (s ? this.state(s, id.number, now) : null) ?? [];
    if (!s || !leg || at === undefined) return null;
    const before = this.state(s, id.number, now - 0.3);
    if (!before || before[0] !== leg || Math.abs(before[1] - at) > 0.04) return null;
    return this.asStanding(s, id.number, now);
  }

  standing(
    x: number,
    y: number,
    reach: number,
    now: number,
    systems: readonly System[],
  ): Standing | null {
    let [best, least] = [null as Standing | null, reach];
    for (const [service, s] of this.services.entries()) {
      const { system } = s.line;
      if (!systems.includes(system)) continue;
      const { cars, long, wide } = CARS[system];
      for (let number = 0; number < s.count; number++) {
        const [leg, at] = this.shown(s, number, now) ?? [];
        if (!leg || at === undefined) continue;
        const middle = this.spot(s, leg, at);
        if (!middle || Math.hypot(middle[0] - x, middle[1] - y) > (cars * long) / 2 + reach)
          continue;
        for (let k = 0; k < cars * 3; k++) {
          // Three spots per car are close enough to say how far its side is.
          const spot = this.spot(s, leg, at + (k + 0.5) * (long / 3) - (cars * long) / 2);
          if (!spot) continue;
          const off = Math.hypot(spot[0] - x, spot[1] - y) - wide / 2 - long / 6;
          if (off >= least) continue;
          const own = this.stands({ service, number }, now);
          if (own) [best, least] = [own, off];
        }
      }
    }
    return best;
  }

  /** Metres per second, while it is at this spot of its way. */
  private speed(s: Service, number: number, now: number, leg: Leg, at: number): number {
    const [before, was] = this.state(s, number, now - 0.1) ?? [];
    return before === leg && was !== undefined ? (at - was) / 0.1 : 0;
  }

  passing(
    x: number,
    y: number,
    reach: number,
    now: number,
    systems: readonly System[],
  ): Passing | null {
    let [best, least] = [null as Passing | null, reach];
    for (const [service, s] of this.services.entries()) {
      const { system } = s.line;
      if (!systems.includes(system)) continue;
      const { cars, long } = CARS[system];
      const half = (cars * long) / 2;
      for (let number = 0; number < s.count; number++) {
        const [leg, at] = this.state(s, number, now) ?? [];
        const middle = leg && at !== undefined ? this.spot(s, leg, at) : null;
        if (!leg || at === undefined || !middle) continue;
        if (Math.hypot(middle[0] - x, middle[1] - y) > half + least) continue;
        for (let k = -half; k <= half; k += long / 4) {
          const p = this.spot(s, leg, at + k);
          const far = p ? Math.hypot(p[0] - x, p[1] - y) : least;
          if (!p || far >= least) continue;
          least = far;
          const v = this.speed(s, number, now, leg, at);
          best = { id: { service, number }, x: p[0], y: p[1], v };
        }
      }
    }
    return best;
  }

  nears(id: RideId, x: number, y: number, now: number, most: number): number | null {
    const s = this.services[id.service];
    const [leg, at] = (s && this.state(s, id.number, now)) ?? [];
    if (!s || !leg || at === undefined) return null;
    const { cars, long, wide } = CARS[s.line.system];
    for (let ahead = 0; ahead <= most; ahead += 3) {
      const p = this.spot(s, leg, at + (cars * long) / 2 + ahead);
      if (p && Math.hypot(p[0] - x, p[1] - y) < wide / 2 + 1.5) return ahead;
    }
    return null;
  }

  over(
    x: number,
    y: number,
    now: number,
    system: System,
  ): { vx: number; vy: number; high: number } | null {
    const { cars, long, wide } = CARS[system];
    const half = (cars * long) / 2;
    for (const s of this.services) {
      if (s.line.system !== system) continue;
      for (let number = 0; number < s.count; number++) {
        const [leg, at] = this.state(s, number, now) ?? [];
        const middle = leg && at !== undefined ? this.spot(s, leg, at) : null;
        if (!leg || at === undefined || !middle) continue;
        if (Math.hypot(middle[0] - x, middle[1] - y) > half + 1) continue;
        for (let k = -half; k <= half; k += 1) {
          const p = this.spot(s, leg, at + k);
          if (!p || Math.hypot(p[0] - x, p[1] - y) > wide / 2 + 0.3) continue;
          const q = this.spot(s, leg, at + k + 0.5) ?? p;
          const v = this.speed(s, number, now, leg, at);
          const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
          const [ux, uy] = [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
          return { vx: ux * v, vy: uy * v, high: p[2] };
        }
      }
    }
    return null;
  }

  ahead(id: RideId, now: number, many: number): { name: string; seconds: number }[] {
    const here = this.services[id.service];
    if (!here) return [];
    const all: { name: string; seconds: number }[] = [];
    for (const s of here.other ? [here, here.other] : [here]) {
      const time = this.really(s, id.number, now);
      for (const c of s.calls) {
        const seconds = rest(c.time - time, s.round);
        const name = this.names[s.island]?.[s.line.stops[c.stop] as number] ?? "";
        if (seconds > 0.5) all.push({ name, seconds });
      }
    }
    return all
      .sort((a, b) => a.seconds - b.seconds)
      .filter((c, k, list) => c.name !== list[k - 1]?.name)
      .slice(0, many);
  }

  /** What to call it: "M1", and from where to where it runs. */
  title(id: RideId): { name: string; route: string; colour: Colour } | null {
    const s = this.services[id.service];
    return s ? { name: titleOf(s.line), route: s.towards, colour: s.colour } : null;
  }

  /** Trams and buses drive on the ground, the others on their own rails. */
  private lift(s: Service, [x, y, high]: [number, number, number]) {
    const onGround = s.line.system === "bus" || s.line.system === "tram";
    return { x, y, high: onGround ? s.ground(x, y) : high };
  }

  private draw(s: Service, leg: Leg, at: number) {
    const { cars, long, wide, floor, high } = CARS[s.line.system];
    for (let k = 0; k < cars; k++) {
      const middle = at + (k - (cars - 1) / 2) * long;
      const p = this.spot(s, leg, middle - long * 0.36);
      const q = this.spot(s, leg, middle + long * 0.36);
      if (!p || !q) continue;
      const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
      const len = Math.hypot(dx, dy) || 1;
      const m = this.lift(s, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2]);
      const list = s.line.system === "train" && m.high < SUNK ? this.low : this.out;
      const o = list.at(m.x, m.y, dx / len, dy / len, m.high + floor);
      const half = long / 2 - 0.25;
      const w = wide / 2;
      coach(o, high, [-half, half], [-w, w], s.colour);
      if (k < cars - 1) continue;
      o.box([half - 1.2, half + 0.05], [-w + 0.1, w - 0.1], [1.1, high - 0.6], DARK);
      for (const c of [-w + 0.4, w - 0.4]) {
        o.box([half, half + 0.12], [c - 0.2, c + 0.2], [0.5, 0.9], [255, 240, 200], PATTERN.light);
      }
    }
  }
}

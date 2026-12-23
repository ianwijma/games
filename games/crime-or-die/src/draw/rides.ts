/** What drives on the lines: trams, elevated trains, the metro and buses, each with its timetable. */
import {
  boardOf,
  DRIVE,
  floorOfLine,
  heightAt,
  isSeen,
  rideAt,
  rideTime,
  type System,
  type Terrain,
  type Transit,
  type TransitLine,
  titleOf,
} from "../map/index";
import type { Bounds } from "./gl";
import { DARK, PAPER } from "./palette";
import { type Leg, legsOf } from "./routes";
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
};

/** What it does from one moment on: stand at a stop, or ride to the next one. */
interface Phase {
  /** Seconds since the start of its round. */
  time: number;
  leg: number;
  from: number;
  to: number;
  /** Half a ride: to the middle of the sea at full speed, or from there. */
  half?: "to" | "from";
}

/** One line with its timetable. */
interface Service {
  line: TransitLine;
  colour: Colour;
  legs: Leg[];
  phases: Phase[];
  round: number;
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

/** Examples of what drives on the lines. Only to look at: the game runs its own. */
export class Rides {
  private readonly services: Service[] = [];
  private readonly out = new Solids();

  add(t: Transit, terrain: Terrain) {
    for (const line of t.lines) {
      const legs = legsOf(t, line);
      if (legs.some((l) => l.halts.length === 0)) continue;
      const { system } = line;
      const { wait } = DRIVE[system];
      const phases: Phase[] = [];
      let time = 0;
      legs.forEach((leg, n) => {
        const { halts, route, ring } = leg;
        const [first, last] = [halts[0] as number, halts[halts.length - 1] as number];
        const stand = (at: number) => {
          phases.push({ time, leg: n, from: at, to: at });
          time += wait;
        };
        const ride = (from: number, to: number, half?: Phase["half"]) => {
          phases.push({ time, leg: n, from, to, ...(half ? { half } : {}) });
          const metres = to - from;
          time += half ? rideTime(system, metres * 2) / 2 : rideTime(system, metres);
        };
        if (leg.from === "sea") ride(0, first, "from");
        halts.forEach((at, k) => {
          stand(at);
          const next = halts[k + 1];
          if (next !== undefined) ride(at, next);
        });
        if (leg.to === "sea") ride(last, route.long, "to");
        if (ring) ride(last, first + route.long);
      });
      const ends = t.lines.indexOf(line);
      const names = boardOf(t, line.stops[0] as number).lines.find((l) => l.line === ends)?.stops;
      this.services.push({
        line,
        colour: lineColour(line, t.lines),
        legs,
        phases,
        round: time,
        count: Math.max(1, Math.round(time / t.every[system])),
        // Lines that share a road do not all leave at the same moment.
        start: (this.services.length * 0.618) % 1,
        floor: floorOfLine(line),
        towards: names ? `${names[0]?.name} – ${names[names.length - 1]?.name}` : "",
        ground: (x, y) => heightAt(terrain, x, y),
      });
    }
  }

  clear() {
    this.services.length = 0;
  }

  /** On which leg one is at this moment, and how far along it. */
  private state(s: Service, number: number, now: number): [leg: Leg, at: number] {
    const time = (now + ((number + s.start) * s.round) / s.count) % s.round;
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
    const seconds = time - since;
    const own = s.legs[leg] as Leg;
    if (half === "to") return [own, from + rideAt(system, metres * 2, seconds)];
    if (half === "from") {
      const later = rideTime(system, metres * 2) / 2;
      return [own, from + rideAt(system, metres * 2, seconds + later) - metres];
    }
    return [own, from + (metres > 0 ? rideAt(system, metres, seconds) : 0)];
  }

  /** Where on its way a car is, or null when that part is already out at sea. */
  private spot({ route, ring }: Leg, at: number): [number, number, number] | null {
    if (ring) return route.spot(((at % route.long) + route.long) % route.long);
    if (at < -0.01 || at > route.long + 0.01) return null;
    return route.spot(at);
  }

  /** Every tram, train and bus on the screen, of the floors you ask for. `now` in seconds. */
  at(now: number, view: Bounds, wanted: (floor: number) => boolean): Uint8Array<ArrayBuffer> {
    this.out.out.clear();
    for (const s of this.services) {
      if (!wanted(s.floor)) continue;
      for (let k = 0; k < s.count; k++) {
        const [leg, at] = this.state(s, k, now);
        const middle = this.spot(leg, at);
        if (!middle) continue;
        const [x, y] = middle;
        if (x < view.x0 - 50 || x > view.x1 + 50 || y < view.y0 - 50 || y > view.y1 + 50) continue;
        this.draw(s, leg, at);
      }
    }
    return this.out.out.done();
  }

  /** Where one is now, to keep the camera on it. */
  where(id: RideId, now: number): RideSpot | null {
    const s = this.services[id.service];
    if (!s || id.number >= s.count) return null;
    const [leg, at] = this.state(s, id.number, now);
    const [p, q] = [this.spot(leg, at - 1) ?? this.spot(leg, at), this.spot(leg, at + 1)];
    const middle = this.spot(leg, at);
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
        const [leg, at] = this.state(s, number, now);
        for (let k = 0; k < cars; k++) {
          const spot = this.spot(leg, at + (k - (cars - 1) / 2) * long);
          if (!spot) continue;
          const { x, y, high } = this.lift(s, spot);
          const off = screen(x, y, high);
          if (off < least) [least, best] = [off, { service, number }];
        }
      }
    });
    return best;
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
      const [p, q] = [this.spot(leg, middle - long * 0.36), this.spot(leg, middle + long * 0.36)];
      if (!p || !q) continue;
      const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
      const len = Math.hypot(dx, dy) || 1;
      const m = this.lift(s, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2]);
      const o = this.out.at(m.x, m.y, dx / len, dy / len, m.high + floor);
      const half = long / 2 - 0.25;
      const w = wide / 2;
      o.box([-half, half], [-w, w], [0, high - 0.4], s.colour, PATTERN.windows);
      // Mostly seen from above, so the roof has the colour of the line too.
      o.box([-half + 0.2, half - 0.2], [-w + 0.12, w - 0.12], [high - 0.4, high - 0.1], s.colour);
      o.box([-half * 0.5, half * 0.3], [-w * 0.45, w * 0.45], [high - 0.1, high + 0.2], PAPER);
      if (k < cars - 1) continue;
      o.box([half - 1.2, half + 0.05], [-w + 0.1, w - 0.1], [1.1, high - 0.6], DARK);
      for (const c of [-w + 0.4, w - 0.4]) {
        o.box([half, half + 0.12], [c - 0.2, c + 0.2], [0.5, 0.9], [255, 240, 200], PATTERN.light);
      }
    }
  }
}

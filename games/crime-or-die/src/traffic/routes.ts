/**
 * The way a vehicle really drives: there on its own track, round at the end of the line, and back on the
 * other one. It is one smooth line from start to end, so nothing ever jumps to the other side.
 */
import { along } from "../map/along";
import { PART_STRIDE, type Transit, type TransitLine } from "../map/types";
import { beside, type Spot, Track } from "./track";

/** A way from one end to the other, to find any spot on it by its distance from the start. */
export class Route {
  private readonly at: number[] = [];
  private readonly spots: [x: number, y: number, high: number][] = [];
  long = 0;

  add(x: number, y: number, high: number) {
    const last = this.spots[this.spots.length - 1];
    if (last) {
      const more = Math.hypot(x - last[0], y - last[1]);
      if (more < 0.02) return;
      this.long += more;
    }
    this.spots.push([x, y, high]);
    this.at.push(this.long);
  }

  /** Goes back to where it began. */
  close() {
    const first = this.spots[0];
    if (first) this.add(...first);
  }

  spot(s: number): [x: number, y: number, high: number] {
    const { at, spots } = this;
    let [lo, hi] = [0, at.length - 2];
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if ((at[mid] as number) <= s) lo = mid;
      else hi = mid - 1;
    }
    const [p, q] = [spots[lo], spots[lo + 1]];
    if (!p || !q) return p ?? [0, 0, 0];
    const [a, b] = [at[lo] as number, at[lo + 1] as number];
    const t = Math.min(1, Math.max(0, (s - a) / (b - a || 1)));
    return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
  }
}

/** Where it stands still for a while. */
export interface Halt {
  /** Metres along the route. */
  at: number;
  /** A place in `TransitLine.stops`, and whether it goes along the path of the line or back. */
  stop: number;
  way: 1 | -1;
}

/** One stretch without turning back: a whole round, or only there or only back. */
export interface Leg {
  route: Route;
  halts: Halt[];
  /** The end is where it began. */
  ring: boolean;
  /** It comes from the sea, or goes there, instead of from a stop. */
  from: "stop" | "sea";
  to: "stop" | "sea";
}

/** A bus drives this far from the kerb, and stands this far from it in the yellow box of its stop. */
const [LANE, BAY] = [3.7, 1.75];
/** Metres before and after a stop: until where it stands along the kerb, and where it is back in its lane. */
const [STAND, PULL] = [4, 20];

/** The yellow box of a stop: how far along the line, on which side, and how far from the middle. */
export interface Bay {
  at: number;
  side: 1 | -1;
  off: number;
}

/** The places at the kerb where the buses of a line stop, for both directions. */
export function baysOf(t: Transit, line: TransitLine, track = new Track(line)): Bay[] {
  return t.kerbs.flatMap((k): Bay[] => {
    if (k.system !== "bus" || !line.stops.includes(k.stop)) return [];
    const at = along(line.path, k.x, k.y);
    const p = track.spot(at);
    const off = (k.y - p.y) * p.dx - (k.x - p.x) * p.dy;
    return [{ at, side: off < 0 ? -1 : 1, off: Math.abs(off) - BAY }];
  });
}

/** From 0 to 1 without a jolt at the ends. */
const soft = (t: number): number => {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
};

/** How far from the middle of the road a bus drives: in its lane, and up to the kerb at a stop. */
export function busSide(line: TransitLine, bays: Bay[], d: number, way: number): number {
  const lane = roadAt(line, d) - LANE;
  let near: Bay | undefined;
  for (const b of bays) {
    if (b.side !== way || Math.abs(b.at - d) > PULL) continue;
    if (!near || Math.abs(b.at - d) < Math.abs(near.at - d)) near = b;
  }
  if (!near) return lane;
  return lane + (near.off - lane) * soft((PULL - Math.abs(near.at - d)) / (PULL - STAND));
}

/** Half the width of the road under a line. On a crossing it lies between that before and after. */
function roadAt(line: TransitLine, d: number): number {
  const { parts } = line;
  const half = (i: number) => parts[i * PART_STRIDE + 2] ?? 0;
  const n = parts.length / PART_STRIDE;
  let i = 0;
  while (i + 1 < n && (parts[i * PART_STRIDE + 1] as number) < d) i++;
  if (half(i) > 0) return half(i);
  const [from, to] = [parts[i * PART_STRIDE] as number, parts[i * PART_STRIDE + 1] as number];
  const [a, b] = [half(i - 1) || half(i + 1) || 9, half(i + 1) || half(i - 1) || 9];
  return a + (b - a) * Math.min(1, Math.max(0, (d - from) / (to - from || 1)));
}

/**
 * How a train gets from the track it came in on to the one for the way back: 1 on its own track, -1 on
 * the other one, in between on the switch.
 */
export function overSwitch(line: TransitLine, d: number, way: number): number {
  const [start, end] = line.ends;
  const own = way > 0 ? start : end;
  if (own.kind !== "switch") return 1;
  const t = (d - own.from) / (own.to - own.from || 1);
  return 2 * soft(way > 0 ? t : 1 - t) - 1;
}

/** Everything a line drives in one round. One that goes over the sea starts there, and ends there. */
export function legsOf(t: Transit, line: TransitLine): Leg[] {
  const track = new Track(line);
  const bus = line.system === "bus";
  const bays = bus ? baysOf(t, line, track) : [];
  // They are in order along the path already.
  const stops = line.stops.map((n) => t.stops[n]).map((s) => (s ? along(line.path, s.x, s.y) : 0));
  const side = (p: Spot, way: number): number =>
    way * (bus ? busSide(line, bays, p.d, way) : p.apart * overSwitch(line, p.d, way));

  // Where it does not go straight on, more spots are needed.
  const fine: [number, number][] = [
    ...bays.map(({ at }): [number, number] => [at - PULL, at + PULL]),
    ...line.ends.flatMap((e): [number, number][] => (e.kind === "switch" ? [[e.from, e.to]] : [])),
  ];
  const cuts = [...new Set([0, ...stops, ...fine.flat(), track.long])]
    .filter((d) => d >= 0 && d <= track.long)
    .sort((a, b) => a - b);

  const drive = (leg: Leg, way: 1 | -1) => {
    const pieces = cuts.slice(1).map((to, i): [number, number] => [cuts[i] as number, to]);
    if (way < 0) pieces.reverse();
    for (const [from, to] of pieces) {
      if (to - from < 0.02) continue;
      const middle = (from + to) / 2;
      const spots = track.part(from, to, fine.some(([a, b]) => middle > a && middle < b) ? 3 : 14);
      if (way < 0) spots.reverse();
      for (const p of spots) {
        leg.route.add(...beside(p, side(p, way)), p.high);
        const { halts, route } = leg;
        const stop = stops.indexOf(p.d);
        if (stop >= 0 && halts[halts.length - 1]?.at !== route.long) {
          halts.push({ at: route.long, stop, way });
        }
      }
    }
  };
  /** Round at the end of the line, to the other side. */
  const turn = (leg: Leg, last: boolean) => {
    const end = line.ends[last ? 1 : 0];
    if (end.kind === "loop") {
      for (let i = 0; i < end.path.length; i += 2) {
        leg.route.add(end.path[i] as number, end.path[i + 1] as number, end.high);
      }
    } else if (end.kind === "road") {
      const p = track.spot(last ? track.long : 0);
      const out = last ? 1 : -1;
      // Half a circle over the junction, seen from where the line ends.
      const [a, b] = [Math.abs(side(p, out)), Math.abs(side(p, -out))];
      const r = (a + b) / 2;
      for (let k = 0; k <= 12; k++) {
        const angle = Math.PI * (0.5 - k / 12);
        const [on, off] = [Math.cos(angle) * r * out, (Math.sin(angle) * r + (a - b) / 2) * out];
        leg.route.add(p.x + p.dx * on - p.dy * off, p.y + p.dy * on + p.dx * off, p.high);
      }
    }
  };
  const leg = (from: Leg["from"], to: Leg["to"], ring = false): Leg => ({
    route: new Route(),
    halts: [],
    ring,
    from,
    to,
  });
  const round = (last: boolean) => ["loop", "road"].includes(line.ends[last ? 1 : 0].kind);
  const sea = line.ends[1].kind === "sea" ? "sea" : "stop";
  if (round(false) && round(true)) {
    const own = leg("stop", "stop", true);
    drive(own, 1);
    turn(own, true);
    drive(own, -1);
    turn(own, false);
    own.route.close();
    return [own];
  }
  if (round(true)) {
    const own = leg("stop", "stop");
    drive(own, 1);
    turn(own, true);
    drive(own, -1);
    return [own];
  }
  if (round(false)) {
    const own = leg(sea, sea);
    drive(own, -1);
    turn(own, false);
    drive(own, 1);
    return [own];
  }
  const [out, back] = [leg("stop", sea), leg(sea, "stop")];
  drive(out, 1);
  drive(back, -1);
  return sea === "sea" ? [back, out] : [out, back];
}

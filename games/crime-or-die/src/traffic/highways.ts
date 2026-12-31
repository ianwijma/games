/**
 * The highways on legs as something to drive on. Each direction is a row of stretches with a fork or a
 * merge in between, where nobody ever stops for a light. A ramp is one lane more on the road below: it
 * runs on to the same stop line, or starts at the same junction.
 */
import type { Viaduct, ViaductRamp } from "../map/types";
import { DECK_HIGH, Highline, RAMP_HALF } from "../map/viaducts";
import type { Arm, Junction, Lane, Stretch, Turn } from "./lanes";
import { type Dot, Line } from "./line";

/** Metres of fork or merge between two stretches. */
const FORK = 9;
/** From one lane to the next, from the last one to the edge of the deck, and the least to the middle. */
const [LANE, SHOULDER, MIDDLE] = [3.5, 2.2, 1.5];
/** How fast you take a ramp, in metres per second. */
const [ON_RAMP, THROUGH] = [15, 30];

/** What a highway needs from the roads below it. */
export interface Below {
  /** The highway at street level at a spot, and how far along that is. */
  under(x: number, y: number): { stretch: Stretch; s: number } | null;
  junction(id: number): Junction;
  newStretch(line: Line, half: number, ends: [number, number]): Stretch;
  newJunction(x: number, y: number): Junction;
  newLane(own: Omit<Lane, "id">): Lane;
  /** The lanes in the direction a deck runs. */
  setLanes(stretch: Stretch, lanes: Lane[]): void;
  addTurn(from: Lane, own: Omit<Turn, "id">): void;
  /** One more way onto a road, for who comes over the junction at its start. */
  addWay(stretch: Stretch, way: 1 | -1, lanes: Lane[]): void;
}

/** One direction of one deck. `run` counts in the direction of the traffic. */
class Way {
  readonly long: number;
  readonly offs: number[] = [];
  constructor(
    readonly line: Highline,
    readonly way: 1 | -1,
    half: number,
  ) {
    this.long = line.long;
    // The lane at the edge comes first, as on every road.
    for (let off = half - SHOULDER; off > MIDDLE; off -= LANE) this.offs.push(off);
  }
  at(run: number): number {
    return this.way > 0 ? run : this.long - run;
  }
  /** A lane from one distance to another. With `ring` it goes on past the end. */
  lane(from: number, to: number, k: number, ring: boolean): Line {
    const steps = Math.max(1, Math.ceil((to - from) / 5));
    const [x, y, h]: [number[], number[], number[]] = [[], [], []];
    for (let i = 0; i <= steps; i++) {
      let run = from + ((to - from) * i) / steps;
      if (ring) run = ((run % this.long) + this.long) % this.long;
      const p = this.line.spot(this.at(run), (this.offs[k] as number) * this.way);
      x.push(p.x);
      y.push(p.y);
      h.push(p.z);
    }
    return new Line(x, y, undefined, h);
  }
}

/** A line along the road below, `off` metres from its middle to the side of `way`. */
function onGround(stretch: Stretch, from: number, to: number, off: number, way: 1 | -1) {
  const [x, y, h]: [number[], number[], number[]] = [[], [], []];
  const steps = Math.max(1, Math.ceil(Math.abs(to - from) / 5));
  const spot: Dot = { x: 0, y: 0 };
  for (let i = 0; i <= steps; i++) {
    const s = from + ((to - from) * i) / steps;
    stretch.line.locate(s, spot);
    const [dx, dy] = stretch.line.way(s);
    x.push(spot.x - dy * off * way);
    y.push(spot.y + dx * off * way);
    h.push(0);
  }
  return { x, y, h };
}

type Track = { x: number[]; y: number[]; h: number[] };
const trackOf = (l: Line): Track => ({ x: l.x, y: l.y, h: l.high ?? l.x.map(() => 0) });

/** One line out of two pieces, with a few metres in between to get from the one to the other. */
function joined(a: Track, b: Track): Line {
  return new Line([...a.x, ...b.x], [...a.y, ...b.y], undefined, [...a.h, ...b.h]);
}

/** Where a way up or down meets the road below, seen in the direction of the traffic. */
interface Landing {
  stretch: Stretch;
  /** 1 along the line of that road, -1 against it. */
  way: 1 | -1;
  s: number;
}

function landing(below: Below, x: number, y: number, dx: number, dy: number): Landing | null {
  const found = below.under(x, y);
  if (!found) return null;
  const [ux, uy] = found.stretch.line.way(found.s);
  return { ...found, way: ux * dx + uy * dy > 0 ? 1 : -1 };
}

const armOf = (below: Below, stretch: Stretch, end: 0 | 1): Arm | undefined =>
  below.junction(stretch.ends[end]).arms.find((a) => a.stretch === stretch && a.end === end);

/** From where it comes down to the stop line, `off` metres beside the middle of that road. */
function toStop(below: Below, at: Landing, off: number): Track {
  const { long } = at.stretch.line;
  const stop = armOf(below, at.stretch, at.way > 0 ? 1 : 0)?.stop ?? 0;
  const [from, to] = [at.s + at.way * 5, at.way > 0 ? long - stop : stop];
  // On a very wide crossing the stop line can lie before the foot. Then they stop at the foot.
  const end = (to - from) * at.way < 2 ? from + at.way * 2 : to;
  return onGround(at.stretch, from, end, off, at.way);
}
/** From the junction to where it goes up. */
function fromStop(below: Below, at: Landing, off: number): Track {
  const { long } = at.stretch.line;
  const stop = armOf(below, at.stretch, at.way > 0 ? 0 : 1)?.stop ?? 0;
  const [from, to] = [at.way > 0 ? stop : long - stop, at.s - at.way * 5];
  const start = (to - from) * at.way < 2 ? to - at.way * 2 : from;
  return onGround(at.stretch, start, to, off, at.way);
}

/** Lays the lanes, forks and ramps of one highway in both directions. */
export function layHighway(v: Viaduct, below: Below) {
  const line = new Highline(v.line);
  for (const side of [1, -1] as const) {
    const way = new Way(line, side, v.half);
    if (way.offs.length === 0) continue;
    const count = way.offs.length;
    const forks = v.ramps
      .filter((r) => r.way === side)
      .map((r) => {
        // Where it leaves the deck or comes onto it, in the direction of the traffic.
        const [a, b] = [way.at(r.from), way.at(r.to)].sort((p, q) => p - q) as [number, number];
        return { r: r as ViaductRamp | null, run: r.off ? a - FORK : b };
      });
    if (v.ring) {
      if (forks.length === 0) forks.push({ r: null, run: 0 });
    } else {
      // Where the slopes end, so cars can live on every part of the deck.
      const top = DECK_HIGH / 0.08;
      forks.push({ r: null, run: top }, { r: null, run: way.long - top - FORK });
    }
    forks.sort((a, b) => a.run - b.run);

    /** The stretch after each fork. After the last one comes the first again, or the slope down. */
    const after = forks.map((f, i) => {
      const next = forks[i + 1];
      if (!next && !v.ring) return null;
      const from = f.run + FORK;
      const to = next ? next.run : (forks[0]?.run ?? 0) + way.long;
      const spine: Track = { x: [], y: [], h: [] };
      const steps = Math.max(2, Math.ceil((to - from) / 6));
      for (let k = 0; k <= steps; k++) {
        const run = (((from + ((to - from) * k) / steps) % way.long) + way.long) % way.long;
        const p = line.spot(way.at(run));
        spine.x.push(p.x);
        spine.y.push(p.y);
        spine.h.push(p.z);
      }
      const own = new Line(spine.x, spine.y, undefined, spine.h);
      return { from, to, line: own };
    });
    const joints = forks.map((f) => {
      const run = v.ring ? (((f.run + FORK / 2) % way.long) + way.long) % way.long : f.run;
      const p = line.spot(way.at(run));
      return below.newJunction(p.x, p.y);
    });
    const jointAt = (i: number) => joints[i % joints.length] as Junction;
    const decks = after.map((a, i) => {
      if (!a) return null;
      const stretch = below.newStretch(a.line, v.half, [jointAt(i).id, jointAt(i + 1).id]);
      const lanes = way.offs.map((_, index) =>
        below.newLane({
          stretch,
          way: 1,
          index,
          count,
          line: way.lane(a.from, a.to, index, v.ring),
        }),
      );
      below.setLanes(stretch, lanes);
      return { stretch, lanes };
    });
    const dir = (run: number): [number, number] => {
      const p = line.spot(way.at(run));
      return [p.dx * side, p.dy * side];
    };
    const arm = (stretch: Stretch, end: 0 | 1, [dx, dy]: [number, number]): Arm => ({
      stretch,
      end,
      dx,
      dy,
      clear: 0,
      stop: 0,
      group: 0,
    });
    /** From the end of one lane to the start of the next. */
    const link = (j: Junction, a: Lane, from: Arm, b: Lane, to: Arm, speed: number) => {
      const [p, q] = [trackOf(a.line), trackOf(b.line)];
      const n = p.x.length - 1;
      const [px, py] = [p.x[n] as number, p.y[n] as number];
      const [qx, qy] = [q.x[0] as number, q.y[0] as number];
      const between = new Line([px, qx], [py, qy], undefined, [p.h[n] as number, q.h[0] as number]);
      below.addTurn(a, { junction: j, from, to, line: between, next: b, speed });
    };

    // --- The slopes at both ends ---
    const up: Lane[] = [];
    const down: Lane[] = [];
    if (!v.ring) {
      const [a, b] = [line.spot(way.at(0)), line.spot(way.at(way.long))];
      const [start, stop] = [
        landing(below, a.x, a.y, a.dx * side, a.dy * side),
        landing(below, b.x, b.y, b.dx * side, b.dy * side),
      ];
      const first = forks[0]?.run ?? 0;
      const last = (forks[forks.length - 1]?.run ?? 0) + FORK;
      way.offs.forEach((off, index) => {
        if (start) {
          const whole = joined(
            fromStop(below, start, off),
            trackOf(way.lane(0, first, index, false)),
          );
          up.push(
            below.newLane({
              ...start,
              index,
              count,
              line: whole,
              fixed: true,
              stretch: start.stretch,
            }),
          );
        }
        if (stop) {
          const slope = trackOf(way.lane(last, way.long, index, false));
          const whole = joined(slope, toStop(below, stop, off));
          down.push(
            below.newLane({
              ...stop,
              index,
              count,
              line: whole,
              fixed: true,
              stretch: stop.stretch,
            }),
          );
        }
      });
      if (start && up.length > 0) below.addWay(start.stretch, start.way, up);
    }

    // --- Forks and merges ---
    forks.forEach(({ r, run }, i) => {
      const j = jointAt(i);
      const before = v.ring ? decks[(i + decks.length - 1) % decks.length] : decks[i - 1];
      const on = decks[i] ?? null;
      const lanesIn = before?.lanes ?? up;
      const lanesOut = on?.lanes ?? down;
      const [dx, dy] = dir(v.ring ? ((run % way.long) + way.long) % way.long : run);
      const inn = lanesIn[0] && arm(lanesIn[0].stretch, 1, [-dx, -dy]);
      const out = lanesOut[0] && arm(lanesOut[0].stretch, 0, [dx, dy]);
      if (inn) j.arms.push(inn);
      if (out) j.arms.push(out);
      lanesIn.forEach((lane, k) => {
        const next = lanesOut[Math.min(k, lanesOut.length - 1)];
        if (inn && out && next) link(j, lane, inn, next, out, THROUGH);
      });
      if (!r) return;
      const ramp = rampLine(r, side);
      const n = ramp.x.length - 1;
      // The end that lies on the road below.
      const foot = r.off ? n : 0;
      const p = line.nearest(ramp.x[foot] as number, ramp.y[foot] as number, 30);
      if (!p) return;
      const o = line.spot(p.s);
      const at = landing(below, o.x, o.y, o.dx * side, o.dy * side);
      if (!at) return;
      const off = Math.abs(p.off);
      const road = r.off ? toStop(below, at, off) : fromStop(below, at, off);
      const whole = r.off ? joined(ramp, road) : joined(road, ramp);
      const lane = below.newLane({
        stretch: at.stretch,
        way: at.way,
        index: 0,
        count: 1,
        line: whole,
        fixed: true,
      });
      if (r.off) {
        const to = arm(at.stretch, 0, [dx, dy]);
        j.arms.push(to);
        if (lanesIn[0] && inn) link(j, lanesIn[0], inn, lane, to, ON_RAMP);
      } else {
        const from = arm(at.stretch, 1, [-dx, -dy]);
        j.arms.push(from);
        if (lanesOut[0] && out) link(j, lane, from, lanesOut[0], out, ON_RAMP);
        below.addWay(at.stretch, at.way, [lane]);
      }
    });
  }
}

/** The middle of a ramp in the direction of its traffic. */
function rampLine(r: ViaductRamp, side: 1 | -1): Track {
  const out: Track = { x: [], y: [], h: [] };
  for (let i = 0; i < r.path.length; i += 3) {
    out.x.push(r.path[i] as number);
    out.y.push(r.path[i + 1] as number);
    out.h.push(r.path[i + 2] as number);
  }
  if (side < 0) for (const list of [out.x, out.y, out.h]) list.reverse();
  return out;
}

/** Everything of a highway that stands on the road below, as straight pieces with half their size. */
export function* feetOf(v: Viaduct) {
  const line = new Highline(v.line);
  for (let i = 0; i < v.legs.length; i += 5) {
    const [x, y, dx, dy] = [0, 1, 2, 3].map((k) => v.legs[i + k] as number) as [
      number,
      number,
      number,
      number,
    ];
    yield { x, y, dx, dy, long: 0.9, wide: 0.75, leg: true };
  }
  const parts = Math.round(line.long / 8);
  for (let k = 0; k < parts; k++) {
    const p = line.spot((line.long * (k + 0.5)) / parts);
    if (p.z > 0.05 && p.z < 4.8) yield { ...p, long: 4.2, wide: v.half, leg: false };
  }
  for (const r of v.ramps) {
    const own = new Highline(r.path);
    const count = Math.round(own.long / 8);
    for (let k = 0; k < count; k++) {
      const p = own.spot((own.long * (k + 0.5)) / count);
      if (p.z > 0.05 && p.z < 4.8) yield { ...p, long: 4.2, wide: RAMP_HALF, leg: false };
    }
  }
}

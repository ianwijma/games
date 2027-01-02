/**
 * Step 4b: a railway from the main island to one of its neighbours (row 183). On both it lies in a cutting, laid in the
 * same way as a storm channel, so every main road goes over it on a flat bridge and nothing on the street has to wait for
 * a train. It comes out at the coast and goes on over a low bridge. Where there is no room for it, there is none.
 */
import { isAirport } from "./airport";
import { along, pointAt } from "./along";
import { atan2, clamp, cos, TAU } from "./num";
import type { Route } from "./onplan";
import { edgeOf, type Plan, radiusAt, type Warp } from "./plan";
import {
  cost,
  draw,
  finish,
  type Line,
  routesFor,
  STEP,
  samplesOf,
  tooClose,
  WORST,
} from "./rivers";
import { numberOf, type Settings } from "./settings";
import { Stream } from "./stream";
import { DEEP, type RailInput } from "./trainstation";
import { type Crossing, ROAD, type Span, type Water, type Widths } from "./types";

/** Half the width of the cutting: room for a big station on the main island, and for a small one on the other. */
const CUTTING = { main: 24, other: 15 };
/** From its edge to the road beside it: the strip with the fence. */
const VERGE = 4;
/** Metres from the spot closest to downtown to where the line ends: half of the station, and the buffers. */
const PAST = { main: 210, other: 130 };
/** Metres that it may stay further from downtown than it should. */
const SHORTER = [0, 200, 400, 600, 800, 1000];
/** The least it runs over land, as points of the route: 600 metres. */
const LAND = 15;
/** It hardly bends. In metres to both sides. */
const WANDERS = 11;
/** The angle between the line and the middle of the way to the other island: the least, and how much more every try. */
const [LEAST, MORE, TRIES] = [0.08, 0.05, 13];

/** Whether nothing is in the way of these spots over the water: no bridge, and no island but these two. */
type IsFree = (spots: readonly Spot[], own: readonly Plan[]) => boolean;
type Spot = readonly [x: number, y: number];

export interface Railway {
  /** The islands it joins: the main one first. */
  ends: [Plan, Plan];
  /** The cutting on each of them, which is one of `Plan.routes` too. */
  routes: [Route, Route];
}
interface Found {
  line: Line;
  cost: number;
}

/** The last spots of a line: from just before the coast road until where it ends at sea. */
const tailOf = ({ x, y, coast }: Line): Spot[] =>
  x.slice(coast - 2).map((v, k): Spot => [v, y[coast - 2 + k] as number]);

/** Metres from an airport, and which part of a town round its middle is no place for a cutting. */
const [AIRPORT, TOWN] = [130, 0.5];
/** Whether a town or an airport of this island lies there. They were there first. */
const isTaken = ({ towns, airport }: Plan, x: number, y: number): boolean =>
  (airport !== null && isAirport(airport, x, y, AIRPORT)) ||
  towns.some((t) => (t.x - x) * (t.x - x) + (t.y - y) * (t.y - y) < t.r * TOWN * (t.r * TOWN));

/** The best lines on one island that leave it on this side of the way to the other one: one for every spot on the coast. */
function linesOn(
  settings: Settings,
  plan: Plan,
  /** The way to the other island, and on which side of that. */
  toward: number,
  sign: number,
  half: number,
  past: number,
  isFree: IsFree,
  seed: number,
  widths: Widths,
): Found[] {
  const edge = edgeOf(plan);
  const samples = samplesOf(plan.roads.shapes);
  const reach = half + VERGE + (widths[ROAD.street] as number);
  const cbd = Math.sqrt(numberOf(settings, "downtown-share") / 100) * plan.mean;
  const core = Math.max(cbd, plan.roads.loop, 160);
  const [river, channel] = [
    plan.routes.find((r) => r.kind === "river"),
    plan.routes.find((r) => r.kind === "channel"),
  ];
  const near = (line: Line, r: Route, room: number) =>
    tooClose(line, r, reach + Math.max(...r.reach) + room);
  const out: Found[] = [];
  for (let k = 0; k < TRIES; k++) {
    const mouth = toward + sign * (LEAST + k * MORE);
    for (const side of [-1, 1]) {
      let best: Found | null = null;
      for (const more of [30, 120, 240]) {
        const close = core + reach + more;
        if (close > plan.mean * 0.7) continue;
        // Where a river lies round downtown, the line ends before it.
        for (const less of SHORTER) {
          let sum = k * 0.2 + more * 0.004 + less * 0.006;
          if (best && sum >= best.cost) break;
          const shape = { mouth, side, near: close, sweep: 0, source: 0.5, past: past - less };
          const line = draw(plan, { ...shape, wanders: WANDERS }, edge, seed + 13);
          // Shorter is no use: then the station lies at the beach.
          if (!line || line.coast - line.wet < LAND || !isFree(tailOf(line), [plan])) break;
          if (river && near(line, river, 40)) continue;
          const { x, y, wet } = line;
          if (x.some((v, i) => i >= wet - 2 && isTaken(plan, v, y[i] as number))) continue;
          // It should look at the other island where it leaves this one, or it needs a tight bend at sea.
          const n = line.x.length - 1;
          const [ex, ey] = [
            (line.x[n] as number) - (line.x[n - 2] as number),
            (line.y[n] as number) - (line.y[n - 2] as number),
          ];
          sum += (1 - cos(atan2(ey, ex) - toward)) * 6;
          const limit = Math.min(WORST, best?.cost ?? WORST);
          sum += cost(plan, line, reach, samples, limit);
          // A storm channel makes way for it, but not without a reason.
          if (channel && near(line, channel, 30)) sum += 2;
          if (sum < limit) best = { line, cost: sum };
        }
      }
      if (best) out.push(best);
    }
  }
  return out;
}

/** The tightest bend in a line of spots: one part of its radius, in metres. */
function bendOf(spots: readonly Spot[]): number {
  let most = 0;
  for (let i = 1; i + 1 < spots.length; i++) {
    const [[px, py], [x, y], [qx, qy]] = spots.slice(i - 1, i + 2) as [Spot, Spot, Spot];
    const [ax, ay, bx, by] = [x - px, y - py, qx - x, qy - y];
    const [a, b] = [Math.sqrt(ax * ax + ay * ay) || 1, Math.sqrt(bx * bx + by * by) || 1];
    most = Math.max(most, (2 * Math.abs(ax * by - ay * bx)) / (a * b * (a + b)));
  }
  return most;
}
/** No bend at sea is tighter than this radius, in metres. From the other one on they are all fine. */
const [TIGHTEST, FINE_BEND] = [130, 500];

/** Finds the neighbour and the way for it, and lays the cutting on both islands. `links`: who has a bridge to whom. */
export function planRailway(
  settings: Settings,
  plans: Plan[],
  links: [number, number][],
  isFree: IsFree,
  seed: number,
  widths: Widths,
): Railway | null {
  if (settings.railway === false) return null;
  let best: { cost: number; pair: [Plan, Plan]; found: [Found, Found] } | null = null;
  for (const [p, q] of links) {
    const [a, b] = [plans[p] as Plan, plans[q] as Plan];
    // From the main island, and not to an islet: that is a few minutes on foot.
    if (a.index !== 0 || a.theme >= 0 || b.theme >= 0) continue;
    if (Math.min(a.mean, b.mean) < 900) continue;
    const angle = atan2(b.y - a.y, b.x - a.x);
    for (const sign of [-1, 1]) {
      const { main, other } = CUTTING;
      const here = linesOn(settings, a, angle, sign, main, PAST.main, isFree, seed, widths);
      if (here.length === 0) continue;
      // Seen from there the same side of the way is the other one.
      const [back, past] = [angle + TAU / 2, PAST.other];
      const there = linesOn(settings, b, back, -sign, other, past, isFree, seed, widths);
      for (const one of here) {
        for (const two of there) {
          // On a bigger island there is more to see.
          let sum = one.cost + two.cost - b.mean / 400;
          if (best && sum >= best.cost) continue;
          const sea = across(tailOf(one.line), tailOf(two.line));
          const bend = bendOf(sea);
          if (bend > 1 / TIGHTEST) continue;
          sum += Math.max(0, bend - 1 / FINE_BEND) * 1500;
          if (best && sum >= best.cost) continue;
          if (!isFree(sea, [a, b]) || sea.some((s) => isAt(a, s, 20) || isAt(b, s, 20))) continue;
          if (sea.some((s) => isTaken(a, ...s) || isTaken(b, ...s))) continue;
          best = { cost: sum, pair: [a, b], found: [one, two] };
        }
      }
    }
  }
  if (!best) return null;
  const { pair, found } = best;
  const routes = pair.map((plan, n) => {
    const half = n === 0 ? CUTTING.main : CUTTING.other;
    const street = widths[ROAD.street] as number;
    const middle = half + VERGE + street / 2;
    const { line } = found[n] as Found;
    const banks: [number, number] = [half + VERGE, half + VERGE];
    const rest = { banks, reach: [middle, middle] as [number, number], road: ROAD.street };
    const route: Route = {
      ...finish(line, { kind: "railway", ...rest, deep: DEEP }, half, 1),
      // As wide at the sea as everywhere else.
      half: line.x.map(() => half),
    };
    const reach = half + VERGE + street;
    const channel = plan.routes.find((r) => r.kind === "channel");
    if (channel && tooClose(line, channel, reach + Math.max(...channel.reach) + 30)) {
      // The same river, and a channel that lies somewhere else.
      const taken = (x: number, y: number) => isTaken(plan, x, y);
      plan.routes = routesFor(settings, plan, plan.roads, seed, widths, { route, taken });
    }
    plan.routes.push(route);
    return route;
  }) as [Route, Route];
  return { ends: pair, routes };
}

/** Metres between two points of the line that the trains follow. */
const FINE = 10;

/** A smooth line through all of these points, the first and the last one too. */
export function smoothed(points: readonly Spot[], step = FINE): number[] {
  const out: number[] = [];
  const at = (i: number) => points[clamp(i, 0, points.length - 1)] as Spot;
  for (let i = 0; i + 1 < points.length; i++) {
    const [p, q, r, s] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const [ex, ey] = [r[0] - q[0], r[1] - q[1]];
    const parts = Math.max(1, Math.round(Math.sqrt(ex * ex + ey * ey) / step));
    for (let k = 0; k < parts; k++) {
      const t = k / parts;
      const mix = (n: 0 | 1) => {
        const [a, b, c, d] = [p[n], q[n], r[n], s[n]];
        const cubic = (3 * (b - c) + d - a) * t + 2 * a - 5 * b + 4 * c - d;
        return b + 0.5 * t * (c - a + t * cubic);
      };
      out.push(mix(0), mix(1));
    }
  }
  const last = at(points.length - 1);
  out.push(last[0], last[1]);
  return out;
}

/** The line over the water, from the last point of the cutting on the main island to that on the other one. */
export const overSea = ({ routes: [a, b] }: Railway, warp: Warp): Spot[] =>
  across(
    tailOf(a).map(([x, y]) => warp(x, y)),
    tailOf(b).map(([x, y]) => warp(x, y)),
  );

/** The half of that way that belongs to one of the two, from its own shore. `first`: the island that it begins at. */
export function halfWay(sea: readonly Spot[], first: boolean): Spot[] {
  const middle = (sea.length + 1) / 2;
  return (first ? [...sea] : [...sea].reverse()).slice(0, middle);
}

/** From the end of one line to the end of another. It goes straight on where it leaves both of them. */
function across(one: readonly Spot[], two: readonly Spot[]): Spot[] {
  const end = (spots: readonly Spot[]) => {
    const n = spots.length - 1;
    const [[x, y], [ix, iy]] = [spots[n] as Spot, spots[n - 2] as Spot];
    const len = Math.sqrt((x - ix) * (x - ix) + (y - iy) * (y - iy)) || 1;
    return { x, y, dx: (x - ix) / len, dy: (y - iy) / len };
  };
  const [a, b] = [end(one), end(two)];
  const span = Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y));
  // An even number, so the middle of the sea is a point too: there the two halves of the line meet.
  const steps = 2 * clamp(Math.round(span / STEP / 2), 2, 200);
  const pull = span * 0.9;
  return Array.from({ length: steps + 1 }, (_, i): Spot => {
    const t = i / steps;
    const [u, v] = [t * t * (3 - 2 * t), t * (1 - t) * (1 - t) * pull];
    const w = t * t * (1 - t) * pull;
    return [
      a.x + (b.x - a.x) * u + a.dx * v + b.dx * w,
      a.y + (b.y - a.y) * u + a.dy * v + b.dy * w,
    ];
  });
}

/** Metres between the wall at the inland end of the cutting and where the rails begin. */
const END = 2.5;

/** Where the cutting begins inland, as a point number: past the road round it and a strip with a fence. */
export const endOf = (s: Stream, widths: Widths): number =>
  ((widths[s.water.road] as number) / 2 + VERGE) / s.step(0);

/**
 * What the line has to know of the cutting on one island, with its half of the way over the sea. It also tells the cutting
 * where its floor begins to climb.
 */
export function railsIn(
  water: Water,
  crossings: Crossing[],
  /** From this island to the middle of the sea. */
  sea: readonly Spot[],
  widths: Widths,
  about: Pick<RailInput, "main" | "to">,
): RailInput {
  const s = new Stream(water);
  const begin = endOf(s, widths) + END / s.step(0);
  const points: Spot[] = [s.spot(begin, 0)];
  for (let i = Math.ceil(begin + 0.2); i < s.count; i++) points.push(s.spot(i, 0));
  points.push(...sea.slice(1));
  const path = Float32Array.from(smoothed(points));
  const half = s.half(0);
  const busy = crossings.map((c): Span => {
    const at = along(path, (c.ax + c.bx) / 2, (c.ay + c.by) / 2);
    const [ex, ey] = [c.bx - c.ax, c.by - c.ay];
    // A road that goes over it slantwise covers more of it.
    const wide =
      (widths[c.road] as number) / 2 +
      4 +
      (Math.abs(c.skew) * half * 2) / Math.sqrt(ex * ex + ey * ey + 1);
    return [at - wide, at + wide];
  });
  // The coast road is the last one. After it the rails can go up.
  const climbs = Math.max(
    ...busy.map(([, to]) => to),
    along(path, ...s.spot(water.town[1], 0)) - 20,
  );
  let [at, least] = [0, Infinity];
  for (let k = 0; k <= (s.count - 1) * 20; k++) {
    const off = Math.abs(along(path, ...s.spot(k / 20, 0)) - climbs);
    if (off < least) [at, least] = [k / 20, off];
  }
  water.climbs = at;
  for (const { top, foot } of water.ramps) {
    const [a, b] = [top, foot].map((k) => along(path, ...s.spot(k, 0))) as [number, number];
    busy.push([Math.min(a, b) - 6, Math.max(a, b) + 6]);
  }
  const kerb = half + VERGE + (widths[water.road] as number);
  const real = (d: number, side: 1 | -1): number => {
    const [x, y] = pointAt(path, d);
    let [best, close] = [0, Infinity];
    for (let k = 0; k <= (s.count - 1) * 20; k++) {
      const [px, py] = s.spot(k / 20, 0);
      const off = (px - x) * (px - x) + (py - y) * (py - y);
      if (off < close) [best, close] = [k / 20, off];
    }
    const [[mx, my], [ex, ey]] = [s.spot(best, 0), s.spot(best, side * half)];
    return Math.sqrt((ex - mx) * (ex - mx) + (ey - my) * (ey - my)) / half;
  };
  return { path, climbs, half, kerb, real, busy, ...about };
}

/** Whether a spot lies on an island, or less than so many metres from it. */
export function isAt(plan: Plan, [x, y]: Spot, more: number): boolean {
  const [dx, dy] = [x - plan.x, y - plan.y];
  const far = Math.sqrt(dx * dx + dy * dy);
  return far < plan.mean * 3 && far < radiusAt(plan, atan2(dy, dx)) + more;
}

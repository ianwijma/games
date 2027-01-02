/**
 * Step 4: one river and one storm channel per island. Both take the same sort of route: from inland,
 * past downtown in a straight line or in a bend, and out to sea. Many routes are tried; the one that
 * crosses the main roads most squarely wins. The big shapes of the city are then cut along it. The cutting of the
 * railway is laid in the same way: see `railway.ts`.
 */
import { NearLine } from "./nearline";
import { atan2, clamp, cos, noise, Rng, sin, TAU, turn } from "./num";
import type { RoadPlan, Route } from "./onplan";
import { edgeOf, type Plan, radiusAt, type Warp } from "./plan";
import { type CutLine, cut, holds, type Poly, split } from "./poly";
import { numberOf, type Settings } from "./settings";
import { type Crossing, type Ramp, ROAD, WATER_STRIDE, type Water, type Widths } from "./types";

/** How far apart the points of a route are, in metres. */
export const STEP = 40;
/** A route that fits worse than this is no use: then the island goes without. */
export const WORST = 24;
/** Metres that a river or a channel wanders to both sides. */
const WANDERS = 34;
/** The ways down to the railway: the first one past the tracks of the station, and then one every so many points. */
const RAIL_RAMPS = { big: 10, small: 5, gap: 18 };

/** Points of the main roads inside the city, with the direction of the road there. */
export interface Sample {
  x: number;
  y: number;
  dx: number;
  dy: number;
}

export function samplesOf(shapes: Poly[]): Sample[] {
  const out: Sample[] = [];
  for (const p of shapes) {
    let left = 0;
    for (let i = 0; i < p.x.length; i++) {
      const tag = p.tag[i] as number;
      // The coast road is an avenue; every road crosses that one squarely.
      if (tag !== ROAD.highway && tag !== ROAD.boulevard) continue;
      const j = (i + 1) % p.x.length;
      const [ax, ay] = [p.x[i] as number, p.y[i] as number];
      const [ex, ey] = [(p.x[j] as number) - ax, (p.y[j] as number) - ay];
      const len = Math.sqrt(ex * ex + ey * ey);
      if (len < 1) continue;
      for (; left < len; left += 90) {
        const t = left / len;
        out.push({ x: ax + ex * t, y: ay + ey * t, dx: ex / len, dy: ey / len });
      }
      left -= len;
    }
  }
  return out;
}

interface Shape {
  /** The direction of the mouth, and to which side of downtown it goes. */
  mouth: number;
  side: number;
  /** How close it comes to the centre, and over what angle it keeps that distance. */
  near: number;
  sweep: number;
  /** Where the source lies on the last stretch, 0 to 1. More than 1: it runs to the other coast. */
  source: number;
  /** Or so many metres past the spot closest to the centre. */
  past?: number;
  /** Metres that it wanders to both sides. */
  wanders?: number;
}

export type Line = Pick<Route, "x" | "y" | "wet" | "coast">;

/** A straight line in from the sea, round the centre for a while, and straight on. */
export function draw(plan: Plan, s: Shape, edge: (a: number) => number, seed: number): Line | null {
  const out = radiusAt(plan, s.mouth) + 150;
  const near = s.near;
  if (out < near * 1.25) return null;
  const x: number[] = [];
  const y: number[] = [];
  const push = (px: number, py: number) => {
    x.push(px);
    y.push(py);
  };
  const along = Math.sqrt(out * out - near * near);
  // The angle from the mouth to the point where the line comes closest to the centre.
  const open = atan2(along, near);
  const first = s.mouth + s.side * open;
  const [tx, ty] = [cos(first) * near, sin(first) * near];
  const [mx, my] = [cos(s.mouth) * out, sin(s.mouth) * out];
  const steps = Math.max(2, Math.round(along / STEP));
  for (let k = 0; k < steps; k++) {
    push(mx + ((tx - mx) * k) / steps, my + ((ty - my) * k) / steps);
  }
  const turns = Math.round((s.sweep * near) / STEP);
  for (let k = 0; k < turns; k++) {
    const a = first + (s.side * s.sweep * k) / turns;
    push(cos(a) * near, sin(a) * near);
  }
  const last = first + s.side * s.sweep;
  const [lx, ly] = [cos(last) * near, sin(last) * near];
  const [dx, dy] = [-sin(last) * s.side, cos(last) * s.side];
  // Straight on until it is well past the other coast.
  let far = 0;
  for (; far < 400; far++) {
    const [px, py] = [lx + dx * far * STEP, ly + dy * far * STEP];
    push(px, py);
    const a = atan2(py, px);
    const r = Math.sqrt(px * px + py * py);
    if (r > (s.source > 1 ? radiusAt(plan, a) + 110 : edge(a) + 60)) break;
  }
  const total = x.length;
  // From the source to the sea.
  x.reverse();
  y.reverse();
  const { past, wanders = WANDERS } = s;
  const inland = past === undefined ? far * (1 - s.source) : Math.max(0, far - past / STEP);
  const wet = s.source > 1 ? 0 : Math.round(inland);
  // It wanders a little, but not where it meets the coast or where the road takes over.
  const bend = wanders * clamp(plan.mean / 2000, 0.3, 1);
  const [ox, oy] = [[...x], [...y]];
  for (let i = 1; i + 1 < total; i++) {
    const [ex, ey] = [
      (ox[i + 1] as number) - (ox[i - 1] as number),
      (oy[i + 1] as number) - (oy[i - 1] as number),
    ];
    const len = Math.sqrt(ex * ex + ey * ey) || 1;
    const calm = clamp(Math.min(i, total - i - 8) / 8, 0, 1);
    const off = noise(seed, 61 + plan.index, i * STEP, 0, 430) * bend * calm;
    x[i] = (ox[i] as number) - (ey / len) * off;
    y[i] = (oy[i] as number) + (ex / len) * off;
  }
  let coast = total - 1;
  while (coast > 2) {
    const [px, py] = [x[coast] as number, y[coast] as number];
    if (Math.sqrt(px * px + py * py) < edge(atan2(py, px))) break;
    coast--;
  }
  for (let i = 0; i < total; i++) {
    x[i] = (x[i] as number) + plan.x;
    y[i] = (y[i] as number) + plan.y;
  }
  return total - wet < 14 ? null : { x, y, wet, coast: coast + 1 };
}

/**
 * How badly a route fits. 0 is perfect; a road that runs along the water costs most. It stops at `limit`: nothing makes it less again, so
 * then this route has lost already, and what comes back is only some number that is not below it.
 */
export function cost(
  plan: Plan,
  line: Line,
  reach: number,
  samples: Sample[],
  limit = Infinity,
): number {
  let sum = 0;
  const { x, y, wet, coast } = line;
  const water = new NearLine(x, y, wet, coast);
  for (const s of samples) {
    if (sum >= limit) return sum;
    const at = water.closest(s.x, s.y, reach + 75);
    if (at < 0) continue;
    const j = Math.min(at + 1, x.length - 1);
    const i = j - 1;
    const [ex, ey] = [(x[j] as number) - (x[i] as number), (y[j] as number) - (y[i] as number)];
    const along = Math.abs(ex * s.dx + ey * s.dy) / (Math.sqrt(ex * ex + ey * ey) || 1);
    if (along > 0.45) sum += (along - 0.45) * 2.4;
  }
  // On an island with a dent in it a straight line can leave the land and come back.
  const edge = edgeOf(plan);
  for (let i = wet === 0 ? 10 : wet; i < coast - 8; i++) {
    if (sum >= limit) return sum;
    const [dx, dy] = [(x[i] as number) - plan.x, (y[i] as number) - plan.y];
    const room = edge(atan2(dy, dx)) - Math.sqrt(dx * dx + dy * dy);
    if (room < reach + 40) sum += room < 0 ? 12 : 2.5;
  }
  // It goes out to sea squarely, or it would run along the coast road.
  for (const i of wet === 0 ? [coast, 5] : [coast]) {
    const [x1, y1] = [(x[i] as number) - plan.x, (y[i] as number) - plan.y];
    const [x0, y0] = [(x[i - 2] as number) - plan.x, (y[i - 2] as number) - plan.y];
    const a = atan2(y1, x1);
    const [r, s] = [edge(a - 0.05), edge(a + 0.05)];
    const [cx, cy] = [cos(a + 0.05) * s - cos(a - 0.05) * r, sin(a + 0.05) * s - sin(a - 0.05) * r];
    const [ex, ey] = [x1 - x0, y1 - y0];
    const long = Math.sqrt((cx * cx + cy * cy) * (ex * ex + ey * ey)) || 1;
    const along = Math.abs(cx * ex + cy * ey) / long;
    sum += Math.max(0, along - 0.55) * 22 + (along > 0.78 ? WORST : 0);
  }
  // The mouth of a river is no place for a bridge to another island.
  for (const a of plan.anchors) {
    for (const end of wet === 0 ? [0, x.length - 1] : [x.length - 1]) {
      const angle = atan2((y[end] as number) - plan.y, (x[end] as number) - plan.x);
      const gap = turn(a.angle, angle) * plan.mean;
      if (gap < reach + 170) sum += 6;
    }
  }
  return sum;
}

/** Metres the land stands above the sea where a route comes out. */
function dropAt(plan: Plan, line: Line, end: number): number {
  const angle = atan2((line.y[end] as number) - plan.y, (line.x[end] as number) - plan.x);
  const { drop } = plan.coast;
  const i = Math.floor((angle / TAU - Math.floor(angle / TAU)) * drop.length);
  return drop[i % drop.length] as number;
}

const RIVERS = ["straight", "bend", "across"];
const CHANNELS = ["port", "side", "arc"];

/**
 * Which river and channel this island gets. `rails`: the channel stays clear of that railway, and of what was built since
 * the first time. The river does not know of it.
 */
export function routesFor(
  settings: Settings,
  plan: Plan,
  roads: RoadPlan,
  seed: number,
  widths: Widths,
  rails?: { route: Route; taken: (x: number, y: number) => boolean },
): Route[] {
  // All of them run to the sea. In the middle of a land they need a gate of their own, and there is none for them yet.
  if (plan.theme >= 0 || plan.gates) return [];
  const rng = new Rng(seed, 60, plan.index);
  const deal = new Rng(seed, 59);
  const [turnA, turnB] = [deal.int(3), deal.int(3)];
  const pick = (name: string, list: string[], shift: number): string => {
    const chosen = String(settings[name]);
    return chosen === "mixed" ? (list[(plan.index + shift) % list.length] as string) : chosen;
  };
  const fit = clamp(plan.mean / 1900, 0.45, 1);
  const edge = edgeOf(plan);
  const samples = samplesOf(roads.shapes);
  const cbd = Math.sqrt(numberOf(settings, "downtown-share") / 100) * plan.mean;
  const core = Math.max(cbd, roads.loop, 160);
  const out: Route[] = [];

  const fast = roads.kind === "riverside";
  let route = pick("river-route", RIVERS, turnA);
  // The highways of this road plan follow the river, so it needs one.
  if (fast && route === "none" && settings["main-road-plan"] === "riverside") route = "bend";
  const tiny = plan.mean < 800;
  if (route !== "none" && !tiny) {
    const half = (numberOf(settings, "river-width") / 2) * fit;
    const walk = half + 7;
    const green = Math.max(walk, half + numberOf(settings, "river-park-width") * fit);
    const banks: [number, number] = rng.next() < 0.5 ? [walk, green] : [green, walk];
    const along = fast ? ROAD.highway : ROAD.avenue;
    const road = widths[along] as number;
    const reach: [number, number] = [banks[0] + road / 2, banks[1] + road / 2];
    const most = Math.max(...banks) + road;
    let best: Line | null = null;
    let least = Infinity;
    for (const side of [-1, 1]) {
      for (let k = -4; k <= 4; k++) {
        for (const more of [70, 150, 240]) {
          for (const part of route === "across" ? [2] : [0.42, 0.62]) {
            const sweep = route === "bend" ? rng.range(1.9, 2.6) : rng.range(0, 0.3);
            const near = core + most + more * fit;
            if (near > plan.mean * 0.7) continue;
            const mouth = plan.working + k * 0.075;
            const line = draw(plan, { mouth, side, near, sweep, source: part }, edge, seed);
            if (!line) continue;
            // One that costs `WORST` or more is never built, so it does not matter how much more.
            const limit = Math.min(least, WORST);
            let sum = cost(plan, line, most, samples, limit) + Math.abs(k) * 0.12 + more * 0.002;
            sum += Math.max(0, dropAt(plan, line, line.x.length - 1) - 5);
            if (line.wet === 0) sum += Math.max(0, dropAt(plan, line, 0) - 5);
            else {
              const [sx, sy] = [line.x[line.wet] as number, line.y[line.wet] as number];
              sum += turn(atan2(sy - plan.y, sx - plan.x), plan.hills) * 0.35;
            }
            sum += rng.range(0, 0.5);
            if (sum < least) {
              least = sum;
              best = line;
            }
          }
        }
      }
    }
    if (best && least < WORST) {
      out.push(finish(best, { kind: "river", banks, reach, road: along, deep: 2.6 }, half, 0.62));
    }
  }

  const way = pick("channel-route", CHANNELS, turnB);
  if (way !== "none" && plan.mean > 1250) {
    const half = (numberOf(settings, "channel-width") / 2) * clamp(fit * 1.15, 0.6, 1);
    const banks: [number, number] = [half + 4, half + 4];
    const street = widths[ROAD.street] as number;
    const reach = half + 4 + street;
    const middle = reach - street / 2;
    const river = out[0];
    const apart = Math.min(400, plan.mean * 0.2) + reach;
    let best: Line | null = null;
    let least = Infinity;
    // The river can lie in the way of the route it should get. Then it takes one of the others, and
    // in the end it may come a bit closer to the river.
    const ways = [way, ...CHANNELS.filter((c) => c !== way), "any", "any"];
    for (let k = 0; k < 150 * ways.length; k++) {
      const round = Math.floor(k / 150);
      if (k % 150 === 0 && least < WORST) break;
      const now = ways[round] === "any" ? CHANNELS[k % 3] : ways[round];
      const room = apart * (round < 3 ? 1 : round === 3 ? 0.8 : 0.6);
      const side = rng.next() < 0.5 ? 1 : -1;
      const swing = rng.next() < 0.5 ? 1 : -1;
      const mouth =
        now === "port"
          ? plan.working + swing * rng.range(0.28, 0.75)
          : plan.working + swing * rng.range(0.8, 2.7);
      const sweep = now === "arc" ? rng.range(1.2, 2.3) : rng.range(0, 0.4);
      const near = core + reach + rng.range(0.05, 0.34) * plan.mean;
      if (near > plan.mean * 0.76) continue;
      const source = rng.range(0.3, 0.75);
      const line = draw(plan, { mouth, side, near, sweep, source }, edge, seed + 7);
      if (!line) continue;
      if (river && tooClose(line, river, room + (river.reach[0] + river.reach[1]) / 2)) continue;
      if (rails) {
        const { route: own, taken } = rails;
        if (tooClose(line, own, reach + own.reach[0] + 70)) continue;
        if (line.x.some((x, i) => i >= line.wet - 2 && taken(x, line.y[i] as number))) continue;
      }
      let sum = cost(plan, line, reach, samples, Math.min(least, WORST));
      sum += Math.max(0, dropAt(plan, line, line.x.length - 1) - 6) * 0.5;
      sum += (line.wet / line.x.length) * 1.5;
      if (sum < least) {
        least = sum;
        best = line;
      }
    }
    if (best && least < WORST) {
      const rest = { banks, reach: [middle, middle] as [number, number], road: ROAD.street };
      out.push(finish(best, { kind: "channel", ...rest, deep: 5 }, half, 1));
    }
  }
  return out;
}

export function tooClose(line: Line, river: Route, apart: number): boolean {
  for (let i = Math.max(0, line.wet - 3); i < line.x.length; i += 2) {
    for (let k = Math.max(0, river.wet - 3); k < river.x.length; k += 2) {
      const dx = (line.x[i] as number) - (river.x[k] as number);
      const dy = (line.y[i] as number) - (river.y[k] as number);
      if (dx * dx + dy * dy < apart * apart) return true;
    }
  }
  return false;
}

/** Adds the width: narrow at the source, wide at the sea. */
export function finish(
  line: Line,
  rest: Pick<Route, "kind" | "banks" | "reach" | "road" | "deep">,
  half: number,
  start: number,
): Route {
  const { x, wet, coast } = line;
  const widen = line.wet === 0 ? 1 : start;
  return {
    ...line,
    ...rest,
    half: x.map((_, i) => {
      const grown = widen + (1 - widen) * clamp((i - wet) / 14, 0, 1);
      return half * grown * (1 + 0.3 * clamp((i - coast) / 5, 0, 1));
    }),
  };
}

/** One metre to the left of the route at point i. */
function leftOf(r: Route, i: number): [number, number] {
  const [h, j] = [Math.max(0, i - 1), Math.min(r.x.length - 1, i + 1)];
  const [ex, ey] = [
    (r.x[j] as number) - (r.x[h] as number),
    (r.y[j] as number) - (r.y[h] as number),
  ];
  const len = Math.sqrt(ex * ex + ey * ey) || 1;
  return [-ey / len, ex / len];
}

/** Marks the strip of land that the water takes. No road has this tag. */
const DROWNED = 99;

/**
 * The lines to cut with: the middle of the road on both banks, round the source when there is one.
 * The water lies to the left of them. And the avenue that leads to the source.
 */
function cutters(r: Route): { banks: CutLine[]; avenue: CutLine | null } {
  const bank = (side: 0 | 1): [number, number][] => {
    const far = (r.reach[side] as number) * (side === 0 ? 1 : -1);
    return r.x.slice(r.wet).map((x, k) => {
      const [nx, ny] = leftOf(r, r.wet + k);
      return [x + nx * far, (r.y[r.wet + k] as number) + ny * far];
    });
  };
  const line = (points: [number, number][], left: number, right: number): CutLine => ({
    x: points.map((p) => p[0]),
    y: points.map((p) => p[1]),
    left: points.map(() => left),
    right: points.map(() => right),
  });
  const [one, two] = [bank(0).reverse(), bank(1)];
  if (r.wet === 0) {
    return { banks: [line(one, DROWNED, r.road), line(two, DROWNED, r.road)], avenue: null };
  }
  // It ends in the water, which is gone by the time this cut is made.
  const avenue = Array.from({ length: r.wet + 2 }, (_, i): [number, number] => [
    r.x[i] as number,
    r.y[i] as number,
  ]);
  return {
    banks: [line([...one, ...two], DROWNED, r.road)],
    avenue: line(avenue, ROAD.avenue, ROAD.avenue),
  };
}

interface Meeting {
  /** How far along the route, in points. */
  at: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  road: number;
}

/** Everywhere a main road crosses the water. Each road is the edge of two shapes. */
function meetings(shapes: Poly[], r: Route): Meeting[] {
  const out: Meeting[] = [];
  // The box round the water, with a metre to spare: most roads are nowhere near it.
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let k = r.wet; k < r.x.length; k++) {
    const [x, y] = [r.x[k] as number, r.y[k] as number];
    [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
  }
  [x0, y0, x1, y1] = [x0 - 1, y0 - 1, x1 + 1, y1 + 1];
  for (const p of shapes) {
    const n = p.x.length;
    for (let i = 0; i < n; i++) {
      const j = i + 1 === n ? 0 : i + 1;
      const ax = p.x[i] as number;
      const ay = p.y[i] as number;
      const bx = p.x[j] as number;
      const by = p.y[j] as number;
      if ((ax < x0 && bx < x0) || (ax > x1 && bx > x1)) continue;
      if ((ay < y0 && by < y0) || (ay > y1 && by > y1)) continue;
      meetsAt(r, ax, ay, bx - ax, by - ay, p.tag[i] as number, out);
    }
  }
  return out.sort((a, b) => a.at - b.at);
}
/**
 * Adds where one piece of road crosses the water. It stands apart from the loops above for a reason: in one function with them Chrome threw
 * its quick code away for every piece, 15,694 times for one city.
 */
function meetsAt(
  r: Route,
  cx: number,
  cy: number,
  fx: number,
  fy: number,
  road: number,
  out: Meeting[],
) {
  const len = Math.sqrt(fx * fx + fy * fy);
  if (len < 0.01) return;
  for (let k = r.wet; k + 1 < r.x.length; k++) {
    const ax = r.x[k] as number;
    const ay = r.y[k] as number;
    const ex = (r.x[k + 1] as number) - ax;
    const ey = (r.y[k + 1] as number) - ay;
    const cross = ex * fy - ey * fx;
    const long = Math.sqrt(ex * ex + ey * ey);
    // Nearly along the water: no bridge, the road ends at the bank.
    if (Math.abs(cross) < 0.34 * long * len) continue;
    const t = ((cx - ax) * fy - (cy - ay) * fx) / cross;
    const u = ((cx - ax) * ey - (cy - ay) * ex) / cross;
    if (t < 0 || t > 1 || u < 0 || u > 1) continue;
    const [x, y] = [ax + ex * t, ay + ey * t];
    const same = out.find((m) => Math.abs(m.x - x) + Math.abs(m.y - y) < 30);
    if (same) same.road = Math.min(same.road, road);
    else out.push({ at: k + t, x, y, dx: fx / len, dy: fy / len, road });
  }
}

/** Cuts the city along the water, with bridges where the main roads cross it. */
export function cutAlong(
  settings: Settings,
  shapes: Poly[],
  routes: Route[],
  warp: Warp,
): { shapes: Poly[]; crossings: Crossing[] } {
  let now = shapes;
  const crossings: Crossing[] = [];
  const most = numberOf(settings, "river-bridge-gap") / STEP;
  for (const r of routes) {
    // The water does not start right under a bridge.
    while (r.wet > 0 && r.wet + 14 < r.coast) {
      const [first] = meetings(now, r);
      if (!first || first.at > r.wet + 2.6) break;
      r.wet = Math.floor(first.at) + 1;
    }
    // Never far to the next bridge: where main roads are rare an avenue goes over.
    const known = [r.wet, ...meetings(now, r).map((m) => m.at), r.coast];
    for (let k = 0; k + 1 < known.length; k++) {
      const [a, b] = [known[k] as number, known[k + 1] as number];
      const count = Math.floor((b - a) / most);
      for (let c = 1; c <= count; c++) {
        const i = Math.floor(a + ((b - a) * c) / (count + 1));
        if (i - 1 <= r.wet || i + 2 >= r.coast) continue;
        const [ax, ay] = [r.x[i] as number, r.y[i] as number];
        const [ex, ey] = [(r.x[i + 1] as number) - ax, (r.y[i + 1] as number) - ay];
        const [x, y] = [ax + ex / 2, ay + ey / 2];
        const len = Math.sqrt(ex * ex + ey * ey) || 1;
        const [nx, ny] = [ex / len, ey / len];
        const own = now.findIndex((p) => holds(p, x, y));
        if (own < 0) continue;
        const p = now[own] as Poly;
        const d = nx * x + ny * y;
        const parts = [...cut(p, nx, ny, d, ROAD.avenue), ...cut(p, -nx, -ny, -d, ROAD.avenue)];
        if (parts.length > 1) now = [...now.slice(0, own), ...parts, ...now.slice(own + 1)];
      }
    }
    for (const m of meetings(now, r)) {
      const k = Math.min(Math.floor(m.at), r.x.length - 2);
      const [ex, ey] = [
        (r.x[k + 1] as number) - (r.x[k] as number),
        (r.y[k + 1] as number) - (r.y[k] as number),
      ];
      const len = Math.sqrt(ex * ex + ey * ey) || 1;
      // How far the road points to the left bank, and its sign.
      const across = (m.dy * ex - m.dx * ey) / len;
      const off = (side: 0 | 1) => (r.banks[side] as number) / across;
      const [ax, ay] = warp(m.x + m.dx * off(0), m.y + m.dy * off(0));
      const [bx, by] = warp(m.x - m.dx * off(1), m.y - m.dy * off(1));
      const [px, py] = warp(m.x - (ex / len) * 15, m.y - (ey / len) * 15);
      const [qx, qy] = warp(m.x + (ex / len) * 15, m.y + (ey / len) * 15);
      const [tx, ty] = [qx - px, qy - py];
      const [dx, dy] = [bx - ax, by - ay];
      const skew = clamp((tx * dx + ty * dy) / (ty * dx - tx * dy), -2.5, 2.5);
      crossings.push({ ax, ay, bx, by, skew, road: m.road, water: routes.indexOf(r) });
    }
    // From here on the roads on the banks are roads like any other.
    const { banks, avenue } = cutters(r);
    for (const line of banks) now = now.flatMap((p) => split(p, line));
    now = now.filter((p) => !p.tag.includes(DROWNED));
    if (avenue) now = now.flatMap((p) => split(p, avenue));
  }
  return { shapes: now, crossings };
}

/** The route as it lies on the finished map. `crossings` are the bridges over this one. */
export function toWater(
  settings: Settings,
  plan: Plan,
  r: Route,
  warp: Warp,
  crossings: Crossing[],
): Water {
  const line: number[] = [];
  const last = r.x.length - 1;
  for (let i = r.wet; i <= last; i++) {
    const [px, py] = [r.x[i] as number, r.y[i] as number];
    const [x, y] = warp(px, py);
    const [nx, ny] = leftOf(r, i);
    line.push(x, y, r.half[i] as number);
    // The banks bend along with the map, so they still meet the roads.
    for (const side of [0, 1] as const) {
      const far = (r.reach[side] as number) * (side === 0 ? 1 : -1);
      const [bx, by] = warp(px + nx * far, py + ny * far);
      line.push((bx - x) / Math.abs(far), (by - y) / Math.abs(far));
    }
  }
  const end = Math.min(r.coast, r.x.length - 1) - r.wet;
  const ramps: Ramp[] = [];
  if (r.kind !== "river") {
    /** Free of bridges from point a to point b? */
    const open = (a: number, b: number) => {
      for (let i = a; i <= b; i++) {
        const [x, y] = [line[i * WATER_STRIDE] as number, line[i * WATER_STRIDE + 1] as number];
        for (const c of crossings) {
          const [dx, dy] = [(c.ax + c.bx) / 2 - x, (c.ay + c.by) / 2 - y];
          if (dx * dx + dy * dy < 34 * 34) return false;
        }
      }
      return true;
    };
    const rails = r.kind === "railway";
    const gap = rails ? RAIL_RAMPS.gap : numberOf(settings, "channel-ramp-gap") / STEP;
    const past = (r.half[0] as number) > 20 ? RAIL_RAMPS.big : RAIL_RAMPS.small;
    // Down and up in turns, so there is always one ahead of you.
    for (let at = rails ? past : 2, k = 0; at + 2 < end; at += gap, k++) {
      const top = Math.round(at);
      const place = [0, 1, 2, 3, 4, 5].map((d) => top + d).find((i) => open(i, i + 2));
      if (place === undefined || place + 2 >= end) continue;
      const side = k % 2 === 0 ? 1 : -1;
      ramps.push(
        k % 4 < 2
          ? { top: place + 0.4, foot: place + 1.6, side }
          : { top: place + 1.6, foot: place + 0.4, side },
      );
    }
  }
  // A river from coast to coast starts out at sea too.
  let start = 0;
  const edge = edgeOf(plan);
  while (r.wet === 0 && start < end) {
    const [dx, dy] = [(r.x[start] as number) - plan.x, (r.y[start] as number) - plan.y];
    if (Math.sqrt(dx * dx + dy * dy) < edge(atan2(dy, dx))) break;
    start++;
  }
  let wild = 0;
  while (wild < end) {
    const [dx, dy] = [
      (r.x[r.wet + wild] as number) - plan.x,
      (r.y[r.wet + wild] as number) - plan.y,
    ];
    if (Math.sqrt(dx * dx + dy * dy) < plan.mean * 0.56) break;
    wild++;
  }
  return {
    kind: r.kind,
    line: Float32Array.from(line),
    banks: r.banks,
    road: r.road,
    town: [start, end],
    rises: r.wet > 0,
    wild: wild < end ? wild : 0,
    deep: r.deep,
    ramps,
  };
}

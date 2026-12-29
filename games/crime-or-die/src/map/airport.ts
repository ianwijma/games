/**
 * Where an airport lies, which of the plans it follows and how big it is. The bigger the island, the
 * longer the runway. `airground.ts` fills it.
 */
import { AIR_PLANS, type AirPlan, type AirPlanName, type Spot } from "./airplans";
import { bendy, type Point, polyOf } from "./extras";
import { type Plan, radiusAt, type Warp } from "./islands";
import { edgeOf } from "./mainroads";
import { atan2, clamp, cos, type Rng, sin, TAU, turn } from "./num";
import { type CutLine, centroid, cut, holds, type Poly, split } from "./poly";
import { numberOf, type Settings } from "./settings";
import type { Taken } from "./taken";
import { ROAD, SHORE } from "./types";

/**
 * An airport on the map. `u` runs along the coast, `v` inland from the coast road. The map is not
 * bent here, only moved, or the runways would not be straight.
 */
export interface Site {
  plan: AirPlan;
  /** How much longer than drawn the plan is, and 1 or -1 when it is the other way round. */
  stretch: number;
  mirror: number;
  /** The x of the plan that lies at u = 0, and the v of its y = 0. */
  middle: number;
  front: number;
  /** How many metres further out a runway in the sea lies than drawn. */
  out: number;
  /** The spot with u = 0 and v = 0, before and after the map is bent. */
  x: number;
  y: number;
  wx: number;
  wy: number;
  /** The direction of u. The direction of v is a quarter turn further. */
  ux: number;
  uy: number;
  /** Half the length along the coast. */
  half: number;
  /** How far inland it goes, and how far out to sea. */
  deep: number;
  low: number;
  /** The edge on the land side in u and v, from low u to high u. Both ends run on out to sea. */
  edge: Point[];
}

/** From a spot on the plan to u and v. `by`: how a part that moves as one piece moves. */
export function onSite(s: Site, [x, y]: Spot, by?: number): Point {
  const at = by === undefined ? x * s.stretch : x + (s.stretch - 1) * by;
  const { strip } = s.plan;
  return [s.mirror * (at - s.middle), y + s.front - (strip && y < strip.below ? s.out : 0)];
}

const flat = (s: Site, u: number, v: number): Point => [
  s.x + s.ux * u - s.uy * v,
  s.y + s.uy * u + s.ux * v,
];
const toFlat = (s: Site, x: number, y: number): Point => {
  const [dx, dy] = [x - s.x, y - s.y];
  return [dx * s.ux + dy * s.uy, dy * s.ux - dx * s.uy];
};

/** The land of the airport in u and v, with everything up to the sea. */
const groundOf = (s: Site): Poly => {
  const [first, last] = [s.edge[0] as Point, s.edge[s.edge.length - 1] as Point];
  const points: Point[] = [[first[0], -400], ...s.edge, [last[0], -400]];
  return { x: points.map((p) => p[0]), y: points.map((p) => p[1]), tag: points.map(() => 0) };
};

/** Inside the ground, or less than `room` metres from its edge. */
function near(ground: Poly, u: number, v: number, room: number): boolean {
  if (holds(ground, u, v)) return true;
  const n = ground.x.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [ax, ay] = [ground.x[i] as number, ground.y[i] as number];
    const [ex, ey] = [(ground.x[j] as number) - ax, (ground.y[j] as number) - ay];
    const t = clamp(((u - ax) * ex + (v - ay) * ey) / (ex * ex + ey * ey || 1), 0, 1);
    const [dx, dy] = [ax + ex * t - u, ay + ey * t - v];
    if (dx * dx + dy * dy < room * room) return true;
  }
  return false;
}

/** Whether an airport lies there, or less than so many metres from it. A runway in the sea counts too. */
export function isAirport(s: Site, x: number, y: number, room: number): boolean {
  const [u, v] = toFlat(s, x, y);
  if (near(groundOf(s), u, v, room)) return true;
  const { strip } = s.plan;
  if (!strip) return false;
  const land = polyOf(strip.land.map((p) => onSite(s, p)));
  return near(land, u, v, room);
}

/** Which plans fit an island this many kilometres across, with how often each comes up. */
function fitting(size: number): [AirPlanName, number][] {
  if (size < 3) return [["airfield", 1]];
  if (size < 4.5) {
    return [
      ["strip", 60],
      ["airfield", 40],
    ];
  }
  if (size < 7) {
    return [
      ["strip", 35],
      ["crossed", 35],
      ["sea", 30],
    ];
  }
  if (size < 10) {
    return [
      ["hub", 40],
      ["crossed", 35],
      ["sea", 25],
    ];
  }
  return [
    ["hub", size < 12 ? 80 : 40],
    ["big-hub", size < 12 ? 0 : 40],
    ["sea", 20],
  ];
}

/** The plans to try, best first. The small ones come last, for when there is no room. */
function choices(settings: Settings, size: number, second: boolean, rng: Rng): AirPlanName[] {
  const list = second && size > 3 ? fitting(4) : fitting(size);
  const order: AirPlanName[] = [];
  const left = list.filter(([, often]) => often > 0);
  while (left.length > 0) {
    let roll = rng.next() * left.reduce((sum, [, often]) => sum + often, 0);
    const k = left.findIndex(([, often]) => {
      roll -= often;
      return roll < 0;
    });
    order.push((left.splice(Math.max(0, k), 1)[0] as [AirPlanName, number])[0]);
  }
  const chosen = String(settings["airport-layout"]);
  if (chosen !== "mixed") {
    if (chosen === "hub" && size >= 12) order.unshift("big-hub");
    else order.unshift(chosen as AirPlanName);
  }
  return [...new Set([...order, "strip", "airfield"] as AirPlanName[])];
}

/** The best piece of coast for an airport, or null when there is no room for one. */
export function siteFor(
  settings: Settings,
  plan: Plan,
  plans: Plan[],
  second: boolean,
  rng: Rng,
): Site | null {
  const size = (plan.mean * 2.56) / 1000;
  // The power of 0.56 written with roots: 1/2 + 1/16 comes close enough, and is the same everywhere.
  const sixteenth = Math.sqrt(Math.sqrt(Math.sqrt(Math.sqrt(size))));
  const wanted = (480 * Math.sqrt(size) * sixteenth * numberOf(settings, "airport-size")) / 100;
  for (const name of choices(settings, size, second, rng)) {
    const [large, small] = [AIR_PLANS[name], AIR_PLANS["short-strip"]];
    for (const part of [1, 0.88, 0.76]) {
      const long = wanted * part;
      const drawn: AirPlan = name === "strip" && long / large.length < large.least ? small : large;
      if (part < 1 && long / drawn.length < drawn.least * 0.9) break;
      const stretch = clamp(long / drawn.length, drawn.least, drawn.most);
      const site = placeFor(settings, plan, plans, drawn, stretch, rng);
      if (site) return site;
    }
  }
  return null;
}

/** Tries a plan all round the coast. */
function placeFor(
  settings: Settings,
  plan: Plan,
  plans: Plan[],
  drawn: AirPlan,
  stretch: number,
  rng: Rng,
): Site | null {
  const edge = edgeOf(plan);
  const cbd = Math.sqrt(numberOf(settings, "downtown-share") / 100) * plan.mean;
  const core = Math.max(cbd + 140, plan.roads.loop + 110);
  const { kind, drop } = plan.coast;
  const rays = kind.length;
  const { outline, strip } = drawn;
  const xs = [...outline, ...(strip?.land ?? [])].map((p) => p[0] * stretch);
  const ys = outline.map((p) => p[1]);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  const [half, tall] = [(x1 - x0) / 2, y1 - y0];
  // The side of the sea does not count: there the coast road is the edge.
  let first = 0;
  while ((outline[first + 1] as Spot)[1] < y0 + tall * 0.2) first++;
  const back = [...outline.slice(first), outline[0] as Spot];
  let best: Site | null = null;
  let least = Infinity;
  for (let k = 0; k < 96 * 6; k++) {
    const a = (Math.floor(k / 6) / 96) * TAU;
    const lean = ((k % 3) - 1) * 0.13;
    const r = edge(a);
    const [ux, uy] = [-sin(a + lean), cos(a + lean)];
    const site: Site = {
      plan: drawn,
      stretch,
      mirror: k % 6 < 3 ? 1 : -1,
      middle: (x0 + x1) / 2,
      front: 0,
      out: 0,
      x: plan.x + cos(a) * r,
      y: plan.y + sin(a) * r,
      wx: 0,
      wy: 0,
      ux,
      uy,
      half,
      deep: 0,
      low: 0,
      edge: [],
    };
    let cost = rng.range(0, 0.4) + Math.abs(lean);
    // Where the coast road runs, seen from here, and the water behind it. The road may not come too
    // far inland.
    const reach = half / r;
    let [shore, out, water, port] = [0, 0, 0, false];
    for (let t = -12; t <= 12; t++) {
      const b = a + (t / 12) * reach * 1.05;
      const spot = (far: number) => toFlat(site, plan.x + cos(b) * far, plan.y + sin(b) * far)[1];
      const v = spot(edge(b));
      shore = Math.max(shore, v);
      out = Math.min(out, v);
      water = Math.min(water, spot(radiusAt(plan, b)));
      const ray = Math.round((b / TAU - Math.floor(b / TAU)) * rays) % rays;
      if (kind[ray] === SHORE.quay) {
        cost += 1;
        port = true;
      } else if (kind[ray] === SHORE.sand) cost += 0.12;
      cost += Math.max(0, (drop[ray] as number) - 6) * 0.015;
    }
    if (shore > tall * 0.4 || out < -tall * 0.4) continue;
    site.front = shore + 26 - y0;
    site.deep = shore + 26 + tall;
    // A straight piece of coast wastes the least land.
    cost += (shore / tall) * 3.2 + (-out / tall) * 2;
    cost += clamp(1 - turn(a, plan.hills) / 0.9, 0, 1) * 1.6;
    cost += clamp(1 - turn(a, plan.leisure) / 0.8, 0, 1) * 1.2;
    cost += clamp(1 - turn(a, plan.working) / 0.6, 0, 1);
    if (cost >= least) continue;
    site.edge = back.map((p) => onSite(site, p));
    if ((site.edge[0] as Point)[0] > 0) site.edge.reverse();
    if (
      site.edge.some(([u, v]) => {
        const [x, y] = flat(site, u, v);
        const [dx, dy] = [x - plan.x, y - plan.y];
        // Nor in the middle of a town.
        const inTown = plan.towns.some((t) => {
          const [ex, ey] = [x - t.x, y - t.y];
          return ex * ex + ey * ey < t.r * t.r * 0.7;
        });
        return v > 0 && (inTown || dx * dx + dy * dy < core * core);
      })
    ) {
      continue;
    }
    // No bridge lands here, and no river runs through.
    const ground = groundOf(site);
    if (
      plan.anchors.some(({ angle }) => {
        const q = edge(angle);
        const [u, v] = toFlat(site, plan.x + cos(angle) * q, plan.y + sin(angle) * q);
        return near(ground, u, v, 90) || (strip && Math.abs(u) < half + 130 && v < 300);
      })
    ) {
      continue;
    }
    if (
      plan.routes.some((route) =>
        route.x.some(
          (x, i) =>
            i >= route.wet - 2 && near(ground, ...toFlat(site, x, route.y[i] as number), 170),
        ),
      )
    ) {
      continue;
    }
    if (strip) {
      const inner = Math.max(...strip.land.map((p) => p[1])) + site.front;
      site.out = Math.max(0, inner - water + 22);
      const land = strip.land.map((p) => onSite(site, p));
      site.low = Math.min(...land.map((p) => p[1]));
      if (port || site.out > 330 || !openSea(site, land, plan, plans)) continue;
      cost += site.out * 0.004;
      if (cost >= least) continue;
    }
    for (const p of plan.roads.shapes) {
      p.tag.forEach((tag, i) => {
        if (tag !== ROAD.highway) return;
        if (holds(ground, ...toFlat(site, p.x[i] as number, p.y[i] as number))) cost += 0.02;
      });
    }
    if (cost < least) {
      least = cost;
      best = site;
    }
  }
  return best;
}

/** Is there only water where the new land of a runway in the sea comes, and a bit round it? */
function openSea(site: Site, land: Point[], plan: Plan, plans: Plan[]): boolean {
  const n = land.length;
  for (let i = 0; i < n; i++) {
    const [a, b] = [land[i] as Point, land[(i + 1) % n] as Point];
    for (let t = 0; t < 1; t += 0.05) {
      const [x, y] = flat(site, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t);
      for (const other of plans) {
        const [dx, dy] = [x - other.x, y - other.y];
        const room = other === plan ? 12 : 130;
        const far = Math.sqrt(dx * dx + dy * dy);
        if (far < other.mean * 3 && far < radiusAt(other, atan2(dy, dx)) + room) return false;
      }
    }
  }
  return true;
}

/**
 * Keeps the map from bending under an airport. Around it the bends come back little by little. `bend`
 * is how far the map moves at most: the further, the longer that takes, or it would fold over a
 * narrow strait.
 */
export function flatten(warp: Warp, sites: Site[], bend: number): Warp {
  if (sites.length === 0) return warp;
  const FADE = Math.max(520, bend * 7);
  const fixed = sites.map((s) => {
    const [x, y] = flat(s, 0, s.deep / 2);
    const [wx, wy] = warp(x, y);
    return { s, dx: wx - x, dy: wy - y };
  });
  for (const { s, dx, dy } of fixed) [s.wx, s.wy] = [s.x + dx, s.y + dy];
  return (x, y) => {
    let [wx, wy] = warp(x, y);
    for (const { s, dx, dy } of fixed) {
      const [u, v] = toFlat(s, x, y);
      const a = Math.max(0, Math.abs(u) - s.half - 40);
      const b = Math.max(0, Math.abs(v - (s.low + s.deep) / 2) - (s.deep - s.low) / 2 - 40);
      const far = Math.sqrt(a * a + b * b);
      if (far >= FADE) continue;
      const t = 1 - far / FADE;
      const hold = t * t * (3 - 2 * t);
      wx += (x + dx - wx) * hold;
      wy += (y + dy - wy) * hold;
    }
    return [wx, wy];
  };
}

/** Marks the airport's own land while the city is cut up. No road has this tag. */
const OURS = 98;

/** Takes the airport out of the city. Returns what is left, and the airport as a shape of its own. */
export function cutOut(site: Site, shapes: Poly[], whole: Poly): { shapes: Poly[]; field: Poly } {
  const [first, last] = [site.edge[0] as Point, site.edge[site.edge.length - 1] as Point];
  const bent = bendy([[first[0], -500], ...site.edge, [last[0], -500]], 80);
  const points = bent.map(([u, v]) => flat(site, u, v));
  const line: CutLine = {
    x: points.map((p) => p[0]),
    y: points.map((p) => p[1]),
    left: points.map(() => ROAD.boulevard),
    right: points.map(() => ROAD.boulevard),
  };
  // Which side of the line is ours follows from the direction it runs in.
  const mark = (tag: number, other: number): CutLine => ({
    ...line,
    left: points.map(() => other),
    right: points.map(() => tag),
  });
  // The middle of the concrete always lies on the airport.
  const apron = (site.plan.aprons?.[0] ?? site.plan.outline).map((p) => onSite(site, p));
  const mean = (k: 0 | 1) => apron.reduce((sum, p) => sum + p[k], 0) / apron.length;
  const [mx, my] = flat(site, mean(0), mean(1));
  const own = split(whole, line).find((p) => holds(p, mx, my)) ?? whole;
  const rest = shapes.flatMap((p) => split(p, mark(OURS, ROAD.boulevard)));
  // A shape that never touched the line can still lie inside the airport.
  const ground: Poly = { x: bent.map((p) => p[0]), y: bent.map((p) => p[1]), tag: [] };
  return {
    shapes: rest.filter(
      (p) => !p.tag.includes(OURS) && !holds(ground, ...toFlat(site, ...spotIn(p))),
    ),
    field: own,
  };
}

/** Any spot that lies inside a shape. With deep dents its middle need not be one. */
function spotIn(p: Poly): Point {
  const n = p.x.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [ax, ay] = [p.x[i] as number, p.y[i] as number];
    const [ex, ey] = [(p.x[j] as number) - ax, (p.y[j] as number) - ay];
    const len = Math.sqrt(ex * ex + ey * ey);
    if (len < 20) continue;
    const spot: Point = [ax + ex / 2 - (ey / len) * 6, ay + ey / 2 + (ex / len) * 6];
    if (holds(p, ...spot)) return spot;
  }
  return centroid(p);
}

/** Puts up a building: its middle, which way its front looks, width, depth, height, design. */
export type Raise = (
  x: number,
  y: number,
  ux: number,
  uy: number,
  width: number,
  depth: number,
  height: number,
  design: string,
) => void;

/** From u and v to the finished map. */
export const onMap = (s: Site, u: number, v: number): Point => [
  s.wx + s.ux * u - s.uy * v,
  s.wy + s.uy * u + s.ux * v,
];

/**
 * The land inside the fence, and what is left between the fence and the coast road. The coast is
 * round and a runway is straight, so that can be a lot: it becomes a park.
 */
export function fenced(site: Site, land: Poly): { inside: Poly[]; outside: Poly[] } {
  const front = Math.min(...site.plan.outline.map((p) => p[1])) + site.front - 14;
  const [nx, ny] = [-site.uy, site.ux];
  const c = site.wx * nx + site.wy * ny + front;
  return {
    inside: cut(land, nx, ny, c, ROAD.none),
    outside: cut(land, -nx, -ny, -c + 4, ROAD.none),
  };
}

/** Where the name of the airport goes. */
export function middleOf(site: Site): Point {
  return onMap(site, 0, site.deep * 0.5);
}

/** Keeps boats, rocks and piers away from a runway in the sea and from its bridges. */
export function clearSea(site: Site, taken: Taken) {
  const { strip } = site.plan;
  if (!strip) return;
  const land = strip.land.map((p) => onSite(site, p));
  const [us, vs] = [land.map((p) => p[0]), land.map((p) => p[1])];
  for (let u = Math.min(...us) - 20; u <= Math.max(...us) + 20; u += 30) {
    for (let v = Math.min(...vs) - 20; v <= Math.max(...vs) + 20; v += 30) {
      taken.add(...onMap(site, u, v), 24);
    }
  }
  for (const bridge of strip.bridges) {
    const [a, b] = [onSite(site, bridge[0] as Spot), onSite(site, bridge[1] as Spot)];
    for (let t = 0; t <= 1; t += 0.04) {
      taken.add(...onMap(site, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t), 26);
    }
  }
}

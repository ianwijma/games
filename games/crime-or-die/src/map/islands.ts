/** Step 1 and 2: which islands there are, where they lie, their coast and the bridges. */
import { flatten, type Site, siteFor } from "./airport";
import { layShoreline, RAYS, type Shoreline, type Sides } from "./coast";
import { endOf, type FarPart, farPlans } from "./farislands";
import { planRoads, type RoadPlan } from "./mainroads";
import { atan2, clamp, cos, noise, Rng, ringNoise, sin, TAU, turn } from "./num";
import { emptyPoly } from "./poly";
import { isAt, overSea, planRailway } from "./railway";
import { type Route, routesFor } from "./rivers";
import { numberOf, type Settings } from "./settings";
import { type Hill, makeTerrain, planHill, wind } from "./terrain";
import { joinTowns, pickTowns, type Town } from "./towns";
import {
  BRIDGES,
  type Bridge,
  type BridgeKind,
  type Coast,
  ROAD,
  type Terrain,
  type Widths,
} from "./types";

/** A road from the centre to the coast at this angle, because a bridge lands there. */
export interface Anchor {
  angle: number;
  road: number;
}

/** `Sides`: where the port, the beach, the rich side, the poor side and the hills lie. */
export interface Plan extends Sides {
  index: number;
  name: string;
  x: number;
  y: number;
  coast: Shoreline;
  /** An islet is one zone all over, such as a rich side full of villas. -1 for a normal island. */
  theme: number;
  /** Average distance from the centre to the water. */
  mean: number;
  anchors: Anchor[];
  roads: RoadPlan;
  /** The river, the storm channel and the cutting of the railway. */
  routes: Route[];
  airport: Site | null;
  hill: Hill | null;
  /** A second city and towns, far from downtown. */
  towns: Town[];
  /** An island without a bridge: what is on it, and on which side the ferry lies, as an angle. See `farislands.ts`. */
  far?: { parts: FarPart[]; dock: number };
}

const TRAITS =
  "Ember Copper Low Rook Marrow Tallow Vesper Cinder Gull Pike Amber Harrow Quill Sable Wick Brine Flint Soot Orla Tarn".split(
    " ",
  );
const PLACES = "Island Point Reach Holm Sound Rock Bay Haven".split(" ");

export function islandName(rng: Rng, taken: Set<string>): string {
  for (let i = 0; i < 40; i++) {
    const name = `${TRAITS[rng.int(TRAITS.length)]} ${PLACES[rng.int(PLACES.length)]}`;
    if (!taken.has(name)) {
      taken.add(name);
      return name;
    }
  }
  const name = `Island ${taken.size + 1}`;
  taken.add(name);
  return name;
}

function rayAt(rays: ArrayLike<number>, angle: number): number {
  const t = (angle / TAU - Math.floor(angle / TAU)) * RAYS;
  const i = Math.floor(t);
  const a = rays[i % RAYS] as number;
  const b = rays[(i + 1) % RAYS] as number;
  return a + (b - a) * (t - i);
}

/** Distance from the centre to the water. */
export const radiusAt = (plan: Plan, angle: number): number => rayAt(plan.coast.water, angle);
/** Distance from the centre to the outer edge of the city, where the coast road runs. */
export const cityRadiusAt = (plan: Plan, angle: number): number => rayAt(plan.coast.road, angle);

/** What an islet can be, by zone number, with how often. */
const THEMES: [zone: number, often: number][] = [
  [2, 45],
  [4, 15],
  [6, 15],
  [8, 15],
  [5, 10],
];

function themeOf(seed: number, index: number): number {
  let roll = new Rng(seed, 15, index).next() * 100;
  for (const [zone, often] of THEMES) {
    roll -= often;
    if (roll < 0) return zone;
  }
  return 2;
}

/** `dock`: the side where a ferry comes in, for an island without a bridge. The coast is a straight wall there, in a shallow bay. */
export function shape(
  settings: Settings,
  seed: number,
  index: number,
  size: number,
  theme: number,
  dock?: number,
): Plan {
  const rng = new Rng(seed, 11, index);
  const same = settings["same-direction"] === true && theme < 0;
  // Islands that point the same way are all stretched as much as they may be.
  // An islet stays round enough for a street: a wild one gets pinched where its bridges meet.
  const tame = (name: string, most: number) =>
    Math.min(numberOf(settings, name), theme < 0 ? Infinity : most) / 100;
  const most = tame("coast-stretch", 34);
  const stretch = 1 - most * (same ? rng.range(0.85, 1) : rng.range(0.3, 1));
  const own = rng.range(0, TAU);
  const spin = same ? (numberOf(settings, "island-direction") / 360) * TAU + TAU / 4 : own;
  const lobes = Math.round(numberOf(settings, "coast-lobes"));
  const lobeSize = tame("coast-lobe-size", 13);
  const rough = tame("coast-roughness", 6);
  const bay = tame("harbour-depth", 18);
  const bayWidth = (numberOf(settings, "harbour-width") / 360) * TAU;
  const anywhere = rng.range(0, TAU);
  const bayAt = dock ?? sideOf(settings, "harbour-side") ?? anywhere;
  const waves: { k: number; w: number; phase: number }[] = [];
  let total = 0;
  for (let k = 2; k <= lobes; k++) {
    const w = rng.range(0.4, 1) / Math.sqrt(k);
    waves.push({ k, w, phase: rng.range(0, TAU) });
    total += w;
  }
  // Bays and points of about 2400, 900 and 330 metres, whatever the size of the island. None is
  // deeper than a quarter of its width, or the coast would be all spikes.
  const swells = ([2400, 900, 330] as const).map((metres, k) => ({
    corners: Math.round(clamp((size * 2.8) / metres, 4, RAYS / 4)),
    deep: Math.min(rough * 2 * ([0.5, 0.33, 0.17][k] as number), (metres * 0.5) / size),
    channel: 200 + 1000 * k + index,
  }));
  const radius = new Float64Array(RAYS);
  let x0 = 0;
  let x1 = 0;
  let y0 = 0;
  let y1 = 0;
  for (let i = 0; i < RAYS; i++) {
    const angle = (i / RAYS) * TAU;
    const c = cos(angle - spin) * stretch;
    const s = sin(angle - spin);
    let r = stretch / Math.sqrt(c * c + s * s);
    let lobe = 0;
    for (const wave of waves) lobe += sin(wave.k * angle + wave.phase) * wave.w;
    let edge = 0;
    for (const w of swells) edge += ringNoise(seed, w.channel, i / RAYS, w.corners) * w.deep;
    r *= Math.max(0.2, 1 + (lobeSize * lobe * 1.6) / total + edge);
    const b = turn(angle, bayAt) / bayWidth;
    if (b < 1) r *= 1 - bay * (1 - b * b) * (1 - b * b);
    radius[i] = r;
    x0 = Math.min(x0, r * cos(angle));
    x1 = Math.max(x1, r * cos(angle));
    y0 = Math.min(y0, r * sin(angle));
    y1 = Math.max(y1, r * sin(angle));
  }
  const scale = size / Math.max(x1 - x0, y1 - y0);
  for (let i = 0; i < RAYS; i++) radius[i] = (radius[i] as number) * scale;
  // Everything on an island is laid out from its city centre: roads, rivers and areas. So when that lies
  // somewhere else, the coast is measured again from there, and all of it follows.
  const place = theme < 0 ? cityPlace(settings, bayAt, new Rng(seed, 17, index)) : null;
  let working = bayAt;
  if (place !== null) {
    const away = numberOf(settings, "downtown-away") / 100;
    const far = rayAt(radius, place) * away;
    const [cx, cy] = [cos(place) * far, sin(place) * far];
    const bay = rayAt(radius, bayAt);
    working = atan2(sin(bayAt) * bay - cy, cos(bayAt) * bay - cx);
    radius.set(seenFrom(radius, cx, cy));
  }
  let mean = 0;
  for (let i = 0; i < RAYS; i++) mean += (radius[i] as number) / RAYS;
  const opposite = working + TAU / 2 + rng.range(-0.6, 0.6);
  const leisure = sideOf(settings, "beach-side") ?? opposite;
  const side = rng.next() < 0.5 ? 1 : -1;
  const sides: Sides = {
    working,
    leisure,
    rich: leisure + side * rng.range(0.2, 0.9),
    poor: working - side * rng.range(0.5, 1),
    hills: working + side * rng.range(1.3, 1.9),
    ...(dock !== undefined && { dock: true }),
  };
  const coast = layShoreline(settings, seed, index, radius, mean, sides, theme);
  const roads: RoadPlan = { kind: "none", shapes: [], whole: emptyPoly(), loop: 0 };
  const later = { anchors: [], roads, routes: [], airport: null, hill: null, towns: [] };
  return { ...sides, index, name: "", x: 0, y: 0, coast, theme, mean, ...later };
}

/**
 * On which side of an island the city centre lies, as an angle, or null for the middle. Cities mostly begin
 * where ships can land, so more often than not it is on the side of the harbour.
 */
function cityPlace(settings: Settings, harbour: number, rng: Rng): number | null {
  const chosen = String(settings["downtown-place"]);
  if (chosen === "centre") return null;
  if (chosen === "harbour") return harbour;
  const side = sideOf(settings, "downtown-place");
  if (side !== null) return side;
  const roll = rng.next();
  if (roll < 0.15) return null;
  return roll < 0.65 ? harbour + rng.range(-0.7, 0.7) : rng.range(0, TAU);
}

/**
 * The same coast, measured from another spot on the island. Where a bay hides behind a point seen from
 * there, the point wins: the bay is filled up.
 */
function seenFrom(radius: Float64Array, cx: number, cy: number): Float64Array {
  const out = new Float64Array(RAYS);
  const spot = (i: number) => {
    const angle = (i / RAYS) * TAU;
    const r = radius[i % RAYS] as number;
    return [cos(angle) * r - cx, sin(angle) * r - cy] as const;
  };
  for (let i = 0; i < RAYS; i++) {
    const [ax, ay] = spot(i);
    const [bx, by] = spot(i + 1);
    const from = atan2(ay, ax);
    let wide = atan2(by, bx) - from;
    if (wide > TAU / 2) wide -= TAU;
    if (wide < -TAU / 2) wide += TAU;
    const [first, last] = [Math.min(from, from + wide), Math.max(from, from + wide)];
    for (let k = Math.ceil((first / TAU) * RAYS); k <= Math.floor((last / TAU) * RAYS); k++) {
      const [ux, uy] = [cos((k / RAYS) * TAU), sin((k / RAYS) * TAU)];
      // Where the ray crosses this piece of coast.
      const [ex, ey] = [bx - ax, by - ay];
      const cross = ux * ey - uy * ex;
      const far =
        Math.abs(cross) < 1e-9 ? Math.sqrt(ax * ax + ay * ay) : (ax * ey - ay * ex) / cross;
      const n = ((k % RAYS) + RAYS) % RAYS;
      if (far > (out[n] as number)) out[n] = far;
    }
  }
  return out;
}

/** East is 0 and south is a quarter turn, because y runs south. */
const COMPASS = ["east", "south", "west", "north"];

/** A side of the island someone chose, as an angle. Null: roll for it. */
function sideOf(settings: Settings, name: string): number | null {
  const k = COMPASS.indexOf(String(settings[name]));
  return k < 0 ? null : (k * TAU) / 4;
}

/** From the city centre to the furthest coast. */
function widest(p: Plan): number {
  let most = 0;
  for (let k = 0; k < 24; k++) most = Math.max(most, radiusAt(p, (k / 24) * TAU));
  return most;
}

/**
 * The narrowest water between island `b` and island `a`, if `a` lay at x, y. Stretched islands can
 * come closer to each other than on the line between their centres.
 */
function waterBetween(a: Plan, x: number, y: number, b: Plan): number {
  const way = atan2(b.y - y, b.x - x);
  let least = Infinity;
  // Far round, because a city centre can lie close to one coast, and then the rest sticks out sideways.
  for (let k = -24; k <= 24; k++) {
    const angle = way + k * 0.1;
    const r = radiusAt(a, angle);
    const [dx, dy] = [x + cos(angle) * r - b.x, y + sin(angle) * r - b.y];
    least = Math.min(least, Math.sqrt(dx * dx + dy * dy) - radiusAt(b, atan2(dy, dx)));
  }
  return least;
}

/**
 * Puts every island next to one that is already there: round the main island, or in a row. Islets
 * come last and lie in the straits between the others.
 */
function place(settings: Settings, plans: Plan[], water: number, seed: number): [number, number][] {
  const links: [number, number][] = [];
  const hub = plans[0] as Plan;
  const layout = settings["island-layout"];
  const lane = (numberOf(settings, "island-row-direction") / 360) * TAU;
  const bend = numberOf(settings, "road-bend");
  const wide = plans.map(widest);
  for (let i = 1; i < plans.length; i++) {
    const me = plans[i] as Plan;
    const islet = me.theme >= 0;
    const strait = islet ? Math.max(water * 0.3, 60) : water;
    const rng = new Rng(seed, 12, i);
    let best = Infinity;
    let parent = 0;
    /** Tries one spot next to island `p`, or `more` metres further out. */
    const consider = (p: number, angle: number, more = 0) => {
      const them = plans[p] as Plan;
      const d = radiusAt(them, angle) + radiusAt(me, angle + TAU / 2) + strait + more;
      let x = them.x + cos(angle) * d;
      let y = them.y + sin(angle) * d;
      // The map still bends after this, so a strait needs some water to spare.
      const least = Math.min(strait * 0.75, strait * 0.4 + bend * 0.7);
      let short = least - waterBetween(me, x, y, them);
      for (let k = 0; k < 8 && short > 0; k++) {
        [x, y] = [x + cos(angle) * (short + 20), y + sin(angle) * (short + 20)];
        short = least - waterBetween(me, x, y, them);
      }
      if (short > 0) return;
      const gaps: number[] = [];
      for (let q = 0; q < i; q++) {
        if (q === p) continue;
        const other = plans[q] as Plan;
        const dx = x - other.x;
        const dy = y - other.y;
        const at = atan2(dy, dx);
        const reach = radiusAt(other, at) + radiusAt(me, at + TAU / 2);
        const gap = Math.sqrt(dx * dx + dy * dy) - reach;
        if (gap < reach * (islet ? 0.02 : 0.08) + strait * 0.8) return;
        // A city centre can lie close to one coast, so the far side of the island counts here too.
        const most = (wide[i] as number) + (wide[q] as number) + least;
        const close = Math.sqrt(dx * dx + dy * dy) < most;
        if (close && waterBetween(me, x, y, other) < least) return;
        if (other.theme < 0) gaps.push(gap);
      }
      // Beside a main bridge, not under it.
      for (const [a, b] of islet ? links : []) {
        const [from, to] = [plans[a] as Plan, plans[b] as Plan];
        const [ex, ey] = [to.x - from.x, to.y - from.y];
        const long = Math.sqrt(ex * ex + ey * ey) || 1;
        const along = ((x - from.x) * ex + (y - from.y) * ey) / long;
        const off = Math.abs((x - from.x) * ey - (y - from.y) * ex) / long;
        if (along > 0 && along < long && off < me.mean * 1.15 + 60) return;
      }
      let score = Math.sqrt((x - hub.x) * (x - hub.x) + (y - hub.y) * (y - hub.y));
      score += rng.range(0, 0.35) * hub.mean + (p === 0 ? 0 : hub.mean * 0.5);
      // Between two big islands an islet is a stepping stone.
      if (islet) score = score * 0.25 + Math.min(...gaps, water * 6);
      // A bridge does not land in the middle of a harbour bay.
      if (turn(angle, them.working) < 0.45) score += hub.mean;
      if (turn(angle + TAU / 2, me.working) < 0.45) score += hub.mean;
      if (score >= best) return;
      best = score;
      parent = p;
      me.x = x;
      me.y = y;
    };
    if (layout !== "around" && !islet) {
      // A row grows to both sides of the main island, a chain only to one.
      const [p, way] =
        layout === "chain" ? [i - 1, lane] : [Math.max(0, i - 2), i % 2 ? lane : lane + TAU / 2];
      consider(p, way + rng.range(-0.1, 0.1));
    }
    // No room next to anything: then a bit further out.
    for (let out = 0; best === Infinity && out < 40; out++) {
      const turns = i < 40 ? 36 : 18;
      const start = rng.range(0, TAU);
      for (let t = 0; t < Math.min(i, 14); t++) {
        const p = i <= 14 ? t : rng.int(i);
        for (let k = 0; k < turns; k++) consider(p, start + (k / turns) * TAU, out * me.mean);
      }
    }
    links.push([parent, i]);
  }
  return links;
}

/** An anchor near this angle, or a new one. Roads a hair apart would make useless splinters. */
function anchorAt(plan: Plan, angle: number, road: number): Anchor {
  for (const a of plan.anchors) {
    if (turn(a.angle, angle) < 0.09) {
      a.road = Math.min(a.road, road);
      return a;
    }
  }
  const made = { angle: angle - TAU * Math.floor(angle / TAU), road };
  plan.anchors.push(made);
  return made;
}

interface Crossing {
  a: Plan;
  b: Plan;
  from: Anchor;
  to: Anchor;
  road: number;
}

/** Does a bridge from `a` at one angle to `b` at another run over an island that has no part in it? */
function overLand(a: Plan, from: number, b: Plan, to: number, all: Plan[]): boolean {
  const end = (p: Plan, angle: number) => {
    const r = radiusAt(p, angle);
    return [p.x + cos(angle) * r, p.y + sin(angle) * r] as const;
  };
  const [ax, ay] = end(a, from);
  const [bx, by] = end(b, to);
  const steps = clamp(Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay)) / 60), 2, 200);
  for (const p of all) {
    if (p === a || p === b) continue;
    for (let k = 0; k <= steps; k++) {
      const x = ax + ((bx - ax) * k) / steps - p.x;
      const y = ay + ((by - ay) * k) / steps - p.y;
      const d = Math.sqrt(x * x + y * y);
      if (d < p.mean * 3 && d < radiusAt(p, atan2(y, x)) + 45) return true;
    }
  }
  return false;
}

/** Metres from the railway to a bridge, at least. They run side by side, and never cross. */
const BESIDE = 85;
/** Whether one of these spots lies too close to a bridge. */
function underBridge(spots: readonly (readonly [number, number])[], c: Crossing): boolean {
  const end = (p: Plan, { angle }: Anchor): [number, number] => {
    const r = cityRadiusAt(p, angle);
    return [p.x + cos(angle) * r, p.y + sin(angle) * r];
  };
  const [[ax, ay], [bx, by]] = [end(c.a, c.from), end(c.b, c.to)];
  const [ex, ey] = [bx - ax, by - ay];
  const long = ex * ex + ey * ey || 1;
  return spots.some(([x, y]) => {
    const t = clamp(((x - ax) * ex + (y - ay) * ey) / long, 0, 1);
    const [dx, dy] = [ax + ex * t - x, ay + ey * t - y];
    return dx * dx + dy * dy < BESIDE * BESIDE;
  });
}

/** The first bridge of a `sure` link always comes, or part of the map could not be reached. */
function link(a: Plan, b: Plan, count: number, sure: boolean, all: Plan[], out: Crossing[]) {
  const angle = atan2(b.y - a.y, b.x - a.x);
  for (let k = 0; k < count; k++) {
    // 0, 1, -1, 2, -2…: the first one on the straight line between the centres.
    const step = Math.floor((k + 1) / 2) * (k % 2 === 1 ? 1 : -1);
    const da = clamp(step * 0.3, -1.2, 1.2);
    const db = clamp((da * a.mean) / b.mean, -1.2, 1.2);
    if ((k > 0 || !sure) && overLand(a, angle + da, b, angle + TAU / 2 - db, all)) continue;
    const quiet = a.theme >= 0 || b.theme >= 0;
    const road = k === 0 && !quiet ? ROAD.highway : ROAD.boulevard;
    out.push({
      a,
      b,
      from: anchorAt(a, angle + da, road),
      to: anchorAt(b, angle + TAU / 2 - db, road),
      road,
    });
  }
}

/** Bends the whole map a little, the same way everywhere, so long straight lines become curves. */
export type Warp = (x: number, y: number) => [number, number];

export function makeWarp(settings: Settings, seed: number): Warp {
  const cell = numberOf(settings, "road-bend-length");
  // More than this and the map would fold over itself.
  const size = Math.min(numberOf(settings, "road-bend"), cell * 0.3);
  if (size === 0) return (x, y) => [x, y];
  return (x, y) => [x + noise(seed, 31, x, y, cell) * size, y + noise(seed, 32, x, y, cell) * size];
}

export interface Layout {
  plans: Plan[];
  coasts: Coast[];
  bridges: Bridge[];
  /** How the map is bent, with the airports left straight and more bends in the hills. */
  warp: Warp;
  /** The hills of the islands with a bridge. `whole`: with those of the others too. */
  terrain: Terrain;
  whole: Terrain;
  /** The railway: which islands it joins, and its way over the sea from the one to the other. */
  rails: { from: number; to: number; sea: (readonly [number, number])[] } | null;
}

/** Where the water of a route leaves the island, as angles seen from the centre. */
function mouthsOf(plan: Plan, r: Route): number[] {
  const at = (i: number) => atan2((r.y[i] as number) - plan.y, (r.x[i] as number) - plan.x);
  const out = [at(Math.min(r.coast + 1, r.x.length - 1))];
  if (r.wet === 0) out.push(at(2));
  return out;
}

export function layIslands(
  settings: Settings,
  seeds: { coast: number; roads: number; hills: number },
  bent: Warp,
  widths: Widths,
): Layout {
  const seed = seeds.coast;
  const big = Math.round(numberOf(settings, "island-count"));
  const count = big + Math.round(numberOf(settings, "islet-count"));
  const tiny = numberOf(settings, "islet-size") * 1000;
  const rng = new Rng(seed, 10);
  const lo = numberOf(settings, "island-size-min") * 1000;
  const hi = Math.max(lo, numberOf(settings, "island-size-max") * 1000);
  const taken = new Set<string>();
  const plans: Plan[] = [];
  for (let i = 0; i < count; i++) {
    const size = i === 0 ? numberOf(settings, "hub-size") * 1000 : rng.range(lo, hi);
    const plan =
      i < big
        ? shape(settings, seed, i, size, -1)
        : shape(settings, seed, i, tiny * rng.range(0.75, 1.3), themeOf(seed, i));
    plan.name = islandName(rng, taken);
    plans.push(plan);
  }
  const water = numberOf(settings, "water-between");
  const links = place(settings, plans, water, seed);
  const crossings: Crossing[] = [];
  const perLink = Math.round(numberOf(settings, "bridges-per-link"));
  for (const [a, b] of links) {
    const islet = b >= big;
    const many = islet ? Math.min(1, perLink) : perLink;
    link(plans[a] as Plan, plans[b] as Plan, many, true, plans, crossings);
  }
  if (perLink > 0) {
    const linked = new Set(links.map(([a, b]) => a * 1000 + b));
    for (let a = 0; a < count; a++) {
      for (let b = a + 1; b < count; b++) {
        if (linked.has(a * 1000 + b)) continue;
        const p = plans[a] as Plan;
        const q = plans[b] as Plan;
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        const at = atan2(dy, dx);
        const gap = Math.sqrt(dx * dx + dy * dy) - radiusAt(p, at) - radiusAt(q, at + TAU / 2);
        const islets = (a >= big ? 1 : 0) + (b >= big ? 1 : 0);
        if (gap < water * (islets === 0 ? 1.7 : islets === 1 ? 0.9 : 0.5)) {
          link(p, q, 1, false, plans, crossings);
        }
      }
    }
  }

  for (const plan of plans) {
    plan.roads = planRoads(settings, plan, seeds.roads);
    plan.routes = routesFor(settings, plan, plan.roads, seeds.roads, widths);
    // After the rivers, so no town lies in the water. Before the airport and the hills: they stay away.
    plan.towns = pickTowns(settings, plan, seeds.roads);
    joinTowns(settings, plan);
  }
  // The main island gets the first airport. The next one goes to the biggest island that is left.
  const order = plans
    .filter((p) => p.theme < 0)
    .sort((a, b) => (a.index === 0 ? -1 : b.index === 0 ? 1 : b.mean - a.mean));
  let airports = Math.round(numberOf(settings, "airports"));
  for (const plan of order) {
    if (airports <= 0) break;
    const dice = new Rng(seeds.roads, 70, plan.index);
    plan.airport = siteFor(settings, plan, plans, plan.index > 0, dice);
    if (plan.airport) airports--;
  }
  // After all of those, so they stay where they are, and it finds a way round them.
  const railway = planRailway(
    settings,
    plans,
    links,
    (spots, own) =>
      !spots.some((s) => plans.some((p) => !own.includes(p) && isAt(p, s, 60))) &&
      !crossings.some((c) => underBridge(spots, c)),
    seeds.roads,
    widths,
  );
  // Those without a bridge come last. So nothing above knows of them, and all of it is the same without them.
  const lanes = crossings.map((c) => [endOf(c.a, c.from.angle), endOf(c.b, c.to.angle)]);
  const rail = railway ? [overSea(railway, (x, y) => [x, y])] : [];
  plans.push(...farPlans(settings, plans, [...lanes, ...rail], seed, taken));
  for (const plan of plans) plan.hill = planHill(settings, plan, seeds.hills);
  const warp = flatten(
    wind(settings, bent, plans, seeds.hills),
    plans.flatMap((p) => (p.airport ? [p.airport] : [])),
    numberOf(settings, "road-bend"),
  );
  const { own: terrain, whole } = makeTerrain(settings, plans, warp, seeds.hills);

  const coasts = plans.map((plan): Coast => {
    const { coast } = plan;
    // Every ray is a point, but small islands need fewer.
    const step = plan.mean > 1200 ? 1 : plan.mean > 500 ? 2 : 4;
    const points = RAYS / step;
    const shore = new Float32Array(points * 2);
    const city = new Float32Array(points * 2);
    const shoreKind = new Uint8Array(points);
    const [sand, rock, drop] = [coast.sand, coast.rock, coast.drop].map((all) =>
      Float32Array.from({ length: points }, (_, i) => all[i * step] as number),
    ) as [Float32Array, Float32Array, Float32Array];
    for (let i = 0; i < points; i++) {
      const angle = (i / points) * TAU;
      const c = cos(angle);
      const s = sin(angle);
      const r = coast.water[i * step] as number;
      // The blocks end in the middle of the coast road; the other half of that road is outside them.
      const road = coast.road[i * step] as number;
      const inner = Math.min(r - 0.5, road + (widths[ROAD.avenue] as number) / 2);
      const [x, y] = warp(plan.x + c * r, plan.y + s * r);
      const [cx, cy] = warp(plan.x + c * inner, plan.y + s * inner);
      shore[i * 2] = x;
      shore[i * 2 + 1] = y;
      city[i * 2] = cx;
      city[i * 2 + 1] = cy;
      shoreKind[i] = coast.kind[i * step] as number;
    }
    // The whole map is bent a little, but a quay is built straight.
    const quays = coast.quays.map(([a, b]): [number, number] => [a / step, b / step]);
    for (const [a, b] of quays) {
      const count = (b - a + points) % points;
      const at = (i: number) => {
        const angle = (i / points) * TAU;
        const r = coast.water[(i % points) * step] as number;
        return [cos(angle) * r, sin(angle) * r] as const;
      };
      const [ax, ay] = at(a);
      const [bx, by] = at(a + count);
      const long = (bx - ax) * (bx - ax) + (by - ay) * (by - ay) || 1;
      const [sx, sy] = [shore[a * 2] as number, shore[a * 2 + 1] as number];
      const [ex, ey] = [(shore[b * 2] as number) - sx, (shore[b * 2 + 1] as number) - sy];
      for (let k = 1; k < count; k++) {
        const [px, py] = at(a + k);
        const t = ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / long;
        const i = (a + k) % points;
        shore[i * 2] = sx + ex * t;
        shore[i * 2 + 1] = sy + ey * t;
      }
    }
    // Bending the map makes the strip along the water narrower in places. The sand gives way there.
    for (let i = 0; i < points; i++) {
      const dx = (shore[i * 2] as number) - (city[i * 2] as number);
      const dy = (shore[i * 2 + 1] as number) - (city[i * 2 + 1] as number);
      const room = Math.max(0, Math.sqrt(dx * dx + dy * dy) - 7.5);
      const both = (sand[i] as number) + (rock[i] as number);
      if (both <= room) continue;
      sand[i] = ((sand[i] as number) * room) / both;
      rock[i] = ((rock[i] as number) * room) / both;
    }
    const { index, name, theme, x, y, far } = plan;
    const groynes = coast.groynes.map((ray) => Math.round(ray / step) % points);
    // A river that comes out in the harbour leaves a quay on both sides of its mouth.
    const parts = plan.routes.flatMap((r) =>
      mouthsOf(plan, r).map((angle) => {
        const room = (r.half[r.half.length - 1] as number) + 14;
        const wide = Math.ceil((room / plan.mean / TAU) * points);
        return { ray: Math.round((angle / TAU - Math.floor(angle / TAU)) * points), wide };
      }),
    );
    const open = quays.flatMap(([a, b]) => {
      let left: [number, number][] = [[a, b]];
      for (const { ray, wide } of parts) {
        left = left.flatMap(([from, to]): [number, number][] => {
          const long = (to - from + points) % points;
          // Counted from the start of this quay; a mouth just before it is less than 0.
          let at = (ray - from + points) % points;
          if (at > (points + long) / 2) at -= points;
          if (at + wide <= 0 || at - wide >= long) return [[from, to]];
          const rest: [number, number][] = [];
          if (at - wide > 4) rest.push([from, (from + at - wide) % points]);
          if (at + wide < long - 4) rest.push([(from + at + wide) % points, to]);
          return rest;
        });
      }
      return left;
    });
    const edge = { shore, shoreKind, city, sand, rock, drop, quays: open, groynes };
    if (!far) return { index, name, theme, x, y, ...edge };
    const dock = Math.round((far.dock / TAU) * points) % points;
    return { index, name, theme, x, y, ...edge, far: { parts: far.parts, dock } };
  });

  const half = numberOf(settings, "bridge-width") / 2;
  const wanted = BRIDGES.find((k) => k === settings["bridge-design"]);
  const design = new Rng(seed, 14);
  /** What the bridges before this one are, so neighbours differ. */
  const used: BridgeKind[] = [];
  const bridges = crossings.map((c): Bridge => {
    const { line, span } = bridge(c, half, warp, widths);
    // The road decides what fits: a highway gets a big one, and nobody hangs a short gap on cables.
    const fits = BRIDGES.filter((k) => {
      const [road, least] = BRIDGE_FITS[k];
      return road.includes(c.road) && span >= least && !used.slice(-2).includes(k);
    });
    const kind = wanted ?? fits[design.int(fits.length)] ?? "causeway";
    used.push(kind);
    return { kind, from: c.a.index, to: c.b.index, line, road: c.road };
  });
  const rails = railway && {
    from: railway.ends[0].index,
    to: railway.ends[1].index,
    sea: overSea(railway, warp),
  };
  return { plans, coasts, bridges, warp, terrain, whole, rails };
}

/** Per kind of bridge: the roads that use it, and the shortest gap in metres it makes sense for. */
const BRIDGE_FITS: Record<BridgeKind, [number[], number]> = {
  suspension: [[ROAD.highway], 500],
  "cable-stayed": [[ROAD.highway], 350],
  arch: [[ROAD.highway, ROAD.boulevard], 250],
  truss: [[ROAD.highway, ROAD.boulevard], 100],
  lift: [[ROAD.boulevard], 150],
  causeway: [[ROAD.boulevard], 0],
};

/** A smooth line that leaves both islands straight on from the road that ends at the coast there. */
function bridge(c: Crossing, half: number, warp: Warp, widths: Widths) {
  const end = (plan: Plan, angle: number) => {
    const at = (r: number) => warp(plan.x + cos(angle) * r, plan.y + sin(angle) * r);
    const road = cityRadiusAt(plan, angle);
    const [x, y] = at(road);
    const [sx, sy] = at(Math.max(road, radiusAt(plan, angle)));
    const [ix, iy] = at(road - 40);
    const len = Math.sqrt((x - ix) * (x - ix) + (y - iy) * (y - iy));
    return { x, y, sx, sy, dx: (x - ix) / len, dy: (y - iy) / len };
  };
  const a = end(c.a, c.from.angle);
  const b = end(c.b, c.to.angle);
  const span = Math.sqrt((b.sx - a.sx) * (b.sx - a.sx) + (b.sy - a.sy) * (b.sy - a.sy));
  const pull = span * 0.8;
  const roadHalf = (widths[c.road] as number) / 2;
  const line = [a.x, a.y, roadHalf];
  const steps = clamp(Math.round(span / 40), 6, 400);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = t * t * (3 - 2 * t);
    const from = t * (1 - t) * (1 - t) * pull;
    const to = t * t * (1 - t) * pull;
    // As wide as the road at both ends, and its own width over the water.
    const over = clamp((Math.min(t, 1 - t) * span) / 120, 0, 1);
    line.push(
      a.sx + (b.sx - a.sx) * u + a.dx * from + b.dx * to,
      a.sy + (b.sy - a.sy) * u + a.dy * from + b.dy * to,
      roadHalf + (half - roadHalf) * over,
    );
  }
  line.push(b.x, b.y, roadHalf);
  return { line: Float32Array.from(line), span };
}

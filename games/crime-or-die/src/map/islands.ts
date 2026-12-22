/** Step 1 and 2: which islands there are, where they lie, their coast and the bridges. */
import { atan2, clamp, cos, noise, Rng, ringNoise, sin, TAU, turn } from "./num";
import { numberOf, type Settings } from "./settings";
import {
  BRIDGES,
  type Bridge,
  type BridgeKind,
  type Coast,
  ROAD,
  SHORE,
  type Widths,
} from "./types";

/** Directions in which the coast is measured, evenly round the island. */
const RAYS = 720;

/** A road from the centre to the coast at this angle, because a bridge lands there. */
export interface Anchor {
  angle: number;
  road: number;
}

export interface Plan {
  index: number;
  name: string;
  x: number;
  y: number;
  /** Distance from the centre to the water, per direction. */
  radius: Float64Array;
  mean: number;
  /** Where the port, the beach, the rich side, the poor side and the hills lie. */
  working: number;
  leisure: number;
  rich: number;
  poor: number;
  hills: number;
  anchors: Anchor[];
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

export function radiusAt(plan: Plan, angle: number): number {
  const t = (angle / TAU - Math.floor(angle / TAU)) * RAYS;
  const i = Math.floor(t);
  const a = plan.radius[i % RAYS] as number;
  const b = plan.radius[(i + 1) % RAYS] as number;
  return a + (b - a) * (t - i);
}

/** Distance from the centre to the outer edge of the city: the coast without the beach. */
export function cityRadiusAt(plan: Plan, angle: number, beach: number): number {
  const r = radiusAt(plan, angle);
  return Math.max(r - beach, r * 0.5);
}

function shape(settings: Settings, seed: number, index: number, size: number): Plan {
  const rng = new Rng(seed, 11, index);
  const stretch = 1 - (numberOf(settings, "coast-stretch") / 100) * rng.range(0.3, 1);
  const spin = rng.range(0, TAU);
  const lobes = Math.round(numberOf(settings, "coast-lobes"));
  const lobeSize = numberOf(settings, "coast-lobe-size") / 100;
  const rough = numberOf(settings, "coast-roughness") / 100;
  const bay = numberOf(settings, "harbour-depth") / 100;
  const bayWidth = (numberOf(settings, "harbour-width") / 360) * TAU;
  const working = rng.range(0, TAU);
  const waves: { k: number; w: number; phase: number }[] = [];
  let total = 0;
  for (let k = 2; k <= lobes; k++) {
    const w = rng.range(0.4, 1) / Math.sqrt(k);
    waves.push({ k, w, phase: rng.range(0, TAU) });
    total += w;
  }
  // Bumps of about 700, 280 and 120 metres, whatever the size of the island.
  const bumps = (metres: number) => Math.round(clamp((size * 2.8) / metres, 5, RAYS / 4));
  const [wide, medium, fine] = [bumps(700), bumps(280), bumps(120)] as const;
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
    const t = i / RAYS;
    const edge =
      ringNoise(seed, 200 + index, t, wide) * 0.55 +
      ringNoise(seed, 1200 + index, t, medium) * 0.3 +
      ringNoise(seed, 2200 + index, t, fine) * 0.15;
    r *= Math.max(0.2, 1 + (lobeSize * lobe * 1.6) / total + rough * edge * 2);
    const b = turn(angle, working) / bayWidth;
    if (b < 1) r *= 1 - bay * (1 - b * b) * (1 - b * b);
    radius[i] = r;
    x0 = Math.min(x0, r * cos(angle));
    x1 = Math.max(x1, r * cos(angle));
    y0 = Math.min(y0, r * sin(angle));
    y1 = Math.max(y1, r * sin(angle));
  }
  const scale = size / Math.max(x1 - x0, y1 - y0);
  let mean = 0;
  for (let i = 0; i < RAYS; i++) {
    radius[i] = (radius[i] as number) * scale;
    mean += (radius[i] as number) / RAYS;
  }
  const leisure = working + TAU / 2 + rng.range(-0.6, 0.6);
  const side = rng.next() < 0.5 ? 1 : -1;
  return {
    index,
    name: "",
    x: 0,
    y: 0,
    radius,
    mean,
    working,
    leisure,
    rich: leisure + side * rng.range(0.2, 0.9),
    poor: working - side * rng.range(0.5, 1),
    hills: working + side * rng.range(1.3, 1.9),
    anchors: [],
  };
}

/** Puts every island next to one that is already there, as close to the main island as it fits. */
function place(plans: Plan[], water: number, seed: number): [number, number][] {
  const links: [number, number][] = [];
  const hub = plans[0] as Plan;
  for (let i = 1; i < plans.length; i++) {
    const me = plans[i] as Plan;
    const rng = new Rng(seed, 12, i);
    let best = Infinity;
    let parent = 0;
    const tries = Math.min(i, 14);
    const turns = i < 40 ? 36 : 18;
    const start = rng.range(0, TAU);
    for (let t = 0; t < tries; t++) {
      const p = i <= 14 ? t : rng.int(i);
      const them = plans[p] as Plan;
      for (let k = 0; k < turns; k++) {
        const angle = start + (k / turns) * TAU;
        const d = radiusAt(them, angle) + radiusAt(me, angle + TAU / 2) + water;
        const x = them.x + cos(angle) * d;
        const y = them.y + sin(angle) * d;
        let free = true;
        for (let q = 0; q < i && free; q++) {
          if (q === p) continue;
          const other = plans[q] as Plan;
          const dx = x - other.x;
          const dy = y - other.y;
          const gap = Math.sqrt(dx * dx + dy * dy);
          const at = atan2(dy, dx);
          free = gap > (radiusAt(other, at) + radiusAt(me, at + TAU / 2)) * 1.08 + water * 0.8;
        }
        if (!free) continue;
        let score = Math.sqrt((x - hub.x) * (x - hub.x) + (y - hub.y) * (y - hub.y));
        score += rng.range(0, 0.35) * hub.mean + (p === 0 ? 0 : hub.mean * 0.5);
        // A bridge does not land in the middle of a harbour bay.
        if (turn(angle, them.working) < 0.45) score += hub.mean;
        if (turn(angle + TAU / 2, me.working) < 0.45) score += hub.mean;
        if (score < best) {
          best = score;
          parent = p;
          me.x = x;
          me.y = y;
        }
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

function link(a: Plan, b: Plan, count: number, out: Crossing[]) {
  const angle = atan2(b.y - a.y, b.x - a.x);
  for (let k = 0; k < count; k++) {
    // 0, 1, -1, 2, -2…: the first one on the straight line between the centres.
    const step = Math.floor((k + 1) / 2) * (k % 2 === 1 ? 1 : -1);
    const da = clamp(step * 0.3, -1.2, 1.2);
    const db = clamp((da * a.mean) / b.mean, -1.2, 1.2);
    const road = k === 0 ? ROAD.highway : ROAD.boulevard;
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
}

export function layIslands(settings: Settings, seed: number, warp: Warp, widths: Widths): Layout {
  const count = Math.round(numberOf(settings, "island-count"));
  const rng = new Rng(seed, 10);
  const lo = numberOf(settings, "island-size-min") * 1000;
  const hi = Math.max(lo, numberOf(settings, "island-size-max") * 1000);
  const taken = new Set<string>();
  const plans: Plan[] = [];
  for (let i = 0; i < count; i++) {
    const size = i === 0 ? numberOf(settings, "hub-size") * 1000 : rng.range(lo, hi);
    const plan = shape(settings, seed, i, size);
    plan.name = islandName(rng, taken);
    plans.push(plan);
  }
  const water = numberOf(settings, "water-between");
  const links = place(plans, water, seed);
  const crossings: Crossing[] = [];
  const perLink = Math.round(numberOf(settings, "bridges-per-link"));
  for (const [a, b] of links) link(plans[a] as Plan, plans[b] as Plan, perLink, crossings);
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
        if (gap < water * 1.7) link(p, q, 1, crossings);
      }
    }
  }

  const beach = numberOf(settings, "beach-width");
  const coasts = plans.map((plan): Coast => {
    const points = Math.round(clamp((plan.mean * TAU) / 35, 64, 4000));
    const shore = new Float32Array(points * 2);
    const city = new Float32Array(points * 2);
    const shoreKind = new Uint8Array(points);
    for (let i = 0; i < points; i++) {
      const angle = (i / points) * TAU;
      const c = cos(angle);
      const s = sin(angle);
      const r = radiusAt(plan, angle);
      // The blocks end in the middle of the coast road; the other half of that road is outside them.
      const inner = Math.min(
        r,
        cityRadiusAt(plan, angle, beach) + (widths[ROAD.avenue] as number) / 2,
      );
      const [x, y] = warp(plan.x + c * r, plan.y + s * r);
      const [cx, cy] = warp(plan.x + c * inner, plan.y + s * inner);
      shore[i * 2] = x;
      shore[i * 2 + 1] = y;
      city[i * 2] = cx;
      city[i * 2 + 1] = cy;
      shoreKind[i] =
        turn(angle, plan.working) < 0.75
          ? SHORE.quay
          : turn(angle, plan.leisure) < 0.85
            ? SHORE.sand
            : SHORE.grass;
    }
    return { index: plan.index, name: plan.name, x: plan.x, y: plan.y, shore, shoreKind, city };
  });

  const half = numberOf(settings, "bridge-width") / 2;
  const wanted = BRIDGES.find((k) => k === settings["bridge-design"]);
  const design = new Rng(seed, 14);
  /** What the bridges before this one are, so neighbours differ. */
  const used: BridgeKind[] = [];
  const bridges = crossings.map((c): Bridge => {
    const { line, span } = bridge(c, beach, half, warp, widths);
    // The road decides what fits: a highway gets a big one, and nobody hangs a short gap on cables.
    const fits = BRIDGES.filter((k) => {
      const [road, least] = BRIDGE_FITS[k];
      return road.includes(c.road) && span >= least && !used.slice(-2).includes(k);
    });
    const kind = wanted ?? fits[design.int(fits.length)] ?? "causeway";
    used.push(kind);
    return { kind, from: c.a.index, to: c.b.index, line, road: c.road };
  });
  return { plans, coasts, bridges };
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
function bridge(c: Crossing, beach: number, half: number, warp: Warp, widths: Widths) {
  const end = (plan: Plan, angle: number) => {
    const at = (r: number) => warp(plan.x + cos(angle) * r, plan.y + sin(angle) * r);
    const road = cityRadiusAt(plan, angle, beach);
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

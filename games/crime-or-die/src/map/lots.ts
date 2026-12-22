/** Step 6: blocks become lots, and every lot gets one building that lies fully inside it. */
import type { Plan } from "./islands";
import { cityRadiusAt } from "./islands";
import { atan2, clamp, Rng } from "./num";
import {
  area,
  clip,
  extent,
  holds,
  inset,
  type Poly,
  PolyList,
  type PolySet,
  spanAt,
  tightBox,
} from "./poly";
import { numberOf, PARKS, type Settings, ZONES } from "./settings";
import { type Built, ROAD } from "./types";

/** One polygon out of a set. */
export function polyAt(set: PolySet, i: number): Poly {
  const from = set.start[i] as number;
  const to = set.start[i + 1] as number;
  const p: Poly = { x: [], y: [], tag: [] };
  for (let k = from; k < to; k++) {
    p.x.push(set.xy[k * 2] as number);
    p.y.push(set.xy[k * 2 + 1] as number);
    p.tag.push(set.tag[k] as number);
  }
  return p;
}

interface ZoneRules {
  floorsMin: number;
  floorsMax: number;
  lotWidth: number;
  lotDepth: number;
  cover: number;
  garden: number;
  alleys: number;
  empty: number;
  floorHeight: number;
}

function rulesFor(settings: Settings, zone: number): ZoneRules {
  const at = (what: string) => numberOf(settings, `${ZONES[zone]}-${what}`);
  return {
    floorsMin: at("floors-min"),
    floorsMax: Math.max(at("floors-min"), at("floors-max")),
    lotWidth: at("lot-width"),
    lotDepth: at("lot-depth"),
    cover: at("building-cover") / 100,
    garden: at("front-garden"),
    alleys: at("alleys"),
    empty: at("empty-lots"),
    floorHeight: ZONES[zone] === "industry" ? 8 : 3.5,
  };
}

export const pavementOf = (tag: number, pavement: number): number =>
  tag === ROAD.highway ? 0 : tag === ROAD.boulevard ? pavement * 1.6 : pavement;

interface Room {
  /** Left and right end, the front line and the depth, in the lot's own directions. */
  lo: number;
  hi: number;
  front: number;
  deep: number;
}

/**
 * The best rectangle for a building inside a lot. A slanted or dented lot gets several tries: a bit
 * further from the street, or less deep.
 */
function roomIn(lot: Poly, ux: number, uy: number, garden: number, size: number): Room | null {
  const e = extent(lot, ux, uy);
  const depth = e.v1 - e.v0;
  const first = e.v0 + Math.min(garden, depth * 0.35);
  const last = e.v1 - Math.min(garden * 0.5, depth * 0.2) - 0.1;
  let best: Room | null = null;
  let bestScore = 0;
  for (let a = 0; a < 5; a++) {
    const front = first + (last - first) * a * 0.12 + 0.05;
    for (const part of [1, 0.8, 0.6, 0.42]) {
      const deep = (last - front) * part;
      if (deep < 5) break;
      const near = spanAt(lot, ux, uy, front);
      const rear = spanAt(lot, ux, uy, front + deep);
      if (!near || !rear) continue;
      let lo = Math.max(near[0], rear[0]);
      let hi = Math.min(near[1], rear[1]);
      const corners: number[] = [];
      for (let i = 0; i < lot.x.length; i++) {
        const v = (lot.y[i] as number) * ux - (lot.x[i] as number) * uy;
        if (v <= front || v >= front + deep) continue;
        corners.push((lot.x[i] as number) * ux + (lot.y[i] as number) * uy);
        const span = spanAt(lot, ux, uy, v);
        if (!span) continue;
        lo = Math.max(lo, span[0]);
        hi = Math.min(hi, span[1]);
      }
      const width = hi - lo;
      if (width < 5) continue;
      // Close to the street counts, so shop fronts stay in line.
      const score = width * deep * (1 - a * 0.08);
      if (score <= bestScore) continue;
      // A dent can still reach in from the front or the back.
      let clear = !corners.some((u) => u > lo + 0.2 && u < hi - 0.2);
      for (let s = 0; s <= 4 && clear; s++) {
        const u = lo + 0.2 + ((width - 0.4) * s) / 4;
        for (const v of [front + 0.2, front + deep - 0.2]) {
          clear = clear && holds(lot, u * ux - v * uy, u * uy + v * ux);
        }
      }
      if (!clear) continue;
      best = { lo, hi, front, deep };
      bestScore = score;
    }
    if (bestScore > size * 0.7) break;
  }
  return best;
}

export function buildLots(
  settings: Settings,
  plan: Plan,
  blocks: PolySet,
  seed: number,
  pavement: number,
): Built {
  const rng = new Rng(seed, 40, plan.index);
  const rules = ZONES.map((_, z) => (z === PARKS ? null : rulesFor(settings, z)));
  const alley = numberOf(settings, "alley-width");
  const skyline = numberOf(settings, "skyline") / 100;
  const tall = plan.index === 0 ? 1 : numberOf(settings, "small-island-height") / 100;
  const beach = numberOf(settings, "beach-width");
  const middle = Math.max(0.12, Math.sqrt(numberOf(settings, "downtown-share") / 100));
  const lots = new PolyList();
  const lotBuilding: number[] = [];
  const buildings: number[] = [];
  const kinds: number[] = [];

  const build = (lot: Poly, zone: number, r: ZoneRules, ux: number, uy: number): boolean => {
    const size = area(lot);
    const spot = roomIn(lot, ux, uy, r.garden, size);
    if (!spot) return false;
    // Along a street the fronts close up and only the depth shrinks; elsewhere both do.
    const street = r.garden === 0;
    const goal = clamp(r.cover, 0.01, 1) * size;
    let width = spot.hi - spot.lo;
    let deep = spot.deep;
    if (street) deep = clamp(goal / width, Math.min(10, deep), deep);
    else {
      const k = Math.sqrt(Math.min(1, goal / (width * deep)));
      width = Math.max(5, width * k);
      deep = Math.max(5, deep * k);
    }
    const slack = spot.hi - spot.lo - width;
    const u = spot.lo + width / 2 + slack * (street ? 0.5 : rng.range(0.25, 0.75));
    const v = spot.front + deep / 2;
    const x = u * ux - v * uy;
    const y = u * uy + v * ux;
    const dx = x - plan.x;
    const dy = y - plan.y;
    const far = Math.sqrt(dx * dx + dy * dy) / cityRadiusAt(plan, atan2(dy, dx), beach) / middle;
    const centre = zone === 0 ? 1 - skyline * clamp(far, 0, 1) : 1;
    const dice = rng.next();
    const top = Math.max(r.floorsMin, r.floorsMax * tall);
    const floors = Math.max(
      1,
      Math.round(r.floorsMin + (top - r.floorsMin) * centre * dice * (0.4 + 0.6 * dice)),
    );
    buildings.push(x, y, ux, uy, width, deep, floors * r.floorHeight, rng.next());
    kinds.push(zone);
    return true;
  };

  for (let b = 0; b < blocks.kind.length; b++) {
    const zone = blocks.kind[b] as number;
    const kerb = polyAt(blocks, b);
    const land = inset(kerb, (tag) => pavementOf(tag, pavement));
    if (land.x.length < 3) continue;
    const r = rules[zone];
    if (!r) {
      lots.push(land, PARKS);
      lotBuilding.push(-1);
      continue;
    }
    const box = tightBox(land);
    const deep = box.v1 - box.v0;
    const long = box.u1 - box.u0;
    const rows = clamp(Math.round(deep / r.lotDepth), 1, 60);
    const columns = clamp(Math.round(long / r.lotWidth), 1, 400);
    // An alley runs straight through both rows, between the same lots.
    const alleyAt = columns > 1 && rng.next() * 100 < r.alleys ? 1 + rng.int(columns - 1) : -1;
    const jitter: number[] = [];
    for (let k = 0; k <= columns; k++) {
      jitter.push(k === 0 || k === columns ? 0 : rng.range(-0.22, 0.22));
    }
    for (let row = 0; row < rows; row++) {
      const v0 = box.v0 + (deep * row) / rows;
      const v1 = box.v0 + (deep * (row + 1)) / rows;
      let strip = land;
      if (row > 0) strip = clip(strip, -box.uy, box.ux, v0, ROAD.none);
      if (row < rows - 1) strip = clip(strip, box.uy, -box.ux, -v1, ROAD.none);
      if (strip.x.length < 3) continue;
      const flip = row >= rows / 2;
      for (let k = 0; k < columns; k++) {
        const u0 = box.u0 + (long * (k + (jitter[k] as number))) / columns;
        const u1 = box.u0 + (long * (k + 1 + (jitter[k + 1] as number))) / columns;
        let lot = strip;
        if (k > 0) {
          const gap = k === alleyAt ? alley / 2 : 0;
          lot = clip(lot, box.ux, box.uy, u0 + gap, ROAD.none);
        }
        if (k < columns - 1) {
          const gap = k + 1 === alleyAt ? alley / 2 : 0;
          lot = clip(lot, -box.ux, -box.uy, -(u1 - gap), ROAD.none);
        }
        if (lot.x.length < 3) continue;
        const size = area(lot);
        if (size < 40) continue;
        lots.push(lot, zone);
        const small = size < 0.3 * r.lotWidth * r.lotDepth;
        const made =
          !small &&
          rng.next() * 100 >= r.empty &&
          build(lot, zone, r, flip ? -box.ux : box.ux, flip ? -box.uy : box.uy);
        lotBuilding.push(made ? kinds.length - 1 : -1);
      }
    }
  }
  return {
    index: plan.index,
    lots: lots.pack(),
    lotBuilding: Int32Array.from(lotBuilding),
    buildings: Float32Array.from(buildings),
    buildingKind: Uint8Array.from(kinds),
  };
}

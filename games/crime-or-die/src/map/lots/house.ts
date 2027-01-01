/** One building on a lot, and what stands around it. */
import type { Design } from "../designparts";
import { DESIGNS, pickDesign, pickThemed } from "../designs";
import { wildLot } from "../hilltop";
import { atan2, clamp } from "../num";
import { cityRadiusAt } from "../plan";
import { area, extent, holds, type Poly, spanAt } from "../poly";
import { SUBURBS, ZONES } from "../settings";
import { THEMES } from "../themes";
import { BUILDING } from "../types";
import { dressYard } from "../yards";
import { fillLot } from "../yards/open";
import { Yard } from "../yards/yard";
import type { ZoneRules } from "./rules";
import type { Site, Works } from "./works";

const RICH = ZONES.indexOf("rich-side");
/** What stands on a hillside, the first one most. */
const HILLSIDE = ["villa", "corner-house", "bungalow", "house-garage"].map((name) =>
  DESIGNS.findIndex((d) => d.name === name),
);
/** Zones where shops with a car park in front come up on any lot. */
const MALLS = [3, 5, 6];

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
export function roomIn(
  lot: Poly,
  ux: number,
  uy: number,
  garden: number,
  size: number,
): Room | null {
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

/**
 * Puts one building on a lot, with its front along (`ux`, `uy`). `corner`: which of its sides are on a street too, see `BUILDING`. False when
 * none fits.
 */
export function build(
  w: Works,
  o: Site,
  r: ZoneRules,
  lot: Poly,
  ux: number,
  uy: number,
  corner: number,
): boolean {
  const { rng, plan, mallDice, themeDice, variety, last } = w;
  const { zone } = o;
  const size = area(lot);
  // Now and then shops with a car park in front, on a corner where everybody passes.
  const odds = zone === SUBURBS ? (corner > 0 ? 3 : 0.4) : MALLS.includes(zone) ? 1 : 0;
  const mall = odds > 0 && mallDice.next() < w.malls * odds;
  const spot = roomIn(lot, ux, uy, mall ? 2 : r.garden, size);
  if (!spot) return false;
  // Along a street the fronts close up and only the depth shrinks; elsewhere both do.
  const street = r.garden === 0 || mall;
  const goal = clamp(mall ? 0.86 : r.cover, 0.01, 1) * size;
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
  let v = spot.front + deep / 2;
  let kind = -1;
  if (mall && width > 22 && deep > 26) {
    kind = pickDesign(zone, width, deep, 1, last, mallDice, true);
    // The shops stand at the back of the lot.
    const front = deep * ((DESIGNS[kind] as Design).park ?? 0);
    v += front / 2;
    deep -= front;
  }
  const x = u * ux - v * uy;
  const y = u * uy + v * ux;
  // The railway turns round over this lot. It stays open, like the ones under a real viaduct.
  if (w.overhead.over(x, y, ux, uy, width, deep)) return false;
  const dx = x - plan.x;
  const dy = y - plan.y;
  const far = Math.sqrt(dx * dx + dy * dy) / cityRadiusAt(plan, atan2(dy, dx)) / w.middle;
  const centre = zone === 0 ? 1 - w.skyline * clamp(far, 0, 1) : 1;
  const dice = rng.next();
  const top = Math.max(r.floorsMin, r.floorsMax * w.tall);
  if (kind < 0 && o.hilly && variety > 0) {
    const pick = rng.next() < 0.36 ? 0 : 1 + rng.int(HILLSIDE.length - 1);
    kind = HILLSIDE[pick] as number;
    // Never three the same in a row.
    if (last[0] === kind && last[1] === kind) kind = HILLSIDE[(pick + 1) % HILLSIDE.length] ?? kind;
  }
  const own = THEMES[o.theme];
  if (kind < 0 && own && variety > 0 && themeDice.next() < own.share) {
    kind = pickThemed(o.theme, width, deep, last, themeDice);
  }
  if (kind < 0) kind = pickDesign(zone, width, deep, variety, last, rng);
  w.last = [kind, last[0]];
  const design = DESIGNS[kind] as Design;
  const wanted = r.floorsMin + (top - r.floorsMin) * centre * dice * (0.4 + 0.6 * dice);
  const floors = clamp(Math.round(wanted * (design.tall ?? 1)), 1, design.most ?? Infinity);
  w.buildings.push(x, y, ux, uy, width, deep, floors * r.floorHeight, rng.next(), corner);
  w.kinds.push(kind);
  w.zones.push(zone);
  w.blockOf.push(o.b);
  return true;
}

/** Fills in what stands around the last building, or on a lot without one. */
export function furnish(w: Works, o: Site, lot: Poly, ux: number, uy: number, made: boolean) {
  const { dress, extras, kinds } = w;
  if (dress.next() >= w.yardThings) return;
  if (made) {
    const b = kinds.length - 1;
    const [x, y] = [w.at(b, BUILDING.x), w.at(b, BUILDING.y)];
    const walls = {
      u: x * ux + y * uy,
      v: y * ux - x * uy,
      width: w.at(b, BUILDING.width),
      depth: w.at(b, BUILDING.depth),
    };
    const design = DESIGNS[kinds[b] as number] as Design;
    dressYard(new Yard(extras, lot, ux, uy, walls, dress), o.hilly ? RICH : o.zone, design);
    return;
  }
  if (o.hilly) {
    wildLot(new Yard(extras, lot, ux, uy, null, dress));
    return;
  }
  const room = roomIn(lot, ux, uy, 1, area(lot));
  const free = room && {
    u: (room.lo + room.hi) / 2,
    v: room.front + room.deep / 2,
    width: room.hi - room.lo,
    depth: room.deep,
  };
  fillLot(new Yard(extras, lot, ux, uy, null, dress), o.zone, free, THEMES[o.theme]?.uses);
}

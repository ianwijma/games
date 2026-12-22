/**
 * Step 7: lamps, hydrants, trees, parked cars and people. They are never stored: any part of the map
 * works out its own from the seed when someone looks at it. That is what makes a million possible.
 */
import { polyAt } from "./lots";
import { cos, hash, sin, TAU, unit } from "./num";
import { area, holds, type Poly } from "./poly";
import { ZONES } from "./settings";
import { BUILDING, BUILDING_STRIDE, type City, type Island, ROAD } from "./types";

type Where = "kerb" | "wild" | "garden";
export interface ThingKind {
  /** The setting that says how many there are. */
  setting: string;
  where: Where;
  /** Metres from the kerb: more than 0 is on the pavement, less than 0 on the road. */
  offset?: number;
  /** How far from an even spacing one may stand, 0 to 0.45. */
  jitter: number;
  /** Rough size in metres, so far away the small kinds can be left out. */
  size: number;
}

/** Big kinds first: from far away only the first few are drawn. */
export const THINGS: ThingKind[] = [
  { setting: "park-trees", where: "wild", jitter: 0.45, size: 6 },
  { setting: "garden-trees", where: "garden", jitter: 0.45, size: 6 },
  { setting: "street-trees", where: "kerb", offset: 1.2, jitter: 0.12, size: 5 },
  { setting: "parked-cars", where: "kerb", offset: -1.3, jitter: 0.45, size: 4.4 },
  { setting: "park-bushes", where: "wild", jitter: 0.45, size: 2 },
  { setting: "garden-bushes", where: "garden", jitter: 0.45, size: 2 },
  { setting: "street-lamps", where: "kerb", offset: 0.6, jitter: 0.05, size: 1.5 },
  { setting: "benches", where: "kerb", offset: 2.2, jitter: 0.45, size: 1.8 },
  { setting: "bins", where: "kerb", offset: 0.8, jitter: 0.45, size: 0.8 },
  { setting: "fire-hydrants", where: "kerb", offset: 0.5, jitter: 0.3, size: 0.7 },
  { setting: "people", where: "kerb", offset: 1.6, jitter: 0.45, size: 0.8 },
];

const WILD = new Set([ZONES.indexOf("parks"), ZONES.indexOf("countryside")]);
const GARDEN = new Set([ZONES.indexOf("suburbs"), ZONES.indexOf("rich-side")]);

/** How close the trees stand in each kind of park (`PARK`). Farmland and gardens count as 1. */
const CLOSE = [1, 0.4, 0.5, 5, 1.5];

/**
 * Running totals over the whole map: metres of kerb per block, and square metres of green per lot,
 * where a forest counts several times.
 */
export interface Totals {
  kerb: Float64Array[];
  wild: Float64Array[];
  garden: Float64Array[];
  all: Record<Where, number>;
}

export function measure(islands: Island[]): Totals {
  const all = { kerb: 0, wild: 0, garden: 0 };
  const kerb: Float64Array[] = [];
  const wild: Float64Array[] = [];
  const garden: Float64Array[] = [];
  for (const island of islands) {
    const { blocks, lots } = island;
    const k = new Float64Array(blocks.kind.length + 1);
    for (let b = 0; b < blocks.kind.length; b++) {
      k[b] = all.kerb;
      const p = polyAt(blocks, b);
      for (let i = 0; i < p.x.length; i++) {
        if (p.tag[i] === ROAD.highway) continue;
        const j = (i + 1) % p.x.length;
        const dx = (p.x[j] as number) - (p.x[i] as number);
        const dy = (p.y[j] as number) - (p.y[i] as number);
        all.kerb += Math.sqrt(dx * dx + dy * dy);
      }
    }
    k[blocks.kind.length] = all.kerb;
    const w = new Float64Array(lots.kind.length + 1);
    const g = new Float64Array(lots.kind.length + 1);
    for (let l = 0; l < lots.kind.length; l++) {
      w[l] = all.wild;
      g[l] = all.garden;
      const zone = lots.kind[l] as number;
      if (WILD.has(zone)) {
        all.wild += area(polyAt(lots, l)) * (CLOSE[island.lotPark[l] as number] as number);
      }
      else if (GARDEN.has(zone)) all.garden += area(polyAt(lots, l));
    }
    w[lots.kind.length] = all.wild;
    g[lots.kind.length] = all.garden;
    kerb.push(k);
    wild.push(w);
    garden.push(g);
  }
  return { kerb, wild, garden, all };
}

/** x, y: where it stands. dx, dy: which way it faces. dice: 0 to 1, for small differences. */
export type Emit = (
  kind: number,
  x: number,
  y: number,
  dx: number,
  dy: number,
  dice: number,
) => void;

/** The numbers of this kind that fall between two running totals, and where. */
function each(
  city: City,
  kind: number,
  total: number,
  from: number,
  to: number,
  visit: (at: number, i: number) => void,
) {
  const count = city.thingCounts[kind] ?? 0;
  if (count === 0 || total <= 0 || to <= from) return;
  const gap = total / count;
  const jitter = (THINGS[kind] as ThingKind).jitter;
  const last = Math.min(count - 1, Math.ceil(to / gap));
  for (let i = Math.max(0, Math.floor(from / gap) - 1); i <= last; i++) {
    const at = (i + 0.5 + (unit(hash(city.thingSeed, kind, i, 1)) * 2 - 1) * jitter) * gap;
    if (at >= from && at < to) visit(at - from, i);
  }
}

/** Everything along the kerb of one block. */
export function thingsOnBlock(city: City, totals: Totals, n: number, block: number, emit: Emit) {
  const p = polyAt((city.islands[n] as Island).blocks, block);
  const line = totals.kerb[n] as Float64Array;
  const from = line[block] as number;
  const to = line[block + 1] as number;
  const points = p.x.length;
  THINGS.forEach((thing, kind) => {
    if (thing.where !== "kerb") return;
    let edge = 0;
    let passed = 0;
    each(city, kind, totals.all.kerb, from, to, (at, i) => {
      // The numbers come in order, so the walk round the block only ever goes forward.
      for (; edge < points; edge++) {
        if (p.tag[edge] === ROAD.highway) continue;
        const j = (edge + 1) % points;
        const ax = p.x[edge] as number;
        const ay = p.y[edge] as number;
        const ex = (p.x[j] as number) - ax;
        const ey = (p.y[j] as number) - ay;
        const len = Math.sqrt(ex * ex + ey * ey);
        if (at >= passed + len) {
          passed += len;
          continue;
        }
        const along = at - passed;
        const dice = unit(hash(city.thingSeed, kind, i, 2));
        // No parked cars on a corner or a crossing.
        if ((thing.offset ?? 0) < 0 && (along < 9 || along > len - 9)) return;
        const ux = ex / len;
        const uy = ey / len;
        let off = thing.offset ?? 0;
        let dx = ux;
        let dy = uy;
        if (thing.setting === "people") {
          off = 0.5 + dice * Math.max(0.5, city.pavement - 1);
          const angle = unit(hash(city.thingSeed, kind, i, 3)) * TAU;
          dx = cos(angle);
          dy = sin(angle);
        }
        emit(kind, ax + ux * along - uy * off, ay + uy * along + ux * off, dx, dy, dice);
        return;
      }
    });
  });
}

/** The paths of a lot, each with the box it lies in, so most can be skipped at a glance. */
function pathsOf(island: Island, lot: number) {
  const from = island.lotPaths[lot * 2] as number;
  const to = island.lotPaths[lot * 2 + 1] as number;
  const out: { p: Poly; x0: number; x1: number; y0: number; y1: number }[] = [];
  for (let i = from; i < to; i++) {
    const p = polyAt(island.paths, i);
    out.push({
      p,
      x0: Math.min(...p.x),
      x1: Math.max(...p.x),
      y0: Math.min(...p.y),
      y1: Math.max(...p.y),
    });
  }
  return out;
}

/** Trees and bushes on one lot. None stands inside the building or on a path. */
export function thingsOnLot(city: City, totals: Totals, n: number, lot: number, emit: Emit) {
  const island = city.islands[n] as Island;
  const zone = island.lots.kind[lot] as number;
  const where: Where | null = WILD.has(zone) ? "wild" : GARDEN.has(zone) ? "garden" : null;
  if (!where) return;
  const line = totals[where][n] as Float64Array;
  const from = line[lot] as number;
  const to = line[lot + 1] as number;
  const p = polyAt(island.lots, lot);
  const b = (island.lotBuilding[lot] as number) * BUILDING_STRIDE;
  const at = (k: number) => island.buildings[b + k] as number;
  const ox = p.x[0] as number;
  const oy = p.y[0] as number;
  const paths = pathsOf(island, lot);
  THINGS.forEach((thing, kind) => {
    if (thing.where !== where) return;
    each(city, kind, totals.all[where], from, to, (_, i) => {
      for (let attempt = 0; attempt < 8; attempt++) {
        const roll = (k: number) => unit(hash(city.thingSeed, kind, i, 10 + attempt * 3 + k));
        // A random spot in a triangle of the lot; the lot is a fan of triangles from its first point.
        let pick = roll(0) * area(p);
        let t = 1;
        for (; t < p.x.length - 2; t++) {
          const size =
            (((p.x[t] as number) - ox) * ((p.y[t + 1] as number) - oy) -
              ((p.x[t + 1] as number) - ox) * ((p.y[t] as number) - oy)) /
            2;
          if (pick < size) break;
          pick -= size;
        }
        let u = roll(1);
        let v = roll(2);
        if (u + v > 1) {
          u = 1 - u;
          v = 1 - v;
        }
        const x = ox + ((p.x[t] as number) - ox) * u + ((p.x[t + 1] as number) - ox) * v;
        const y = oy + ((p.y[t] as number) - oy) * u + ((p.y[t + 1] as number) - oy) * v;
        if (b >= 0) {
          const dx = x - at(BUILDING.x);
          const dy = y - at(BUILDING.y);
          const across = Math.abs(dx * at(BUILDING.ux) + dy * at(BUILDING.uy));
          const deep = Math.abs(dy * at(BUILDING.ux) - dx * at(BUILDING.uy));
          if (across < at(BUILDING.width) / 2 + 2 && deep < at(BUILDING.depth) / 2 + 2) continue;
        }
        // A tree keeps its crown off the path too, or a forest would hide its own trails.
        const room = thing.size / 2;
        const inTheWay = paths.some(
          (q) =>
            x > q.x0 - room &&
            x < q.x1 + room &&
            y > q.y0 - room &&
            y < q.y1 + room &&
            (holds(q.p, x, y) ||
              holds(q.p, x + room, y) ||
              holds(q.p, x - room, y) ||
              holds(q.p, x, y + room) ||
              holds(q.p, x, y - room)),
        );
        if (inTheWay) continue;
        emit(kind, x, y, 1, 0, unit(hash(city.thingSeed, kind, i, 2)));
        return;
      }
    });
  });
}

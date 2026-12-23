/**
 * Step 7: lamps, hydrants, trees, parked cars and people. They are never stored: any part of the map
 * works out its own from the seed when someone looks at it. That is what makes a million possible.
 */
import { polyAt } from "./lots";
import { cos, hash, noise, sin, TAU, unit } from "./num";
import { area, holds, type Poly } from "./poly";
import { isWild, ZONES, type ZoneName } from "./settings";
import { wildAt } from "./terrain";
import { BUILDING, BUILDING_STRIDE, type City, type Island, PARK, ROAD, SPOT } from "./types";

/** How many there are per zone, compared with the other zones. Not named = none. */
type Spread = Partial<Record<ZoneName, number>>;

export interface ThingKind {
  /** The setting that says how many there are. */
  setting: string;
  /** Along the kerb of a block, or on the green of a lot. */
  on: "kerb" | "green";
  spread: Spread;
  /** Metres from the kerb: more than 0 is on the pavement, less than 0 on the road. */
  offset?: number;
  /** How far from an even spacing one may stand, 0 to 0.45. */
  jitter: number;
  /** Rough size in metres, so far away the small kinds can be left out. */
  size: number;
  /** Not a thing but a place for one: see `LIFE`. */
  life?: Life;
}

/**
 * Cars and people are never part of a map. The map only knows places where one makes sense: a
 * parking place, a spot on the pavement. The map generator shows examples there. The game leaves
 * those out (`show-cars` and `show-people` off) and fills the same places with its own.
 */
export type Life = "cars" | "people";
/** The spots that are such a place, by their number in `SPOT`. */
export const SPOT_LIFE: Partial<Record<number, Life>> = {
  [SPOT.car]: "cars",
  [SPOT.truck]: "cars",
  [SPOT.person]: "people",
};

const ROCK = ZONES.indexOf("rock");
const RED = ZONES.indexOf("red-desert");

const TOWN: Spread = {
  downtown: 1,
  waterfront: 1,
  "rich-side": 1,
  "poor-side": 1,
  suburbs: 1,
  industry: 1,
  "leisure-coast": 1,
  parks: 1,
  "old-town": 1,
  "city-blocks": 1,
  "row-houses": 1,
  apartments: 1,
  campus: 1,
  shopping: 1,
  railway: 0.4,
  grassland: 0.4,
  woodland: 0.3,
  wetland: 0.2,
  cemetery: 0.6,
  square: 1,
  medina: 0.8,
  "shanty-town": 0.5,
  village: 0.2,
};
const LAMPS: Spread = { ...TOWN, suburbs: 0.75, industry: 0.8, countryside: 0.05 };
const TREES: Spread = {
  ...TOWN,
  downtown: 0.8,
  "rich-side": 1.5,
  suburbs: 1.2,
  industry: 0.25,
  countryside: 0.25,
};
const CARS: Spread = { ...TOWN, downtown: 1.4, "poor-side": 1.3, parks: 0.7, countryside: 0.08 };
const WALKERS: Spread = { ...TOWN, downtown: 2.2, "leisure-coast": 1.8, industry: 0.4 };
const CENTRES: Spread = { downtown: 1.5, waterfront: 1, "poor-side": 1, "leisure-coast": 1.2 };
const RUBBISH: Spread = {
  downtown: 1.2,
  waterfront: 1.2,
  "poor-side": 2.4,
  industry: 0.8,
  "leisure-coast": 0.5,
};
const HOMES: Spread = { suburbs: 1 };
const NEAT: Spread = {
  downtown: 1,
  "rich-side": 1.4,
  "leisure-coast": 1,
  "old-town": 0.8,
  "city-blocks": 0.6,
};
/** Grassland is open: a lone tree now and then. */
const WILD: Spread = {
  parks: 1,
  countryside: 1,
  grassland: 0.08,
  woodland: 2.4,
  wetland: 0.15,
  cemetery: 0.6,
  campus: 0.3,
  apartments: 0.4,
  jungle: 3,
  savanna: 0.14,
  desert: 0.02,
  "red-desert": 0.05,
  bushland: 0.5,
  "pine-forest": 2.4,
  tundra: 0.02,
  snow: 0.03,
  mangrove: 2,
  "rice-fields": 0.02,
  plantation: 1.8,
  village: 0.8,
};
/** Bushes, tufts and loose rocks. */
const LOW: Spread = {
  ...WILD,
  grassland: 0.2,
  woodland: 1,
  jungle: 2,
  savanna: 0.7,
  desert: 0.2,
  "red-desert": 0.9,
  bushland: 2,
  tundra: 0.6,
  snow: 0.05,
  rock: 0.6,
  lava: 0.3,
  mangrove: 1,
  plantation: 0.2,
};
const GARDENS: Spread = { suburbs: 1, "rich-side": 1, "row-houses": 0.4 };

/** Big kinds first: from far away only the first few are drawn. */
export const THINGS: ThingKind[] = [
  { setting: "park-trees", on: "green", spread: WILD, jitter: 0.45, size: 6 },
  { setting: "garden-trees", on: "green", spread: GARDENS, jitter: 0.45, size: 6 },
  { setting: "street-trees", on: "kerb", spread: TREES, offset: 1.2, jitter: 0.12, size: 5 },
  { setting: "parked-cars", on: "kerb", spread: CARS, jitter: 0.45, size: 4.4, life: "cars" },
  { setting: "bus-stops", on: "kerb", spread: TOWN, offset: 1.3, jitter: 0.4, size: 3.5 },
  { setting: "park-bushes", on: "green", spread: LOW, jitter: 0.45, size: 2 },
  { setting: "garden-bushes", on: "green", spread: GARDENS, jitter: 0.45, size: 2 },
  { setting: "planters", on: "kerb", spread: NEAT, offset: 2.1, jitter: 0.3, size: 1.8 },
  { setting: "street-lamps", on: "kerb", spread: LAMPS, offset: 0.6, jitter: 0.05, size: 1.5 },
  { setting: "benches", on: "kerb", spread: TOWN, offset: 2.2, jitter: 0.45, size: 1.8 },
  { setting: "trash-bags", on: "kerb", spread: RUBBISH, offset: 2.4, jitter: 0.45, size: 1.4 },
  { setting: "phone-booths", on: "kerb", spread: CENTRES, offset: 1.6, jitter: 0.45, size: 1.2 },
  { setting: "manholes", on: "kerb", spread: TOWN, offset: -3.4, jitter: 0.45, size: 1 },
  { setting: "bins", on: "kerb", spread: TOWN, offset: 0.8, jitter: 0.45, size: 0.8 },
  { setting: "mailboxes", on: "kerb", spread: HOMES, offset: 0.7, jitter: 0.3, size: 0.8 },
  { setting: "fire-hydrants", on: "kerb", spread: TOWN, offset: 0.5, jitter: 0.3, size: 0.7 },
  { setting: "people", on: "kerb", spread: WALKERS, jitter: 0.45, size: 0.8, life: "people" },
];

/** How close the trees stand in each kind of park (`PARK`). Farmland and gardens count as 1. */
const CLOSE = [1, 0.4, 0.5, 5, 1.5];

/** Running totals over the whole map, for one spread: per island, per block or lot. */
interface Line {
  /** Metres of kerb or square metres of green before each block or lot, weighed by zone. */
  before: Float64Array[];
  all: number;
}
export interface Totals {
  /** In the order of `THINGS`. */
  lines: Line[];
}

const weightOf = (spread: Spread, zone: number): number => spread[ZONES[zone] as ZoneName] ?? 0;

export function measure(islands: Island[]): Totals {
  const kerbs = islands.map(({ blocks }) =>
    Array.from({ length: blocks.kind.length }, (_, b) => {
      const p = polyAt(blocks, b);
      let length = 0;
      for (let i = 0; i < p.x.length; i++) {
        if (p.tag[i] === ROAD.highway) continue;
        const j = (i + 1) % p.x.length;
        const dx = (p.x[j] as number) - (p.x[i] as number);
        const dy = (p.y[j] as number) - (p.y[i] as number);
        length += Math.sqrt(dx * dx + dy * dy);
      }
      return length;
    }),
  );
  const greens = islands.map(({ lots, lotPark, lotPaths, paths }) =>
    Array.from({ length: lots.kind.length }, (_, l) => {
      const all = area(polyAt(lots, l));
      let free = all;
      // Nothing grows on a path or between the crops.
      for (let i = lotPaths[l * 2] as number; i < (lotPaths[l * 2 + 1] as number); i++) {
        free -= area(polyAt(paths, i));
      }
      return Math.max(free, all * 0.05) * (CLOSE[lotPark[l] as number] as number);
    }),
  );
  const known = new Map<string, Line>();
  const lines = THINGS.map(({ on, spread }): Line => {
    const key = `${on} ${JSON.stringify(spread)}`;
    const old = known.get(key);
    if (old) return old;
    let all = 0;
    const before = islands.map((island, n) => {
      const zones = on === "kerb" ? island.blocks.kind : island.lots.kind;
      const sizes = (on === "kerb" ? kerbs[n] : greens[n]) as number[];
      const line = new Float64Array(zones.length + 1);
      for (let i = 0; i < zones.length; i++) {
        line[i] = all;
        all += (sizes[i] as number) * weightOf(spread, zones[i] as number);
      }
      line[zones.length] = all;
      return line;
    });
    const line = { before, all };
    known.set(key, line);
    return line;
  });
  return { lines };
}

/** x, y: where it stands. dx, dy: which way it faces. dice: 0 to 1, for small differences. */
export type Emit = (
  kind: number,
  x: number,
  y: number,
  dx: number,
  dy: number,
  dice: number,
  zone: number,
) => void;

/** The numbers of this kind that fall in block or lot `i` of island `n`, and where. */
function each(
  city: City,
  totals: Totals,
  kind: number,
  n: number,
  i: number,
  visit: (at: number, number: number) => void,
) {
  const line = totals.lines[kind] as Line;
  const before = line.before[n] as Float64Array;
  const from = before[i] as number;
  const to = before[i + 1] as number;
  const count = city.thingCounts[kind] ?? 0;
  if (count === 0 || line.all <= 0 || to <= from) return;
  const gap = line.all / count;
  const jitter = (THINGS[kind] as ThingKind).jitter;
  const last = Math.min(count - 1, Math.ceil(to / gap));
  for (let k = Math.max(0, Math.floor(from / gap) - 1); k <= last; k++) {
    const at = (k + 0.5 + (unit(hash(city.thingSeed, kind, k, 1)) * 2 - 1) * jitter) * gap;
    if (at >= from && at < to) visit(at - from, k);
  }
}

/** The length of a parking place along the kerb, and how wide a car is, in metres. */
const PLACE = 6;
export const CAR_WIDTH = 2.2;

/** Everything along the kerb of one block. */
export function thingsOnBlock(city: City, totals: Totals, n: number, block: number, emit: Emit) {
  const { blocks } = city.islands[n] as Island;
  const zone = blocks.kind[block] as number;
  const p = polyAt(blocks, block);
  const points = p.x.length;
  THINGS.forEach((thing, kind) => {
    if (thing.on !== "kerb") return;
    const weight = weightOf(thing.spread, zone);
    if (weight === 0) return;
    let edge = 0;
    let passed = 0;
    /** The parking place the car before this one took. */
    let last = -1;
    each(city, totals, kind, n, block, (weighed, i) => {
      const at = weighed / weight;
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
        // Beside water, a path or the edge of the map there is no road to stand on.
        const onRoad = thing.setting === "parked-cars" || (thing.offset ?? 0) < 0;
        if (onRoad && p.tag[edge] === ROAD.none) return;
        let along = at - passed;
        const dice = unit(hash(city.thingSeed, kind, i, 2));
        const ux = ex / len;
        const uy = ey / len;
        let off = thing.offset ?? 0;
        // Lamps and bins stand clear of the cars that are parked half on the pavement.
        if (off > 0) off = Math.max(off, Math.min(city.parkedOver + 0.55, city.pavement * 0.8));
        if (thing.setting === "parked-cars") {
          // In a parking place, one car in each, and never on a corner or a crossing.
          const place = Math.floor(along / PLACE);
          along = (place + 0.5) * PLACE;
          if (along < 9 || along > len - 9 || last === edge * 1000 + place) return;
          last = edge * 1000 + place;
          off = city.parkedOver - CAR_WIDTH / 2 - 0.1;
        }
        let dx = ux;
        let dy = uy;
        if (thing.setting === "people") {
          off = 0.5 + dice * Math.max(0.5, city.pavement - 1);
          const angle = unit(hash(city.thingSeed, kind, i, 3)) * TAU;
          dx = cos(angle);
          dy = sin(angle);
        }
        emit(kind, ax + ux * along - uy * off, ay + uy * along + ux * off, dx, dy, dice, zone);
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

/** Is one of the sides with a road along it closer than this? */
function nearRoad(p: Poly, x: number, y: number, close: number): boolean {
  const n = p.x.length;
  for (let i = 0; i < n; i++) {
    if (p.tag[i] === ROAD.none) continue;
    const j = (i + 1) % n;
    const [ax, ay] = [p.x[i] as number, p.y[i] as number];
    const [ex, ey] = [(p.x[j] as number) - ax, (p.y[j] as number) - ay];
    const long = ex * ex + ey * ey || 1;
    const t = Math.min(1, Math.max(0, ((x - ax) * ex + (y - ay) * ey) / long));
    const [dx, dy] = [ax + ex * t - x, ay + ey * t - y];
    if (dx * dx + dy * dy < close * close) return true;
  }
  return false;
}

/** Trees and bushes on one lot. None stands inside the building or on a path. */
export function thingsOnLot(city: City, totals: Totals, n: number, lot: number, emit: Emit) {
  const island = city.islands[n] as Island;
  const zone = island.lots.kind[lot] as number;
  const kinds = [...THINGS.keys()].filter((k) => {
    const t = THINGS[k] as ThingKind;
    return t.on === "green" && weightOf(t.spread, zone) > 0;
  });
  if (kinds.length === 0) return;
  const p = polyAt(island.lots, lot);
  const size = area(p);
  const b = (island.lotBuilding[lot] as number) * BUILDING_STRIDE;
  const at = (k: number) => island.buildings[b + k] as number;
  const ox = p.x[0] as number;
  const oy = p.y[0] as number;
  const paths = pathsOf(island, lot);
  for (const kind of kinds) {
    // A tree keeps its crown off the path too, or a forest would hide its own trails.
    const thing = THINGS[kind] as ThingKind;
    const room = thing.size / 2;
    const groves =
      thing.setting === "park-trees" && size > 5000 && island.lotPark[lot] !== PARK.forest;
    each(city, totals, kind, n, lot, (_, i) => {
      for (let attempt = 0; attempt < 8; attempt++) {
        const roll = (k: number) => unit(hash(city.thingSeed, kind, i, 10 + attempt * 3 + k));
        // A random spot in a triangle of the lot; the lot is a fan of triangles from its first point.
        let pick = roll(0) * size;
        let t = 1;
        for (; t < p.x.length - 2; t++) {
          const part =
            (((p.x[t] as number) - ox) * ((p.y[t + 1] as number) - oy) -
              ((p.x[t + 1] as number) - ox) * ((p.y[t] as number) - oy)) /
            2;
          if (pick < part) break;
          pick -= part;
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
        // Nature has no pavement, so its trees would hang over the road and hide what drives there.
        // The triangles above can also reach over a dent in the lot, and there the road lies.
        if (isWild(zone) && (!holds(p, x, y) || nearRoad(p, x, y, room + 3))) continue;
        // Trees stand in groups with open grass between them. A few stand alone.
        if (groves && attempt < 5 && noise(city.thingSeed, 40, x, y, 42) < 0.06) continue;
        // In nature the plants follow the ground they really stand on, not the lot.
        const wild = isWild(zone) ? wildAt(city.terrain, x, y) : -1;
        const here = wild < 0 ? zone : wild;
        const thin = weightOf(thing.spread, here) / weightOf(thing.spread, zone);
        if (thin < 1 && unit(hash(city.thingSeed, kind, i, 5)) > thin) return;
        const shown = here === ROCK && city.terrain?.red ? RED : here;
        emit(kind, x, y, 1, 0, unit(hash(city.thingSeed, kind, i, 2)), shown);
        return;
      }
    });
  }
}

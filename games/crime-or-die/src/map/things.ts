/**
 * Step 7: lamps, hydrants, trees, parked cars and people. They are never stored: any part of the map
 * works out its own from the seed when someone looks at it. That is what makes a million possible.
 */
import { polyAt } from "./lots";
import { cos, hash, noise, sin, TAU, unit } from "./num";
import { overheadOf } from "./overhead";
import { area, areaIn, holder, holds, type Poly } from "./poly";
import { ZONES, type ZoneName } from "./settings";
import { trailFinderOf } from "./trails";
import {
  BUILDING,
  BUILDING_STRIDE,
  type City,
  type Island,
  PARK,
  ROAD,
  SPOT,
  type System,
} from "./types";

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
  [SPOT.bus]: "cars",
  [SPOT.schoolbus]: "cars",
  [SPOT.petroltruck]: "cars",
  [SPOT.ambulance]: "cars",
  [SPOT.person]: "people",
};

const TOWN: Spread = {
  downtown: 1,
  waterfront: 1,
  "rich-side": 1,
  "poor-side": 1,
  suburbs: 1,
  industry: 1,
  "leisure-coast": 1,
  parks: 1,
};
const LAMPS: Spread = { ...TOWN, suburbs: 0.75, industry: 0.8, countryside: 0.05, airport: 0.8 };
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
const NEAT: Spread = { downtown: 1, "rich-side": 1.4, "leisure-coast": 1 };
const WILD: Spread = { parks: 1, countryside: 1 };
const GARDENS: Spread = { suburbs: 1, "rich-side": 1 };

/** Big kinds first: from far away only the first few are drawn. */
export const THINGS: ThingKind[] = [
  { setting: "park-trees", on: "green", spread: WILD, jitter: 0.45, size: 6 },
  { setting: "garden-trees", on: "green", spread: GARDENS, jitter: 0.45, size: 6 },
  { setting: "street-trees", on: "kerb", spread: TREES, offset: 1.2, jitter: 0.12, size: 5 },
  { setting: "parked-cars", on: "kerb", spread: CARS, jitter: 0.45, size: 4.4, life: "cars" },
  { setting: "park-bushes", on: "green", spread: WILD, jitter: 0.45, size: 2 },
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

/**
 * How close the trees stand on each kind of green (`PARK`). Gardens and small farms count as 1. Wild land
 * plants its own, or it would take the trees out of the parks.
 */
const CLOSE = [1, 0.4, 0.5, 5, 1.5, 0.4, 0.3, 0, 0, 0, 0, 0, 0, 0, 0];

/** Running totals over the whole map, for one spread: per island, per block or lot. */
interface Line {
  /** Metres of kerb or square metres of green before each block or lot, weighed by zone. */
  before: Float64Array[];
  /** Of the islands with a bridge. One without lies behind them in the row and gets as many for its size, so nothing moves for it. */
  all: number;
}
/** No small things stand along the edge of a block here: it is a highway, or wild land that has no road along it. */
const isBare = (road: number | undefined): boolean => road === ROAD.highway || road === ROAD.none;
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
        if (isBare(p.tag[i])) continue;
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
      const all = areaIn(lots, l);
      // Only where trees stand is it worth the work.
      const zone = ZONES[lots.kind[l] as number] as ZoneName;
      if (!(zone in WILD) && !(zone in GARDENS)) return all;
      let free = all;
      // Nothing grows on a path or between the crops.
      for (let i = lotPaths[l * 2] as number; i < (lotPaths[l * 2 + 1] as number); i++) {
        free -= areaIn(paths, i);
      }
      return Math.max(free, all * 0.05) * (CLOSE[lotPark[l] as number] as number);
    }),
  );
  const known = new Map<string, Line>();
  const lines = THINGS.map(({ on, spread }): Line => {
    const key = `${on} ${JSON.stringify(spread)}`;
    const old = known.get(key);
    if (old) return old;
    let [all, bridged] = [0, 0];
    const before = islands.map((island, n) => {
      const zones = on === "kerb" ? island.blocks.kind : island.lots.kind;
      const sizes = (on === "kerb" ? kerbs[n] : greens[n]) as number[];
      const line = new Float64Array(zones.length + 1);
      for (let i = 0; i < zones.length; i++) {
        line[i] = all;
        all += (sizes[i] as number) * weightOf(spread, zones[i] as number);
      }
      line[zones.length] = all;
      if (!island.far) bridged = all;
      return line;
    });
    const line = { before, all: bridged };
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

/** The numbers of one kind that can fall in one block or lot, and where: null when it falls next to it. */
interface Row {
  first: number;
  last: number;
  at: (number: number) => number | null;
}
/** Those for block or lot `i` of island `n`. */
function rowOf(city: City, totals: Totals, kind: number, n: number, i: number): Row | null {
  const line = totals.lines[kind] as Line;
  const before = line.before[n] as Float64Array;
  const from = before[i] as number;
  const to = before[i + 1] as number;
  const count = city.thingCounts[kind] ?? 0;
  if (count === 0 || line.all <= 0 || to <= from) return null;
  const gap = line.all / count;
  const jitter = (THINGS[kind] as ThingKind).jitter;
  return {
    first: Math.max(0, Math.floor(from / gap) - 1),
    last: Math.ceil(to / gap),
    at: (k) => {
      const at = (k + 0.5 + (unit(hash(city.thingSeed, kind, k, 1)) * 2 - 1) * jitter) * gap;
      return at >= from && at < to ? at - from : null;
    },
  };
}

/** How many metres of kerb stay free to each side of the middle of a stop. A bus has to pull in. */
const STOP_ROOM: Record<System, number> = { tram: 19, express: 12, metro: 4.5, bus: 17, train: 6 };

/** The length of a parking place along the kerb, and how wide a car is, in metres. */
const PLACE = 6;
export const CAR_WIDTH = 2.2;

/** Everything along the kerb of one block. */
export function thingsOnBlock(city: City, totals: Totals, n: number, block: number, emit: Emit) {
  const { blocks, places, transit } = city.islands[n] as Island;
  /** Where nobody parks: in front of a jump, and where you land. */
  const jumps = places.filter((p) => p.block === block);
  /** Stairs and shelters, with nothing else in front of them. */
  const stops = transit.kerbs.filter((s) => s.block === block);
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
    const put = (weighed: number, i: number) => {
      const at = weighed / weight;
      // The numbers come in order, so the walk round the block only ever goes forward.
      for (; edge < points; edge++) {
        if (isBare(p.tag[edge])) continue;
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
          const [x, y] = [ax + ux * along, ay + uy * along];
          const inTheWay = jumps.some((j) => {
            const ahead = (x - j.x) * j.dx + (y - j.y) * j.dy;
            const beside = Math.abs((y - j.y) * j.dx - (x - j.x) * j.dy);
            return ahead > -60 && ahead < 70 && beside < 12;
          });
          if (inTheWay) return;
        }
        const taken = stops.some((s) => {
          const [px, py] = [ax + ux * along - s.x, ay + uy * along - s.y];
          const room = STOP_ROOM[s.system] + (thing.size > 3 ? 3 : 0);
          return Math.abs(px * s.dx + py * s.dy) < room && Math.abs(py * s.dx - px * s.dy) < 4;
        });
        if (taken && thing.setting !== "people") return;
        let dx = ux;
        let dy = uy;
        if (thing.setting === "people") {
          off = 0.5 + dice * Math.max(0.5, city.pavement - 1);
          const angle = unit(hash(city.thingSeed, kind, i, 3)) * TAU;
          dx = cos(angle);
          dy = sin(angle);
        }
        const [x, y] = [ax + ux * along - uy * off, ay + uy * along + ux * off];
        // Nobody puts a lamp or a bin beside a dirt road, and nobody parks there.
        if (trailFinderOf(city).at(x, y)) return;
        // A car fits below the railway, a tree does not.
        const tree = thing.setting === "street-trees";
        if (tree && overheadOf(transit).over(x, y, 1, 0, thing.size, thing.size)) return;
        emit(kind, x, y, dx, dy, dice, zone);
        return;
      }
    };
    const row = rowOf(city, totals, kind, n, block);
    for (let i = row?.first ?? 0; row && i <= row.last; i++) {
      const weighed = row.at(i);
      if (weighed !== null) put(weighed, i);
    }
  });
}

/** No dents: every corner turns the same way. */
function isRound(p: Poly): boolean {
  const n = p.x.length;
  return p.x.every((x, i) => {
    const [j, k] = [(i + 1) % n, (i + 2) % n];
    const [ax, ay] = [(p.x[j] as number) - x, (p.y[j] as number) - (p.y[i] as number)];
    const [bx, by] = [
      (p.x[k] as number) - (p.x[j] as number),
      (p.y[k] as number) - (p.y[j] as number),
    ];
    return ax * by - ay * bx >= -0.01;
  });
}

interface Boxed {
  p: Poly;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}
/** In how many squares a lot is cut, each way, to find what lies near a spot. */
const SQUARES = 24;
/**
 * Which paths can be in the way of something that reaches `room` metres around it. A big park has hundreds,
 * and near one tree there are only a few of them.
 */
function finderIn(
  paths: readonly Boxed[],
  room: number,
): (x: number, y: number) => readonly Boxed[] {
  if (paths.length < 8) return () => paths;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const q of paths) {
    [x0, y0] = [Math.min(x0, q.x0), Math.min(y0, q.y0)];
    [x1, y1] = [Math.max(x1, q.x1), Math.max(y1, q.y1)];
  }
  const [wide, high] = [(x1 - x0) / SQUARES || 1, (y1 - y0) / SQUARES || 1];
  // What lies outside counts as the square at the edge, for paths and for spots alike.
  const clip = (v: number) => Math.min(SQUARES - 1, Math.max(0, Math.floor(v)));
  const column = (x: number) => clip((x - x0) / wide);
  const row = (y: number) => clip((y - y0) / high);
  const squares: Boxed[][] = Array.from({ length: SQUARES * SQUARES }, () => []);
  for (const q of paths) {
    const [from, to] = [column(q.x0 - room), column(q.x1 + room)];
    for (let j = row(q.y0 - room); j <= row(q.y1 + room); j++) {
      for (let i = from; i <= to; i++) (squares[j * SQUARES + i] as Boxed[]).push(q);
    }
  }
  return (x, y) => squares[row(y) * SQUARES + column(x)] as Boxed[];
}

/** The paths of a lot, each with the box it lies in, so most can be skipped at a glance. */
function pathsOf(island: Island, lot: number): Boxed[] {
  const from = island.lotPaths[lot * 2] as number;
  const to = island.lotPaths[lot * 2 + 1] as number;
  const out: Boxed[] = [];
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

/** How many trees and bushes come in one bite. */
const BITE = 100;
/**
 * Trees and bushes on one lot. None stands inside the building or on a path. In bites: a forest has more than
 * ten thousand.
 */
export function* thingsOnLot(
  city: City,
  totals: Totals,
  n: number,
  lot: number,
  emit: Emit,
): Generator<void> {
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
  const widest = Math.max(...kinds.map((k) => (THINGS[k] as ThingKind).size)) / 2;
  const pathsNear = finderIn(pathsOf(island, lot), widest);
  const inLot = isRound(p) ? null : holder(p);
  const overhead = overheadOf(island.transit);
  /** How big each triangle is of the fan that the lot is cut into, from its first point. */
  const parts: number[] = [];
  for (let t = 1; t < p.x.length - 2; t++) {
    const part =
      (((p.x[t] as number) - ox) * ((p.y[t + 1] as number) - oy) -
        ((p.x[t + 1] as number) - ox) * ((p.y[t] as number) - oy)) /
      2;
    parts.push(part);
  }
  for (const kind of kinds) {
    // A tree keeps its crown off the path too, or a forest would hide its own trails.
    const thing = THINGS[kind] as ThingKind;
    const room = thing.size / 2;
    const groves =
      thing.setting === "park-trees" && size > 5000 && island.lotPark[lot] !== PARK.forest;
    const plant = (i: number) => {
      for (let attempt = 0; attempt < 8; attempt++) {
        const roll = (k: number) => unit(hash(city.thingSeed, kind, i, 10 + attempt * 3 + k));
        // A random spot in one of those triangles.
        let pick = roll(0) * size;
        let t = 1;
        for (const part of parts) {
          if (pick < part) break;
          pick -= part;
          t++;
        }
        let u = roll(1);
        let v = roll(2);
        if (u + v > 1) {
          u = 1 - u;
          v = 1 - v;
        }
        const x = ox + ((p.x[t] as number) - ox) * u + ((p.x[t + 1] as number) - ox) * v;
        const y = oy + ((p.y[t] as number) - oy) * u + ((p.y[t + 1] as number) - oy) * v;
        // Where a lot has a dent, a triangle can lie partly outside it.
        if (inLot && !inLot(x, y)) continue;
        // Nor does a tree grow through the railway.
        if (thing.size > 4 && overhead.over(x, y, 1, 0, thing.size, thing.size)) continue;
        if (b >= 0) {
          const dx = x - at(BUILDING.x);
          const dy = y - at(BUILDING.y);
          const across = Math.abs(dx * at(BUILDING.ux) + dy * at(BUILDING.uy));
          const deep = Math.abs(dy * at(BUILDING.ux) - dx * at(BUILDING.uy));
          if (across < at(BUILDING.width) / 2 + 2 && deep < at(BUILDING.depth) / 2 + 2) continue;
        }
        const inTheWay = pathsNear(x, y).some(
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
        // Trees stand in groups with open grass between them. A few stand alone.
        if (groves && attempt < 5 && noise(city.thingSeed, 40, x, y, 42) < 0.06) continue;
        emit(kind, x, y, 1, 0, unit(hash(city.thingSeed, kind, i, 2)), zone);
        return;
      }
    };
    const row = rowOf(city, totals, kind, n, lot);
    for (let i = row?.first ?? 0; row && i <= row.last; i++) {
      if (i % BITE === 0) yield;
      if (row.at(i) !== null) plant(i);
    }
  }
}

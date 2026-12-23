/**
 * A sketch in, a city out: the same kind of city the generator makes, so the drawer and the game can't
 * tell the difference. The roads get their width, what is left between them becomes blocks, and from
 * there on it is the normal generator: lots, buildings, yards, alleys, parks and street things.
 */
import { RAYS } from "../map/coast";
import { blob, Extras, type Point, smooth } from "../map/extras";
import { codeOf, seedOf } from "../map/generate";
import type { Plan } from "../map/islands";
import { landmarkOf } from "../map/landmarks";
import { buildLots, pavementOf } from "../map/lots";
import { clamp, cos, Rng, sin, TAU } from "../map/num";
import {
  area,
  centroid,
  cut,
  holds,
  inset,
  type Poly,
  PolyList,
  type PolySet,
  tightBox,
} from "../map/poly";
import { defaults, isOpen, isWild, numberOf, type Settings, SUBURBS, ZONES } from "../map/settings";
import { streets } from "../map/streets";
import { wildAt } from "../map/terrain";
import { CAR_WIDTH, measure, THINGS } from "../map/things";
import {
  type Built,
  type City,
  type Coast,
  type Ground,
  type Island,
  type Label,
  PATH,
  ROAD,
  SHORE,
  SPOT,
  type Step,
  type Tunnel,
  type Widths,
} from "../map/types";
import {
  areaOf,
  both,
  box,
  extentOf,
  minus,
  type Paths,
  parts,
  ringsOf,
  sizeOf,
  solid,
  tiles,
  union,
  widen,
  withoutSlivers,
} from "./clip";
import { type Guess, guessAt } from "./guess";
import { terrainOf } from "./land";
import { Mask, Near } from "./lines";
import { insideFrame } from "./osm";
import {
  carveRivers,
  clearSea,
  decksOf,
  levelRoads,
  nearFall,
  onLand,
  sharpenFalls,
  winding,
} from "./shape-land";
import { inShape, type Ring, type River, type Sketch, type SketchLandmark } from "./sketch";

/** What differs from the generator's own defaults. Real streets are narrower than generated ones. */
export const SKETCH_DEFAULTS: Settings = {
  "highway-width": 24,
  "boulevard-width": 20,
  "avenue-width": 14,
  "street-width": 9,
  "pavement-width": 2.5,
  "downtown-share": 8,
  "waterfront-share": 16,
  "poor-side-share": 20,
  "rich-side-share": 14,
};

export interface SketchOptions {
  /** Cuts big empty blocks up with streets of our own. */
  fillStreets: boolean;
  /** Roadblocks where a road runs over the edge of the map. */
  roadblocks: boolean;
  /** How high the land is, compared with the real world. 1 is as it is, 0 is flat. */
  mountains: number;
  /** Hairpins where a road goes straight up a mountain. */
  windingRoads: boolean;
}
export const SKETCH_OPTIONS: SketchOptions = {
  fillStreets: true,
  roadblocks: true,
  mountains: 1,
  windingRoads: true,
};

/** What the page tells about a map, besides the city itself. */
export interface SketchReport {
  blocks: number;
  exits: number;
  /** Bits of road that lead nowhere else and were left out. */
  loose: number;
  /** Separate road networks that are left. More than 1: part of the map can't be reached. */
  networks: number;
}

/** Blocks narrower than this, in metres, are the middle of a wide road and not a place to build. */
const NARROW = 9;
/** Remembers that a side already lies at its kerb, next to its road class. */
const DONE = 10;

/** Which road runs along a point. */
class RoadMap {
  private static readonly CELL = 60;
  private readonly cells = new Map<number, number[]>();
  private readonly parts: number[] = [];
  constructor(
    sketch: Sketch,
    private readonly widths: Widths,
  ) {
    for (const { road, line } of sketch.roads) {
      const reach = (widths[road] as number) / 2 + 4;
      for (let i = 0; i + 3 < line.length; i += 2) {
        const [ax, ay, bx, by] = line.slice(i, i + 4) as [number, number, number, number];
        const id = this.parts.length;
        this.parts.push(ax, ay, bx, by, road);
        this.each(
          Math.min(ax, bx) - reach,
          Math.min(ay, by) - reach,
          Math.max(ax, bx) + reach,
          Math.max(ay, by) + reach,
          (key) => {
            const known = this.cells.get(key);
            if (known) known.push(id);
            else this.cells.set(key, [id]);
          },
        );
      }
    }
  }
  private each(x0: number, y0: number, x1: number, y1: number, visit: (key: number) => void) {
    const c = RoadMap.CELL;
    for (let i = Math.floor(x0 / c); i <= Math.floor(x1 / c); i++) {
      for (let j = Math.floor(y0 / c); j <= Math.floor(y1 / c); j++) visit(i * 100_003 + j);
    }
  }
  /** The class of the road whose kerb lies here, or none. */
  at(x: number, y: number): number {
    const c = RoadMap.CELL;
    let best = 2.5;
    let found: number = ROAD.none;
    for (const id of this.cells.get(Math.floor(x / c) * 100_003 + Math.floor(y / c)) ?? []) {
      const [ax, ay, bx, by, road] = this.parts.slice(id, id + 5) as [
        number,
        number,
        number,
        number,
        number,
      ];
      const [ex, ey] = [bx - ax, by - ay];
      const long = ex * ex + ey * ey;
      const t = long === 0 ? 0 : clamp(((x - ax) * ex + (y - ay) * ey) / long, 0, 1);
      const [dx, dy] = [ax + ex * t - x, ay + ey * t - y];
      const off = Math.abs(Math.sqrt(dx * dx + dy * dy) - (this.widths[road] as number) / 2);
      if (off >= best) continue;
      best = off;
      found = road;
    }
    return found;
  }
}

/** How much road there is around a spot: the best sign of where the old middle of a town is. */
class Bustle {
  private static readonly CELL = 100;
  private readonly cells = new Map<number, number>();
  constructor(sketch: Sketch) {
    const c = Bustle.CELL;
    for (const { road, line } of sketch.roads) {
      // A highway makes a place loud, not central.
      if (road === ROAD.highway) continue;
      for (let i = 0; i + 3 < line.length; i += 2) {
        const [ax, ay, bx, by] = line.slice(i, i + 4) as [number, number, number, number];
        const long = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
        const steps = Math.max(1, Math.ceil(long / 25));
        for (let k = 0; k < steps; k++) {
          const t = (k + 0.5) / steps;
          const key = Bustle.key(
            Math.floor((ax + (bx - ax) * t) / c),
            Math.floor((ay + (by - ay) * t) / c),
          );
          this.cells.set(key, (this.cells.get(key) ?? 0) + long / steps);
        }
      }
    }
  }
  private static key = (i: number, j: number) => i * 100_003 + j;
  at(x: number, y: number): number {
    const [i, j] = [Math.floor(x / Bustle.CELL), Math.floor(y / Bustle.CELL)];
    let sum = 0;
    for (let a = -4; a <= 4; a++) {
      for (let b = -4; b <= 4; b++) {
        const far = a * a + b * b;
        if (far > 18) continue;
        sum += (this.cells.get(Bustle.key(i + a, j + b)) ?? 0) * (1 - far / 20);
      }
    }
    return sum;
  }
}

interface Exit {
  x: number;
  y: number;
  /** Out of the map. */
  dx: number;
  dy: number;
  half: number;
}

/** Where roads run over the edge of the map. Two halves of one highway count once. */
function exitsOf(sketch: Sketch, widths: Widths): Exit[] {
  const [hw, hh] = [sketch.width / 2, sketch.height / 2];
  const out: Exit[] = [];
  for (const { road, line } of [...sketch.roads].sort((a, b) => a.road - b.road)) {
    const half = (widths[road] as number) / 2;
    for (const piece of insideFrame(line, hw, hh)) {
      const n = piece.length;
      // Both ends of what is left on the map, each with the point before it.
      for (const [end, before] of [
        [0, 2],
        [n - 2, n - 4],
      ] as const) {
        const [x, y] = [piece[end] as number, piece[end + 1] as number];
        if (Math.abs(x) < hw - 0.01 && Math.abs(y) < hh - 0.01) continue;
        const [ex, ey] = [x - (piece[before] as number), y - (piece[before + 1] as number)];
        const long = Math.sqrt(ex * ex + ey * ey) || 1;
        const near = (e: Exit) =>
          (e.x - x) * (e.x - x) + (e.y - y) * (e.y - y) < (e.half + half) * (e.half + half) * 0.4;
        if (!out.some(near)) out.push({ x, y, dx: ex / long, dy: ey / long, half });
      }
    }
  }
  return out;
}

/** A road drawn up to just before the edge was meant to run over it. */
function toTheEdge({ roads, width, height }: Sketch): Sketch["roads"] {
  const [hw, hh] = [width / 2, height / 2];
  const near = 25;
  const pull = (v: number, h: number) =>
    Math.abs(v) <= h && Math.abs(v) > h - near ? (v > 0 ? h + near : -h - near) : v;
  return roads.map((r) => {
    const { line } = r;
    const out = [...line];
    for (const i of [0, line.length - 2]) {
      const [x, y] = [line[i] as number, line[i + 1] as number];
      if (Math.abs(x) > hw || Math.abs(y) > hh) continue;
      const [px, py] = [pull(x, hw), pull(y, hh)];
      // In a corner only one way counts.
      if (px !== x) out[i] = px;
      else out[i + 1] = py;
    }
    return { ...r, line: out };
  });
}

/** All kinds of nature together. The terrain knows which one lies where. */
const WILD = 1000;
/** A town smaller than this part of its block still counts from this many square metres on. */
const HAMLET = 6000;

/** Zone shapes without overlap: a later one takes the ground from an earlier one. */
function zonesOf(sketch: Sketch, frame: Paths, withWild: boolean): Map<number, Paths> {
  const out = new Map<number, Paths>();
  const kindOf = (i: number): number => {
    const zone = sketch.areas[i]?.zone ?? -1;
    return isWild(zone) ? WILD : zone;
  };
  for (let i = 0; i < sketch.areas.length; ) {
    const zone = kindOf(i);
    let j = i;
    while (kindOf(j) === zone) j++;
    const run = both(areaOf(sketch.areas.slice(i, j).map((a) => a.shape)), frame);
    for (const [other, paths] of out) if (other !== zone) out.set(other, minus(paths, run));
    if (zone !== WILD || withWild) out.set(zone, union([...(out.get(zone) ?? []), ...run]));
    i = j;
  }
  return out;
}

/** An area in loose parts, to find the few that lie near a block. */
class Pieces {
  private readonly all: { paths: Paths; box: [number, number, number, number] }[];
  private readonly whole: { paths: Paths; box: [number, number, number, number] }[];
  constructor(paths: Paths) {
    const loose = parts(paths);
    this.whole = loose.map((p) => ({ paths: p, box: extentOf(p) }));
    this.all = loose.flatMap((p) => {
      const [x0, y0, x1, y1] = extentOf(p);
      const whole = { paths: p, box: [x0, y0, x1, y1] as [number, number, number, number] };
      if (p.reduce((n, path) => n + path.length, 0) < 300) return [whole];
      // The edge of a forest has thousands of corners, and a block only touches a few of them.
      const out: (typeof whole)[] = [];
      for (let x = x0; x < x1; x += 300) {
        const column = both(p, box(x, y0, Math.min(x + 300, x1), y1));
        for (let y = y0; column.length > 0 && y < y1; y += 300) {
          const tile = both(column, box(x, y, Math.min(x + 300, x1), Math.min(y + 300, y1)));
          if (tile.length > 0) out.push({ paths: tile, box: extentOf(tile) });
        }
      }
      return out;
    });
  }
  near(block: Paths): Paths {
    const [x0, y0, x1, y1] = extentOf(block);
    // A block as big as an island touches all the tiles, so then the shapes themselves are simpler.
    const from = (x1 - x0) * (y1 - y0) > 1_500_000 ? this.whole : this.all;
    return from
      .filter(({ box: b }) => b[0] < x1 && b[2] > x0 && b[1] < y1 && b[3] > y0)
      .flatMap((p) => p.paths);
  }
}

/**
 * The lot maker takes a pavement off a block first, and a bent one can lose nearly everything that
 * way. Such a block is cut in two, with a footpath between the halves, until each part is simple
 * enough.
 */
function buildable(p: Poly, pavement: (tag: number) => number, tries = 6): Poly[] {
  const size = area(p);
  let wanted = size;
  p.x.forEach((x, i) => {
    const j = (i + 1) % p.x.length;
    const [ex, ey] = [(p.x[j] as number) - x, (p.y[j] as number) - (p.y[i] as number)];
    wanted -= Math.sqrt(ex * ex + ey * ey) * pavement(p.tag[i] as number);
  });
  const land = inset(p, pavement);
  const left = land.x.length < 3 ? 0 : area(land);
  const long = tightBox(p);
  const filled = size / ((long.u1 - long.u0) * (long.v1 - long.v0));
  // An L or a U is one block on paper, but its rows of lots would run over the gap.
  const bent = filled < 0.5 && size > 5000;
  if (tries === 0 || wanted < 300 || (left > wanted * 0.8 && !bent)) return [p];
  const at = (long.u0 + long.u1) / 2;
  return [
    ...cut(p, long.ux, long.uy, at, ROAD.none),
    ...cut(p, -long.ux, -long.uy, -at, ROAD.none),
  ].flatMap((half) => buildable(half, pavement, tries - 1));
}

/** The four zones of a town without zones drawn on it, busiest first. */
const TOWN = [0, 1, 3, 2];
const SQUARE = ZONES.indexOf("square");

/** The squares of the grid of guesses where people live, as one area per zone. */
function livedIn(sketch: Sketch): { zone: number; ground: Pieces }[] {
  const { guess } = sketch;
  if (!guess) return [];
  const squares = new Map<number, Paths>();
  for (let k = 0; k < guess.zones.length; ) {
    const zone = guess.zones[k] as number;
    let end = k + 1;
    // As long as it goes in this row.
    while (end % guess.across !== 0 && guess.zones[end] === zone) end++;
    if (zone >= 0 && !isWild(zone)) {
      const x = (k % guess.across) * guess.cell - sketch.width / 2;
      const y = Math.floor(k / guess.across) * guess.cell - sketch.height / 2;
      const strip = box(x, y, x + (end - k) * guess.cell, y + guess.cell);
      squares.set(zone, [...(squares.get(zone) ?? []), ...strip]);
    }
    k = end;
  }
  return [...squares].map(([zone, paths]) => ({ zone, ground: new Pieces(union(paths)) }));
}

/** What most of a block is, by the grid of guesses. -1: nobody knows. */
function guessFor(p: Poly, guess: Guess, width: number, height: number): number {
  const votes = new Map<number, number>();
  const vote = (x: number, y: number, much: number) => {
    const zone = guessAt(guess, width, height, x, y);
    if (zone >= 0) votes.set(zone, (votes.get(zone) ?? 0) + much);
  };
  const b = tightBox(p);
  for (let i = 0; i < 5; i++) {
    for (let j = 0; j < 5; j++) {
      const u = b.u0 + ((b.u1 - b.u0) * (i + 0.5)) / 5;
      const v = b.v0 + ((b.v1 - b.v0) * (j + 0.5)) / 5;
      const [x, y] = [u * b.ux - v * b.uy, u * b.uy + v * b.ux];
      if (holds(p, x, y)) vote(x, y, 1);
    }
  }
  if (votes.size === 0) vote(...centroid(p), 1);
  let [best, most] = [-1, 0];
  for (const [zone, n] of votes) if (n > most) [best, most] = [zone, n];
  return best;
}

function joinSets(a: PolySet, b: PolySet): PolySet {
  const shift = a.tag.length;
  return {
    start: Uint32Array.from([...a.start, ...Array.from(b.start.slice(1), (s) => s + shift)]),
    xy: Float32Array.from([...a.xy, ...b.xy]),
    tag: Uint8Array.from([...a.tag, ...b.tag]),
    kind: Uint8Array.from([...a.kind, ...b.kind]),
  };
}

/** Hands out the parts in the same order as `generate`, so the drawer can show them one by one. */
export function* generateSketch(
  drawn: Sketch,
  settings: Settings,
  options: SketchOptions = SKETCH_OPTIONS,
): Generator<Step, { city: City; report: SketchReport }> {
  const widths: Widths = [
    0,
    numberOf(settings, "highway-width"),
    numberOf(settings, "boulevard-width"),
    numberOf(settings, "avenue-width"),
    numberOf(settings, "street-width"),
  ];
  const pavement = numberOf(settings, "pavement-width");
  const [hw, hh] = [drawn.width / 2, drawn.height / 2];
  const coast = frameOf(drawn);
  const before = terrainOf(drawn, options.mountains, seedOf(settings, "islands"));

  const frame = box(-hw, -hh, hw, hh);
  const cuts = both(areaOf(drawn.cuts), frame);
  // A pond of a few metres is not worth a hole in the town.
  const still = (drawn.base === "land" ? parts(cuts) : [minus(frame, cuts)])
    .filter((p) => drawn.base === "water" || sizeOf(p) > 900)
    .flat();
  const maskOf = (paths: Paths) =>
    new Mask(
      drawn.width,
      drawn.height,
      ringsOf(paths).map((r) => r.flat()),
    );
  const all = toTheEdge(drawn);
  const lake = maskOf(still);
  const wound = options.windingRoads
    ? winding(
        all,
        before,
        (x, y) => lake.has(x, y) || Math.abs(x) > hw - 20 || Math.abs(y) > hh - 20,
      )
    : all;
  const landmarks = standing(drawn.landmarks ?? []);
  levelRoads(
    before,
    wound,
    widths,
    landmarks.map(({ kind, x, y }): [number, number, number] => {
      const [a, b] = landmarkOf(kind).plot;
      return [x, y, Math.sqrt(a * a + b * b) * 0.92];
    }),
  );
  const terrain = { ...before, heights: before.heights.slice(), zones: before.zones.slice() };
  // Water takes no sharp corners.
  const bent = (drawn.rivers ?? [])
    .filter((r) => r.line.length >= 4)
    .map(({ line, wide }) => {
      const points: Point[] = [];
      for (let i = 0; i < line.length; i += 2) {
        points.push([line[i] as number, line[i + 1] as number]);
      }
      return { wide, line: smooth(points, false, 2).flat() };
    });
  const rivers = onLand(bent, lake);
  clearSea(terrain, lake);
  const falls = (drawn.falls ?? []).map((f) => ({ ...f, high: f.high * options.mountains }));
  sharpenFalls(terrain, lake, falls);
  const drops = carveRivers(terrain, rivers, falls);
  yield { type: "coast", coasts: [coast], bridges: [], widths, pavement, terrain };

  const sketch: Sketch = { ...drawn, roads: wound.filter((r) => !r.tunnel) };
  const tunnels = wound
    .filter((r) => r.tunnel)
    .flatMap(({ road, line }): Tunnel[] =>
      insideFrame(line, hw, hh).map((part) => ({
        road,
        half: (widths[road] as number) / 2,
        line: part,
      })),
    );
  const running = minus(
    both(union(rivers.flatMap((r) => widen([r.line], r.wide / 2))), frame),
    still,
  );
  const water = running.length > 0 ? union([...still, ...running]) : still;
  // In the data a canal often stops at a bridge and goes on behind it. Its line runs through.
  const crossed = [...water, ...bent.flatMap((r) => widen([r.line], r.wide / 2))];
  const plots = landmarks.map(({ kind, x, y, turn }) => {
    const [a, b] = landmarkOf(kind).plot;
    const [c, s] = [cos((turn * TAU) / 360), sin((turn * TAU) / 360)];
    const at = (p: number, q: number) => [x + p * c - q * s, y + p * s + q * c];
    const ring = [at(-a, -b), at(a, -b), at(a, b), at(-a, b)].flat();
    return minus(both(areaOf([[ring]]), frame), water);
  });
  const beach = minus(both(areaOf(sketch.beaches), frame), water);

  const wide = [1, 2, 3, 4].flatMap((road) =>
    widen(
      sketch.roads.filter((r) => r.road === road).map((r) => r.line),
      (widths[road] as number) / 2,
    ),
  );
  const networks = parts(both(union(wide), frame)).map((paths) => ({ paths, size: sizeOf(paths) }));
  const biggest = networks.reduce((most, n) => Math.max(most, n.size), 0);
  /** Which network both mouths of each tunnel are on. */
  const joins = tunnels.map(({ line }) =>
    [line.slice(0, 2), line.slice(-2)].map(([x = 0, y = 0]) =>
      networks.find((n) =>
        inShape(
          ringsOf(n.paths).map((r) => r.flat()),
          x,
          y,
        ),
      ),
    ),
  );
  const kept = networks.filter(
    (n) => n.size > biggest * 0.04 || joins.some((both_) => both_.includes(n)),
  );
  const asphalt = kept.flatMap((n) => n.paths);
  let loose = kept.map((n) => new Set([n]));
  for (const ends of joins) {
    const touched = loose.filter((g) => ends.some((n) => n && g.has(n)));
    if (touched.length < 2) continue;
    loose = loose.filter((g) => !touched.includes(g));
    loose.push(new Set(touched.flatMap((g) => [...g])));
  }

  const roads = new RoadMap(sketch, widths);
  const free = minus(minus(minus(minus(frame, asphalt), water), beach), plots.flat());
  const lived = livedIn(sketch);
  // When all that nobody claims becomes nature, there is no need to cut the nature out first.
  const rested = sketch.wild !== undefined || (sketch.guess !== undefined && lived.length === 0);
  const zoned = [...zonesOf(sketch, frame, !rested)].map(([zone, paths]) => ({
    zone,
    ground: new Pieces(paths),
  }));
  const bustle = new Bustle(sketch);
  const rng = new Rng(seedOf(settings, "streets"), 60);
  const order = numberOf(settings, "street-order");

  /** Blocks without a zone get one afterwards, when it is known how busy each of them is. */
  const blocks: { p: Poly; zone: number }[] = [];
  const tagged = (p: Poly): Poly => {
    const n = p.x.length;
    p.tag = p.x.map((x, i) => {
      const [y, j] = [p.y[i] as number, (i + 1) % n];
      return roads.at((x + (p.x[j] as number)) / 2, (y + (p.y[j] as number)) / 2);
    });
    return p;
  };
  /** Nature in tiles, so only what is on the screen has to grow its trees. */
  const addWild = (paths: Paths) => {
    const pieces = sizeOf(paths) > 70_000 ? tiles(paths, 250) : solid(paths);
    for (const p of pieces) {
      if (area(p) >= 12) blocks.push({ p: tagged(p), zone: wildAt(before, ...centroid(p)) });
    }
  };
  const addBlock = (paths: Paths, zone: number) => {
    if (zone === WILD) return addWild(paths);
    for (const p of solid(withoutSlivers(paths, NARROW / 2))) {
      if (area(p) >= 120) blocks.push({ p: tagged(p), zone });
    }
  };
  /** Gives every zone its part of a block. Returns what nobody claimed. */
  const share = (block: Paths, among: typeof zoned): Paths => {
    let rest = block;
    for (const { zone, ground: all } of among) {
      const ground = all.near(rest);
      if (ground.length === 0) continue;
      const inside = both(rest, ground);
      const [mine, whole] = [sizeOf(inside), Math.max(1, sizeOf(rest))];
      if (mine < whole * 0.12 && mine < HAMLET) continue;
      // Nearly all of it: then the edges are not worth a border.
      if (mine > whole * 0.75 && whole - mine < HAMLET) {
        addBlock(rest, zone);
        return [];
      }
      addBlock(inside, zone);
      rest = minus(rest, ground);
    }
    return rest;
  };
  for (const block of parts(free)) {
    let rest = share(block, zoned);
    if (rest.length === 0) continue;
    if (rested) addWild(rest);
    else if (sketch.guess && sizeOf(rest) > 40_000) {
      // Too big for one answer: houses where the houses are, and nature in between.
      rest = share(rest, lived);
      if (rest.length > 0) addWild(rest);
    } else addBlock(rest, -1);
  }

  const busy = blocks.map(({ p }) => bustle.at(...centroid(p)));
  if (sketch.guess) {
    blocks.forEach((b, i) => {
      if (b.zone >= 0) return;
      const zone = guessFor(b.p, sketch.guess as Guess, sketch.width, sketch.height);
      // Nothing stands on it in the real world. In a town that is a square, outside it nature.
      const bare = isWild(zone) && area(b.p) < 9000 && (busy[i] as number) > 1500;
      b.zone = bare ? SQUARE : zone;
    });
  }
  const open = [...blocks.keys()]
    .filter((i) => (blocks[i] as (typeof blocks)[number]).zone < 0)
    .sort((a, b) => (busy[b] as number) - (busy[a] as number) || a - b);
  const land = blocks.reduce((sum, b) => sum + area(b.p), 0);
  let passed = 0;
  let step = 0;
  let upTo = 0;
  const limits = TOWN.map((zone) => {
    upTo += (land * numberOf(settings, `${ZONES[zone]}-share`)) / 100;
    return upTo;
  });
  for (const i of open) {
    const b = blocks[i] as (typeof blocks)[number];
    while (step < limits.length && passed >= (limits[step] as number)) step++;
    b.zone = TOWN[step] ?? SUBURBS;
    passed += area(b.p);
  }

  const packed = new PolyList();
  const list = {
    push(p: Poly, zone: number) {
      if (isWild(zone)) return packed.push(p, zone);
      for (const piece of buildable(p, (tag) => pavementOf(tag, pavement, zone))) {
        packed.push(piece, zone);
      }
    },
  };
  for (const { p, zone } of blocks) {
    const name = ZONES[zone];
    const depth = numberOf(settings, `${name}-block-depth`);
    const length = numberOf(settings, `${name}-block-length`);
    const big = area(p) > depth * length * 2.6 && !isOpen(zone) && zone !== 7;
    if (!options.fillStreets || !big) {
      list.push(p, zone);
      continue;
    }
    const cell = { ...p, tag: p.tag.map((t) => t + DONE) };
    for (const piece of streets(cell, depth, length, order, widths, rng)) {
      const kerb = inset(piece, (tag) => (tag >= DONE ? 0 : (widths[tag] as number) / 2));
      if (kerb.x.length < 3 || area(kerb) < 120) continue;
      kerb.tag = kerb.tag.map((t) => t % DONE);
      list.push(kerb, zone);
    }
  }

  // The middle of the busiest part is where the towers stand highest.
  let [cx, cy, sum] = [0, 0, 0];
  for (const { p, zone } of blocks) {
    if (zone !== 0) continue;
    const [x, y] = centroid(p);
    const a = area(p);
    cx += x * a;
    cy += y * a;
    sum += a;
  }
  if (sum > 0) [cx, cy] = [cx / sum, cy / sum];
  const labels: Label[] = [
    { text: sketch.name, x: 0, y: -hh * 0.96, big: true },
    ...sketch.names.map((n) => ({ ...n, big: false })),
  ];
  const ground: Ground = { index: 0, blocks: packed.pack(), labels };
  yield { type: "ground", ground };

  const reach = Math.sqrt((hw * hh * 4) / (TAU / 2));
  const plan = {
    index: 0,
    name: sketch.name,
    x: cx,
    y: cy,
    theme: -1,
    mean: reach,
    anchors: [],
    coast: { road: new Float64Array(RAYS).fill(reach) },
  } as unknown as Plan;
  const seed = seedOf(settings, "buildings");
  const lots = buildLots(settings, plan, [coast], [], ground.blocks, seed, pavement);

  const extras = new Extras();
  const waterOnly = minus(still, asphalt);
  for (const p of tiles(waterOnly, 300)) {
    extras.path(p, nearFall(falls, ...centroid(p)) ? PATH.rapids : PATH.basin);
  }
  // The river is there under the bridges too: they lie high above it.
  for (const p of tiles(running, 300)) extras.path(p, PATH.river);
  layBeach(extras, minus(beach, asphalt), new Rng(seed, 61));
  const byRiver = new Near(
    rivers.map((r) => r.line),
    60,
  );
  const atRiver = (x: number, y: number) => {
    const { far, id } = byRiver.at(x, y);
    return id >= 0 && far < (rivers[id] as River).wide / 2 + 1;
  };
  for (const [shore, kind, half] of [
    [waterOnly, PATH.wall, 0.7],
    [running, PATH.rock, 1.3],
  ] as const) {
    for (const ring of ringsOf(shore)) {
      // A wall along the water, but not where the water runs on over the edge or into a river.
      for (let i = 0; i < ring.length; i++) {
        const [a, b] = [ring[i] as Point, ring[(i + 1) % ring.length] as Point];
        const edge = ([x, y]: Point) => Math.abs(x) > hw - 0.1 || Math.abs(y) > hh - 0.1;
        if (edge(a) && edge(b)) continue;
        const wall = kind === PATH.wall;
        if (atRiver((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) === wall && rivers.length > 0) continue;
        extras.stroke([a, b], false, half, kind);
      }
    }
  }
  const spray = new Rng(seed, 62);
  for (const d of drops) {
    // White water where it lands, and what came down with it.
    const [x, y] = [d.x + d.dx * (d.half * 0.5 + 8), d.y + d.dy * (d.half * 0.5 + 8)];
    if (Math.abs(x) > hw - 30 || Math.abs(y) > hh - 30) continue;
    const pool = areaOf([[blob(x, y, d.half * 1.3 + 5, spray).flat()]]);
    for (const p of solid(both(pool, running))) extras.path(p, PATH.foam);
    for (let k = 0; k < 6; k++) {
      const [along, side] = [spray.range(-4, d.half + 14), (k % 2 ? 1 : -1) * d.half];
      const off = side * spray.range(0.75, 1.25);
      extras.spot(
        SPOT.rock,
        d.x + d.dx * along - d.dy * off,
        d.y + d.dy * along + d.dx * off,
        d.dx,
        d.dy,
      );
    }
  }
  landmarks.forEach(({ kind, x, y, turn }, i) => {
    const under = { paved: PATH.paved, clearing: PATH.clearing, sand: PATH.sand, dirt: PATH.dirt };
    for (const p of tiles(minus(plots[i] as Paths, asphalt), 300)) {
      extras.path(p, under[landmarkOf(kind).ground]);
    }
    extras.spot(SPOT[kind], x, y, cos((turn * TAU) / 360), sin((turn * TAU) / 360));
  });
  const exits = exitsOf(sketch, widths);
  if (options.roadblocks && sketch.base === "land") {
    const on = (x: number, y: number) => Math.abs(x) < hw - 0.5 && Math.abs(y) < hh - 0.5;
    for (const e of exits) blockRoad(extras, e, on);
  }
  const more = extras.paths.pack();
  const built: Built = {
    ...lots,
    paths: joinSets(lots.paths, more),
    spots: Float32Array.from([...lots.spots, ...extras.spots]),
    spotKind: Uint8Array.from([...lots.spotKind, ...extras.spotKind]),
    decks: Float32Array.from(
      decksOf(sketch.roads, widths, maskOf(union(crossed)), terrain, before),
    ),
    tunnels,
  };
  yield { type: "built", built };

  const island: Island = { ...coast, ...ground, ...built };
  const { lines } = measure([island]);
  const city: City = {
    islands: [island],
    bridges: [],
    widths,
    pavement,
    parkedOver: Math.min(
      (numberOf(settings, "parked-on-pavement") / 100) * CAR_WIDTH,
      pavement * 0.5,
    ),
    thingSeed: seedOf(settings, "things"),
    // The numbers in the settings are for the standard map, so a small map gets its part of them.
    thingCounts: THINGS.map((t, i) =>
      Math.round(
        (numberOf(settings, t.setting) * (lines[i]?.all ?? 0)) / (STANDARD[i] ?? Infinity),
      ),
    ),
    terrain,
    code: codeOf([island], [], terrain),
  };
  yield { type: "done", city };
  return {
    city,
    report: {
      blocks: ground.blocks.kind.length,
      exits: exits.length,
      loose: networks.length - kept.length,
      networks: loose.length,
    },
  };
}

/**
 * `measure(makeCity(defaults()).islands).lines[i].all`: how much room the standard map has for each
 * kind in `THINGS`. A test keeps it in step.
 */
export const STANDARD: number[] = [
  3926922, 7783543, 652672, 649356, 615012, 3926922, 7783543, 216693, 552920, 615012, 388912,
  258074, 615012, 615012, 207176, 615012, 677197,
];

export function makeSketchCity(
  sketch: Sketch,
  settings: Settings = { ...defaults(), ...SKETCH_DEFAULTS },
  options?: SketchOptions,
): { city: City; report: SketchReport } {
  const steps = generateSketch(sketch, settings, options);
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}

/** An island in a frame of nothing but water. Then the sea can go on for ever. */
function inTheSea({ width, height, cuts }: Sketch): boolean {
  const [hw, hh] = [width / 2 - 2, height / 2 - 2];
  for (let i = -20; i <= 20; i++) {
    for (const [x, y] of [
      [(i / 20) * hw, -hh],
      [(i / 20) * hw, hh],
      [-hw, (i / 20) * hh],
      [hw, (i / 20) * hh],
    ] as [number, number][]) {
      if (!cuts.some((shape) => inShape(shape, x, y))) return false;
    }
  }
  return true;
}

/** On the map of a whole island two landmarks can end up on top of each other. The first one stays. */
function standing(all: SketchLandmark[]): SketchLandmark[] {
  const reach = (l: SketchLandmark) => Math.max(...landmarkOf(l.kind).plot);
  const out: SketchLandmark[] = [];
  for (const l of all) {
    const free = out.every((o) => {
      const far = (o.x - l.x) * (o.x - l.x) + (o.y - l.y) * (o.y - l.y);
      const least = (reach(o) + reach(l)) * 0.9;
      return far > least * least;
    });
    if (free) out.push(l);
  }
  return out;
}

/** The whole map as one flat "island", so everything that works on islands works on it. */
function frameOf(sketch: Sketch): Coast {
  const { name, width, height } = sketch;
  const sea = sketch.base === "water" || inTheSea(sketch);
  const [hw, hh] = [width / 2, height / 2];
  const corners: Ring = [-hw, -hh, hw, -hh, hw, hh, -hw, hh];
  const shore: number[] = [];
  const each = 16;
  for (let k = 0; k < 4; k++) {
    const [ax, ay] = [corners[k * 2] as number, corners[k * 2 + 1] as number];
    const [bx, by] = [corners[(k * 2 + 2) % 8] as number, corners[(k * 2 + 3) % 8] as number];
    for (let i = 0; i < each; i++) {
      shore.push(ax + ((bx - ax) * i) / each, ay + ((by - ay) * i) / each);
    }
  }
  const points = shore.length / 2;
  const none = () => new Float32Array(points);
  return {
    index: 0,
    name,
    theme: -1,
    x: 0,
    y: 0,
    shore: Float32Array.from(shore),
    city: Float32Array.from(shore),
    shoreKind: new Uint8Array(points).fill(SHORE.wall),
    sand: none(),
    rock: none(),
    drop: none(),
    quays: [],
    groynes: [],
    edge: sea ? "sea" : "void",
  };
}

/** Sand with towels and parasols. */
function layBeach(extras: Extras, beach: Paths, rng: Rng) {
  for (const p of tiles(beach, 200)) {
    extras.path(p, PATH.sand);
    const inner = inset(p, () => 3);
    if (inner.x.length < 3) continue;
    const [x0, x1] = [Math.min(...inner.x), Math.max(...inner.x)];
    const [y0, y1] = [Math.min(...inner.y), Math.max(...inner.y)];
    for (let k = 0; k < area(inner) / 260; k++) {
      const [x, y] = [rng.range(x0, x1), rng.range(y0, y1)];
      if (!holds(inner, x, y)) continue;
      extras.spot(rng.next() < 0.5 ? SPOT.parasol : SPOT.towel, x, y, 1, 0);
    }
  }
}

/** A row of barriers right across the road, and cones in front of it. `on`: is this on the map? */
function blockRoad(
  extras: Extras,
  { x, y, dx, dy, half }: Exit,
  on: (x: number, y: number) => boolean,
) {
  const unit = 3.2;
  const count = Math.max(1, Math.ceil((half * 2 + 3) / unit));
  const at = (back: number, side: number): Point => [
    x - dx * back - dy * side,
    y - dy * back + dx * side,
  ];
  for (let i = 0; i < count; i++) {
    const side = (i - (count - 1) / 2) * unit;
    const [wall, cone] = [at(5, side), at(10, side)];
    if (on(...wall)) extras.spot(SPOT.roadblock, ...wall, dx, dy);
    if (i % 2 === 0 && on(...cone)) extras.spot(SPOT.cone, ...cone, dx, dy);
  }
}

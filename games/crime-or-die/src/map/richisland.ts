/**
 * The rich island (rows 498 and 502 to 507), put together: the shape of `estate.ts`, a mansion on every plot, and what lies in between.
 * See docs/crime-or-die/new-islands.md.
 */
import type { Raise } from "./airport";
import { DESIGNS } from "./designs";
import { CIRCLE, layShape, type Shape } from "./estate";
import { circle, Extras, type Point } from "./extras";
import { layCourse } from "./golf";
import { planCourse } from "./golfplan";
import { SMALL } from "./mansiondesigns";
import { layMansion, type Neighbour } from "./mansions";
import { Rng, TAU } from "./num";
import { cityRadiusAt, type Plan, type Warp } from "./plan";
import { centroid, holder, type Poly, PolyList } from "./poly";
import { layClub, layQuarter, layRichPark } from "./richplaces";
import { PARKS, type Settings, ULTRA } from "./settings";
import { dressShore } from "./shore";
import { Land, outline } from "./taken";
import { tidied } from "./tidy";
import { noTransit } from "./transit";
import {
  BUILDING_STRIDE,
  type Built,
  type Coast,
  type Ground,
  PARK,
  PATH,
  ROAD,
  SPOT,
  type Widths,
} from "./types";

const RICH = ULTRA;
/** Metres from the end of the avenue to the back of the club house. */
const CLUB = 106;

const shapes = new WeakMap<Coast, Shape>();
function shapeOf(plan: Plan, coast: Coast, warp: Warp, widths: Widths, seed: number): Shape {
  const old = shapes.get(coast);
  if (old) return old;
  const made = layShape(plan, coast, warp, widths, seed);
  shapes.set(coast, made);
  return made;
}

export function richGround(
  settings: Settings,
  plan: Plan,
  coast: Coast,
  warp: Warp,
  widths: Widths,
  seed: number,
): Ground {
  const { blocks, roads } = shapeOf(plan, coast, warp, widths, seed);
  const list = new PolyList();
  for (const b of blocks) list.push(b, RICH);
  const [x, y] = warp(plan.x, plan.y);
  const [nx, ny] = warp(plan.x, plan.y - cityRadiusAt(plan, TAU * 0.75));
  return {
    index: plan.index,
    blocks: list.pack(),
    waters: [],
    crossings: [],
    districts: [{ name: "Ultra rich side", zone: RICH, theme: -1, landmark: -1, x, y }],
    blockDistrict: new Int16Array(blocks.length),
    roads,
    streets: roads,
    transit: noTransit(settings),
    viaducts: [],
    station: -1,
    labels: [
      { text: plan.name, x: nx, y: ny, big: true },
      { text: "Ultra rich side", sub: "Only by ferry", x, y, big: false },
    ],
  };
}

/** Whether a building there would stand in one that is there already. */
function hits(
  buildings: readonly number[],
  x: number,
  y: number,
  ux: number,
  uy: number,
  width: number,
  depth: number,
): boolean {
  type Box = readonly [x: number, y: number, ux: number, uy: number, w: number, d: number];
  const spots = [-1, 0, 1].flatMap((s) => [-1, 0, 1].map((t) => [s / 2, t / 2] as const));
  /** Whether a corner, a side or the middle of the one lies in the other. */
  const inside = ([ax, ay, aux, auy, aw, ad]: Box, [bx, by, bux, buy, bw, bd]: Box) =>
    spots.some(([s, t]) => {
      const [px, py] = [
        ax + s * aw * aux - t * ad * auy - bx,
        ay + s * aw * auy + t * ad * aux - by,
      ];
      return (
        Math.abs(px * bux + py * buy) < bw / 2 + 0.5 && Math.abs(py * bux - px * buy) < bd / 2 + 0.5
      );
    });
  const own: Box = [x, y, ux, uy, width, depth];
  for (let k = 0; k < buildings.length; k += BUILDING_STRIDE) {
    const old = buildings.slice(k, k + 6) as unknown as Box;
    if (Math.abs(old[0] - x) > 90 || Math.abs(old[1] - y) > 90) continue;
    if (inside(own, old) || inside(old, own)) return true;
  }
  return false;
}

export function layRich(
  settings: Settings,
  plan: Plan,
  coasts: Coast[],
  warp: Warp,
  widths: Widths,
  seed: number,
): Built {
  const coast = coasts[plan.index] as Coast;
  const shape = shapeOf(plan, coast, warp, widths, seed);
  const out = new Extras();
  const lots = new PolyList();
  const [lotPark, lotPaths, lotBuilding]: [number[], number[], number[]] = [[], [], []];
  const buildings: number[] = [];
  const kinds: number[] = [];
  const sea = new Land(coasts, plan.index);
  dressShore(out, settings, coast, [], [], sea, null, new Rng(seed, 43, plan.index));
  const shorePaths = out.pathCount;
  const dice = new Rng(seed, 104, plan.index);
  const raise: Raise = (x, y, ux, uy, width, depth, height, design) => {
    buildings.push(x, y, ux, uy, width, depth, height, dice.next(), 0);
    kinds.push(DESIGNS.findIndex((d) => d.name === design));
  };
  const add = (p: Poly, zone: number, park: number, from: number, building = -1) => {
    lots.push(p, zone);
    lotPark.push(park);
    lotPaths.push(from, out.pathCount);
    lotBuilding.push(building);
  };
  const green = (p: Poly, park: number) => add(p, PARKS, park, out.pathCount);

  golf();
  club();
  park();
  quarter();
  for (const p of shape.seaside) green(p, PARK.green);
  const built: Neighbour[] = [];
  /** In a bend two plots share a strip, and what stands behind the one house may not stand in what stands behind the other. */
  const beside: Raise = (x, y, ux, uy, width, depth, height, design) => {
    const isTaken = design in SMALL && hits(buildings, x, y, ux, uy, width, depth);
    if (!isTaken) raise(x, y, ux, uy, width, depth, height, design);
  };
  shape.plots.forEach((plot, k) => {
    const from = out.pathCount;
    const building = kinds.length;
    const own = layMansion(out, plot, beside, new Rng(seed, 105, plan.index * 1000 + k), built);
    if (own) built.push(own);
    add(plot.lot, RICH, own ? PARK.none : PARK.green, from, own ? building : -1);
  });
  // The circle at the end of a dead end, with one big tree in the middle.
  for (const { line } of shape.closes) {
    const [x, y] = line[line.length - 1] as Point;
    out.path(circle(x, y, CIRCLE, 24), PATH.lot);
    out.path(circle(x, y, 4, 14), PATH.clearing);
    out.spot(SPOT.tree, x, y);
  }
  trees();
  for (const { at, way, isWide } of shape.posts) {
    out.spot(isWide ? SPOT.widepost : SPOT.guardpost, ...at, ...way);
  }

  const laid = {
    paths: out.paths.pack(),
    buildings: Float32Array.from(buildings),
    buildingKind: Uint8Array.from(kinds),
    spots: out.spots.take(),
    spotKind: out.spotKind.take(),
  };
  return {
    index: plan.index,
    lots: lots.pack(),
    lotBuilding: Int32Array.from(lotBuilding),
    buildingZone: Uint8Array.from(kinds, () => RICH),
    lotPark: Uint8Array.from(lotPark),
    lotPaths: Uint32Array.from(lotPaths),
    shorePaths,
    fields: out.fields.take(),
    ...laid,
    ...tidied(laid, shape.blocks, outline(coast.city)),
    airfields: [],
    places: [],
  };

  /** From a spot to the middle of the island. */
  function inwards([x, y]: Point): Point {
    const [mx, my] = warp(plan.x, plan.y);
    const long = Math.sqrt((mx - x) * (mx - x) + (my - y) * (my - y)) || 1;
    return [(mx - x) / long, (my - y) / long];
  }
  /** The casino on the one side of the avenue and the hotel on the other: which one is where is up to the dice. */
  function quarter() {
    const [[sx, sy], [ex, ey]] = [shape.avenue[0], shape.avenue[1]] as [Point, Point];
    const long = Math.sqrt((ex - sx) * (ex - sx) + (ey - sy) * (ey - sy)) || 1;
    const inland: Point = [(ex - sx) / long, (ey - sy) / long];
    const own = new Rng(seed, 110, plan.index);
    const names = ["casino", "grand-hotel"] as const;
    const first = own.int(2);
    shape.quarter.forEach((lot, k) => {
      const [cx, cy] = centroid(lot);
      // To which side of the avenue it lies, square to that.
      const turns = inland[0] * (cy - sy) - inland[1] * (cx - sx) > 0 ? 1 : -1;
      const away: Point = [-inland[1] * turns, inland[0] * turns];
      const [from, building] = [out.pathCount, kinds.length];
      layQuarter(out, lot, inland, away, names[(first + k) % 2] ?? "casino", raise, own);
      add(lot, RICH, PARK.none, from, building);
    });
  }
  function club() {
    const end = shape.avenue[shape.avenue.length - 1] as Point;
    const [from, building] = [out.pathCount, kinds.length];
    layClub(out, shape.club, inwards(end), end, raise, new Rng(seed, 108, plan.index));
    add(shape.club, RICH, PARK.none, from, building);
  }
  function park() {
    const from = out.pathCount;
    layRichPark(
      out,
      shape.park,
      inwards(centroid(shape.park)),
      raise,
      new Rng(seed, 109, plan.index),
    );
    add(shape.park, PARKS, PARK.walking, from);
  }
  /** The course begins behind the club house, at the end of the avenue, and looks at the middle of the island. */
  function golf() {
    const [ex, ey] = shape.avenue[shape.avenue.length - 1] as Point;
    const way = inwards([ex, ey]);
    const from: Point = [ex + way[0] * CLUB, ey + way[1] * CLUB];
    const start = out.pathCount;
    const course = planCourse(shape.golf, from, way, new Rng(seed, 106, plan.index));
    layCourse(out, shape.golf, course, from, new Rng(seed, 107, plan.index), seed);
    add(shape.golf, PARKS, PARK.golf, start);
  }

  /** One kind of tree along every road, by which you know it. Nowhere in a gate or on another road. */
  function trees() {
    const names = ["palm", "tree", "pine", "palm", "tree"] as const;
    const halfOf = (road: number) => (widths[road] ?? 11) / 2;
    const roads = shape.lines.map(({ points, road }) => ({ points, half: halfOf(road) }));
    const isFree = (x: number, y: number, own: number) =>
      roads.every(({ points, half }, k) => k === own || !isNear(x, y, points, half + 1.5));
    const lands = shape.blocks.map(holder);
    shape.lines.forEach(({ points, road, closed }, k) => {
      const name = road === ROAD.avenue ? "palm" : (names[k % names.length] as (typeof names)[0]);
      const step = road === ROAD.avenue ? 9 : 17;
      const off = halfOf(road) + 2.1;
      const all = closed ? [...points, points[0] as Point] : points;
      let next = step / 2;
      for (let i = 1; i < all.length; i++) {
        const [[ax, ay], [bx, by]] = [all[i - 1] as Point, all[i] as Point];
        const long = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
        for (; next < long; next += step) {
          const [ux, uy] = [(bx - ax) / long, (by - ay) / long];
          for (const s of [-1, 1]) {
            const [x, y] = [ax + ux * next - uy * off * s, ay + uy * next + ux * off * s];
            const isLand = lands.some((isOn) => isOn(x, y));
            if (isLand && isFree(x, y, k)) out.spot(SPOT[name], x, y);
          }
        }
        next -= long;
      }
    });
  }
}

/** Whether a spot lies no more than so many metres from a line. */
function isNear(x: number, y: number, points: readonly Point[], room: number): boolean {
  // Most pieces are far away, and that is seen at once. A hair more, so what is rounded off changes nothing.
  const reach = room + 0.001;
  for (let k = 1; k < points.length; k++) {
    const a = points[k - 1] as Point;
    const b = points[k] as Point;
    const ax = a[0];
    const ay = a[1];
    const bx = b[0];
    const by = b[1];
    if (Math.min(ax, bx) - x > reach || x - Math.max(ax, bx) > reach) continue;
    if (Math.min(ay, by) - y > reach || y - Math.max(ay, by) > reach) continue;
    const ex = bx - ax;
    const ey = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)));
    const dx = ax + ex * t - x;
    const dy = ay + ey * t - y;
    if (Math.sqrt(dx * dx + dy * dy) <= room) return true;
  }
  return false;
}

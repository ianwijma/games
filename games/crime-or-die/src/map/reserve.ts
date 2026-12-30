/**
 * The nature island (row 499): a street along the wall where the ferry lies, a car park behind it, and from there everything is on
 * foot. One path goes all the way round, others go up the hill and to the water. The land is the wild land of `nature.ts`, a few
 * kinds side by side with bent lines between them. See docs/crime-or-die/new-islands.md.
 */
import type { Raise } from "./airport";
import { DESIGNS } from "./designs";
import { circle, Extras, type Point, smooth } from "./extras";
import { cityRadiusAt, type Plan, type Warp } from "./islands";
import { layNature, NATURE_PARK, type Nature } from "./nature";
import { cos, Rng, sin, TAU } from "./num";
import {
  area,
  type CutLine,
  centroid,
  holds,
  oriented,
  type Poly,
  PolyList,
  polyAt,
  split,
} from "./poly";
import { PARKS, type Settings, ZONES } from "./settings";
import { dressShore } from "./shore";
import { Land, outline } from "./taken";
import { heightAt } from "./terrain";
import { noTransit } from "./transit";
import {
  type Built,
  type Coast,
  type Ground,
  PARK,
  PARKING,
  PATH,
  ROAD,
  SPORT,
  SPOT,
  type SpotName,
  type Terrain,
} from "./types";

const COUNTRY = ZONES.indexOf("countryside");
/** Metres of the street along the wall, to both sides of the ferry, and how wide it is. */
const STREET = { half: 84, wide: 11 } as const;
/** The car park: places in a row, rows, and metres between it and the street. */
const CARS = { places: 18, rows: 2, off: 7 } as const;
/** Metres from the street to where the wild begins. */
const YARD = 86;

/** The side of the ferry, in its own directions: `s` along the coast, `d` inland from the edge of the land. */
class Dock {
  readonly x: number;
  readonly y: number;
  /** Along the coast, and inland. */
  readonly ax: number;
  readonly ay: number;
  readonly nx: number;
  readonly ny: number;
  constructor({ city, far }: Coast) {
    const n = city.length / 2;
    const at = (i: number): Point => {
      const k = ((i % n) + n) % n;
      return [city[k * 2] as number, city[k * 2 + 1] as number];
    };
    const i = far?.dock ?? 0;
    // As long as the street: a wall has corners here and there.
    let k = 1;
    const wide = ([px, py]: Point, [qx, qy]: Point) =>
      (px - qx) * (px - qx) + (py - qy) * (py - qy);
    const most = STREET.half * 2;
    while (k < n / 8 && wide(at(i - k), at(i + k)) < most * most) k++;
    const [[px, py], [qx, qy]] = [at(i - k), at(i + k)];
    const long = Math.sqrt(wide([px, py], [qx, qy])) || 1;
    [this.ax, this.ay] = [(qx - px) / long, (qy - py) / long];
    // The coast runs clockwise on a map with y to the south, so inland is to the right.
    [this.nx, this.ny] = [-this.ay, this.ax];
    [this.x, this.y] = at(i);
  }
  at(s: number, d: number): Point {
    return [this.x + this.ax * s + this.nx * d, this.y + this.ay * s + this.ny * d];
  }
  /** How far inland the edge of the land lies at `s`. Below 0: it sticks out there. */
  edge(town: Poly, s: number): number {
    let d = -40;
    while (d < 60 && !holds(town, ...this.at(s, d))) d += 1;
    return d;
  }
}

const lineOf = (points: Point[], tag: number): CutLine => ({
  x: points.map(([x]) => x),
  y: points.map(([, y]) => y),
  left: points.map(() => tag),
  right: points.map(() => tag),
});
const biggest = (all: Poly[]): Poly => all.reduce((a, b) => (area(b) > area(a) ? b : a));

/** At which points of the coast a road runs along the edge of the city, with a promenade. On wild land that is only at the ferry. */
export function coastRoadAt(coast: Coast): (i: number) => boolean {
  if (!coast.far?.parts.includes("nature")) return () => true;
  const { city } = coast;
  const { x, y, ax, ay, nx, ny } = new Dock(coast);
  return (i) => {
    const [dx, dy] = [(city[i * 2] as number) - x, (city[i * 2 + 1] as number) - y];
    return Math.abs(dx * ax + dy * ay) <= STREET.half && Math.abs(dx * nx + dy * ny) < 60;
  };
}

/** The land without the street along the wall. */
function landOf(coast: Coast, dock: Dock): Poly {
  const town = outline(coast.city);
  const whole = oriented({ ...town, tag: town.x.map(() => ROAD.none) });
  const points: Point[] = [];
  const { half, wide } = STREET;
  points.push(dock.at(-half, dock.edge(town, -half) - 30));
  for (let s = -half; s <= half; s += 12) points.push(dock.at(s, dock.edge(town, s) + wide));
  points.push(dock.at(half, dock.edge(town, half) - 30));
  return biggest(split(whole, lineOf(points, ROAD.street)));
}

/** How the island is divided, and where its paths run. */
interface Division {
  dock: Dock;
  land: Poly;
  /** Metres from the edge of the land to where the street ends. */
  first: number;
  yard: Poly;
  wild: Poly[];
  /** The first one goes all the way round, the second one from there to the car park, and the others have an end somewhere nice. */
  paths: Point[][];
  /** Where the path into the wild begins, and the lookout on the hill, when there is one. */
  gate: Point;
  top: Point | null;
}
const divided = new WeakMap<Coast, Division>();
function divisionOf(plan: Plan, coast: Coast, seed: number): Division {
  const old = divided.get(coast);
  if (old) return old;
  const made = divide(plan, coast, new Rng(seed, 92, plan.index));
  divided.set(coast, made);
  return made;
}
function divide(plan: Plan, coast: Coast, rng: Rng): Division {
  const dock = new Dock(coast);
  const land = landOf(coast, dock);
  const first = dock.edge(outline(coast.city), 0) + STREET.wide;

  /** A bent line right across the island, from sea to sea. The land changes the way a stream runs, never in a straight line. */
  const across = (x: number, y: number, dx: number, dy: number): Point[] => {
    const reach = plan.mean * 2.4;
    const count = Math.ceil(reach / 65);
    let off = 0;
    const raw = Array.from({ length: count * 2 + 1 }, (_, k): Point => {
      const t = (k / count - 1) * reach;
      off = off * 0.6 + rng.range(-52, 52);
      return [x + dx * t - dy * off, y + dy * t + dx * off];
    });
    return smooth(raw, false, 2);
  };
  const halves = (all: Poly[], line: Point[]) =>
    all.flatMap((p) => split(p, lineOf(line, ROAD.none))).filter((p) => area(p) > 400);
  // First the yard with the car park, in half a circle round where you come in.
  const bow = Array.from({ length: 17 }, (_, k): Point => {
    const a = (k / 16) * (TAU / 2);
    const r = STREET.half + 34 + rng.range(-7, 7);
    return dock.at(-cos(a) * r, k % 16 === 0 ? -90 : sin(a) * (first + YARD));
  });
  const cut = split(land, lineOf(smooth(bow, false, 2), ROAD.none));
  const isYard = (p: Poly) => holds(p, ...dock.at(0, first + 12));
  const yard = cut.find(isYard) ?? biggest(cut);
  // Behind it pieces of wild land: in two halves, and each of those in two again, not at the same place.
  let far = first + YARD;
  while (holds(land, ...dock.at(0, far + 40))) far += 40;
  const inland = (part: number) => first + YARD + (far - first - YARD) * part;
  const middle = across(...dock.at(rng.range(-50, 50), inland(0.5)), dock.nx, dock.ny);
  const wild = halves(
    cut.filter((p) => p !== yard),
    middle,
  ).flatMap((half) => {
    const line = across(...dock.at(0, inland(rng.range(0.3, 0.62))), dock.ax, dock.ay);
    return halves([half], line);
  });

  const gate = dock.at(0, first + YARD - 6);
  const [cx, cy] = [coast.x, coast.y];
  const inside = (p: Point) => holds(land, ...p) && !holds(yard, ...p);
  /** All the way round, at a changing distance from the water. */
  const spots = Array.from({ length: 26 }, (_, k): Point => {
    const angle = (k / 26) * TAU;
    let r = cityRadiusAt(plan, angle) * rng.range(0.6, 0.86);
    const at = (): Point => [cx + cos(angle) * r, cy + sin(angle) * r];
    for (let n = 0; n < 30 && !inside(at()); n++) r *= 0.94;
    return at();
  });
  const round = smooth(spots, true, 3);
  const nearest = (x: number, y: number): Point =>
    round.reduce((a, b) =>
      (b[0] - x) * (b[0] - x) + (b[1] - y) * (b[1] - y) <
      (a[0] - x) * (a[0] - x) + (a[1] - y) * (a[1] - y)
        ? b
        : a,
    );
  /** From one spot to another with a bend or two in it. */
  const winding = (a: Point, b: Point, much: number): Point[] => {
    const [ex, ey] = [b[0] - a[0], b[1] - a[1]];
    const at = (t: number, off: number): Point => [
      a[0] + ex * t - ey * off,
      a[1] + ey * t + ex * off,
    ];
    const way = rng.next() < 0.5 ? much : -much;
    return smooth([a, at(0.3, way), at(0.62, -way), b], false, 3);
  };
  const paths: Point[][] = [[...round, round[0] as Point], winding(gate, nearest(...gate), 0.12)];
  const [px, py] = plan.hill?.peak ?? [0, 0];
  const top: Point | null = plan.hill && inside([px, py]) ? [px, py] : null;
  if (top) {
    paths.push(winding(nearest(...top), top, 0.3));
    paths.push(winding(top, nearest(cx * 2 - px, cy * 2 - py), 0.18));
  }
  // To the water in a few places, where the coast has something to see.
  for (let k = 0; k < 4; k++) {
    const angle = plan.far ? plan.far.dock + ((k + rng.range(0.7, 1.3)) / 5) * TAU : 0;
    const r = cityRadiusAt(plan, angle) - 7;
    const end: Point = [cx + cos(angle) * r, cy + sin(angle) * r];
    if (inside(end)) paths.push(winding(nearest(...end), end, 0.15));
  }
  return { dock, land, first, yard, wild, paths, gate, top };
}

/** What the game needs to know of the ground. There is no road that goes anywhere, so nobody drives here but who came with the ferry. */
export function reserveGround(
  settings: Settings,
  plan: Plan,
  coast: Coast,
  warp: Warp,
  seed: number,
): Ground {
  const { land, paths } = divisionOf(plan, coast, seed);
  const list = new PolyList();
  // As in a park people walk here, only not round it: see `walks`.
  list.push(land, PARKS);
  const [x, y] = centroid(land);
  const none = { nodes: new Float32Array(0), edges: new Uint32Array(0) };
  const [nx, ny] = warp(plan.x, plan.y - cityRadiusAt(plan, TAU * 0.75));
  return {
    index: plan.index,
    blocks: list.pack(),
    waters: [],
    crossings: [],
    districts: [{ name: "Nature reserve", zone: PARKS, theme: -1, landmark: -1, x, y }],
    blockDistrict: Int16Array.of(0),
    roads: none,
    streets: { nodes: new Float32Array(0), edges: new Uint32Array(0) },
    transit: noTransit(settings),
    viaducts: [],
    station: -1,
    labels: [
      { text: plan.name, x: nx, y: ny, big: true },
      { text: "Nature reserve", sub: "On foot only", x, y, big: false },
    ],
    walks: paths.map((p) => Float32Array.from(p.flat())),
  };
}

/** Everything on it. */
export function layReserve(
  settings: Settings,
  plan: Plan,
  coasts: Coast[],
  terrain: Terrain,
  seed: number,
): Built {
  const coast = coasts[plan.index] as Coast;
  const rng = new Rng(seed, 94, plan.index);
  const out = new Extras();
  const lots = new PolyList();
  const [lotPark, lotPaths]: [number[], number[]] = [[], []];
  const buildings: number[] = [];
  const kinds: number[] = [];
  const sea = new Land(coasts, plan.index);
  dressShore(out, settings, coast, [], [], sea, null, new Rng(seed, 43, plan.index));
  const shorePaths = out.pathCount;
  const { dock, land, first, yard, wild, paths, gate, top } = divisionOf(plan, coast, seed);
  const [cx, cy] = [coast.x, coast.y];

  // --- The wild land ---
  const flat = (p: Poly): number => {
    const heights = p.x.map((x, i) => heightAt(terrain, x, p.y[i] as number));
    const [gx, gy] = centroid(p);
    return heights.reduce((sum, h) => sum + h, 0) / heights.length + heightAt(terrain, gx, gy);
  };
  const lowest = wild.reduce((a, b) => (flat(b) < flat(a) ? b : a), wild[0] as Poly);
  const others: Nature[] = ["woodland", "grassland", "woodland", "bushland"];
  for (let k = others.length - 1; k > 0; k--) {
    const j = rng.int(k + 1);
    [others[k], others[j]] = [others[j] as Nature, others[k] as Nature];
  }
  const add = (p: Poly, zone: number, park: number, from: number) => {
    lots.push(p, zone);
    lotPark.push(park);
    lotPaths.push(from, out.pathCount);
  };
  for (const piece of wild) {
    const from = out.pathCount;
    const kind = piece === lowest ? "wetland" : (others.pop() ?? "grassland");
    layNature(out, piece, kind, 0, new Rng(seed, 93, lotPark.length), paths);
    // Over a marsh it is a walk of planks.
    const [half, floor] = kind === "wetland" ? [1.1, PATH.planks] : [1.3, PATH.dirt];
    for (const line of paths) {
      for (const own of within(line, piece)) out.stroke(own, false, half, floor);
    }
    add(piece, COUNTRY, NATURE_PARK[kind], from);
  }

  // --- The yard ---
  const from = out.pathCount;
  const put = (name: SpotName, s: number, d: number, ds = 1, dd = 0) => {
    const [x, y] = dock.at(s, d);
    if (!holds(yard, x, y)) return;
    out.spot(SPOT[name], x, y, dock.ax * ds + dock.nx * dd, dock.ay * ds + dock.ny * dd);
  };
  const { places, rows, off } = CARS;
  const [long, deep] = [places * PARKING.wide, rows * PARKING.row];
  const shift = -22;
  const box = (s0: number, s1: number, d0: number, d1: number, kind: number) =>
    out.path([dock.at(s0, d0), dock.at(s1, d0), dock.at(s1, d1), dock.at(s0, d1)], kind);
  const [d0, d1] = [first + off, first + off + deep];
  box(shift - long / 2 - 2, shift + long / 2 + 2, d0, d1, PATH.lot);
  // One way in from the street, at the middle of the lane between the places.
  const lane = shift + long / 2 + 5;
  box(shift + long / 2 - 2, lane + 3, first - 1, d1, PATH.lot);
  for (let row = 0; row < rows; row++) {
    const d = d0 + PARKING.row * (row + 0.5);
    const [x, y] = dock.at(shift, d);
    out.field(x, y, dock.ax, dock.ay, long, PARKING.row, SPORT.parking);
    for (let k = 0; k < places; k++) {
      for (const side of [-1, 1]) {
        if (rng.next() < 0.62) continue;
        const s = shift + (k + 0.5 - places / 2) * PARKING.wide;
        put("car", s, d + side * (PARKING.row / 2 - PARKING.place / 2), 0, side);
      }
    }
  }
  // Boulders all round it, with a gap of a few steps where the path begins: this is as far as a car goes.
  const last = d1 + 3;
  for (const way of [-1, 1]) {
    const end = way < 0 ? shift - long / 2 - 5 : lane + 6;
    for (let s = 1.5; s < Math.abs(end) + 1.3; s += 2.6) put("boulder", way * s, last);
  }
  const town = outline(coast.city);
  for (const s of [shift - long / 2 - 5, lane + 6]) {
    // From the street: that bends a bit with the coast.
    for (let d = dock.edge(town, s) + STREET.wide + 0.5; d < last; d += 2.6) put("boulder", s, d);
  }
  // And along the street, from the water at one end of it to the water at the other. Only the way in to the car park is open.
  const row = ([ax, ay]: Point, [bx, by]: Point) => {
    const [ex, ey] = [bx - ax, by - ay];
    const steps = Math.max(1, Math.ceil(Math.sqrt(ex * ex + ey * ey) / 2.6));
    for (let k = 0; k <= steps; k++) {
      const [x, y] = [ax + (ex * k) / steps, ay + (ey * k) / steps];
      const s = (x - dock.x) * dock.ax + (y - dock.y) * dock.ay;
      const isIn = s > shift - long / 2 - 5 && s < lane + 6;
      // The last one lies in the water, or a car goes round it over the shore.
      const isDry = sea.at(x, y) || sea.at(x + dock.nx * 2.6, y + dock.ny * 2.6);
      if (!isIn && isDry) out.spot(SPOT.boulder, x, y, dock.ax, dock.ay);
    }
  };
  const corner = (k: number): Point => [land.x[k] as number, land.y[k] as number];
  const corners = land.x.length;
  const isStreet = (k: number) => land.tag[(k + corners) % corners] === ROAD.street;
  land.tag.forEach((_, k) => {
    if (!isStreet(k)) return;
    const next = (k + 1) % corners;
    row(corner(k), corner(next));
    // From where the street ends on to the water.
    for (const end of [isStreet(k - 1) ? -1 : k, isStreet(k + 1) ? -1 : next]) {
      if (end < 0) continue;
      const [x, y] = corner(end);
      row([x, y], [x - dock.nx * 45, y - dock.ny * 45]);
    }
  });
  const plaza = dock.at(0, last + 13);
  out.path(circle(...plaza, 9, 20), PATH.paved);
  out.stroke([dock.at(0, d1 - 1), gate], false, 1.6, PATH.paved);
  put("fountain", 0, last + 13);
  for (const s of [-1, 1]) {
    put("bench", s * 6.5, last + 9);
    put("bench", s * 6.5, last + 17);
    put("lamp", s * 9.6, last + 13);
    put("table", s * 20, last + 14);
    put("table", s * 27, last + 20);
    put("parasol", s * 20, last + 14);
  }
  put("sign", 3, last + 2);
  // A house with something to eat and drink, beside the car park.
  const raise: Raise = (x, y, ux, uy, width, depth, height, design) => {
    buildings.push(x, y, ux, uy, width, depth, height, rng.next(), 0);
    kinds.push(DESIGNS.findIndex((d) => d.name === design));
  };
  const lodge = dock.at(lane + 30, first + 23);
  if (circle(...lodge, 16, 8).every(([x, y]) => holds(yard, x, y))) {
    raise(...lodge, dock.ax, dock.ay, 26, 16, 6, "roadhouse");
  }
  for (let k = 0; k < 60; k++) {
    const [s, d] = [rng.range(-150, 150), rng.range(first + 4, first + YARD + 20)];
    const isFree =
      (s < shift - long / 2 - 9 || s > lane + 10 || d > last + 5) &&
      Math.abs(s - lane - 30) > 19 &&
      Math.abs(s) > 12;
    if (isFree) put(rng.next() < 0.6 ? "tree" : "bush", s, d);
  }
  add(yard, PARKS, PARK.green, from);

  if (top) out.path(circle(...top, 11, 20), PATH.paved);
  // All of the ground is there now, so nothing that comes on it has to stand in a pond.
  const ground = out.paths.pack();
  const ponds: Poly[] = [];
  ground.kind.forEach((kind, i) => {
    if (kind === PATH.water) ponds.push(polyAt(ground, i));
  });
  const isDry = (x: number, y: number) => !ponds.some((p) => holds(p, x, y));
  if (top) lookout(top);
  // Where the paths meet the water: a bench, and a telescope for the birds.
  for (const line of paths.slice(top ? 4 : 2)) {
    const last = line[line.length - 1] as Point;
    const before = (line[line.length - 2] ?? last) as Point;
    const [ex, ey] = [last[0] - cx, last[1] - cy];
    const r = Math.sqrt(ex * ex + ey * ey) || 1;
    // With a pond right there they stand a bit further back along the path.
    for (let k = 0; k <= 10; k++) {
      const at = (n: 0 | 1) => last[n] + ((before[n] - last[n]) * k) / 10;
      const [x, y] = [at(0), at(1)];
      const [bx, by] = [x - (ex / r) * 3.4, y - (ey / r) * 3.4];
      if (!isDry(x, y) || !isDry(bx, by)) continue;
      out.spot(SPOT.telescope, x, y, ex / r, ey / r);
      out.spot(SPOT.bench, bx, by, -ey / r, ex / r);
      break;
    }
  }

  const many = lotPark.length;
  return {
    index: plan.index,
    lots: lots.pack(),
    lotBuilding: Int32Array.from({ length: many }, (_, k) =>
      k === many - 1 && kinds.length > 0 ? 0 : -1,
    ),
    buildings: Float32Array.from(buildings),
    buildingKind: Uint8Array.from(kinds),
    buildingZone: Uint8Array.from(kinds, () => COUNTRY),
    lotPark: Uint8Array.from(lotPark),
    paths: ground,
    lotPaths: Uint32Array.from(lotPaths),
    shorePaths,
    fields: out.fields.take(),
    spots: out.spots.take(),
    spotKind: out.spotKind.take(),
    airfields: [],
    places: [],
  };

  /** The top of the hill: a round floor with a tower of the foresters, and benches that look all ways. */
  function lookout([x, y]: Point) {
    out.spot(SPOT.radiomast, x, y);
    for (let k = 0; k < 6; k++) {
      const [c, s] = [cos((k / 6) * TAU), sin((k / 6) * TAU)];
      if (!isDry(x + c * 9.8, y + s * 9.8)) continue;
      if (k % 2 === 0) out.spot(SPOT.telescope, x + c * 9.8, y + s * 9.8, c, s);
      else out.spot(SPOT.bench, x + c * 8, y + s * 8, -s, c);
    }
  }
}

/** The pieces of a line that lie in a shape. */
function within(line: readonly Point[], p: Poly): Point[][] {
  const out: Point[][] = [];
  let now: Point[] = [];
  let before: Point | null = null;
  for (const at of line) {
    if (holds(p, ...at)) {
      // From the last point outside, so no gap is left where it comes in.
      if (now.length === 0 && before) now.push(before);
      now.push(at);
    } else {
      if (now.length > 0) {
        now.push(at);
        out.push(now);
      }
      now = [];
    }
    before = at;
  }
  if (now.length > 1) out.push(now);
  return out;
}

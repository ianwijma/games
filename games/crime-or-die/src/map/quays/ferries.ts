/** The ferry lines of a city: which routes, where they land, and what stands there. */
import type { Extras, Point } from "../extras";
import type { FarPart } from "../farparts";
import {
  DRIVES,
  type Route,
  routesOf,
  SAILS,
  Sea,
  type Shore,
  type Spot,
  sharpest,
} from "../landings";
import { cos, hash, Rng, sin, TAU } from "../num";
import { pieceOf } from "../shore";
import { Land } from "../taken";
import { type City, type Island, PATH } from "../types";
import { Builder } from "./builder";
import {
  type Coastline,
  type Frame,
  frameAt,
  GOOD,
  gapSquared,
  HIGH,
  type Room,
  STRIP,
  spotIn,
} from "./coastline";
import type { Ferry, Landing, Pier, Quay } from "./kinds";

/** The room of a landing. The road may lie behind a park there. */
const LANDING: Room = { left: 38, right: 38, deep: 150, strip: 170 };
/** Metres from the shore to the front, and out from there along both sides of the ship. */
export const [APRON, ARMS] = [34, 30] as const;
/** Metres between two spots to look at, and what one keeps from a harbour and from a small pier. */
const [NEXT, OFF_QUAY, OFF_PIER] = [140, 330, 110] as const;
/** Metres from its drive to a junction: cars brake before the one, and need room for that before the other. And how far it may move for that. */
const [CROSSING, SHIFTS] = [52, 75] as const;
/** Square metres of an island that is worth a ferry. */
const BIG = 2_000_000;
/** The cosine of a bend it easily takes, 80 degrees, and of the sharpest one, 110. That one has to save so many seconds more. */
const [SHARP, SHARPEST, BENT] = [0.17, -0.34, 45] as const;

/**
 * Metres to the right for who drives to the sea: the lane off the ship, the three to wait in, and those on the ship they lead to. The last
 * one is always free of cars of the game. `line`: metres from the shore where they stop.
 */
export const QUEUE = { off: -4.2, at: [1.2, 4.7, 8.2], to: [-3.3, 0, 3.3], line: 15 } as const;
/** Concrete with lanes to wait in, a hall for who comes on foot, and an arm along both sides of the ship. */
function ferryLanding(h: Builder) {
  // On along the right and off along the left, as on any road.
  const r = h.right;
  h.ground(-34, 34, APRON);
  h.way(0, 7.4, APRON - 0.6);
  h.floor(r * 7.4, r * 10.4, -3, 22, PATH.lot);
  const { at, line } = QUEUE;
  const paint = (points: Point[]) =>
    h.stroke(
      points.map(([s, d]) => [r * s, d]),
      0.09,
      PATH.marking,
    );
  // Between the two directions, between the lanes, and where they wait.
  paint([
    [-0.7, -12],
    [-0.7, line],
  ]);
  for (const s of [(at[0] + at[1]) / 2, (at[1] + at[2]) / 2]) {
    for (let d = -5; d < line - 1; d += 4) {
      paint([
        [s, d],
        [s, d + 2],
      ]);
    }
  }
  paint([
    [-0.7, line],
    [10, line],
  ]);
  // The lanes on to the ramp, and an arrow in the one for everybody.
  for (const s of [-1.65, 1.65]) {
    paint([
      [s + 1.6, line + 5],
      [s, APRON - 7],
    ]);
  }
  paint([
    [at[2], 2],
    [at[2], 7],
  ]);
  paint([
    [at[2] - 0.9, 5.4],
    [at[2], 7],
    [at[2] + 0.9, 5.4],
  ]);
  for (const s of [-13.4, 10.6]) h.deck(s, s + 2.8, APRON - 0.5, APRON + ARMS, PATH.quay);
  h.put("clubdeck", r * -23, 17, r, 0);
  h.put("kiosk", r * -23, 28, r, 0);
  h.every("lamp", [r * -9.4, 5], [r * -9.4, 31], 13, r, 0);
  h.every("lamp", [r * 12, 5], [r * 12, 31], 13, -r, 0);
  h.every("bollard", [-33, APRON - 0.8], [-16, APRON - 0.8], 8);
  h.every("bollard", [16, APRON - 0.8], [33, APRON - 0.8], 8);
  h.put("mast", r * 28, 29);
  h.put("mast", r * -31, 6);
  h.put("beacon", -12, APRON + ARMS - 1);
  h.put("beacon", 12, APRON + ARMS - 1);
}
/** Square metres. */
function sizeOf(shore: ArrayLike<number>): number {
  let twice = 0;
  for (let i = 0; i < shore.length; i += 2) {
    const j = (i + 2) % shore.length;
    twice += (shore[i] as number) * (shore[j + 1] as number);
    twice -= (shore[j] as number) * (shore[i + 1] as number);
  }
  return Math.abs(twice / 2);
}
/** Metres between the landings of two lines, and between their ways at sea: each ship keeps to the right of its own one. */
const [APART_LINES, LANE] = [420, 110] as const;
type Fits = (way: Point[], route: Route) => boolean;
/** A way over the sea with a spot every twenty metres. */
const TIGHT = 20;
const spotsOn = (way: readonly Point[]): Point[] =>
  way.slice(1).flatMap(([x, y], k): Point[] => {
    const [px, py] = way[k] as Point;
    const steps = Math.max(1, Math.round(Math.sqrt(gapSquared(px, py, x, y)) / TIGHT));
    return Array.from({ length: steps }, (_, s): Point => {
      return [px + ((x - px) * s) / steps, py + ((y - py) * s) / steps];
    });
  });
/** Whether two ways come so close to each other that ships could touch. */
export function isCrossed(a: readonly Point[], b: readonly Point[]): boolean {
  const others = spotsOn(b);
  return spotsOn(a).some(([x, y]) => others.some(([p, q]) => gapSquared(x, y, p, q) < LANE * LANE));
}
/**
 * Whether a ship gets too close to the land somewhere. It takes its bends wide, so there it is on the inside of the way: about where
 * the middle lies of what is up to 150 metres before and after it.
 */
function cutsLand(land: Land, way: readonly Point[]): boolean {
  const all = spotsOn(way);
  const reach = Math.round(150 / TIGHT);
  for (let k = reach; k < all.length - reach; k += 2) {
    const part = all.slice(k - reach, k + reach + 1);
    const x = part.reduce((sum, p) => sum + p[0], 0) / part.length;
    const y = part.reduce((sum, p) => sum + p[1], 0) / part.length;
    for (let a = 0; a < 8; a++) {
      if (land.at(x + cos((a / 8) * TAU) * HULL, y + sin((a / 8) * TAU) * HULL)) return true;
    }
  }
  return false;
}
/** Metres round the way that a ship can be: it keeps to the right, and is long. */
const HULL = 55;
/** To which islands without a bridge a ferry goes. To the prison only for people on foot (row 542). */
const SERVED: readonly FarPart[] = ["mansions", "casino", "nature", "prison"];
/** How much of the drive from the middle of the city to the landing counts, compared with a second at sea. */
const DRIVE_COUNTS = 0.6;

/**
 * The lines of a city. First the one between two islands with bridges (row 493), on the best route on which both landings fit. Then one to
 * every island without a bridge that has something for everybody. After everything else, so nothing else moves for them.
 */
export function ferriesFor(
  city: City,
  quays: readonly Quay[],
  piers: readonly Pier[],
  coastOf: (island: number) => Coastline,
  extrasOf: (island: number) => Extras,
): Ferry[] {
  const shores: Shore[] = [];
  city.islands.forEach((island, n) => {
    if (island.far || sizeOf(island.shore) < BIG) return;
    for (let i = 0; i < island.shoreKind.length; i += 2) {
      if (!GOOD.includes(island.shoreKind[i] as number)) continue;
      const p = pieceOf(island, i);
      if (p.deep > (LANDING.strip ?? STRIP) || p.drop > HIGH || p.sand > 3) continue;
      const [x, y] = p.at(0);
      const isClose = (o: { x: number; y: number }, far: number) =>
        gapSquared(o.x, o.y, x, y) < far * far;
      if (shores.some((s) => s.island === n && isClose(s, NEXT))) continue;
      if (quays.some((q) => isClose(q, OFF_QUAY)) || piers.some((q) => isClose(q, OFF_PIER))) {
        continue;
      }
      shores.push({ island: n, i, x, y, ox: p.ox, oy: p.oy });
    }
  });
  const frames = new Map<Shore, Frame | null>();
  const fits = (s: Shore): Frame | null => {
    const old = frames.get(s);
    if (old !== undefined) return old;
    const coast = coastOf(s.island);
    const count = coast.island.shoreKind.length;
    let f: Frame | null = null;
    // A bit further along the shore when its drive would come out at a junction.
    for (let k = 0; k < 40 && !f; k++) {
      const i = (s.i + (k % 2 === 0 ? k : -k - 1) + count) % count;
      const [x, y] = pieceOf(coast.island, i).at(0);
      const good = GOOD.includes(coast.island.shoreKind[i] as number);
      if (!good || gapSquared(x, y, s.x, s.y) > SHIFTS * SHIFTS) continue;
      const own = frameAt(coast, i, LANDING);
      const road = own && coast.behind(own, 0, LANDING.strip)?.road;
      if (!own || !road) continue;
      const [gx, gy] = spotIn(own, 0, -road);
      const isAtOne = ([jx, jy]: Point) => gapSquared(jx, jy, gx, gy) < CROSSING * CROSSING;
      if (!crossings(s.island).some(isAtOne)) f = own;
    }
    frames.set(s, f);
    return f;
  };
  /** Where three streets or more meet on an island. */
  const junctions = new Map<number, Point[]>();
  const crossings = (n: number): Point[] => {
    const old = junctions.get(n);
    if (old) return old;
    const { nodes, edges } = (city.islands[n] as Island).streets;
    const ways = new Uint8Array(nodes.length / 2);
    const count = (k: number) => {
      ways[k] = (ways[k] as number) + 1;
    };
    for (let i = 0; i < edges.length; i += 3) {
      count(edges[i] as number);
      count(edges[i + 1] as number);
    }
    const own = [...ways.keys()]
      .filter((k) => (ways[k] as number) > 2)
      .map((k): Point => [nodes[k * 2] as number, nodes[k * 2 + 1] as number]);
    junctions.set(n, own);
    return own;
  };
  interface Found extends Route {
    way: Point[];
    ends: [Frame, Frame];
  }
  const lines: Ferry[] = [];
  const sea = new Sea(city, quays);
  const first = bestOf(routesOf(sea, shores));
  if (first) lines.push(first);
  const [hub] = city.islands;
  city.islands.forEach((island, n) => {
    const { far } = island;
    if (!hub || !far?.parts.some((p) => SERVED.includes(p))) return;
    const p = pieceOf(island, far.dock);
    const [x, y] = p.at(0);
    const dock: Shore = { island: n, i: far.dock, x, y, ox: p.ox, oy: p.oy };
    const known = lines.flatMap((l) => l.landings);
    const free = shores.filter((s) =>
      known.every((l) => gapSquared(l.x, l.y, s.x, s.y) > APART_LINES * APART_LINES),
    );
    // Nobody can drive there, so it is about how long the whole trip takes: close to town, and not far over the water.
    const worth = ({ to, from, long }: Route) => {
      const s = to.island === n ? from : to;
      const drive = Math.sqrt(gapSquared(hub.x, hub.y, s.x, s.y)) * 1.35;
      return -long / SAILS - (drive / DRIVES) * DRIVE_COUNTS;
    };
    const routes = routesOf(sea, [dock, ...free], dock).map((r) => ({
      ...r,
      gain: worth(r),
    }));
    routes.sort((a, b) => b.gain - a.gain || a.to.i - b.to.i);
    // Two that cross would sail through each other one day. Without another way that is still better than no ferry.
    const lands = new Map<number, Land>();
    const landOf = (k: number) => {
      const own = lands.get(k) ?? new Land(city.islands, k);
      lands.set(k, own);
      return own;
    };
    const isAground = (way: Point[], r: Route) =>
      [r.from.island, r.to.island].some((k) => cutsLand(landOf(k), way));
    const isFree = (way: Point[], r: Route) =>
      !isAground(way, r) && !lines.some((l) => isCrossed(way, l.path));
    const line = bestOf(routes, isFree) ?? bestOf(routes, (way, r) => !isAground(way, r));
    if (!line) return;
    // From the city to there, as anybody would tell it.
    const [there, here] = line.landings;
    lines.push({ ...line, landings: [here, there], path: [...line.path].reverse() });
  });
  return lines;

  // A ship as long as a street does not turn round on the spot. With a sharper bend it has to save a good bit more.
  function bestOf(routes: readonly Route[], fits?: Fits): Ferry | null {
    const best = pick(routes, fits);
    if (!best) return null;
    const { from, to, ends, way, road, gain } = best;
    const onFoot = [from, to].some((s) => city.islands[s.island]?.far?.parts.includes("prison"));
    const landings = [build(from, ends[0], onFoot), build(to, ends[1], onFoot)] as const;
    return { landings: [...landings], path: way, road, gain };
  }
  function pick(routes: readonly Route[], isGood?: Fits): Found | null {
    let best = null as Found | null;
    for (const r of routes) {
      if (best && r.gain < best.gain + BENT) continue;
      const ends = [fits(r.from), fits(r.to)] as const;
      if (!ends[0] || !ends[1]) continue;
      const [a, b] = ends.map((own): Spot => {
        const [x, y] = spotIn(own as Frame, 0, APRON);
        return { x, y, ox: (own as Frame).ox, oy: (own as Frame).oy };
      }) as [Spot, Spot];
      const way = r.path(a, b);
      const bend = sharpest(way);
      if (bend < SHARPEST || isGood?.(way, r) === false) continue;
      const found: Found = { ...r, way, ends: [ends[0], ends[1]] };
      if (bend >= SHARP) {
        best = !best || best.gain < r.gain + BENT ? found : best;
        break;
      }
      best ??= found;
    }
    return best;
  }
  function build(s: Shore, own: Frame, onFoot: boolean): Landing {
    const rng = new Rng(hash(city.thingSeed, s.island, s.i, 493), 0);
    const strip = LANDING.strip ?? STRIP;
    const h = new Builder(extrasOf(s.island), own, coastOf(s.island), rng, strip);
    ferryLanding(h);
    if (onFoot) {
      // Round the spot where the ramp comes down, so no car gets to it (row 542). Between two of them there is room for people.
      for (let k = -4; k <= 4; k++) h.put("carstop", k * 2.5, APRON - 9);
      for (const s of [-10, 10]) {
        for (const d of [6.5, 4, 1.5]) h.put("carstop", s, APRON - d, 1, 0);
      }
    }
    const [x, y] = h.at(0, APRON);
    const [dx, dy, stop] = [own.ox, own.oy, h.at(h.right * -11.5, APRON - 12)];
    return { island: s.island, x, y, dx, dy, gate: h.gate, stop, covers: h.covers };
  }
}

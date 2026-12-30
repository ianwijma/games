/**
 * The rough island (rows 498 and 500, 541 to 543): a street along the wall where the ferry lies, and behind it a prison. A wall with
 * four towers stands round it, and the only way in is the gate lodge. Round that is bare land, with rocks at the sea. What is inside the
 * two buildings is in `shops/prisonplans.ts`. The smugglers' camp comes on this island later. See docs/crime-or-die/new-islands.md.
 */
import { DESIGNS } from "./designs";
import { Extras, type Point } from "./extras";
import { cityRadiusAt, type Plan, type Warp } from "./islands";
import { cos, Rng, sin, TAU } from "./num";
import { centroid, holds, PolyList } from "./poly";
import { Dock, landOf, STREET } from "./reserve";
import { type Settings, ZONES } from "./settings";
import { dressShore } from "./shore";
import { Land, outline } from "./taken";
import { noTransit } from "./transit";
import {
  type Built,
  type Coast,
  type Ground,
  PARK,
  PATH,
  SPORT,
  SPOT,
  type SpotName,
} from "./types";

const COUNTRY = ZONES.indexOf("countryside");
/** Metres. The wall stands `court` metres behind the street, and the main building `front` metres behind the wall. */
export const PRISON_SIZE = {
  ...{ wide: 112, deep: 122, court: 34, front: 28 },
  wall: { thick: 1.4, high: 6 },
  lodge: { wide: 45, deep: 13, high: 6.4 },
  main: { wide: 78, deep: 61, high: 7 },
  tower: { wide: 4.6, high: 12 },
} as const;
/** The fence inside the wall, and metres of bare ground between them that nobody may walk on. */
const STRIP = 8;

interface Site {
  dock: Dock;
  /** Metres inland to the front of the wall, and along the coast to its middle. */
  d: number;
  s: number;
}
const known = new WeakMap<Coast, Site | null>();
/** Where the prison stands: as close to the ferry as there is land under all of it. Null: the island is too small. */
export function prisonSiteOf(coast: Coast): Site | null {
  const old = known.get(coast);
  if (old !== undefined) return old;
  const dock = new Dock(coast);
  const town = outline(coast.city);
  const first = dock.edge(town, 0) + STREET.wide;
  const { wide, deep, court } = PRISON_SIZE;
  const half = wide / 2 + 9;
  let site: Site | null = null;
  for (let n = 0; n < 60 && !site; n++) {
    // First straight behind the ferry, then a bit to one side and to the other, and then further back.
    const s = (n % 5) * 9 * (n % 2 === 0 ? 1 : -1);
    const d = first + court + Math.floor(n / 5) * 6;
    const spots = [0, 0.25, 0.5, 0.75, 1].flatMap((t): Point[] => [
      dock.at(s - half, d - 4 + (deep + 14) * t),
      dock.at(s + half, d - 4 + (deep + 14) * t),
      dock.at(s - half + half * 2 * t, d + deep + 10),
    ]);
    if (spots.every(([x, y]) => holds(town, x, y))) site = { dock, d, s };
  }
  known.set(coast, site);
  return site;
}

/** What the game needs to know of the ground. As on the nature island there is no road that goes anywhere. */
export function roughGround(settings: Settings, plan: Plan, coast: Coast, warp: Warp): Ground {
  const land = landOf(coast, new Dock(coast));
  const list = new PolyList();
  list.push(land, COUNTRY);
  const none = { nodes: new Float32Array(0), edges: new Uint32Array(0) };
  const [nx, ny] = warp(plan.x, plan.y - cityRadiusAt(plan, TAU * 0.75));
  const site = prisonSiteOf(coast);
  const [x, y] = site
    ? site.dock.at(site.s, site.d + PRISON_SIZE.deep / 2)
    : (centroid(land) as Point);
  return {
    index: plan.index,
    blocks: list.pack(),
    waters: [],
    crossings: [],
    districts: [{ name: "Prison island", zone: COUNTRY, theme: -1, landmark: -1, x, y }],
    blockDistrict: Int16Array.of(0),
    roads: none,
    streets: { nodes: new Float32Array(0), edges: new Uint32Array(0) },
    transit: noTransit(settings),
    viaducts: [],
    station: -1,
    labels: [
      { text: plan.name, x: nx, y: ny, big: true },
      ...(site ? [{ text: "Prison", sub: "Second Thoughts", x, y, big: false }] : []),
    ],
    // Nobody walks here for their pleasure.
    walks: [],
  };
}

/** Everything on it. */
export function layRough(settings: Settings, plan: Plan, coasts: Coast[], seed: number): Built {
  const coast = coasts[plan.index] as Coast;
  const rng = new Rng(seed, 95, plan.index);
  const out = new Extras();
  const buildings: number[] = [];
  const kinds: number[] = [];
  const sea = new Land(coasts, plan.index);
  dressShore(out, settings, coast, [], [], sea, null, new Rng(seed, 43, plan.index));
  const shorePaths = out.pathCount;
  const land = landOf(coast, new Dock(coast));
  const lots = new PolyList();
  lots.push(land, COUNTRY);
  const site = prisonSiteOf(coast);
  const town = outline(coast.city);
  if (site) prison(site);
  rocks(site);
  const ground = out.paths.pack();
  return {
    index: plan.index,
    lots: lots.pack(),
    lotBuilding: Int32Array.of(kinds.length > 0 ? 0 : -1),
    buildings: Float32Array.from(buildings),
    buildingKind: Uint8Array.from(kinds),
    buildingZone: Uint8Array.from(kinds, () => COUNTRY),
    lotPark: Uint8Array.of(PARK.none),
    paths: ground,
    lotPaths: Uint32Array.of(shorePaths, out.pathCount),
    shorePaths,
    fields: out.fields.take(),
    spots: out.spots.take(),
    spotKind: out.spotKind.take(),
    airfields: [],
    places: [],
  };

  function prison({ dock, d: from, s: side }: Site) {
    const { wide, deep, wall, lodge, main, tower, front } = PRISON_SIZE;
    /** `s` along the coast from the middle of the prison, `d` inland from the front of its wall. */
    const at = (s: number, d: number) => dock.at(side + s, from + d);
    /** Its front looks at the sea, or `turned` a quarter. */
    const raise = (
      [s, d]: Point,
      w: number,
      h: number,
      high: number,
      design: string,
      turned = false,
    ) => {
      const [ux, uy] = turned ? [dock.nx, dock.ny] : [dock.ax, dock.ay];
      buildings.push(...at(s, d), ux, uy, w, h, high, rng.next(), 0);
      kinds.push(DESIGNS.findIndex((o) => o.name === design));
    };
    const floor = (s0: number, s1: number, d0: number, d1: number, kind: number) =>
      out.path([at(s0, d0), at(s1, d0), at(s1, d1), at(s0, d1)], kind);
    const put = (name: SpotName, s: number, d: number, ds = 0, dd = -1) =>
      out.spot(SPOT[name], ...at(s, d), dock.ax * ds + dock.nx * dd, dock.ay * ds + dock.ny * dd);
    const half = wide / 2;

    // --- The ground: asphalt between the wall and the building, and grass where they play ---
    floor(-half, half, 0, deep, PATH.quay);
    const [m0, m1] = [front, front + main.deep];
    floor(-half + STRIP, half - STRIP, m1 + 7, deep - STRIP, PATH.lot);
    floor(4, half - STRIP - 3, m1 + 10, deep - STRIP - 2, PATH.grass);
    // From the ferry to the lodge, and through it to the front door.
    const edge = dock.edge(town, side) + STREET.wide - from;
    floor(-5, 5, edge - 1, 0.5, PATH.lot);
    floor(-half + STRIP, half - STRIP, lodge.deep, m0 - 1, PATH.lot);

    // --- The buildings. The first one is the prison itself ---
    raise([0, m0 + main.deep / 2], main.wide, main.deep, main.high, "prison");
    raise([0, lodge.deep / 2 - 0.6], lodge.wide, lodge.deep, lodge.high, "prison-gate");
    // A tower is the corner, and the wall goes from one tower to the next. Nothing of it stands in something else.
    const { thick, high } = wall;
    const [corner, back] = [half - thick / 2, deep - thick / 2];
    const [end, begin] = [corner - tower.wide / 2, lodge.wide / 2];
    for (const way of [-1, 1]) {
      raise([(way * (begin + end)) / 2, thick / 2], end - begin, thick, high, "prison-wall");
      const long = deep - thick - tower.wide;
      raise([way * corner, deep / 2], long, thick, high, "prison-wall", true);
      for (const d of [thick / 2, back]) {
        raise([way * corner, d], tower.wide, tower.wide, tower.high, "prison-tower");
      }
    }
    raise([0, back], end * 2, thick, high, "prison-wall");

    // --- The fence inside it, open before the lodge and at the back door for goods ---
    const [f, g] = [half - STRIP, deep - STRIP];
    const fence = (points: Point[]) =>
      out.stroke(
        points.map(([s, d]) => at(s, d)),
        false,
        0.2,
        PATH.fence,
      );
    fence([
      [-lodge.wide / 2 - 1, lodge.deep + 1],
      [-f, lodge.deep + 1],
      [-f, g],
      [f, g],
    ]);
    fence([
      [f, g],
      [f, lodge.deep + 1],
      [lodge.wide / 2 + 1, lodge.deep + 1],
    ]);

    // --- Outside: lamps, a bench for who waits, and what an island like this has ---
    for (const way of [-1, 1]) {
      for (const d of [-26, -10]) put("lamp", way * 7, d);
      put("bench", way * 9, -18, -way, 0);
      for (const s of [18, 38]) put("lamp", way * s, lodge.deep + 5);
      for (const d of [45, 78, 104]) put("lamp", way * (f - 2), d, -way, 0);
    }
    put("sign", 8, -6);
    // The goods yard behind the workshop: crates, a van that is late, and rubbish.
    put("truck", -16, m1 + 14, 1, 0);
    put("car", -30, m1 + 13, 1, 0);
    for (const [s, d] of [
      [-40, 19],
      [-38, 22],
      [-34, 21],
    ] as const)
      put("crate", s, m1 + d);
    put("dumpster", -43, m1 + 13, 1, 0);
    put("trash", -44, m1 + 18);
    // Where they play, with a line to stay behind.
    const [px, py] = at((4 + f - 3) / 2, (m1 + 10 + deep - STRIP - 2) / 2);
    out.field(px, py, dock.ax, dock.ay, 26, 14, SPORT.basketball);
    put("helipad", half + 26, 20);
    put("radiomast", -half - 16, deep - 12);
  }

  /** Bare land: a few trees that lean, bushes, and rocks. Nothing of it stands where somebody has to walk. */
  function rocks(own: Site | null) {
    const { wide, deep } = PRISON_SIZE;
    const [half, long] = [wide / 2 + 6, deep + 8];
    for (let k = 0; k < 260; k++) {
      const angle = rng.range(0, TAU);
      const r = cityRadiusAt(plan, angle) * Math.sqrt(rng.range(0.02, 0.98));
      const [x, y] = [coast.x + r * cos(angle), coast.y + r * sin(angle)];
      if (!holds(land, x, y)) continue;
      if (own) {
        const [ex, ey] = [x - own.dock.x, y - own.dock.y];
        const s = ex * own.dock.ax + ey * own.dock.ay - own.s;
        const d = ex * own.dock.nx + ey * own.dock.ny - own.d;
        if (Math.abs(s) < half && d > -8 && d < long) continue;
        // The way from the ferry, and the pad.
        if (d <= -8 && Math.abs(s) < 14) continue;
        if ((s - half - 20) * (s - half - 20) + (d - 20) * (d - 20) < 17 * 17) continue;
      }
      const roll = rng.next();
      out.spot(roll < 0.34 ? SPOT.boulder : roll < 0.8 ? SPOT.bush : SPOT.tree, x, y);
    }
  }
}

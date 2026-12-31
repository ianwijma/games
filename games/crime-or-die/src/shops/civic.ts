/**
 * What is inside a public building where people work: a police station or a hospital. Every room is drawn, every door is
 * open, and who works there goes round from place to place. It works like the floors of a mall: one big room with doors of
 * its own, stairs and sometimes a lift. The drawings are in `stationplans.ts` and `hospitalplans.ts`, and where they fit in
 * `civicsite.ts`. No screen.
 */
import { diceOf } from "../map/code";
import type { House } from "../map/finder";
import { hash, Rng } from "../map/num";
import { ZONES, type ZoneName } from "../map/settings";
import type { City } from "../map/types";
import { headingOf, nameRooms, Places, plain, thin } from "./civicplace";
import type { FloorPlan, LaneMark, Sign, Way, Zone } from "./civicplan";
import { civicExits, civicHouses, civicPlanOf, civicSiteOf, levelsIn } from "./civicsite";
import { Walk } from "./civicwalk";
import { inWall, wallsOf } from "./civicwalls";
import { Round, type Stop } from "./duty";
import { Grid } from "./grid";
import { type JobName, lookFor, works } from "./jobs";
import type { Rgb, ShopKind } from "./kind";
import { THING_SIZE } from "./kind";
import { LIFT } from "./mall";
import { type Fit, FREE, type Patch, type Plan, patchesOf, spotOf } from "./plan";
import type { Halls, Room } from "./room";
import type { Care, CivicParts, Crew, Rack } from "./roomparts";
import { HELP } from "./shift";
import type { Placed, Point, Rect, Turn } from "./spots";
import type { Mall, Unit } from "./unit";
import { onMapOf } from "./units";

const ZONE_FLOORS: Record<Zone, { colour: Rgb; pattern: ShopKind["floor"]["pattern"] } | null> = {
  public: null,
  police: { colour: [86, 106, 146], pattern: "tiles" },
  prison: { colour: [186, 166, 104], pattern: "tiles" },
  tiled: { colour: [204, 216, 220], pattern: "tiles" },
  soft: { colour: [122, 62, 64], pattern: "plain" },
  dark: { colour: [62, 68, 88], pattern: "tiles" },
  yard: { colour: [134, 130, 124], pattern: "plain" },
  ward: { colour: [168, 206, 204], pattern: "plain" },
  surgery: { colour: [112, 170, 152], pattern: "tiles" },
  cold: { colour: [138, 158, 182], pattern: "tiles" },
  warm: { colour: [214, 190, 156], pattern: "plain" },
};
const LANES: Record<LaneMark[0], Rgb> = {
  red: [196, 58, 56],
  green: [58, 168, 96],
  blue: [66, 122, 214],
};
/** Who helps you at a window. */
const CLERKS: ReadonlySet<JobName> = new Set<JobName>(["desk", "clerk"]);
/** Where the back of a thing is, by how it is turned. */
const BACKS: Record<Turn, readonly [da: number, db: number]> = {
  0: [0, 1],
  1: [-1, 0],
  2: [0, -1],
  3: [1, 0],
};
/** The room on the dark side of a mirror. */
const WATCHERS = "Behind the mirror";
const YELLOW: Rgb = [250, 206, 60];
const WHITE: Rgb = [244, 244, 236];

export function civicOf(city: City, house: House): Mall | null {
  const site = civicSiteOf(city, house);
  const island = city.islands[house.island];
  if (!site || !island) return null;
  const { name, slogan, sign, floors } = civicPlanOf(site);
  const zone = ZONES[island.buildingZone[house.index] as number] as ZoneName;
  const seed = hash(diceOf(city), house.island, house.index, 341);
  const title = { name, slogan, sign };
  return { house, zone, levels: floors.length, seed, title, civic: { site } };
}

/** Its floors, the ground floor first and the cellar last. */
export function civicFloors(mall: Mall): Unit[] {
  const { house: h, seed, title, civic } = mall;
  if (!civic) return [];
  const { x, y, wide, deep } = civic.site;
  const plan = civicPlanOf(civic.site);
  const { kind } = plan.kit;
  return levelsIn(plan).map((level) => ({
    key: `mall:${h.island}:${h.index}:${level}`,
    house: h,
    kind,
    title,
    ...{ x, y, ux: h.ux, uy: h.uy, wide, deep },
    seed: hash(seed, level, 1, 342),
    face: "front" as const,
    mall: { ...mall, level },
  }));
}

const every = new WeakMap<City, Unit[]>();
/** The ground floor of every police station and hospital of a city that is open. */
export function civicsOf(city: City): Unit[] {
  let own = every.get(city);
  if (!own) {
    own = civicHouses(city).flatMap((h) => {
      const mall = civicOf(city, h);
      return mall ? civicFloors(mall).slice(0, 1) : [];
    });
    every.set(city, own);
  }
  return own;
}
/** The spot before its front door. */
export function civicDoor(unit: Unit): [number, number] {
  const site = unit.mall?.civic?.site;
  const [front] = site ? civicExits(site.plans[0] as Plan, site) : [];
  return onMapOf(unit, front?.a ?? unit.wide / 2, -1.5);
}

/** Furnishes one floor. */
export function civicRoom(unit: Unit): Room {
  const { mall, seed } = unit;
  const site = mall?.civic?.site;
  if (!mall || !site) throw new Error("Not a public building");
  const { level } = mall;
  const whole = civicPlanOf(site);
  const { kit } = whole;
  const levels = levelsIn(whole);
  const own = levels.indexOf(level);
  const plan = site.plans[own] as Plan;
  const drawn = whole.floors[own] as FloorPlan;
  const { wide, deep, mirror } = site;
  const rng = new Rng(seed, 9);
  const all = (what: string, flat = false) => patchesOf(plan, site, what, flat);
  const exits = civicExits(plan, site);
  const [front] = exits;
  const grid = new Grid(wide, deep);
  const fit = site.fits[own] as Fit;
  const names = nameRooms(plan, drawn, site, fit);
  const places = new Places(plan, site);
  const walk = new Walk(plan, site, fit);

  const parts: CivicParts = {
    bars: all("V").map((p) => thin(p, 0.2, places.isFlat(p))),
    mirrors: all("m").map((p) => {
      const flat = places.isFlat(p);
      const [long, high] = places.cellsOf(p);
      // Whoever watches has a desk there. On the other side somebody sits at a steel table.
      const [before, after] = flat
        ? [names.at(p.line - 1, p.column), names.at(p.line + high, p.column)]
        : [names.at(p.line, p.column - 1), names.at(p.line, p.column + long)];
      const [back, on]: [Way, Way] = flat ? ["^", "v"] : ["<", ">"];
      const [da, db] = headingOf(before !== WATCHERS && after === WATCHERS ? back : on, mirror);
      return { ...thin(p, 0.3, flat), da, db };
    }),
    windows: all("=").map((p) => inWall(plan, site, p, places.isFlat(p))),
    doors: all("edJ").map((p) => ({
      ...plain(p),
      flat: places.isFlat(p),
      what: p.what === "e" ? "public" : p.what === "d" ? "staff" : "lock",
    })),
    gates: all("Q").map((p) => inWall(plan, site, p, places.isFlat(p))),
    counters: all("GT").map(plain),
    open: [],
    shut: [],
    paint: [],
  };
  const stone = wallsOf(plan, site);
  const room: Room = {
    kind: unit.kind,
    wide,
    deep,
    door: front?.a ?? wide / 2,
    half: front?.half ?? 0,
    split: deep,
    inner: wide / 2,
    walls: [...stone, ...parts.bars, ...parts.mirrors],
    counters: [...parts.counters],
    tills: [],
    things: [],
    spots: [],
    grid,
  };
  const crew: Crew[] = [];
  const racks: Rack[] = [];
  const [cabin] = all("L");
  const halls: Halls = {
    stalls: [],
    lifts: [],
    exits,
    dark: all("x").map(plain),
    things: room.things,
    outer: stone.length,
    rugs: names.floors.flatMap(({ zone, rects }) => {
      const floor = ZONE_FLOORS[zone];
      return floor ? rects.map((r) => ({ ...r, ...floor })) : [];
    }),
    others: [...(site.outside[own] ?? [])],
    ...(cabin && { cabin: plain(cabin) }),
    floor: patchesOf(
      plan.map((line) => line.replace(/[^ ]/g, "R")),
      site,
      "R",
    ).map(plain),
    civic: parts,
    crew,
    racks,
    way: walk.way,
    placeAt: (p) => names.at(...walk.cellOf(p)),
  };
  room.halls = halls;

  // --- Furniture ---
  const put = ({ thing, tone }: Sign, r: Rect, turn: Turn) => {
    const [, , high] = THING_SIZE[thing];
    const own = { thing, turn, high, dice: rng.next(), tone, behind: false };
    room.things.push({ ...r, ...own } as Placed);
  };
  const care: Care = { beds: [], desks: [] };
  const { wake = "", mend = "", desks = "" } = kit.beds ?? {};
  /** Floor beside it, and at its ends. */
  const besideOf = (p: Patch, [long, high]: [number, number]): Point[] => {
    const spots: [number, number][] = [];
    for (let l = p.line; l < p.line + high; l++)
      spots.push([l, p.column - 1], [l, p.column + long]);
    for (let c = p.column; c < p.column + long; c++)
      spots.push([p.line - 1, c], [p.line + high, c]);
    const free = spots.filter(([l, c]) => places.char(l, c) === FREE);
    return free.map(([l, c]) => spotOf(plan, site, l, c));
  };
  /** How far a thing was moved up to its wall, for who sits or lies on it. */
  const moved = new Map<string, [da: number, db: number]>();
  for (const p of all(Object.keys(kit.signs).join(""))) {
    const name = names.at(p.line, p.column) ?? "";
    const sign = { ...kit.signs[p.what], ...kit.inRoom[name]?.[p.what] } as Sign;
    const own = places.stand(p, sign);
    for (const piece of own.pieces) put(sign, piece, own.turn);
    const [long, high] = places.cellsOf(p);
    for (let l = p.line; l < p.line + high; l++)
      for (let c = p.column; c < p.column + long; c++) moved.set(`${l},${c}`, own.moved);
    if (desks.includes(p.what)) care.desks.push(plain(p));
    const lies = mend.includes(p.what) || wake.includes(p.what);
    const [first, ...others] = lies ? besideOf(p, [long, high]) : [];
    if (!first) continue;
    const [ma, mb] = own.moved;
    // The head lies where its back is.
    const [da, db] = BACKS[own.turn];
    const at = { a: (p.a0 + p.a1) / 2 + ma, b: (p.b0 + p.b1) / 2 + mb, da, db };
    const what = { wakes: wake.includes(p.what), mends: mend.includes(p.what) };
    care.beds.push({ ...at, outs: [first, ...others], ...what });
  }
  if (care.beds.length > 0) halls.care = care;

  // --- Stairs ---
  for (const p of all("z")) {
    const [line, column] = [fit.lines[p.line], fit.columns[p.column]];
    const own = whole.stairs.filter((s) => s.line === line && (s.column ?? column) === column);
    for (const to of [level + 1, level - 1]) {
      // One flight of stairs joins two floors.
      const flight = own.find((s) => s.from === Math.min(level, to));
      if (!flight || !levels.includes(to)) continue;
      const way = to > level ? 1 : -1;
      const [middle, mid] = [(p.a0 + p.a1) / 2, (p.b0 + p.b1) / 2];
      const [low, top] = [middle - LIFT.long / 2, middle + LIFT.long / 2];
      const [from, end] = way > 0 ? [low, top] : [top, low];
      room.counters.push({ a0: low, a1: top, b0: mid - LIFT.wide / 2, b1: mid + LIFT.wide / 2 });
      const lane = { b: mid + way * LIFT.lane, da: way, db: 0 };
      const out = { a: end + way * 0.7, ...lane };
      halls.lifts.push({ a: from - way * 0.5, ...lane, to, out, stairs: true });
    }
  }

  // --- Lines on the floor: "Stand here", the places of the cars, and those to follow ---
  for (const p of all(kit.lines?.before ?? "")) {
    parts.paint.push({ ...plain(p), b0: p.b1 + 0.45, b1: p.b1 + 0.55, colour: YELLOW });
  }
  for (const p of all(kit.lines?.beside ?? "")) {
    for (const b of [p.b0 - 0.12, p.b1 + 0.02])
      parts.paint.push({ ...plain(p), b0: b, b1: b + 0.1, colour: WHITE });
  }
  /** A narrow or shallow building does not have every place of the drawing. */
  const isThere = (spot: readonly [line: number, column: number, ...rest: unknown[]]) =>
    whole.stretch !== undefined || walk.has(spot[0], spot[1]);
  for (const [colour, broad, ...spots] of drawn.lanes ?? []) {
    const at = spots.filter(isThere).map(([line, column]) => walk.spot(line, column, "^"));
    for (let k = 1; k < at.length; k++) {
      const [p, q] = [at[k - 1] as Point, at[k] as Point];
      const [w, h] = [broad / 2, broad / 2];
      parts.paint.push({
        ...{ a0: Math.min(p.a, q.a) - w, a1: Math.max(p.a, q.a) + w },
        ...{ b0: Math.min(p.b, q.b) - h, b1: Math.max(p.b, q.b) + h },
        colour: LANES[colour],
      });
    }
  }

  // --- What you can take ---
  Object.entries(kit.racks).forEach(([name, { signs, slogan, goods }], n) => {
    const own: Unit = {
      ...unit,
      key: `${unit.key}:rack${n}`,
      title: { name, slogan, sign: "" },
      kind: { ...unit.kind, goods },
    };
    for (const p of all(signs)) {
      if (names.at(p.line, p.column) === name) racks.push({ rect: plain(p), unit: own });
    }
  });

  // --- Where you can walk ---
  const taken = [...room.walls, ...halls.dark, ...room.counters, ...room.things, ...all(" ")];
  for (const r of taken) {
    const [i0, j0] = [grid.col(r.a0 + 0.01), grid.row(r.b0 + 0.01)];
    grid.fill(i0, j0, grid.col(r.a1 - 0.01) + 1, grid.row(r.b1 - 0.01) + 1, 1);
  }
  // To run to when something bangs: wherever there is room on the way out.
  for (let line = 1; line < plan.length; line += 2) {
    for (let column = 1; column < (plan[0]?.length ?? 0); column += 3) {
      const open = names.zoneAt(line, column) === "public" || names.at(line, column) === "Corridor";
      if (!open || places.char(line, column) !== FREE) continue;
      room.spots.push({ ...spotOf(plan, site, line, column), da: 0, db: -1 });
    }
  }

  // --- Who is there ---
  const [stairs] = halls.lifts;
  const base = stairs ? { a: stairs.a - stairs.da * 0.4, b: stairs.b } : { a: room.door, b: 2 };
  const outside = front ? { a: front.a, b: -1.5 } : base;
  drawn.jobs.forEach((job, n) => {
    if (!job.stops.every(isThere)) return;
    const own = hash(seed, n, 7, 343);
    const stops = job.stops.map(([line, column, way, pose, secs, item]): Stop => {
      const [da, db] = headingOf(way, mirror);
      const at = walk.spot(line, column, way);
      const [ma, mb] = moved.get(walk.cellOf(at).join(",")) ?? [0, 0];
      return { a: at.a + ma, b: at.b + mb, da, db, pose, secs, item };
    });
    // Whoever plays a scene is in time for it. The others each begin at a moment of their own.
    const late = job.clock ? 0 : own % 97;
    const passes = job.stops.some((s) => s[3] === "gone");
    const home = typeof job.from === "object" ? walk.spot(job.from[0], job.from[1], "v") : null;
    crew.push({
      who: job.who,
      works: works(job.who),
      round: new Round(stops, walk.way, late, job.clock ?? null, job.pace),
      when: job.when,
      from: home ?? (job.from === "front" || !works(job.who) ? outside : base),
      look: (turn) => lookFor(job.who, hash(own, passes ? turn : 0, 5, 344), job.item),
      // Whoever washes their hands first, or gets something, ends there.
      stares: job.stares ? names.at(...walk.cellOf(stops[stops.length - 1] as Stop)) : null,
    });
  });
  // More guards of a hospital, who are not there until somebody calls them (feedback 268).
  for (let k = 0; k < (site.what === "hospital" ? HELP : 0); k++) {
    const stops: Stop[] = [{ ...base, da: 0, db: 1, pose: "stand", secs: 60 }];
    crew.push({
      ...{ who: "guard", works: true, when: [], from: base, stares: null },
      round: new Round(stops, walk.way, 0),
      look: (turn) => lookFor("guard", hash(seed, k, turn, 345)),
    });
  }
  // A window is open when somebody works behind it. Whoever only stands there is "back in 5".
  const helps = crew.filter((c) => CLERKS.has(c.who)).flatMap((c) => c.round.stops);
  for (const p of all("T", true)) {
    const [a, b] = [(p.a0 + p.a1) / 2, (p.b0 + p.b1) / 2];
    const open = helps.some((s) => s.pose === "busy" && Math.hypot(s.a - a, s.b - b) < 1.6);
    (open ? parts.open : parts.shut).push({ a, b });
  }
  return room;
}

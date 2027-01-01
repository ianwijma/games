/** Step 6: blocks become lots, and every lot gets one building that lies fully inside it. */
import { layAirport } from "./airground";
import { fenced, type Raise } from "./airport";
import { dressWaters } from "./banks";
import { layStation } from "./busstation";
import { type CampusStyle, campusRoom, HOSPITALS, isHospital, layCampus, SCHOOLS } from "./campus";
import type { Design } from "./designparts";
import { DESIGNS, LANDMARK, pickDesign, pickThemed } from "./designs";
import { band, Extras, type Point } from "./extras";
import { farmRules, layFarm, styleOf } from "./farms";
import { layHarbour } from "./harbour";
import { layPeak, wildLot } from "./hilltop";
import { layLandmark } from "./landmarks";
import { chooseMalls, choosePlots, layMall, mallSize } from "./malls";
import { chooseNature, layNature, NATURE_PARK } from "./nature";
import { atan2, clamp, Rng } from "./num";
import { overheadOf } from "./overhead";
import { layPark, parkRules } from "./parks";
import { type Candidate, choosePlaces, JOBS } from "./places";
import { cityRadiusAt, type Plan } from "./plan";
import {
  area,
  centroid,
  clip,
  extent,
  holds,
  inset,
  type Poly,
  PolyList,
  polyAt,
  spanAt,
  tightBox,
} from "./poly";
import {
  AIRPORT,
  numberOf,
  PARKS,
  type Settings,
  SUBURBS,
  ULTRA,
  ZONES,
  type ZoneName,
} from "./settings";
import { dressRoof, dressShops, type House } from "./shops";
import { dressShore } from "./shore";
import { Land } from "./taken";
import { heightAt } from "./terrain";
import { THEMES, type Theme } from "./themes";
import {
  type Bridge,
  BUILDING,
  BUILDING_STRIDE,
  type Built,
  type Coast,
  type Ground,
  PARK,
  PATH,
  type Place,
  ROAD,
  SPOT,
  type Terrain,
  type Widths,
} from "./types";
import { dressAlley, dressYard } from "./yards";
import { fillLot } from "./yards/open";
import { Yard } from "./yards/yard";

export { polyAt };

interface ZoneRules {
  floorsMin: number;
  floorsMax: number;
  lotWidth: number;
  lotDepth: number;
  cover: number;
  garden: number;
  alleys: number;
  back: number;
  courts: number;
  empty: number;
  floorHeight: number;
}

function rulesFor(settings: Settings, zone: number): ZoneRules {
  const at = (what: string) => numberOf(settings, `${ZONES[zone]}-${what}`);
  return {
    floorsMin: at("floors-min"),
    floorsMax: Math.max(at("floors-min"), at("floors-max")),
    lotWidth: at("lot-width"),
    lotDepth: at("lot-depth"),
    cover: at("building-cover") / 100,
    garden: at("front-garden"),
    alleys: at("alleys"),
    back: at("back-alleys"),
    courts: at("courts"),
    empty: at("empty-lots"),
    floorHeight: ZONES[zone] === "industry" ? 8 : 3.5,
  };
}

/** The rules of a zone, with what the theme of the district says instead. */
const withTheme = (r: ZoneRules, t: Theme): ZoneRules => ({
  ...r,
  empty: t.empty ?? r.empty,
  alleys: t.alleys ?? r.alleys,
  courts: t.courts ?? r.courts,
  floorsMax: Math.max(r.floorsMin, r.floorsMax * (t.tall ?? 1)),
  floorsMin: r.floorsMin * Math.min(1, t.tall ?? 1),
});

const COUNTRY = ZONES.indexOf("countryside");
const RICH = ZONES.indexOf("rich-side");
/** What stands on a hillside, the first one most. */
const HILLSIDE = ["villa", "corner-house", "bungalow", "house-garage"].map((name) =>
  DESIGNS.findIndex((d) => d.name === name),
);

/** Next to a highway it is a verge with a crash barrier instead of a pavement. */
export const pavementOf = (tag: number, pavement: number, zone = -1): number => {
  if (tag === ROAD.highway) return pavement * 1.4;
  // Shopping streets have room for tables outside.
  const shops = SHOPPING[zone] ?? 1;
  return pavement * Math.max(tag === ROAD.boulevard ? 1.6 : 1, shops);
};
/** How wide the pavement is in each zone, compared with a normal one, in the order of `ZONES`. */
const SHOPPING = [1.75, 1.55, 1.25, 1.35, 1, 1, 1.75, 1, 1, 1];
/** Zones where shops with a car park in front come up on any lot. */
const MALLS = [3, 5, 6];
/** What takes a block of its own, after the malls, and the setting that says how much of it. */
const CAMPUSES = [
  [HOSPITALS, "hospital-plots"],
  [SCHOOLS, "schools"],
] as const;

const CASINO = DESIGNS.findIndex((d) => d.name === "casino");
/** What a grand casino needs, in metres: its building, how much the ground may climb under it, and how high it gets. */
const GRAND = { wide: 42, deep: 36, climb: 0.5, high: 17.5 };

/** How much lies about in the alleys of each zone, in the order of `ZONES`. */
const DIRTY = [1, 0.9, 0.3, 1.2, 0.25, 0.8, 0.5, 0.2, 0];

/** Zones without a blade of grass next to the highway: downtown, both coasts and the works. */
const STONY = [0, 1, 3, 5, 6];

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
function roomIn(lot: Poly, ux: number, uy: number, garden: number, size: number): Room | null {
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

export function buildLots(
  settings: Settings,
  plan: Plan,
  coasts: Coast[],
  bridges: Bridge[],
  ground: Ground,
  terrain: Terrain,
  widths: Widths,
  seed: number,
  pavement: number,
): Built {
  const rng = new Rng(seed, 40, plan.index);
  const apart = [PARKS, AIRPORT, ULTRA];
  const rules = ZONES.map((_, z) => (apart.includes(z) ? null : rulesFor(settings, z)));
  const alley = numberOf(settings, "alley-width");
  const skyline = numberOf(settings, "skyline") / 100;
  const tall = plan.index === 0 ? 1 : numberOf(settings, "small-island-height") / 100;
  const middle = Math.max(0.12, Math.sqrt(numberOf(settings, "downtown-share") / 100));
  const lots = new PolyList();
  const lotBuilding: number[] = [];
  const buildings: number[] = [];
  const kinds: number[] = [];
  const lotPark: number[] = [];
  const lotPaths: number[] = [];
  const extras = new Extras();
  const parks = parkRules(settings);
  // Parks roll their own dice, so another kind of park changes no building.
  const green = new Rng(seed, 41, plan.index);
  // And so does everything on the lots.
  const dress = new Rng(seed, 42, plan.index);
  const variety = numberOf(settings, "building-variety") / 100;
  const yardThings = numberOf(settings, "yard-things") / 100;
  const alleyDirt = numberOf(settings, "alley-rubbish") / 100;
  const malls = variety > 0 ? numberOf(settings, "car-park-shops") / 100 : 0;
  const shopLife = numberOf(settings, "shop-terraces") / 100;
  const roofLife = numberOf(settings, "roof-terraces") / 100;
  const roofThings = numberOf(settings, "roof-things") / 100;
  const mallDice = new Rng(seed, 45, plan.index);
  const shopDice = new Rng(seed, 46, plan.index);
  const roofDice = new Rng(seed, 47, plan.index);
  const zones: number[] = [];
  /** Per building: its block. */
  const blockOf: number[] = [];
  let blockNow = 0;
  /** This block is countryside on a slope: villas and woods instead of farms. */
  let hilly = false;
  const hillDice = new Rng(seed, 50, plan.index);
  const hillWoods = numberOf(settings, "hill-woods");
  const farmland = farmRules(settings);
  const fieldDice = new Rng(seed, 51, plan.index);
  const themeDice = new Rng(seed, 53, plan.index);
  /** The theme of the block that is being built, as a place in `THEMES`. */
  let themeNow = -1;
  /** Buildings that could become a bank, a hospital, a store… */
  const candidates: Candidate[] = [];
  /** The designs of the two buildings before this one. */
  let last: [number, number] = [-1, -1];
  const coast = coasts[plan.index] as Coast;
  const sea = new Land(coasts, plan.index);
  const { blocks, waters } = ground;
  const overhead = overheadOf(ground.transit);
  const shoreDice = new Rng(seed, 43, plan.index);
  dressShore(extras, settings, coast, bridges, waters, sea, plan.airport, shoreDice);
  layHarbour(extras, settings, coast, bridges, waters, sea, new Rng(seed, 44, plan.index));
  dressWaters(extras, settings, ground, widths, sea, new Rng(seed, 48, plan.index));
  const shorePaths = extras.pathCount;

  const addLot = (lot: Poly, zone: number, building: number, park: number, firstPath: number) => {
    lots.push(lot, zone);
    lotBuilding.push(building);
    lotPark.push(park);
    lotPaths.push(firstPath, extras.pathCount);
  };

  const build = (
    lot: Poly,
    zone: number,
    r: ZoneRules,
    ux: number,
    uy: number,
    corner: number,
  ): boolean => {
    const size = area(lot);
    // Now and then shops with a car park in front, on a corner where everybody passes.
    const odds = zone === SUBURBS ? (corner > 0 ? 3 : 0.4) : MALLS.includes(zone) ? 1 : 0;
    const mall = odds > 0 && mallDice.next() < malls * odds;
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
    if (overhead.over(x, y, ux, uy, width, deep)) return false;
    const dx = x - plan.x;
    const dy = y - plan.y;
    const far = Math.sqrt(dx * dx + dy * dy) / cityRadiusAt(plan, atan2(dy, dx)) / middle;
    const centre = zone === 0 ? 1 - skyline * clamp(far, 0, 1) : 1;
    const dice = rng.next();
    const top = Math.max(r.floorsMin, r.floorsMax * tall);
    if (kind < 0 && hilly && variety > 0) {
      const pick = rng.next() < 0.36 ? 0 : 1 + rng.int(HILLSIDE.length - 1);
      kind = HILLSIDE[pick] as number;
      // Never three the same in a row.
      if (last[0] === kind && last[1] === kind)
        kind = HILLSIDE[(pick + 1) % HILLSIDE.length] ?? kind;
    }
    const own = THEMES[themeNow];
    if (kind < 0 && own && variety > 0 && themeDice.next() < own.share) {
      kind = pickThemed(themeNow, width, deep, last, themeDice);
    }
    if (kind < 0) kind = pickDesign(zone, width, deep, variety, last, rng);
    last = [kind, last[0]];
    const design = DESIGNS[kind] as Design;
    const wanted = r.floorsMin + (top - r.floorsMin) * centre * dice * (0.4 + 0.6 * dice);
    const floors = clamp(Math.round(wanted * (design.tall ?? 1)), 1, design.most ?? Infinity);
    buildings.push(x, y, ux, uy, width, deep, floors * r.floorHeight, rng.next(), corner);
    kinds.push(kind);
    zones.push(zone);
    blockOf.push(blockNow);
    return true;
  };

  /** Fills in what stands around the last building, or on a lot without one. */
  const furnish = (lot: Poly, zone: number, ux: number, uy: number, made: boolean) => {
    if (dress.next() >= yardThings) return;
    if (made) {
      const at = (k: number) => buildings[buildings.length - BUILDING_STRIDE + k] as number;
      const [x, y] = [at(BUILDING.x), at(BUILDING.y)];
      const walls = {
        u: x * ux + y * uy,
        v: y * ux - x * uy,
        width: at(BUILDING.width),
        depth: at(BUILDING.depth),
      };
      const design = DESIGNS[kinds[kinds.length - 1] as number] as Design;
      dressYard(new Yard(extras, lot, ux, uy, walls, dress), hilly ? RICH : zone, design);
      return;
    }
    if (hilly) {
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
    fillLot(new Yard(extras, lot, ux, uy, null, dress), zone, free, THEMES[themeNow]?.uses);
  };

  const landOf = (b: number): Poly => {
    const zone = blocks.kind[b] as number;
    return inset(polyAt(blocks, b), (tag) => pavementOf(tag, pavement, zone));
  };
  /** Only tries whether it fits: puts nothing down, but remembers where the building would come. */
  const mallDiceOwn = new Rng(seed, 56, plan.index);
  const marks = new Set(ground.districts.map((d) => d.landmark));
  const plots = Array.from({ length: blocks.kind.length }, (_, block) => {
    const [x, y] = centroid(polyAt(blocks, block));
    return { block, zone: ZONES[blocks.kind[block] as number] as ZoneName, x, y };
  }).filter(({ block }) => !marks.has(block) && ground.station !== block);
  const mallBlocks = chooseMalls(
    plots,
    plan.index === 0,
    variety > 0 ? numberOf(settings, "malls") / 100 : 0,
    mallDiceOwn,
    (b, style) => {
      const land = landOf(b);
      if (land.x.length < 3 || tilted(land)) return false;
      const size = mallSize(land, mallDiceOwn, style);
      return size !== null && !overhead.over(...size);
    },
  );
  /** The same for hospitals, and then for schools. Dice of their own, so the malls stay where they were. */
  const campusDice = new Rng(seed, 58, plan.index);
  const campuses = new Map<number, { style: CampusStyle; levels: number }>();
  for (const [wishes, name] of plan.theme < 0 ? CAMPUSES : []) {
    const some = choosePlots(
      wishes,
      plots.filter(({ block }) => !mallBlocks.has(block) && !campuses.has(block)),
      plan.index === 0,
      variety > 0 ? numberOf(settings, name) / 100 : 0,
      campusDice,
      (b, style) => {
        const land = landOf(b);
        if (land.x.length < 3 || tilted(land)) return false;
        const room = campusRoom(land, campusDice, style);
        return room !== null && !overhead.over(...room);
      },
    );
    for (const [b, plan_] of some) campuses.set(b, plan_);
  }
  /** Blocks of the countryside that are nature instead of farms. */
  const wild = chooseNature(
    settings,
    plan.theme < 0
      ? plots
          .filter(({ zone }) => zone === "countryside")
          .map(({ block, x, y }) => ({ block, x, y, size: area(polyAt(blocks, block)) }))
      : [],
    plan,
    new Rng(seed, 60, plan.index),
  );
  /** The hospitals that have a block of their own. */
  const wards: Candidate[] = [];

  for (let b = 0; b < blocks.kind.length; b++) {
    blockNow = b;
    const zone = blocks.kind[b] as number;
    const kerb = polyAt(blocks, b);
    const land = inset(kerb, (tag) => pavementOf(tag, pavement, zone));
    if (land.x.length < 3) continue;
    verge(kerb, zone);
    const raise: Raise = (x, y, ux, uy, width, depth, height, design) => {
      if (overhead.over(x, y, ux, uy, width, depth)) return;
      buildings.push(x, y, ux, uy, width, depth, height, dress.next(), 0);
      const kind = DESIGNS.findIndex((d) => d.name === design);
      kinds.push(kind);
      last = [kind, last[0]];
      zones.push(zone);
      blockOf.push(b);
    };
    if (zone === AIRPORT && plan.airport) {
      const air = new Rng(seed, 49, plan.index);
      const { inside, outside } = fenced(plan.airport, land);
      const field = inside.sort((p, q) => area(q) - area(p))[0] ?? land;
      const from = extras.pathCount;
      layAirport(settings, extras, plan.airport, field, raise, air);
      addLot(field, AIRPORT, -1, PARK.none, from);
      // A green strip along the coast road, with room to stop and watch the planes.
      for (const piece of outside) {
        if (area(piece) < 300) continue;
        const first = extras.pathCount;
        extras.land = piece;
        const calm = area(piece) > 20_000;
        const park = calm
          ? layPark(extras, piece, false, { ...parks, kinds: [0, 1, 2] }, air)
          : PARK.green;
        extras.land = null;
        addLot(piece, PARKS, -1, park, first);
      }
      continue;
    }
    // A block that went over to the next zone does not follow the theme of its district.
    const district = ground.districts[ground.blockDistrict[b] as number];
    themeNow = district?.zone === zone ? district.theme : -1;
    const theme = THEMES[themeNow];
    const r = rules[zone] && theme ? withTheme(rules[zone], theme) : rules[zone];
    const [hx, hy] = centroid(land);
    hilly = zone === COUNTRY && plan.hill !== null && heightAt(terrain, hx, hy) > 9;
    if (plan.hill && zone === COUNTRY) {
      const from = extras.pathCount;
      const [px, py] = plan.hill.peak;
      if (holds(kerb, px, py) && area(land) > 6000) {
        layPeak(extras, land, [px, py], hillDice);
        addLot(land, zone, -1, PARK.green, from);
        continue;
      }
      if (hilly && !wild.has(b) && district?.landmark !== b && hillDice.next() * 100 < hillWoods) {
        extras.land = land;
        const park = layPark(extras, land, false, { ...parks, kinds: [0, 0, 1] }, hillDice);
        extras.land = null;
        addLot(land, zone, -1, park, from);
        continue;
      }
    }
    if (ground.station === b) {
      const from = extras.pathCount;
      layStation(extras, kerb, land, new Rng(seed, 55, plan.index));
      addLot(land, zone, -1, PARK.none, from);
      continue;
    }
    if (theme && district?.landmark === b) {
      const from = extras.pathCount;
      const dice = new Rng(seed, 52, plan.index * 1000 + b);
      const before = [last[1], last[0]].map((k) => DESIGNS[k]?.name ?? "");
      layLandmark(extras, land, theme.landmark, raise, dice, before);
      addLot(land, zone, -1, PARK.landmark, from);
      continue;
    }
    const mall = mallBlocks.get(b);
    if (mall) {
      const from = extras.pathCount;
      layMall(extras, land, raise, new Rng(seed, 57, plan.index * 1000 + b), mall);
      addLot(land, zone, -1, PARK.landmark, from);
      continue;
    }
    const campus = campuses.get(b);
    if (campus) {
      const from = extras.pathCount;
      const first = kinds.length;
      layCampus(extras, land, raise, new Rng(seed, 59, plan.index * 1000 + b), campus);
      addLot(land, zone, -1, PARK.landmark, from);
      if (isHospital(campus.style) && kinds.length > first) {
        const at = (k: number) => buildings[first * BUILDING_STRIDE + k] as number;
        const [x, y] = [at(BUILDING.x), at(BUILDING.y)];
        wards.push({
          building: first,
          x,
          y,
          zone,
          size: at(BUILDING.width) * at(BUILDING.depth),
          main: true,
          district: ground.blockDistrict[b] as number,
        });
      }
      continue;
    }
    const nature = wild.get(b);
    if (nature) {
      const from = extras.pathCount;
      const own = new Rng(seed, 61, plan.index * 1000 + b);
      layNature(extras, land, nature, farmland.tracks, own);
      addLot(land, zone, -1, NATURE_PARK[nature], from);
      continue;
    }
    if (zone === COUNTRY && plan.theme < 0) {
      // On a slope it is villas and rough grass, or now and then a vineyard.
      const style = hilly
        ? hillDice.next() < 0.35
          ? "fruit"
          : "small"
        : styleOf(farmland, fieldDice);
      if (style !== "small") {
        const from = extras.pathCount;
        const some = hilly ? { ...farmland, farms: farmland.farms / 2 } : farmland;
        layFarm(extras, land, style, some, !tilted(land), raise, fieldDice);
        addLot(land, zone, -1, PARK.farmland, from);
        continue;
      }
    }
    if (!r) {
      const [cx, cy] = centroid(land);
      const dx = cx - plan.x;
      const dy = cy - plan.y;
      const far = Math.sqrt(dx * dx + dy * dy) / cityRadiusAt(plan, atan2(dy, dx));
      const from = extras.pathCount;
      // Nobody plays football on a slope.
      const [, walking, forest] = parks.kinds;
      const fit: typeof parks = tilted(land)
        ? { ...parks, kinds: [0, walking || 1, forest] }
        : parks;
      extras.land = land;
      const park = layPark(extras, land, far < middle * 1.7, fit, green);
      extras.land = null;
      addLot(land, PARKS, -1, park, from);
      continue;
    }
    const box = tightBox(land);
    const deep = box.v1 - box.v0;
    const long = box.u1 - box.u0;
    // On the land every lot lies at a road.
    const rows = clamp(Math.round(deep / r.lotDepth), 1, zone === COUNTRY ? 2 : 60);
    const columns = clamp(Math.round(long / r.lotWidth), 1, 400);
    /** Where the lots of every row meet: the same places in each row, so alleys run straight on. */
    const bounds: number[] = [];
    const open: boolean[] = [];
    for (let k = 0; k <= columns; k++) {
      const inside = k > 0 && k < columns;
      bounds.push(box.u0 + (long * (k + (inside ? rng.range(-0.22, 0.22) : 0))) / columns);
      open.push(inside && rng.next() * 100 < r.alleys);
    }
    let back = rows > 1 && rng.next() * 100 < r.back;
    // A hidden court lies where an alley between the lots meets the alley behind them.
    let court = rows === 2 && columns > 1 && rng.next() * 100 < r.courts;
    let courtAt = court ? 1 + rng.int(columns - 1) : -1;
    const courtHalf = Math.min(rng.range(8, 13), deep * 0.2, (long / columns) * 0.4);
    if (court) {
      // In a slanted block that spot can lie on the street.
      const u = bounds[courtAt] as number;
      const v = box.v0 + deep / 2;
      const reach = courtHalf + 6;
      court = [-1, 1].every((s) =>
        [-1, 1].every((t) => {
          const [a, b] = [u + s * reach, v + t * reach];
          return holds(land, a * box.ux - b * box.uy, a * box.uy + b * box.ux);
        }),
      );
      if (!court) courtAt = -1;
    }
    if (court) {
      open[courtAt] = true;
      back = true;
    }
    const middleLine = box.v0 + deep / 2;
    for (let k = 1; k < columns; k++) {
      if (!open[k]) continue;
      const u = bounds[k] as number;
      extras.path(band(land, box.ux, box.uy, u - alley / 2, u + alley / 2), PATH.alley);
      const end = (v: number): Point => [u * box.ux - v * box.uy, u * box.uy + v * box.ux];
      const stop = k === courtAt ? courtHalf : 1;
      const dirt = alleyDirt * (DIRTY[zone] as number);
      dressAlley(extras, land, end(box.v0), end(middleLine - stop), alley / 2, dirt, dress);
      dressAlley(extras, land, end(middleLine + stop), end(box.v1), alley / 2, dirt, dress);
      const lamp = end(middleLine);
      if (k !== courtAt && holds(land, ...lamp)) extras.spot(SPOT.lamp, ...lamp, -box.uy, box.ux);
    }
    for (let row = 1; back && row < rows; row++) {
      const v = box.v0 + (deep * row) / rows;
      extras.path(band(land, -box.uy, box.ux, v - alley / 2, v + alley / 2), PATH.alley);
      const at = (u: number): Point => [u * box.ux - v * box.uy, u * box.uy + v * box.ux];
      const dirt = alleyDirt * (DIRTY[zone] as number);
      // From crossing to crossing, so nothing stands in the way of another alley.
      const stops = [box.u0, ...bounds.filter((_, k) => open[k]), box.u1];
      for (let k = 0; k + 1 < stops.length; k++) {
        const gap = alley / 2 + 1;
        const a = (stops[k] as number) + (k > 0 ? gap : 0);
        const b = (stops[k + 1] as number) - (k + 2 < stops.length ? gap : 0);
        const shift = court ? courtHalf : 0;
        dressAlley(extras, land, at(a + shift), at(b - shift), alley / 2, dirt, dress);
      }
    }
    if (court) {
      const u = bounds[courtAt] as number;
      const x = u * box.ux - middleLine * box.uy;
      const y = u * box.uy + middleLine * box.ux;
      const wide = band(land, box.ux, box.uy, u - courtHalf, u + courtHalf);
      const square = band(wide, -box.uy, box.ux, middleLine - courtHalf, middleLine + courtHalf);
      extras.path(square, PATH.alley);
      const poor = zone === 0 || zone === 1 || zone === 3;
      extras.court(x, y, box.ux, box.uy, courtHalf, poor, rng);
    }
    const behind = back ? alley / 2 : 0;
    for (let row = 0; row < rows; row++) {
      const v0 = box.v0 + (deep * row) / rows;
      const v1 = box.v0 + (deep * (row + 1)) / rows;
      let strip = land;
      if (row > 0) strip = clip(strip, -box.uy, box.ux, v0 + behind, ROAD.none);
      if (row < rows - 1) strip = clip(strip, box.uy, -box.ux, -(v1 - behind), ROAD.none);
      if (strip.x.length < 3) continue;
      const flip = row >= rows / 2;
      for (let k = 0; k < columns; k++) {
        const u0 = (bounds[k] as number) + (open[k] ? alley / 2 : 0);
        const u1 = (bounds[k + 1] as number) - (open[k + 1] ? alley / 2 : 0);
        let lot = strip;
        if (k > 0) lot = clip(lot, box.ux, box.uy, u0, ROAD.none);
        if (k < columns - 1) lot = clip(lot, -box.ux, -box.uy, -u1, ROAD.none);
        if (lot.x.length < 3) continue;
        const size = area(lot);
        if (size < 40) continue;
        // Next to a court the building takes the bigger part that is left: beside it or in front.
        let site = lot;
        if (k === courtAt || k + 1 === courtAt) {
          const side =
            k === courtAt
              ? clip(lot, box.ux, box.uy, (bounds[k] as number) + courtHalf, ROAD.none)
              : clip(lot, -box.ux, -box.uy, -((bounds[k + 1] as number) - courtHalf), ROAD.none);
          const front =
            row === 0
              ? clip(lot, box.uy, -box.ux, -(middleLine - courtHalf), ROAD.none)
              : clip(lot, -box.uy, box.ux, middleLine + courtHalf, ROAD.none);
          site = area(side) > area(front) ? side : front;
        }
        const small = size < 0.3 * r.lotWidth * r.lotDepth;
        const made =
          !small &&
          site.x.length > 2 &&
          rng.next() * 100 >= r.empty &&
          (flip
            ? build(
                site,
                zone,
                r,
                -box.ux,
                -box.uy,
                (k === columns - 1 ? 1 : 0) + (k === 0 ? 2 : 0),
              )
            : build(
                site,
                zone,
                r,
                box.ux,
                box.uy,
                (k === 0 ? 1 : 0) + (k === columns - 1 ? 2 : 0),
              ));
        const from = extras.pathCount;
        if (site.x.length > 2) {
          if (flip) furnish(site, zone, -box.ux, -box.uy, made);
          else furnish(site, zone, box.ux, box.uy, made);
        }
        addLot(lot, zone, made ? kinds.length - 1 : -1, PARK.none, from);
        if (!made) continue;
        const at = (k: number) => buildings[buildings.length - BUILDING_STRIDE + k] as number;
        candidates.push({
          building: kinds.length - 1,
          x: at(BUILDING.x),
          y: at(BUILDING.y),
          zone,
          size: at(BUILDING.width) * at(BUILDING.depth),
          main: lot.tag.some((tag) => tag === ROAD.avenue || tag === ROAD.boulevard),
          district: ground.blockDistrict[b] as number,
        });
      }
    }
  }
  crown();
  const places = choosePlaces(
    settings,
    plan,
    coast,
    ground,
    bridges,
    candidates.filter((c) => kinds[c.building] !== LANDMARK),
    wards,
    extras.tracks,
    [coast.x, coast.y],
    new Rng(seed, 54, plan.index),
  );
  /** Buildings with a job. Nothing else comes on their roof. */
  const jobs = new Set<number>();
  for (const p of places) {
    if (p.kind === "jump" || p.kind === "ramp") {
      const kind = p.kind === "jump" ? SPOT.ramptruck : SPOT.dirtramp;
      extras.spot(kind, p.x, p.y, p.dx, p.dy, -(p.deep ?? 0));
    } else if (p.kind === "jetty") extras.spot(SPOT.waterdoor, p.x, p.y, p.dx, p.dy);
    else hire(p);
  }
  if (plan.index === 0 && settings["grand-casino"] === true) openCasino();
  let line: Poly = { x: [], y: [], tag: [] };
  let lineOf = -1;
  for (let b = 0; b < kinds.length; b++) {
    const at = (k: number) => buildings[b * BUILDING_STRIDE + k] as number;
    const zone = zones[b] as number;
    if (zone === AIRPORT) continue;
    const house: House = {
      x: at(BUILDING.x),
      y: at(BUILDING.y),
      ux: at(BUILDING.ux),
      uy: at(BUILDING.uy),
      width: at(BUILDING.width),
      depth: at(BUILDING.depth),
      height: at(BUILDING.height),
      corner: at(BUILDING.corner),
      zone,
      design: kinds[b] as number,
    };
    const garden = (rules[zone] as ZoneRules).garden;
    const block = blockOf[b] as number;
    if (lineOf !== block) {
      line = inset(polyAt(blocks, block), () => 0.7);
      lineOf = block;
    }
    const kerb = line;
    const free = (px: number, py: number) => {
      if (!holds(kerb, px, py)) return false;
      // The buildings of one block come one after the other. This one is among them.
      for (const way of [-1, 1]) {
        for (let o = way < 0 ? b - 1 : b; blockOf[o] === block; o += way) {
          const its = (k: number) => buildings[o * BUILDING_STRIDE + k] as number;
          const [dx, dy] = [px - its(BUILDING.x), py - its(BUILDING.y)];
          const u = Math.abs(dx * its(BUILDING.ux) + dy * its(BUILDING.uy));
          const v = Math.abs(dy * its(BUILDING.ux) - dx * its(BUILDING.uy));
          if (u < its(BUILDING.width) / 2 - 0.3 && v < its(BUILDING.depth) / 2 - 0.3) return false;
        }
      }
      return true;
    };
    const room = pavementOf(ROAD.street, pavement, zone) + garden;
    dressShops(extras, house, room, shopLife, free, shopDice);
    if (!jobs.has(b)) dressRoof(extras, house, roofLife, roofThings, roofDice);
  }
  return {
    index: plan.index,
    lots: lots.pack(),
    lotBuilding: Int32Array.from(lotBuilding),
    buildings: Float32Array.from(buildings),
    buildingKind: Uint8Array.from(kinds),
    buildingZone: Uint8Array.from(zones),
    lotPark: Uint8Array.from(lotPark),
    paths: extras.paths.pack(),
    lotPaths: Uint32Array.from(lotPaths),
    shorePaths,
    fields: extras.fields.take(),
    spots: extras.spots.take(),
    spotKind: extras.spotKind.take(),
    airfields: extras.airfields,
    places,
  };

  /** Turns a building into a bank, a hospital and so on, with its sign on the roof. */
  function hire(p: Place) {
    const job = JOBS[p.kind];
    // A hospital with a block of its own has its sign already.
    if (!job || wards.some((w) => w.building === p.building)) return;
    const kind = DESIGNS.findIndex((d) => d.name === job.design);
    kinds[p.building] = kind;
    jobs.add(p.building);
    buildings[p.building * BUILDING_STRIDE + BUILDING.height] = job.high;
    // Always upright, whichever way the building stands.
    extras.spot(SPOT[job.mark], p.x, p.y, 1, 0, job.high);
  }

  /**
   * The main island has a building that a grand casino fits in. When the dice gave none, the best one downtown or at the
   * beach becomes it: on a main road, and close to the middle.
   */
  function openCasino() {
    const fits = (b: number): boolean => {
      const at = (k: number) => buildings[b * BUILDING_STRIDE + k] as number;
      const [wide, deep] = [at(BUILDING.width) / 2, at(BUILDING.depth) / 2];
      if (wide * 2 < GRAND.wide || deep * 2 < GRAND.deep) return false;
      const [ux, uy] = [at(BUILDING.ux), at(BUILDING.uy)];
      const heights = [-1, 1].flatMap((s) =>
        [-1, 1].map((t) =>
          heightAt(
            terrain,
            at(BUILDING.x) + s * wide * ux - t * deep * uy,
            at(BUILDING.y) + s * wide * uy + t * deep * ux,
          ),
        ),
      );
      return Math.max(...heights) - Math.min(...heights) < GRAND.climb;
    };
    if (variety === 0 || kinds.some((kind, b) => kind === CASINO && fits(b))) return;
    let [best, least] = [-1, Infinity];
    for (const { building: b, x, y, zone, main } of candidates) {
      const wanted = DESIGNS[CASINO]?.zones[ZONES[zone] as ZoneName] ?? 0;
      if (wanted === 0 || jobs.has(b) || kinds[b] === LANDMARK) continue;
      const [dx, dy] = [x - plan.x, y - plan.y];
      const score = Math.sqrt(dx * dx + dy * dy) + (main ? 0 : 900);
      if (score < least && fits(b)) [best, least] = [b, score];
    }
    if (best < 0) return;
    kinds[best] = CASINO;
    const height = best * BUILDING_STRIDE + BUILDING.height;
    buildings[height] = Math.min(buildings[height] as number, GRAND.high);
  }

  /** Does the ground climb more than a few metres from one end of this land to the other? */
  function tilted(land: Poly): boolean {
    if (!plan.hill) return false;
    const heights = land.x.map((x, i) => heightAt(terrain, x, land.y[i] as number));
    return Math.max(...heights) - Math.min(...heights) > 4;
  }

  /**
   * Beside a highway lies grass outside the dense parts of town. A crash barrier only in the countryside:
   * in town it is a wide street with a pavement, and nobody fences that off.
   */
  function verge(kerb: Poly, zone: number) {
    const wide = pavementOf(ROAD.highway, pavement);
    if (wide < 1) return;
    const n = kerb.x.length;
    const grass = !STONY.includes(zone);
    for (let i = 0; i < n; i++) {
      if (kerb.tag[i] !== ROAD.highway) continue;
      const j = (i + 1) % n;
      const [ax, ay] = [kerb.x[i] as number, kerb.y[i] as number];
      const [ex, ey] = [(kerb.x[j] as number) - ax, (kerb.y[j] as number) - ay];
      const len = Math.sqrt(ex * ex + ey * ey);
      // It stops where the pavement of another street begins.
      const from = kerb.tag[(i - 1 + n) % n] === ROAD.highway ? 0 : wide * 1.5;
      const to = len - (kerb.tag[j] === ROAD.highway ? 0 : wide * 1.5);
      if (to - from < 1) continue;
      const at = (along: number, off: number): Point => [
        ax + (ex * along - ey * off) / len,
        ay + (ey * along + ex * off) / len,
      ];
      if (grass) extras.path([at(from, 0), at(to, 0), at(to, wide), at(from, wide)], PATH.clearing);
      if (ZONES[zone] !== "countryside") continue;
      extras.stroke([at(from, wide * 0.3), at(to, wide * 0.3)], false, 0.22, PATH.picket);
    }
  }

  /** The big downtown building nearest the centre becomes the tower you can find your way by. */
  function crown() {
    let best = -1;
    let bestScore = Infinity;
    for (let b = 0; b < kinds.length; b++) {
      if (zones[b] !== 0) continue;
      const at = (k: number) => buildings[b * BUILDING_STRIDE + k] as number;
      const narrow = Math.min(at(BUILDING.width), at(BUILDING.depth));
      if (narrow < 26) continue;
      const dx = at(BUILDING.x) - plan.x;
      const dy = at(BUILDING.y) - plan.y;
      const score = Math.sqrt(dx * dx + dy * dy) - narrow * 6;
      if (score < bestScore) {
        best = b;
        bestScore = score;
      }
    }
    if (best < 0 || variety === 0) return;
    kinds[best] = LANDMARK;
    const height = best * BUILDING_STRIDE + BUILDING.height;
    const highest = numberOf(settings, "downtown-floors-max") * tall * 3.5;
    buildings[height] = Math.max(highest * 1.1, (buildings[height] as number) * 1.2);
  }
}

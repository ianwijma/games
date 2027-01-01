/**
 * Blocks that are one thing from street to street: an airport, a hill, a mall, a school, a park, a field. Each function here looks whether a
 * block is its own, lays it out and says yes. `HANDLERS` has the order in which they are asked.
 */
import { layAirport } from "../airground";
import { fenced } from "../airport";
import { layStation } from "../busstation";
import { type CampusStyle, campusRoom, HOSPITALS, isHospital, layCampus, SCHOOLS } from "../campus";
import { DESIGNS } from "../designs";
import { layFarm, styleOf } from "../farms";
import { layPeak } from "../hilltop";
import { layLandmark } from "../landmarks";
import { chooseMalls, choosePlots, layMall, type MallPlan, mallSize } from "../malls";
import { chooseNature, layNature, NATURE_PARK, type Nature } from "../nature";
import { atan2 } from "../num";
import { layPark } from "../parks";
import { cityRadiusAt } from "../plan";
import { area, centroid, holds, polyAt } from "../poly";
import { AIRPORT, numberOf, PARKS, ZONES, type ZoneName } from "../settings";
import { THEMES } from "../themes";
import { BUILDING, PARK } from "../types";
import { COUNTRY, type Site, type Works } from "./works";

/** What takes a block of its own, after the malls, and the setting that says how much of it. */
const CAMPUSES = [
  [HOSPITALS, "hospital-plots"],
  [SCHOOLS, "schools"],
] as const;

/** Which blocks become something of their own, decided before the first one is built. */
export interface Choices {
  malls: ReadonlyMap<number, MallPlan>;
  campuses: ReadonlyMap<number, { style: CampusStyle; levels: number }>;
  /** Blocks of the countryside that are nature instead of farms. */
  wild: ReadonlyMap<number, Nature>;
}

export function choose(w: Works): Choices {
  const { settings, plan, ground, variety, overhead } = w;
  const { blocks } = ground;
  const marks = new Set(ground.districts.map((d) => d.landmark));
  const plots = Array.from({ length: blocks.kind.length }, (_, block) => {
    const [x, y] = centroid(polyAt(blocks, block));
    return { block, zone: ZONES[blocks.kind[block] as number] as ZoneName, x, y };
  }).filter(({ block }) => !marks.has(block) && ground.station !== block);
  /** Only tries whether it fits: puts nothing down, but remembers where the building would come. */
  const mallDice = w.dice(56);
  const malls = chooseMalls(
    plots,
    plan.index === 0,
    variety > 0 ? numberOf(settings, "malls") / 100 : 0,
    mallDice,
    (b, style) => {
      const land = w.landOf(b);
      if (land.x.length < 3 || w.tilted(land)) return false;
      const size = mallSize(land, mallDice, style);
      return size !== null && !overhead.over(...size);
    },
  );
  /** The same for hospitals, and then for schools. Dice of their own, so the malls stay where they were. */
  const campusDice = w.dice(58);
  const campuses = new Map<number, { style: CampusStyle; levels: number }>();
  for (const [wishes, name] of plan.theme < 0 ? CAMPUSES : []) {
    const some = choosePlots(
      wishes,
      plots.filter(({ block }) => !malls.has(block) && !campuses.has(block)),
      plan.index === 0,
      variety > 0 ? numberOf(settings, name) / 100 : 0,
      campusDice,
      (b, style) => {
        const land = w.landOf(b);
        if (land.x.length < 3 || w.tilted(land)) return false;
        const room = campusRoom(land, campusDice, style);
        return room !== null && !overhead.over(...room);
      },
    );
    for (const [b, one] of some) campuses.set(b, one);
  }
  const wild = chooseNature(
    settings,
    plan.theme < 0
      ? plots
          .filter(({ zone }) => zone === "countryside")
          .map(({ block, x, y }) => ({ block, x, y, size: area(polyAt(blocks, block)) }))
      : [],
    plan,
    w.dice(60),
  );
  return { malls, campuses, wild };
}

/** Whether this block was its own. Then it is finished. */
type Handler = (w: Works, o: Site, choices: Choices) => boolean;

/** The airport, and the green strip along the coast road with room to stop and watch the planes. */
const airport: Handler = (w, o) => {
  const { extras, plan } = w;
  if (o.zone !== AIRPORT || !plan.airport) return false;
  const air = w.dice(49);
  const { inside, outside } = fenced(plan.airport, o.land);
  const field = inside.sort((p, q) => area(q) - area(p))[0] ?? o.land;
  const from = extras.pathCount;
  layAirport(w.settings, extras, plan.airport, field, w.raiseOn(o), air);
  w.addLot(field, AIRPORT, -1, PARK.none, from);
  for (const piece of outside) {
    if (area(piece) < 300) continue;
    const first = extras.pathCount;
    extras.land = piece;
    const calm = area(piece) > 20_000;
    const park = calm
      ? layPark(extras, piece, false, { ...w.parks, kinds: [0, 1, 2] }, air)
      : PARK.green;
    extras.land = null;
    w.addLot(piece, PARKS, -1, park, first);
  }
  return true;
};

/** The top of a hill with its lookout, and a hillside that is forest. Throws for the forest, also when it then is none. */
const hill: Handler = (w, { b, zone, kerb, land, district, hilly }, { wild }) => {
  const { extras, plan, hillDice } = w;
  if (!plan.hill || zone !== COUNTRY) return false;
  const from = extras.pathCount;
  const [px, py] = plan.hill.peak;
  if (holds(kerb, px, py) && area(land) > 6000) {
    layPeak(extras, land, [px, py], hillDice);
    w.addLot(land, zone, -1, PARK.green, from);
    return true;
  }
  if (hilly && !wild.has(b) && district?.landmark !== b && hillDice.next() * 100 < w.hillWoods) {
    extras.land = land;
    const park = layPark(extras, land, false, { ...w.parks, kinds: [0, 0, 1] }, hillDice);
    extras.land = null;
    w.addLot(land, zone, -1, park, from);
    return true;
  }
  return false;
};

const station: Handler = (w, { b, zone, kerb, land }) => {
  if (w.ground.station !== b) return false;
  const from = w.extras.pathCount;
  layStation(w.extras, kerb, land, w.dice(55));
  w.addLot(land, zone, -1, PARK.none, from);
  return true;
};

/** What a district is known by. */
const landmark: Handler = (w, o) => {
  const theme = THEMES[o.theme];
  if (!theme || o.district?.landmark !== o.b) return false;
  const from = w.extras.pathCount;
  const before = [w.last[1], w.last[0]].map((k) => DESIGNS[k]?.name ?? "");
  layLandmark(w.extras, o.land, theme.landmark, w.raiseOn(o), w.diceOn(52, o.b), before);
  w.addLot(o.land, o.zone, -1, PARK.landmark, from);
  return true;
};

const mall: Handler = (w, o, { malls }) => {
  const own = malls.get(o.b);
  if (!own) return false;
  const from = w.extras.pathCount;
  layMall(w.extras, o.land, w.raiseOn(o), w.diceOn(57, o.b), own);
  w.addLot(o.land, o.zone, -1, PARK.landmark, from);
  return true;
};

/** A school or a hospital. */
const campus: Handler = (w, o, { campuses }) => {
  const own = campuses.get(o.b);
  if (!own) return false;
  const from = w.extras.pathCount;
  const first = w.kinds.length;
  layCampus(w.extras, o.land, w.raiseOn(o), w.diceOn(59, o.b), own);
  w.addLot(o.land, o.zone, -1, PARK.landmark, from);
  if (isHospital(own.style) && w.kinds.length > first) {
    w.wards.push({
      building: first,
      x: w.at(first, BUILDING.x),
      y: w.at(first, BUILDING.y),
      zone: o.zone,
      size: w.at(first, BUILDING.width) * w.at(first, BUILDING.depth),
      main: true,
      district: w.ground.blockDistrict[o.b] as number,
    });
  }
  return true;
};

const nature: Handler = (w, { b, zone, land }, { wild }) => {
  const own = wild.get(b);
  if (!own) return false;
  const from = w.extras.pathCount;
  layNature(w.extras, land, own, w.farmland.tracks, w.diceOn(61, b));
  w.addLot(land, zone, -1, NATURE_PARK[own], from);
  return true;
};

/** Fields. Many small farms are ordinary lots, so then it throws for the style and says no. */
const farm: Handler = (w, o) => {
  const { farmland, hillDice, fieldDice } = w;
  if (o.zone !== COUNTRY || w.plan.theme >= 0) return false;
  // On a slope it is villas and rough grass, or now and then a vineyard.
  const style = o.hilly
    ? hillDice.next() < 0.35
      ? "fruit"
      : "small"
    : styleOf(farmland, fieldDice);
  if (style === "small") return false;
  const from = w.extras.pathCount;
  const some = o.hilly ? { ...farmland, farms: farmland.farms / 2 } : farmland;
  layFarm(w.extras, o.land, style, some, !w.tilted(o.land), w.raiseOn(o), fieldDice);
  w.addLot(o.land, o.zone, -1, PARK.farmland, from);
  return true;
};

const park: Handler = (w, { land, rules }) => {
  const { extras, plan, parks } = w;
  if (rules) return false;
  const [cx, cy] = centroid(land);
  const dx = cx - plan.x;
  const dy = cy - plan.y;
  const far = Math.sqrt(dx * dx + dy * dy) / cityRadiusAt(plan, atan2(dy, dx));
  const from = extras.pathCount;
  // Nobody plays football on a slope.
  const [, walking, forest] = parks.kinds;
  const fit: typeof parks = w.tilted(land) ? { ...parks, kinds: [0, walking || 1, forest] } : parks;
  extras.land = land;
  const kind = layPark(extras, land, far < w.middle * 1.7, fit, w.green);
  extras.land = null;
  w.addLot(land, PARKS, -1, kind, from);
  return true;
};

/**
 * In this order they are asked, until one says yes. **Never change it:** a block can be of more than one, and `hill` and `farm` throw their
 * dice before they say no. What nobody takes becomes rows of lots: see `rows.ts`.
 */
export const HANDLERS: readonly Handler[] = [
  ...[airport, hill, station, landmark, mall, campus, nature, farm, park],
];

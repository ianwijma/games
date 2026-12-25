/**
 * Where in its building a police station lies, and which drawing fits it. The porch is a part of the way in: it is drawn
 * under the plan, as wide as the porch the building really has, and what lies beside it is outside. No screen.
 */
import { type City, DESIGNS, finderOf, type House, heightAt } from "../map/index";
import type { FloorPlan, Kit } from "./civic";
import type { Exit } from "./mall";
import { type Fit, fitFloors, fitted, type Patch, patchesOf, type Scale } from "./plan";
import { around, onHouse } from "./sides";
import { STATION_PLANS } from "./stationplans";

export interface CivicPlan {
  id: string;
  what: "police";
  name: string;
  slogan: string;
  sign: string;
  /** The least and the most signs it can be wide and deep, without the porch. */
  wide: readonly [number, number];
  deep: readonly [number, number];
  /** Only this many lines from the back may change, and the front door is in the middle of this column. */
  behind: number;
  middle: number;
  kit: Kit;
  /** Every flight of stairs: a line of the drawing it lies on, and the floor it goes up from. */
  stairs: readonly { line: number; from: number }[];
  /** The ground floor, those above it, and then what lies below it. */
  floors: readonly FloorPlan[];
}
export interface CivicSite extends Scale {
  id: string;
  what: CivicPlan["what"];
  /** The left end of its front on the map. */
  x: number;
  y: number;
  /** Every floor as it is in this building, with the porch under it. A space is outside. */
  plans: readonly (readonly string[])[];
  /** Which line and column of the drawing each of those was. */
  fit: Fit;
  /** What is no part of it: the ground on both sides of the porch, in metres from the left and how deep. */
  porch: { a0: number; a1: number; deep: number };
}

/** The porch in shares of the building, as in `map/designs.ts`. */
const PORCH = { x0: 0.36, x1: 0.64, deep: 0.1 } as const;
/**
 * Metres a sign of the drawing may be. Everything a bit bigger looks better than one hall that gets all the metres that
 * are left, so in a bigger building it is `BIGGER` first, and only then there comes more floor.
 */
const [LEAST, BIGGER, MOST] = [0.94, 1.1, 1.13];
/** Every sign you can walk through. */
export const DOORS = "DBQedJ";
/** How much the ground may climb under it, in metres. */
const LEVEL = 0.8;
/** Metres outside a door that have to be free. */
const OUTSIDE = [0.8, 2] as const;

const known = new WeakMap<City, Map<number, CivicSite | null>>();
export function civicSiteOf(city: City, house: House): CivicSite | null {
  const kind = city.islands[house.island]?.buildingKind[house.index] ?? -1;
  if (DESIGNS[kind]?.name !== "police-station") return null;
  let own = known.get(city);
  if (!own) {
    own = new Map();
    known.set(city, own);
  }
  const key = house.island * 1e6 + house.index;
  let site = own.get(key);
  if (site === undefined) {
    site = find(city, house);
    own.set(key, site);
  }
  return site;
}
export const civicPlanOf = (site: CivicSite): CivicPlan =>
  STATION_PLANS.find((p) => p.id === site.id) as CivicPlan;
/** On which floor each of its drawings is: 0 is the ground, and under it they count down. */
export function levelsIn({ floors }: CivicPlan): number[] {
  const above = floors.filter((f) => !f.below).length;
  return floors.map((_, n) => (n < above ? n : above - 1 - n));
}

function find(city: City, house: House): CivicSite | null {
  const at = (a: number, b: number) => onHouse(house, a - house.width / 2, b - house.depth / 2);
  const { width: wide, depth: deep } = house;
  const heights = [at(0, 0), at(wide, 0), at(0, deep), at(wide, deep)].map(([x, y]) =>
    heightAt(city.terrain, x, y),
  );
  if (Math.max(...heights) - Math.min(...heights) > LEVEL) return null;
  for (const plan of STATION_PLANS) {
    const site = place(city, house, plan);
    if (site) return site;
  }
  return null;
}

function place(city: City, house: House, plan: CivicPlan): CivicSite | null {
  const { width: wide, depth: deep } = house;
  const signs = (metres: number, [least, most]: readonly [number, number]) =>
    Math.max(least, Math.min(most, Math.round(metres / BIGGER)));
  const columns = signs(wide, plan.wide);
  const behind = signs(deep * (1 - PORCH.deep), plan.deep);
  // A door and at least a metre to stand in.
  const porch = Math.max(2, Math.round((behind * PORCH.deep) / (1 - PORCH.deep)));
  const [a, b] = [wide / columns, Math.min(MOST, deep / (porch + behind))];
  if (a < LEAST || a > MOST || b < LEAST) return null;
  const drawn = plan.floors.map((f) => f.plan);
  const fit = fitFloors(drawn, columns, behind, plan.behind, plan.middle);
  if (!fit) return null;
  const whole = drawn.map((f, level) => withPorch(fitted(f, fit), porch, level === 0));
  const [x, y] = onHouse(house, -wide / 2, -deep / 2);
  const free = (e: Exit) =>
    OUTSIDE.every((far) => {
      const [a, b] = [e.a + e.da * far, e.b + e.db * far];
      return !around(city).built(...onHouse(house, a - wide / 2, b - deep / 2));
    });
  // The garage and the cells lie at the side where nothing stands. When both will do, always the same one.
  const [best] = [true, false]
    .map((mirror) => {
      // What is left of a very deep building lies dark behind it.
      const scale = { wide, deep: b * (porch + behind), mirror };
      const shut = whole.flatMap((f) => civicExits(f, scale)).filter((e) => !free(e)).length;
      return { scale, shut };
    })
    .sort((p, q) => p.shut - q.shut);
  if (!best) return null;
  const { scale } = best;
  return {
    id: plan.id,
    what: plan.what,
    x,
    y,
    ...scale,
    plans: whole.map((f) => closed(f, scale, free)),
    fit,
    porch: { a0: PORCH.x0 * wide, a1: PORCH.x1 * wide, deep: PORCH.deep * deep },
  };
}

/** Puts the porch under a plan. The door of the plan is an inner one then. Upstairs there is only air there. */
function withPorch(plan: readonly string[], deep: number, ground: boolean): string[] {
  const wide = plan[0]?.length ?? 0;
  if (!ground) return [...plan, ...Array.from({ length: deep }, () => " ".repeat(wide))];
  const last = plan[plan.length - 1] as string;
  const [from, to] = [Math.round(PORCH.x0 * wide), Math.round(PORCH.x1 * wide) - 1];
  const row = (inside: (column: number) => string) =>
    Array.from({ length: wide }, (_, k) => {
      if (k < from || k > to) return " ";
      return k === from || k === to ? "#" : inside(k);
    }).join("");
  const door = (k: number) => (last[k] === "D" ? "D" : "=");
  return [
    ...plan.slice(0, -1),
    last.replaceAll("D", "e"),
    ...Array.from({ length: deep - 1 }, () => row(() => ".")),
    row(door),
  ];
}

/** Closes every way out that ends against another building. */
function closed(plan: readonly string[], scale: Scale, free: (e: Exit) => boolean): string[] {
  const lines = plan.map((line) => [...line]);
  for (const p of patchesOf(plan, scale, "BQ")) {
    if (free(exitOf(p, plan, scale))) continue;
    for (const [n, line] of lines.entries()) {
      for (const k of line.keys()) if (inPatch(p, plan, scale, n, k)) line[k] = "#";
    }
  }
  return lines.map((line) => line.join(""));
}
function inPatch(p: Patch, plan: readonly string[], s: Scale, line: number, column: number) {
  const [across, down] = [plan[0]?.length ?? 1, plan.length];
  const long = Math.round(((p.a1 - p.a0) * across) / s.wide);
  const high = Math.round(((p.b1 - p.b0) * down) / s.deep);
  return line >= p.line && line < p.line + high && column >= p.column && column < p.column + long;
}

/** Which way a door in the outer wall looks: to where nothing is any more. */
function exitOf(p: Patch, plan: readonly string[], scale: Scale): Exit {
  const outside = (line: number, column: number) => (plan[line]?.[column] ?? " ") === " ";
  const [a, b] = [(p.a0 + p.a1) / 2, (p.b0 + p.b1) / 2];
  const [long, high] = [(p.a1 - p.a0) / 2, (p.b1 - p.b0) / 2];
  if (outside(p.line - 1, p.column)) return { a, b: p.b1, da: 0, db: 1, half: long };
  const side = scale.mirror ? 1 : -1;
  if (outside(p.line, p.column - 1))
    return { a: side > 0 ? p.a0 : p.a1, b, da: -side, db: 0, half: high };
  if (outside(p.line, p.column + Math.round((long * 2 * (plan[0]?.length ?? 1)) / scale.wide)))
    return { a: side > 0 ? p.a1 : p.a0, b, da: side, db: 0, half: high };
  return { a, b: p.b0, da: 0, db: -1, half: long };
}
/** Every door to the outside of a floor, the front door first. */
export const civicExits = (plan: readonly string[], scale: Scale): Exit[] =>
  ["D", "B", "Q"].flatMap((what) =>
    patchesOf(plan, scale, what).map((p) => exitOf(p, plan, scale)),
  );

/** Every police station of a city that is open. */
export function civicHouses(city: City): House[] {
  return [...finderOf(city).everyHouse()].filter((h) => civicSiteOf(city, h) !== null);
}

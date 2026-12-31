/**
 * Where in its building a police station or a hospital lies, and which drawing fits it. The plan of a police station
 * stretches: the porch is drawn under it, as wide as the porch the building really has, and what lies beside that is
 * outside. A hospital is drawn whole, with its porch, and only gets a bit smaller or bigger. No screen.
 */
import { DESIGNS } from "../map/designs";
import { finderOf, type House } from "../map/finder";
import { heightAt } from "../map/terrain";
import type { City } from "../map/types";
import type { FloorPlan, Kit } from "./civic";
import { HOSPITAL_PLANS } from "./hospitalplans";
import type { Rect } from "./layout";
import type { Exit } from "./mall";
import { type Fit, FREE, fitFloors, fitted, type Patch, patchesOf, type Scale } from "./plan";
import { PRISON, PRISON_GATE } from "./prisonplans";
import { around, onHouse } from "./sides";
import { STATION_PLANS } from "./stationplans";

export interface CivicPlan {
  id: string;
  what: "police" | "hospital" | "prison";
  /** Which building it is drawn for: see `map/designs.ts`. */
  design: string;
  name: string;
  slogan: string;
  sign: string;
  /**
   * How it stretches. Left out: it is drawn whole for its building, a space is outside, and every sign gets smaller or
   * bigger by the same.
   */
  stretch?: Stretch;
  /**
   * For one that is drawn whole: which columns are left out on every floor when its building is too narrow for all of it.
   * What is in there is gone, with who works there.
   */
  narrow?: readonly Strip[];
  /**
   * And which lines when it is not deep enough. That is not the same on every floor, but the stairs and the lift have to
   * stay above each other.
   */
  shallow?: readonly (readonly Strip[])[];
  /**
   * Its porch, when that is not on the drawing: it is put under it then. What is left of a building that is bigger lies dark,
   * behind it and on both sides.
   */
  porch?: Porch;
  kit: Kit;
  /**
   * Every flight of stairs: a line of the drawing it lies on, and the floor it goes up from. `column`: where it begins, when
   * the others on that line go somewhere else.
   */
  stairs: readonly { line: number; column?: number; from: number }[];
  /** The ground floor, those above it, and then what lies below it. */
  floors: readonly FloorPlan[];
}
/** The first and the last line or column of it. */
type Strip = readonly [from: number, to: number];
/** From the left to the right, and how deep, in shares of the building: as in `map/designs.ts`. */
interface Porch {
  x0: number;
  x1: number;
  deep: number;
}
interface Stretch {
  /** The least and the most signs it can be wide and deep, without the porch. */
  wide: readonly [number, number];
  deep: readonly [number, number];
  /** Only this many lines from the back may change, and the front door is in the middle of this column. */
  behind: number;
  middle: number;
}
export interface CivicSite extends Scale {
  id: string;
  what: CivicPlan["what"];
  /** The left end of its front on the map. */
  x: number;
  y: number;
  /** Every floor as it is in this building, with the porch under it. A space is outside. */
  plans: readonly (readonly string[])[];
  /** For every floor which line and column of the drawing each of those was. */
  fits: readonly Fit[];
  /** For every floor what lies between its walls but is outside, such as the ground beside the porch. */
  outside: readonly (readonly Rect[])[];
}

const PLANS: readonly CivicPlan[] = [...STATION_PLANS, ...HOSPITAL_PLANS, PRISON, PRISON_GATE];
/** That of a police station. */
const PORCH: Porch = { x0: 0.36, x1: 0.64, deep: 0.1 };
/**
 * Metres a sign of the drawing may be. Everything a bit bigger looks better than one hall that gets all the metres that
 * are left, so in a bigger building it is `BIGGER` first, and only then there comes more floor.
 */
const [LEAST, BIGGER, MOST] = [0.94, 1.1, 1.13];
/** Which part of a very wide building may lie dark beside it. */
const DARK = 0.25;
/** The same for one that is drawn whole. */
const WHOLE = [0.78, 1.18] as const;
/** Every sign you can walk through. */
export const DOORS = "DBQedJ";
/** How much the ground may climb under it, in metres. */
const LEVEL = 0.8;
/** Metres outside a door that have to be free. */
const OUTSIDE = [0.8, 2] as const;

const known = new WeakMap<City, Map<number, CivicSite | null>>();
export function civicSiteOf(city: City, house: House): CivicSite | null {
  const kind = city.islands[house.island]?.buildingKind[house.index] ?? -1;
  const plans = PLANS.filter((p) => p.design === DESIGNS[kind]?.name);
  if (plans.length === 0) return null;
  let own = known.get(city);
  if (!own) {
    own = new Map();
    known.set(city, own);
  }
  const key = house.island * 1e6 + house.index;
  let site = own.get(key);
  if (site === undefined) {
    site = find(city, house, plans);
    own.set(key, site);
  }
  return site;
}
export const civicPlanOf = (site: CivicSite): CivicPlan =>
  PLANS.find((p) => p.id === site.id) as CivicPlan;
/** On which floor each of its drawings is: 0 is the ground, and under it they count down. */
export function levelsIn({ floors }: CivicPlan): number[] {
  const above = floors.filter((f) => !f.below).length;
  return floors.map((_, n) => (n < above ? n : above - 1 - n));
}

/** A door in the outer wall that you can get out of: outside of it nothing is built. */
type IsFree = (e: Exit) => boolean;

function find(city: City, house: House, plans: readonly CivicPlan[]): CivicSite | null {
  const { width: wide, depth: deep } = house;
  const at = (a: number, b: number) => onHouse(house, a - wide / 2, b - deep / 2);
  const heights = [at(0, 0), at(wide, 0), at(0, deep), at(wide, deep)].map(([x, y]) =>
    heightAt(city.terrain, x, y),
  );
  if (Math.max(...heights) - Math.min(...heights) > LEVEL) return null;
  const free: IsFree = (e) =>
    OUTSIDE.every((far) => !around(city).built(...at(e.a + e.da * far, e.b + e.db * far)));
  for (const plan of plans) {
    const site = plan.stretch
      ? stretched(house, plan, plan.stretch, free)
      : whole(house, plan, free);
    if (site) return site;
  }
  return null;
}

/** How many lines a porch takes under so many: a door, and at least a metre to stand in. */
const porchUnder = (lines: number, { deep }: Porch): number =>
  Math.max(2, Math.round((lines * deep) / (1 - deep)));

function whole(house: House, plan: CivicPlan, free: IsFree): CivicSite | null {
  const { porch } = plan;
  const [least, most] = WHOLE;
  const floors = plan.floors.map((f) => f.plan);
  const [down, across] = [floors[0]?.length ?? 1, floors[0]?.[0]?.length ?? 1];
  const left = (count: number, strips: readonly Strip[] = []) =>
    [...Array(count).keys()].filter((k) => !strips.some(([from, to]) => k >= from && k <= to));
  const under = (lines: number) => (porch ? porchUnder(lines, porch) : 0);
  /** Of these the one with signs closest to a metre, when so many of them have to fit in there. */
  const best = (metres: number, ways: number[][], more: (own: number) => number) => {
    const size = (own: readonly number[]) => metres / (own.length + more(own.length));
    const good = ways.filter((w) => size(w) >= least && (porch || size(w) <= most));
    return good.sort((v, w) => Math.abs(Math.log(size(v))) - Math.abs(Math.log(size(w))))[0];
  };
  const columns = best(house.width, [left(across), left(across, plan.narrow)], () => 0);
  const [every, some] = [left(down), left(down, plan.shallow?.[0])];
  const lines = best(house.depth, [every, some], under);
  if (!columns || !lines) return null;
  const fits = floors.map((_, n): Fit => {
    return { lines: lines === some ? left(down, plan.shallow?.[n]) : every, columns };
  });
  const rows = lines.length + under(lines.length);
  const each = Math.min(most, house.width / columns.length);
  const [wide, deep] = [each * columns.length, Math.min(most, house.depth / rows) * rows];
  /** What lies dark on both sides of it. */
  const beside = (house.width - wide) / 2;
  const drawn = floors.map((f, n) => {
    const own = mended(fitted(f, fits[n] as Fit), fits[n] as Fit);
    if (!porch) return own;
    const [from, to] = [porch.x0, porch.x1].map((s) => (s * house.width - beside) / each);
    const sides = [Math.max(0, Math.round(from as number)), Math.round(to as number) - 1] as const;
    return withPorch(own, under(lines.length), n === 0, sides);
  });
  // Its building is not the same on both sides, so it never turns round.
  const scale = { wide, deep, mirror: false };
  const [x, y] = onHouse(house, -wide / 2, -house.depth / 2);
  const isFree: IsFree = (e) => free({ ...e, a: e.a + beside });
  return {
    ...{ id: plan.id, what: plan.what, x, y, ...scale },
    plans: drawn.map((f) => closed(f, scale, isFree)),
    fits,
    outside: drawn.map((f) =>
      patchesOf(f, scale, " ").map(({ a0, a1, b0, b1 }) => ({ a0, a1, b0, b1 })),
    ),
  };
}
/**
 * The walls where lines were left out. A door in what is the outer wall now goes outside, and one that ends against
 * something is no door any more.
 */
function mended(plan: readonly string[], { lines }: Fit): string[] {
  const char = (line: number, column: number) => plan[line]?.[column] ?? " ";
  return plan.map((text, l) => {
    const own = lines[l] as number;
    if (l === 0 && own !== 0) return text.replace(/[ed]/g, "B");
    // Only beside a line that is gone.
    const [before, after] = [lines[l - 1] ?? own - 1, lines[l + 1] ?? own + 1];
    if (own - before === 1 && after - own === 1) return text;
    return text.replace(/[ed]/g, (door, c: number) => {
      const through = char(l - 1, c) === FREE && char(l + 1, c) === FREE;
      return through || (char(l, c - 1) === FREE && char(l, c + 1) === FREE) ? door : "#";
    });
  });
}

function stretched(house: House, plan: CivicPlan, most: Stretch, clear: IsFree): CivicSite | null {
  const { depth: deep } = house;
  const signs = (metres: number, [least, all]: readonly [number, number]) =>
    Math.max(least, Math.min(all, Math.round(metres / BIGGER)));
  const columns = signs(house.width, most.wide);
  const behind = signs(deep * (1 - PORCH.deep), most.deep);
  const porch = porchUnder(behind, PORCH);
  const wide = Math.min(house.width, columns * MOST);
  /** Metres that lie dark on both sides of it. */
  const dark = (house.width - wide) / 2;
  const [a, b] = [wide / columns, Math.min(MOST, deep / (porch + behind))];
  if (a < LEAST || b < LEAST || dark * 2 > house.width * DARK) return null;
  const free: IsFree = (e) => clear({ ...e, a: e.a + dark });
  const drawn = plan.floors.map((f) => f.plan);
  const fit = fitFloors(drawn, columns, behind, most.behind, most.middle);
  if (!fit) return null;
  const [left, right] = [PORCH.x0, PORCH.x1].map((s) => s * house.width - dark) as [number, number];
  const sides = [Math.round(left / a), Math.round(right / a) - 1] as const;
  const all = drawn.map((f, level) => withPorch(fitted(f, fit), porch, level === 0, sides));
  const [x, y] = onHouse(house, -wide / 2, -deep / 2);
  // The garage and the cells lie at the side where nothing stands. When both will do, always the same one.
  const [best] = [true, false]
    .map((mirror) => {
      // What is left of a very deep building lies dark behind it.
      const scale = { wide, deep: b * (porch + behind), mirror };
      const shut = all.flatMap((f) => civicExits(f, scale)).filter((e) => !free(e)).length;
      return { scale, shut };
    })
    .sort((p, q) => p.shut - q.shut);
  if (!best) return null;
  const { scale } = best;
  const beside = (a0: number, a1: number): Rect => ({ a0, a1, b0: 0, b1: PORCH.deep * deep });
  // Beside the porch you are outside, and upstairs there is no porch.
  const [ground, above] = [[beside(0, left), beside(right, wide)], [beside(0, wide)]];
  return {
    ...{ id: plan.id, what: plan.what, x, y, ...scale },
    plans: all.map((f) => closed(f, scale, free)),
    fits: all.map(() => fit),
    outside: all.map((_, n) => (n === 0 ? ground : above)),
  };
}

/**
 * Puts the porch under a plan, from one column to another. The door of the plan is an inner one then. Upstairs there is only
 * air there.
 */
function withPorch(
  plan: readonly string[],
  deep: number,
  ground: boolean,
  [from, to]: readonly [from: number, to: number],
): string[] {
  const wide = plan[0]?.length ?? 0;
  if (!ground) return [...plan, ...Array.from({ length: deep }, () => " ".repeat(wide))];
  const last = plan[plan.length - 1] as string;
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
function closed(plan: readonly string[], scale: Scale, free: IsFree): string[] {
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

/** Every police station and hospital of a city that is open. */
export function civicHouses(city: City): House[] {
  return [...finderOf(city).everyHouse()].filter((h) => civicSiteOf(city, h) !== null);
}

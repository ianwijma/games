/**
 * The atlas: which lands lie in a world beside its city, where, and how big each is. From a rock of 10 km to a continent of 400. It follows from
 * the seed of the city alone, so every device works out the same one and nobody stores or sends it. What a land is: see `map/land.ts`.
 *
 * **Squares in squares.** The biggest are 537.6 km wide. Dice say of each whether it is a land, empty sea, or falls apart in four, and so on
 * down to squares of 16.8 km. A land stays inside its own square, so two of them can never lie over each other, whatever their size.
 *
 * The city lies where it always lay, and so does its jungle. A square that reaches over one of those falls apart, and the smallest stay sea.
 *
 * It only says where they are. What is on one of them nobody knows before somebody comes close: that is its plan.
 */
import type { Land } from "../land";
import { GRAIN } from "../middle";
import { clamp, hash, unit } from "../num";

/** Metres of the smallest square. The middle of every square lies on the grid of middles: see `map/middle.ts`. */
export const SMALLEST = 20 * GRAIN;
/** Each level is half as wide as the one before it. Level 0 is the biggest. */
const LEVELS = 6;
/** Metres of a square of a level. */
export const sideOf = (level: number): number => SMALLEST * (1 << (LEVELS - 1 - level));

/** Of each level how often a square is a land, and how often it is empty sea. Otherwise it falls apart. */
const LAND = [0, 0.26, 0.2, 0.13, 0.09, 0.07];
const SEA = [0, 0.14, 0.3, 0.37, 0.41, 0.93];
/** So many at most in one world: those closest to the city. */
export const MOST = 36;
/** Metres of sea that stay free round the city, and round what else has a place of its own. */
const FREE = 600;

/** The jungle has one size. All others are wild land, and what kind of land that is follows from its seed. */
export type AtlasKind = "jungle" | "wild";
export interface Placed extends Pick<Land, "seed" | "middle" | "reach"> {
  readonly kind: AtlasKind;
  /** By its square: level, column and row. No two lands of a world have the same one. */
  readonly name: string;
}

/** Something that lies there already, in metres from the middle of the world. */
export interface Box {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/**
 * Two that every world has, so each size is always there: one of about 50 km right beside the city in the west, and a continent of about 400 behind
 * it. Counted in squares from the corner where the biggest four meet. That is at the west side of the city.
 */
const SURE = new Map<string, number>([
  ["3:-1:0", 0.86],
  ["0:-1:-1", 0.86],
]);
/**
 * How much of its square a land fills at least, and how far the jungle reaches. The coast does not fill all of that reach: the smallest one of 12 km
 * is a land of about 10.
 */
const [LEAST, JUNGLE_REACH] = [0.72, 8380];
/** Of the smallest lands so many are a jungle. */
const JUNGLES = 0.35;

/**
 * All lands of a world, the closest one first. `seed`: that of the city. `city`: the box round all its islands. `others`: what has a place of its
 * own, such as the jungle beside the city. Not in the west: those two that every world has lie there, and one of them would fall apart.
 */
export function atlasOf(seed: number, city: Box, others: readonly Box[] = []): Placed[] {
  const taken = [city, ...others].map((b) => ({
    ...{ x0: b.x0 - FREE, y0: b.y0 - FREE, x1: b.x1 + FREE, y1: b.y1 + FREE },
  }));
  // The corner: right behind the last island in the west, and half a square of 67.2 km to the north, so that one lies straight beside the city.
  const corner = {
    x: Math.floor((city.x0 - FREE) / GRAIN) * GRAIN,
    y: Math.round((city.y0 + city.y1) / 2 / GRAIN) * GRAIN - sideOf(3) / 2,
  };
  const all: Placed[] = [];
  const look = (level: number, i: number, j: number) => {
    const side = sideOf(level);
    const [x0, y0] = [corner.x + i * side, corner.y + j * side];
    const isTaken = taken.some(
      (b) => b.x0 < x0 + side && b.x1 > x0 && b.y0 < y0 + side && b.y1 > y0,
    );
    const name = `${level}:${i}:${j}`;
    const own = hash(seed, 40 + level, i, j);
    const die = (k: number) => unit(hash(own, 1, k, 0));
    const sure = SURE.get(name);
    const roll = die(0);
    // What every world has lies in here somewhere, or the city does. So this one has to fall apart.
    const isKept = isTaken || holdsSure(level, i, j);
    if (!isKept && (sure !== undefined || roll < (LAND[level] as number))) {
      all.push(placed(level, name, own, { x: x0 + side / 2, y: y0 + side / 2 }, sure));
      return;
    }
    if (level === LEVELS - 1) return;
    if (!isKept && roll < (LAND[level] as number) + (SEA[level] as number)) return;
    for (const a of [0, 1]) for (const b of [0, 1]) look(level + 1, i * 2 + a, j * 2 + b);
  };
  for (const i of [-1, 0]) for (const j of [-1, 0]) look(0, i, j);
  const away = ({ middle: { x, y }, reach }: Placed) => Math.sqrt(x * x + y * y) - reach;
  all.sort((a, b) => away(a) - away(b));
  // Those that every world has never go.
  const isSure = ({ name }: Placed) => SURE.has(name);
  let left = MOST - all.filter(isSure).length;
  return all.filter((p) => isSure(p) || left-- > 0);
}

/** Whether one that every world has lies in this square. */
function holdsSure(level: number, i: number, j: number): boolean {
  for (const name of SURE.keys()) {
    const [l = 0, a = 0, b = 0] = name.split(":").map(Number);
    if (l <= level) continue;
    const up = 1 << (l - level);
    if (Math.floor(a / up) === i && Math.floor(b / up) === j) return true;
  }
  return false;
}

/** A land in the square with this middle. */
function placed(
  level: number,
  name: string,
  seed: number,
  square: { x: number; y: number },
  sure: number | undefined,
): Placed {
  const die = (k: number) => unit(hash(seed, 2, k, 0));
  const isJungle = level === LEVELS - 1 && die(0) < JUNGLES;
  if (isJungle) return { kind: "jungle", name, seed, middle: square, reach: JUNGLE_REACH };
  const half = sideOf(level) / 2;
  const fills = sure ?? LEAST + (1 - LEAST) * die(1);
  const reach = Math.floor(half * fills);
  // A smaller one lies somewhere in its square, so nobody sees the squares.
  const steps = Math.floor((half - reach) / GRAIN);
  const off = (k: number) => clamp(Math.floor((die(k) * 2 - 1) * (steps + 1)), -steps, steps);
  const [dx, dy] = sure === undefined ? [off(2), off(3)] : [0, 0];
  const middle = { x: square.x + dx * GRAIN, y: square.y + dy * GRAIN };
  return { kind: "wild", name, seed, middle, reach };
}

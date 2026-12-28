/**
 * Yards full of containers, and what somebody can know of one of them: the puzzle of the job "Swing Shift" (`swing.ts`). The
 * containers are those of the map, so there is nothing to put there first. No screen.
 */
import { paintOf } from "../drive/vehicles";
import { type City, SPOT, SPOT_STRIDE } from "../map/index";
import { fencesOf } from "../traffic/fences";
import type { Works } from "../traffic/works";
import type { Kerb } from "./nearby";

/** The map is looked at in squares of so many metres. With so many containers one of those is a yard. */
const [CELL, LEAST] = [50, 12] as const;
/** Metres round the middle of a yard that belong to it. */
export const WIDE = 42;
/** Half as long and half as wide as a container, in metres. */
const [LONG, SIDE] = [6.1, 1.23] as const;
/** What has to be free before a long side, for the vehicle that lifts them: so far, and half as wide. */
const [ROOM, HALF] = [15, 2.2] as const;

export interface Yard {
  x: number;
  y: number;
  many: number;
}
const known = new WeakMap<City, Yard[]>();
/** All of them, on every island. A city without a harbour can have none. */
export function yardsOf(city: City): readonly Yard[] {
  let own = known.get(city);
  if (!own) {
    const cells = new Map<string, Yard>();
    for (const { spots, spotKind } of city.islands) {
      for (let s = 0; s < spotKind.length; s++) {
        const at = (k: number) => spots[s * SPOT_STRIDE + k] as number;
        // Those on a roof or on a ship are out of reach.
        if (spotKind[s] !== SPOT.container || Math.abs(at(4)) > 0.3) continue;
        const key = `${Math.floor(at(0) / CELL)},${Math.floor(at(1) / CELL)}`;
        const sum = cells.get(key) ?? { x: 0, y: 0, many: 0 };
        cells.set(key, { x: sum.x + at(0), y: sum.y + at(1), many: sum.many + 1 });
      }
    }
    own = [...cells.values()]
      .filter((c) => c.many >= LEAST)
      .map(({ x, y, many }) => ({ x: x / many, y: y / many, many }));
    known.set(city, own);
  }
  return own;
}

/** How far from the wall of a container somebody stands. */
export function besideBox(k: Pick<Kerb, "x" | "y" | "dx" | "dy">, x: number, y: number): number {
  const [ex, ey] = [x - k.x, y - k.y];
  const a = Math.max(0, Math.abs(ex * k.dx + ey * k.dy) - LONG);
  const b = Math.max(0, Math.abs(ey * k.dx - ex * k.dy) - SIDE);
  return Math.hypot(a, b);
}
/** Whether there is nothing within so many metres of a spot. `but`: this one does not count. */
export type Free = (x: number, y: number, r: number, but?: { key: string }) => boolean;
/** For something big and slow: no wall, nothing that stands there, no street, and no fence either. */
export function freeGround(city: City, works: Works): Free {
  const fences = fencesOf(city);
  return (x, y, r, but) => {
    if (!works.isClear(x, y, r, but ?? null)) return false;
    for (const f of fences.near(x - r, y - r, x + r, y + r)) {
      const along = Math.max(0, Math.min(f.long, (x - f.x) * f.dx + (y - f.y) * f.dy));
      if (Math.hypot(x - f.x - f.dx * along, y - f.y - f.dy * along) < r) return false;
    }
    return true;
  };
}
/** The side from which the big lifter can come at it: 1 or -1, or 0 when there is none. */
export function sideFor(k: Kerb, free: Free): 1 | -1 | 0 {
  const side = ([1, -1] as const).find((way) => {
    for (let far = 3.8; far <= ROOM; far += 1.4) {
      if (!free(k.x - k.dy * far * way, k.y + k.dx * far * way, HALF, k)) return false;
    }
    return true;
  });
  return side ?? 0;
}

/**
 * What can be said of the one on top of a pile. - colour: its number in `BOX_PAINT`. pile: how many there are on top of each
 * other, with this one. part: which quarter of the yard, 0 to 3: north-west, north-east, south-west, south-east. beside: the
 * colour of the closest other one.
 */
export const CLUES = ["colour", "pile", "part", "beside"] as const;
export type Clue = readonly [what: (typeof CLUES)[number], value: number];
/** The colour on top of a pile. */
const topOf = (k: Kerb) => paintOf(k.dice, k.box ?? 1);

export function cluesOf(k: Kerb, all: readonly Kerb[], yard: { x: number; y: number }): Clue[] {
  let [beside, least] = [0, Number.POSITIVE_INFINITY];
  for (const o of all) {
    const far = Math.hypot(o.x - k.x, o.y - k.y);
    if (o === k || far >= least) continue;
    [beside, least] = [topOf(o), far];
  }
  const part = (k.y > yard.y ? 2 : 0) + (k.x > yard.x ? 1 : 0);
  return [
    ["colour", topOf(k)],
    ["pile", k.box ?? 1],
    ["part", part],
    ["beside", beside],
  ];
}
/** Who of so many knows what: with two of them two things each, and from four on one. */
export const dealt = (clues: readonly Clue[], who: number, many: number): Clue[] =>
  many >= clues.length
    ? clues.filter((_, n) => n === who % clues.length)
    : clues.filter((_, n) => n % Math.max(1, many) === who);

export interface Riddle {
  at: Kerb;
  clues: Clue[];
}
/**
 * So many containers that somebody has to find, and what there is to know of each. Only those that can be lifted, and as far as
 * it goes only those that no other one in the yard is like. `dice`: from 0 to 1.
 */
export function riddles(
  all: readonly Kerb[],
  yard: { x: number; y: number },
  fits: (k: Kerb) => boolean,
  many: number,
  dice: () => number,
): Riddle[] {
  const said = all.map((at) => ({ at, clues: cluesOf(at, all, yard) }));
  const text = ({ clues }: Riddle) => clues.map(([, value]) => value).join();
  const count = new Map<string, number>();
  for (const r of said) count.set(text(r), (count.get(text(r)) ?? 0) + 1);
  return said
    .filter((r) => fits(r.at))
    .map((r) => ({ r, like: count.get(text(r)) ?? 1, at: dice() }))
    .sort((a, b) => a.like - b.like || a.at - b.at)
    .slice(0, many)
    .map(({ r }) => r);
}

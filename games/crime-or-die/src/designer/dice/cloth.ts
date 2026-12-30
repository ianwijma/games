/**
 * Where everything is on the cloth of a dice table in a casino, in centimetres from its middle, and which chips lie there. You see
 * it from its long side: the dice fly away from you, over what is printed. The free part in front is for the dice that wait. Pure.
 */
import { BOXES, boxField, FIELDS, FIRST, landsOn, ONCE, paysOf, SEVEN } from "@games/tumble/craps";
import type { Box, Chip, Spot } from "@games/tumble/table";
import type { DiceTableView, Way } from "../../casino/dice";

/** Half of what is printed. */
export const HALF = 15.8;
const WIDE = HALF * 2;
/** Where the print begins: a bit away from the rubber of the wall. */
const BACK = -11;
const box = (x0: number, z0: number, wide: number, deep: number): Box => ({
  ...{ x0, x1: x0 + wide, z0, z1: z0 + deep },
});

/** `number`: the bets, by their field. The six boxes at the back, as on every craps table. */
const BETS: readonly Box[] = Array.from({ length: FIELDS }, (_, field) => {
  const half = WIDE / 2 - 0.25;
  if (field === FIRST) return box(-HALF, -4.6, half, 5.2);
  if (field === SEVEN) return box(0.25, -4.6, half, 5.2);
  if (field === ONCE) return box(-HALF, 1.1, WIDE, 4.6);
  const each = WIDE / BOXES.length;
  return box(-HALF + (field - 3) * each, BACK, each, 5.9);
});
/** `jump`: what every number does, the 7, and the place where all who are still on lie. */
export const STEPS: readonly (readonly [low: number, high: number])[] = [
  ...([
    [2, 12],
    [3, 11],
    [4, 10],
    [5, 9],
    [6, 8],
  ] as const),
];
export const LADDER: readonly Box[] = STEPS.map((_, k) =>
  box(-HALF + (k * WIDE) / STEPS.length, BACK, WIDE / STEPS.length, 5),
);
export const GONE: Box = box(-HALF, -5.5, WIDE, 2.8);
export const ON: Box = box(-HALF, -2.3, WIDE, 8);
/** Where a finger can put a chip, by the number of the field. */
export const FIELDS_OF: Readonly<Record<Way, readonly Box[]>> = { number: BETS, jump: [ON] };

/** How big a chip is. Yours has on it how much it is. */
const [MINE, THEIRS, STANDS] = [1.25, 0.68, 1.05] as const;
/** Where your chip lies on a bet, and the chip of the nth other one of so many. What is printed stays free. */
function betSpot(field: number, own: boolean, nth: number, many: number): Spot {
  const { x0, x1, z0, z1 } = BETS[field] as Box;
  const tall = field > ONCE;
  if (own) {
    return tall
      ? { x: (x0 + x1) / 2, y: 0, z: z1 - 1.35, size: MINE }
      : { x: x1 - 1.8, y: 0, z: (z0 + z1) / 2, size: MINE };
  }
  // In a row on the far line. When there are many they lie over each other.
  const [from, to] = [x0 + 0.9, tall ? x1 - 0.9 : x1 - 4];
  const step = Math.min(1.45, (to - from) / Math.max(1, many - 1));
  const y = step < THEIRS * 2 ? nth * 0.03 : 0;
  return { x: from + nth * step, y, z: z0 + 0.1, size: THEIRS };
}
/** Where somebody lies who is still on: you in the middle, and the others on both sides of you. */
export function onSpot(own: boolean, nth: number): Spot {
  const z = ON.z1 - 2.5;
  if (own) return { x: 0, y: 0, z, size: 1.9 };
  const side = nth % 2 === 0 ? -1 : 1;
  return { x: side * (5.2 + Math.floor(nth / 2) * 3.6), y: 0, z, size: STANDS };
}

type Seen = Pick<
  DiceTableView,
  "way" | "phase" | "seat" | "mine" | "pot" | "others" | "roll" | "point" | "first"
>;
const total = (all: readonly (readonly [number, number])[]) =>
  all.reduce((sum, [, much]) => sum + much, 0);
/** How much somebody has on it at a table where you stay on: what they put down, and later what it has become. */
export const onIt = (phase: DiceTableView["phase"], bets: Seen["mine"], pot: number): number =>
  phase === "bet" ? total(bets) : pot;

/** A chip with what is on it, for the page. */
export interface Lying extends Chip {
  much: number;
}
/** All chips that lie there. */
export function chipsOf({ way, phase, seat, mine, pot, others }: Seen): Lying[] {
  if (way === "jump") {
    const all = [
      { at: seat, much: onIt(phase, mine, pot), spot: onSpot(true, 0) },
      ...others.map((o, n) => ({
        ...{ at: o.seat, much: onIt(phase, o.bets, o.pot), spot: onSpot(false, n) },
      })),
    ];
    return all.flatMap(({ at, much, spot }) =>
      much > 0 ? [{ id: `${at}`, seat: at, spot, much }] : [],
    );
  }
  const own = mine.map(
    ([field, much]): Lying => ({
      ...{ id: `${seat}.${field}`, seat, much, spot: betSpot(field, true, 0, 1) },
    }),
  );
  const many = (field: number) => others.filter((o) => o.bets.some(([f]) => f === field)).length;
  const nth = new Map<number, number>();
  const theirs = others.flatMap((o) =>
    o.bets.map(([field, much]): Lying => {
      const n = nth.get(field) ?? 0;
      nth.set(field, n + 1);
      const spot = betSpot(field, false, n, many(field));
      return { id: `${o.seat}.${field}`, seat: o.seat, much, spot };
    }),
  );
  return [...own, ...theirs];
}
/** A chip that is not there any more: did they lose it, or does it come home? */
export function isLost({ way, phase, roll, point, first }: Seen, id: string): boolean {
  if (phase !== "told" || !roll) return false;
  const sum = roll.eyes[0] + roll.eyes[1];
  if (way === "jump") return sum === 7;
  if (point === null) return false;
  const [gets] = landsOn([Number(id.split(".")[1]), 1], { sum, point, first });
  return gets === 0;
}
/** Where the marker with ON stands: at the far end of the box of the number. */
export function puckAt(point: number | null): { x: number; z: number } | null {
  const own = point === null ? null : BETS[boxField(point)];
  return own ? { x: (own.x0 + own.x1) / 2, z: own.z0 + 1.5 } : null;
}

/** The fewest dollars on a field that win whole dollars there, in chips of this house. */
export function unitOf(field: number, point: number, chip: number): number {
  const pays = paysOf(field, point);
  let much = chip;
  while (Math.abs(much * pays - Math.round(much * pays)) > 1e-6) much += chip;
  return much;
}

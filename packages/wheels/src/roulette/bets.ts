/**
 * What there is to bet on at a roulette table, and what comes back. A field is a number: 0 to 36 is that number
 * itself, and after that come the bets beside them. Pure.
 */
import { POCKETS, signOf } from "./bowl";

export interface Field {
  /** Printed on the cloth. */
  label: string;
  /** For who cannot see the cloth. */
  says: string;
  has(number: number): boolean;
  /** How many of the 36 numbers it covers. */
  many: number;
}
const between = (from: number, to: number) => (n: number) => n >= from && n <= to;

const OTHERS: readonly Field[] = [
  { label: "RED", says: "Red", has: (n) => signOf(n) === "red", many: 18 },
  { label: "BLACK", says: "Black", has: (n) => signOf(n) === "black", many: 18 },
  { label: "ODD", says: "Odd", has: (n) => n % 2 === 1, many: 18 },
  { label: "EVEN", says: "Even", has: (n) => n > 0 && n % 2 === 0, many: 18 },
  { label: "1-18", says: "1 to 18", has: between(1, 18), many: 18 },
  { label: "19-36", says: "19 to 36", has: between(19, 36), many: 18 },
  { label: "1st 12", says: "The first twelve", has: between(1, 12), many: 12 },
  { label: "2nd 12", says: "The second twelve", has: between(13, 24), many: 12 },
  { label: "3rd 12", says: "The third twelve", has: between(25, 36), many: 12 },
  ...["left", "middle", "right"].map(
    (which, k): Field => ({
      ...{ label: "2 to 1", says: `The ${which} column`, many: 12 },
      has: (n) => n > 0 && (n - 1) % 3 === k,
    }),
  ),
];
export const FIELDS: readonly Field[] = [
  ...Array.from(
    { length: POCKETS },
    (_, k): Field => ({
      ...{ label: `${k}`, says: k === 0 ? "Zero" : `${k}, ${signOf(k)}`, many: 1 },
      has: (n) => n === k,
    }),
  ),
  ...OTHERS,
];
export const [RED, BLACK, ODD, EVEN, LOW, HIGH] = [37, 38, 39, 40, 41, 42] as const;
export const DOZENS = [43, 44, 45] as const;
export const COLUMNS = [46, 47, 48] as const;

/**
 * What one chip on this field is worth with this number, with the chip itself in it. On zero every bet comes
 * back, and the zero itself pays 36 to 1. With that the house keeps exactly nothing, on every field there is.
 */
export function worth(field: number, number: number): number {
  const own = FIELDS[field];
  if (!own) return 0;
  if (number === 0) return field === 0 ? POCKETS : 1;
  return own.has(number) ? 36 / own.many : 0;
}

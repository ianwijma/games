/**
 * A machine as data: which signs are on its drums, what you can get and what that pays. A game brings its own, so
 * one casino can have fruit and the next one getaway cars. The rules, the advice and the check take any of them.
 * Pure, and plain JSON.
 */

/** A sign is its place in `Machine.signs`. */
export type Sign = number;
/** What lies on the line, one sign for every drum. */
export type Line = readonly Sign[];
export type Level = "easy" | "middle" | "hard" | "gold";

/** What has to be on the line. A joker there is whatever you need, once. */
export type Need =
  /** So many of one sign. */
  | { some: number; of: Sign }
  /** So many alike, of any sign. */
  | { same: number }
  /** So many of one sign, and so many of another: two pairs, or three and two. */
  | { groups: readonly [number, number] }
  /** Every drum another sign. */
  | { each: true }
  /** The same from both sides. */
  | { mirror: true }
  /** These signs on these drums. Null: any. */
  | { at: readonly (Sign | null)[] }
  | { without: readonly Sign[] };

export interface Task {
  /** Never change it: it is how a task is known in the book that somebody saved. */
  id: string;
  says: string;
  /** Pictures for the card. Null: anything. */
  shows: readonly (Sign | null)[];
  /** Follows from its chance: `problemsOf` says when it does not. */
  level: Level;
  need: Need;
}

/** A prize on top of the card, for something rare on the line. Its pot grows until somebody takes it. */
export interface Jackpot {
  says: string;
  shows: readonly (Sign | null)[];
  need: Need;
  /** What is in it at first, and again after somebody won it. */
  starts: number;
  /** What every pull puts in. */
  grows: number;
}

export interface Machine {
  signs: readonly { id: string; name: string }[];
  /** The sign that is whatever you need. */
  joker: Sign | null;
  /** The signs around every drum. The one after a sign lies above it. */
  strips: readonly (readonly Sign[])[];
  tasks: readonly Task[];
  /** What a task pays, and what comes with it for three squares in a row and for all nine. */
  pays: Readonly<Record<Level, number>>;
  line: number;
  full: number;
  jackpot: Jackpot | null;
}

/** The chance that a task of a level has at least, for a good player in one turn without a nudge. */
export const LEVELS: Readonly<Record<Level, number>> = {
  ...{ easy: 0.7, middle: 0.45 },
  ...{ hard: 0.23, gold: 0 },
};

export const lineAt = (m: Machine, at: readonly number[]): Line =>
  at.map((place, i) => (m.strips[i] as readonly Sign[])[place] as Sign);

export function isDone({ signs, joker }: Machine, need: Need, line: Line): boolean {
  const count = (sign: Sign) => line.filter((s) => s === sign).length;
  const jokers = joker === null ? 0 : count(joker);
  if ("some" in need) return count(need.of) + (need.of === joker ? 0 : jokers) >= need.some;
  if ("at" in need) {
    // Where a joker is asked for, only a joker is good.
    return need.at.every((sign, i) => sign === null || line[i] === sign || line[i] === joker);
  }
  if ("mirror" in need) {
    const other = (i: number) => line[line.length - 1 - i];
    return line.every((sign, i) => sign === other(i) || sign === joker || other(i) === joker);
  }
  if ("without" in need) return !need.without.some((sign) => line.includes(sign));
  /** How many there are of every real sign, the most first. */
  const counts = signs.map((_, sign) => (sign === joker ? 0 : count(sign))).sort((a, b) => b - a);
  const [most = 0, next = 0] = counts;
  if ("same" in need) return most + jokers >= need.same;
  if ("each" in need) return counts.filter((n) => n > 0).length + jokers >= line.length;
  const [n, m] = need.groups;
  return Math.max(0, n - most) + Math.max(0, m - next) <= jokers;
}

/**
 * Why something is done, drum by drum: the sign that it counts as there, or null where it plays no part. So it says
 * which sign a joker is now. Only for a line on which it is done.
 */
export function countsAs(m: Machine, need: Need, line: Line): (Sign | null)[] {
  const { joker } = m;
  if ("at" in need) return [...need.at];
  if ("without" in need) return [...line];
  if ("mirror" in need) {
    return line.map((sign, i) => (sign === joker ? (line[line.length - 1 - i] as Sign) : sign));
  }
  /** The signs that count, and those that a joker has to be. */
  const [own, missing] = partsOf(m, need, line);
  return line.map((sign) => {
    if (own.includes(sign)) return sign;
    return sign === joker ? (missing.shift() ?? null) : null;
  });
}
function partsOf(
  { signs, joker }: Machine,
  need: Exclude<Need, { at: unknown } | { without: unknown } | { mirror: unknown }>,
  line: Line,
): [own: Sign[], missing: Sign[]] {
  const count = (sign: Sign) => line.filter((s) => s === sign).length;
  const lack = (sign: Sign, n: number) => Array<Sign>(Math.max(0, n - count(sign))).fill(sign);
  if ("some" in need) return [[need.of], lack(need.of, need.some)];
  const real = signs.map((_, sign) => sign).filter((sign) => sign !== joker);
  if ("each" in need) return [real, real.filter((sign) => count(sign) === 0)];
  // The one that is there most is the first.
  const [first = 0, second = 0] = real.sort((a, b) => count(b) - count(a));
  if ("same" in need) return [[first], lack(first, need.same)];
  const [n, k] = need.groups;
  return [
    [first, second],
    [...lack(first, n), ...lack(second, k)],
  ];
}

/** What the team has to bring to the bank on a day, and the rules of that which the owner picks. */

export const DIFFICULTIES = ["easy", "normal", "hard"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
/** step: the same amount on top every day. stack: a part of the day before. */
export const GROWTHS = ["step", "stack"] as const;
export type Growth = (typeof GROWTHS)[number];
/** How many minutes a day can last (row 296). The quota is the same, so a short day is a hard one. */
export const LENGTHS = [5, 10, 15, 20, 30] as const;
export type Length = (typeof LENGTHS)[number];
/** What the owner picks for a new world. It stays with that world. */
export interface Rules {
  difficulty: Difficulty;
  growth: Growth;
  minutes: Length;
}

/** The quota of the first day for one player, and the part of it that every other player adds. */
const [FIRST, MORE] = [5000, 0.25];
/** How much it grows, in hundredths. */
export const PERCENT: Record<Difficulty, number> = { easy: 10, normal: 20, hard: 30 };
/** More money than this nobody has: it has to fit on the wire and on the screen. */
export const MOST = 1e9;

/** What the team has to bring to the bank on a day. */
export function quotaOf(
  day: number,
  crew: number,
  { difficulty, growth }: Pick<Rules, "difficulty" | "growth">,
): number {
  const first = FIRST * (1 + MORE * (Math.max(1, crew) - 1));
  const more = PERCENT[difficulty] / 100;
  const days = Math.max(1, day) - 1;
  const own = growth === "step" ? first * (1 + more * days) : first * (1 + more) ** days;
  return Math.min(MOST, Math.round(own));
}

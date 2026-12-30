/**
 * The second way to play: rounds with a quota. Every round gives new chips and asks for more points. What you
 * win counts, and you keep it to drop again. No chips left before the quota is there, and it is over. Pure,
 * as `game.ts`.
 */
import { type Dice, type Game, newChips, worth } from "./game";

/** Endless: your table stays for days. Quota: a game that ends. */
export const WAYS = ["endless", "quota"] as const;
export type Way = (typeof WAYS)[number];

export interface Run {
  /** From 1. */
  round: number;
  /** In this round. */
  points: number;
  /** No chips left, and the quota was not there. */
  over: boolean;
}

/** New chips in every round. */
export const ROUND_CHIPS = 40;
const FIRST = 10_000;
const HARDER = 2;
/** So many points this round needs. */
export const quotaOf = (round: number) => FIRST * HARDER ** (round - 1);

/**
 * The big push: all chips that go over the front in one push of the shelf count together. From so many on
 * they count so many times. Slow players get pushes as big as fast ones.
 */
export const COMBOS = [
  { chips: 40, times: 10 },
  { chips: 20, times: 5 },
  { chips: 10, times: 3 },
  { chips: 5, times: 2 },
] as const;
export const timesOf = (chips: number) => COMBOS.find((c) => chips >= c.chips)?.times ?? 1;

export const newRun = (): Run => ({ round: 1, points: 0, over: false });

/** What one push gave. `round`: the quota is there, and this is the new round. */
export interface Push {
  chips: number;
  times: number;
  points: number;
  round: number | null;
}

/** The shelf is back, and these chips fell in this push. Null when there were none, or nobody plays for points. */
export function pushDone(game: Game, tags: readonly number[], dice: Dice): Push | null {
  const { run } = game;
  if (!run || run.over || tags.length === 0) return null;
  const times = timesOf(tags.length);
  const points = worth(tags) * times;
  run.points += points;
  if (run.points < quotaOf(run.round)) return { chips: tags.length, times, points, round: null };
  run.round++;
  run.points = 0;
  game.rack.push(...newChips(ROUND_CHIPS, dice));
  game.best = Math.max(game.best, worth(game.rack));
  return { chips: tags.length, times, points, round: run.round };
}

/** So many pushes without anything in them, and nothing falls any more by itself. */
export const CALM = 2;

/** Nothing fell for so many pushes, and there is nothing left to drop. True when it ends now. */
export function endRun(game: Game, calm: number): boolean {
  const { run } = game;
  if (!run || run.over || game.rack.length > 0 || calm < CALM) return false;
  run.over = true;
  return true;
}

/** The furthest somebody ever came: more rounds, and with as many rounds more points. */
export type Best = Pick<Run, "round" | "points">;
export const isBetter = (a: Best, b: Best | null) =>
  b === null || a.round > b.round || (a.round === b.round && a.points > b.points);

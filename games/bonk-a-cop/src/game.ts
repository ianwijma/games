/** What stays between two rounds: how many you bonked, your records, what you did, and the round of today. Pure. */
import { createKept, doneGoals, isCount, type Kept, seedOf, wonBetween } from "@games/react/solo";
import { GOALS, type Tally } from "./goals";
import { FIRST, KINDS, type Own, PRIZES, type Prize, take } from "./prizes";

export const id = "bonk-a-cop";

export interface Game {
  /** Everybody that you ever bonked, and what goals added to it. */
  bonks: number;
  /** Places in `GOALS`. */
  done: number[];
  /** The most points in a round. */
  best: number;
  /** In the round of that day. The next day it begins again. */
  today: { day: string; best: number } | null;
  own: Own;
  rounds: number;
}
export const newGame = (): Game => ({
  ...{ bonks: 0, done: [], best: 0, today: null, own: FIRST, rounds: 0 },
});

/** The round of a day: the same for everybody. */
export const todaysSeed = (day: string): number => seedOf("bonk a cop", day);
/** Your best so far. `day` is null for a round that is different every time. */
export const bestOf = (game: Game, day: string | null): number =>
  day === null ? game.best : game.today?.day === day ? game.today.best : 0;

export interface News {
  tally: Tally;
  /** More points than ever, in this kind of round. Never for the first one. */
  record: boolean;
  /** Places in `GOALS`, what they gave, and what became yours. */
  goals: number[];
  gave: number;
  prizes: Prize[];
}
/** The round is over: writes it down, and says what is new. */
export function finish(game: Game, day: string | null, tally: Tally): News {
  const was = bestOf(game, day);
  const best = Math.max(was, tally.points);
  if (day === null) game.best = best;
  else game.today = { day, best };
  const goals = doneGoals(GOALS, tally, game.done);
  const gave = goals.reduce((sum, i) => sum + (GOALS[i]?.gives ?? 0), 0);
  const from = game.bonks;
  game.done.push(...goals);
  game.bonks += tally.bonks + gave;
  game.rounds++;
  return {
    ...{ tally, goals, gave, prizes: wonBetween(PRIZES, from, game.bonks) },
    record: was > 0 && tally.points > was,
  };
}

// ---------------------------------------------------------------- in the browser

const VERSION = 1;
export const kept: Kept = createKept(`games:${id}`, VERSION);

/**
 * What was kept, as far as it can be read. What is broken begins again, and the rest stays. `all`: something that is not theirs
 * yet is fine too.
 */
export function readGame(from: Kept = kept, all = false): Game {
  const game = newGame();
  const was = from.read() as Partial<Game> | null;
  if (!was) return game;
  for (const key of ["bonks", "best", "rounds"] as const)
    if (isCount(was[key])) game[key] = was[key];
  if (Array.isArray(was.done))
    game.done = [...new Set(was.done)].filter((i) => Number.isInteger(i) && i in GOALS);
  if (typeof was.today?.day === "string" && isCount(was.today.best))
    game.today = { day: was.today.day, best: was.today.best };
  for (const { id: what } of KINDS)
    game.own = take(game.own, what, was.own?.[what], game.bonks, all);
  return game;
}

/** What stays between two drives: how far you came, what you did, and the road of today. Pure. */
import { doneBy, GOALS, type Tally } from "./goals";
import { between, type Prize, STREETS } from "./prizes";

export const id = "no-brakes";

export interface Best {
  /** The most points, and the furthest that you ever came. They can be of two drives. */
  points: number;
  metres: number;
}
export interface Game {
  /** Everything that you drove, and what goals added to it. */
  metres: number;
  /** Places in `GOALS`. */
  done: number[];
  /** For every street. */
  best: Record<string, Best>;
  /** On the road of that day. The next day it begins again. */
  today: { day: string; best: Best } | null;
  car: string;
  street: string;
  drives: number;
}
export const newGame = (): Game => ({
  ...{ metres: 0, done: [], best: {}, today: null, car: "wedge", street: "dusk", drives: 0 },
});

/** The date as the clock of the device has it: 2026-12-30. */
export function dayOf(date: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}
/** The road of a day: the same for everybody, also in a street that is not yours yet. */
export function roadOf(day: string): { seed: number; street: string } {
  let seed = 2166136261;
  for (const c of `no brakes ${day}`) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619) >>> 0;
  // Every day another street, in their order.
  const days = Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
  const street = STREETS[((days % STREETS.length) + STREETS.length) % STREETS.length];
  return { seed, street: street?.id ?? "dusk" };
}

/** Where you drive. `day` is null on a road that is different every time. */
export interface Trip {
  street: string;
  day: string | null;
}
/** Your best on that road so far. */
export function bestOn(game: Game, trip: Trip): Best | null {
  if (trip.day === null) return game.best[trip.street] ?? null;
  return game.today?.day === trip.day ? game.today.best : null;
}

export interface News {
  tally: Tally;
  why: "crash" | "caught";
  /** More points than ever, and further than ever, on this road. Never for the first drive. */
  record: boolean;
  further: boolean;
  /** Places in `GOALS`, and what became yours. */
  goals: number[];
  prizes: Prize[];
}
/** The drive is over: writes it down, and says what is new. */
export function finish(game: Game, trip: Trip, tally: Tally, why: News["why"]): News {
  const was = bestOn(game, trip);
  const best = {
    points: Math.max(was?.points ?? 0, tally.points),
    metres: Math.max(was?.metres ?? 0, tally.metres),
  };
  if (trip.day === null) game.best[trip.street] = best;
  else game.today = { day: trip.day, best };
  const goals = doneBy(tally, game.done);
  const from = game.metres;
  game.done.push(...goals);
  game.metres += tally.metres + goals.reduce((sum, i) => sum + (GOALS[i]?.gives ?? 0), 0);
  game.drives++;
  return {
    ...{ tally, why, goals, prizes: between(from, game.metres) },
    record: was !== null && tally.points > was.points,
    further: was !== null && tally.metres > was.metres,
  };
}

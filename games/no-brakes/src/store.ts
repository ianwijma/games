import { createKept, isCount, type Kept, wantsCalm } from "@games/react/solo";
import type { Habit } from "@games/road";
import { type Best, type Game, id, newGame } from "./game";
import { GOALS } from "./goals";
import { carOf, streetOf } from "./prizes";

/** Another number, and older games start over. */
const VERSION = 1;
/** One game per browser: your records, your goals, and how far you drove. */
export const keptIn = (from?: Parameters<typeof createKept>[2]): Kept =>
  createKept(`games:${id}`, VERSION, from);
const kept = keptIn();

const bestFrom = (data: unknown): Best | null => {
  const { points, metres } = (data ?? {}) as Partial<Best>;
  return isCount(points) && isCount(metres) ? { points, metres } : null;
};

/**
 * What was kept, as far as it can be read. What is broken begins again, and the rest stays. `all`: a car or
 * a street that is not theirs yet is fine too.
 */
export function readSave(all = false, from: Kept = kept): Game {
  const game = newGame();
  const was = from.read() as Partial<Game> | null;
  if (!was) return game;
  if (isCount(was.metres)) game.metres = was.metres;
  if (isCount(was.drives)) game.drives = was.drives;
  if (Array.isArray(was.done)) {
    game.done = [...new Set(was.done)].filter((i) => Number.isInteger(i) && i in GOALS);
  }
  for (const [street, best] of Object.entries(was.best ?? {})) {
    const good = bestFrom(best);
    if (good && streetOf(street).id === street) game.best[street] = good;
  }
  const today = bestFrom(was.today?.best);
  if (today && typeof was.today?.day === "string") game.today = { day: was.today.day, best: today };
  // Only what you have.
  const car = carOf(was.car);
  const street = streetOf(was.street);
  if (all || car.at <= game.metres) game.car = car.id;
  if (all || street.at <= game.metres) game.street = street.id;
  return game;
}
export const writeSave = (game: Game, to: Kept = kept) => to.write(game);

/** Whether somebody taps or swipes, so the first one of the next time is right at once. */
const hands = kept.word("hands");
export function readHabit(): Habit {
  const was = hands.read();
  return was === "tap" || was === "swipe" ? was : null;
}
export const writeHabit = (habit: Habit) => habit && hands.write(habit);

/** Everything at once, for whoever tries a preview. */
const everything = kept.flag("all");
export const readAll = (): boolean => everything.read() ?? false;
export const writeAll = everything.write;

/** Shaking and wind: a choice of this device, apart from the game. */
const calmness = kept.flag("calm");
export const readCalm = (): boolean => calmness.read() ?? wantsCalm();
export const writeCalm = calmness.write;

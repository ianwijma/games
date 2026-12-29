import type { Habit } from "@games/road";
import { type Best, type Game, id, newGame } from "./game";
import { GOALS } from "./goals";
import { carOf, streetOf } from "./prizes";

/** One game per browser: your records, your goals, and how far you drove. */
export const SAVE_KEY = `games:${id}`;
/** Another number, and older games start over. */
const VERSION = 1;

type Area = Pick<Storage, "getItem" | "setItem">;
const area = (): Storage | null => {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
};

const isCount = (n: unknown): n is number => Number.isFinite(n) && (n as number) >= 0;
const bestFrom = (data: unknown): Best | null => {
  const { points, metres } = (data ?? {}) as Partial<Best>;
  return isCount(points) && isCount(metres) ? { points, metres } : null;
};

/**
 * What was kept, as far as it can be read. What is broken begins again, and the rest stays. `all`: a car or
 * a street that is not theirs yet is fine too.
 */
export function readSave(from: Area | null = area(), all = false): Game {
  const game = newGame();
  try {
    const data = JSON.parse(from?.getItem(SAVE_KEY) ?? "null");
    if (data?.version !== VERSION) return game;
    const kept = data.game as Partial<Game>;
    if (isCount(kept.metres)) game.metres = kept.metres;
    if (isCount(kept.drives)) game.drives = kept.drives;
    if (Array.isArray(kept.done)) {
      game.done = [...new Set(kept.done)].filter((i) => Number.isInteger(i) && i in GOALS);
    }
    for (const [street, best] of Object.entries(kept.best ?? {})) {
      const good = bestFrom(best);
      if (good && streetOf(street).id === street) game.best[street] = good;
    }
    const today = bestFrom(kept.today?.best);
    if (today && typeof kept.today?.day === "string") {
      game.today = { day: kept.today.day, best: today };
    }
    // Only what you have.
    const car = carOf(String(kept.car));
    const street = streetOf(String(kept.street));
    if (all || car.at <= game.metres) game.car = car.id;
    if (all || street.at <= game.metres) game.street = street.id;
  } catch {
    // A new game.
  }
  return game;
}

/** Storage can be full or closed. Then the game goes on, it is only not kept. */
export function writeSave(game: Game, to: Area | null = area()) {
  try {
    to?.setItem(SAVE_KEY, JSON.stringify({ version: VERSION, game }));
  } catch {
    // Not kept.
  }
}

/** Whether somebody taps or swipes, so the first one of the next time is right at once. */
const HABIT_KEY = `${SAVE_KEY}:hands`;
export function readHabit(from: Area | null = area()): Habit {
  try {
    const kept = from?.getItem(HABIT_KEY);
    return kept === "tap" || kept === "swipe" ? kept : null;
  } catch {
    return null;
  }
}
export function writeHabit(habit: Habit, to: Area | null = area()) {
  try {
    if (habit) to?.setItem(HABIT_KEY, habit);
  } catch {
    // Not kept.
  }
}

/** Everything at once, for whoever tries a preview. */
const ALL_KEY = `${SAVE_KEY}:all`;
export function readAll(from: Area | null = area()): boolean {
  try {
    return from?.getItem(ALL_KEY) === "1";
  } catch {
    return false;
  }
}
export function writeAll(all: boolean, to: Area | null = area()) {
  try {
    to?.setItem(ALL_KEY, all ? "1" : "0");
  } catch {
    // Not kept.
  }
}

/** Shaking and wind: a choice of this device, apart from the game. */
const CALM_KEY = `${SAVE_KEY}:calm`;
export function readCalm(from: Area | null = area()): boolean {
  try {
    const kept = from?.getItem(CALM_KEY);
    if (kept === "1" || kept === "0") return kept === "1";
    return globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  } catch {
    return false;
  }
}
export function writeCalm(calm: boolean, to: Area | null = area()) {
  try {
    to?.setItem(CALM_KEY, calm ? "1" : "0");
  } catch {
    // Not kept.
  }
}

/**
 * A world with Random (row 300): another city every day of a quota, or at every Start for who roams free. Which one that
 * is follows from the first seed and a number, so a reload or an older save never gives another one.
 */
import { createRandom } from "@games/game";
import { seedFrom } from "../level/seeds";
import { Assembly, generate } from "../map/generate";
import { hashText } from "../map/num";
import type { Settings } from "../map/settings";
import type { City } from "../map/types";
import type { Run } from "../play/run";

/** The seed of the first city, and which one this is, counted from 1. */
export interface Dice {
  seed: string;
  nr: number;
}

/** The seed of that city. It looks like every other seed, so it can be typed for a world of its own. */
export function seedOf({ seed, nr }: Dice): string {
  if (nr <= 1) return seed;
  const random = createRandom(hashText(`${seed} ${nr}`));
  return seedFrom(() => random.next());
}

/** What of a round says where they go: see `Head`. */
interface Going {
  dice: Dice | null;
  run: Pick<Run, "phase" | "day"> | null;
}
/** The city the team goes to overnight, as long as they are not there yet. Null: they stay where they are. */
export function tomorrow({ dice, run }: Going): Dice | null {
  if (!dice || run?.phase !== "night" || dice.nr > run.day) return null;
  return { ...dice, nr: run.day + 1 };
}

/** Makes a city a part at a time, for a town that has to go on meanwhile. */
export function* slowly(settings: Settings): Generator<undefined, City> {
  const parts = new Assembly();
  for (const step of generate(settings)) {
    const city = parts.add(step);
    if (city) return city;
    yield;
  }
  throw new Error("The map maker stopped halfway");
}

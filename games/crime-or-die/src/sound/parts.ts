/**
 * What there is to hear, one part for each thing. **Written by hand, in the order in which it is asked:** all parts throw the same dice,
 * so another order gives other sounds. Nothing adds itself when its file loads.
 *
 * There are two lists, because the same thing can have another place in each:
 *
 * - `EARS`: what happens once, such as a shot. `Ears.listen` walks it in every picture, as the very last thing.
 * - `HUMS`: what goes on, such as an engine. `Hums.listen` walks it twenty times a second, behind the sounds of the place and right
 *   before it hands everything to the loudspeaker.
 *
 * Both begin empty. What is not in here yet, `ears.ts` and `hums.ts` still call by name. At the end nothing that is there today gets
 * another throw of the dice. For the same reason something from the middle does not move in alone: whoever cuts those two files turns
 * all of it into parts, in today's order. `order.test.ts` guards that order, with a number of its own for every throw.
 *
 * **A boat race has nothing in here.** Its sounds come from its lines on the screen (`room/race.tsx`), which tell the mixer themselves.
 */
import type { DayNow } from "../play/daynow";
import type { World } from "../play/world";
import type { Here, SkyNow } from "./around";
import type { Mate } from "./mate";
import type { Keeps, Speaker } from "./mixer";

/** What both kinds of parts get. */
interface Listening {
  readonly world: World;
  /** Where whoever plays is, for `hearFrom`. */
  readonly here: Here;
  readonly sky: SkyNow;
  /** Seconds since the last time, and since they began to listen. */
  readonly dt: number;
  readonly now: number;
  readonly out: Speaker;
  /** From 0 to 1. The one that everything here throws. */
  readonly dice: () => number;
}
export interface Hearing extends Listening {
  /** They only just began to listen: what is there already is no news. */
  readonly first: boolean;
  /** For a game with a quota. */
  readonly day: DayNow | null;
}
export interface Humming extends Listening {
  /** Everybody else who plays. */
  readonly mates: readonly Mate[];
  /** What sounds now, each under a name of its own. A part adds to it. What is not in it any more goes silent. */
  readonly all: Map<string, Keeps>;
}

/** It can remember what it heard before. So the lists hold what makes one: whoever listens gets parts of their own. */
export interface Ear {
  listen(at: Hearing): void;
}
export interface Hum {
  listen(at: Humming): void;
}

export const EARS: readonly (() => Ear)[] = [];
export const HUMS: readonly (() => Hum)[] = [];

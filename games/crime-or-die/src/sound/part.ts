/** What a part of the sound is, and what it gets. Only types, and it knows none of the parts: their lists are in `parts.ts`. */
import type { DayNow } from "../play/daynow";
import type { World } from "../play/world";
import type { Here, SkyNow } from "./around";
import type { Mate } from "./mate";
import type { Keeps, Speaker } from "./mixer";

/** What both kinds of parts get. */
export interface Listening {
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
  /** The number of a car or anything else, for such a name: the same one in every part, for as long as they listen. */
  readonly idOf: (o: object) => string;
}

/** It can remember what it heard before. So the lists hold what makes one: whoever listens gets parts of their own. */
export interface Ear {
  listen(at: Hearing): void;
}
export interface Hum {
  listen(at: Humming): void;
}

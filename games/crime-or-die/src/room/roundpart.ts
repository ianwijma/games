/**
 * What a feature keeps in the head of a round, such as the cars of the team: only the types of it. Every device knows the head, and it is
 * in the save. The parts themselves are in the lists of `roundparts.ts`.
 *
 * - **A part has one field in the head,** with its name: a line in `HeadParts` of `head.ts`. What it keeps in there is plain data, because
 *   it goes over the line and into a save.
 * - **A save never changes.** People have them, and each has to open for ever. So `reads` goes on taking what it takes today, also what it
 *   forgives, and refuses the rest with an error: then the save as a whole does not open. `oldsave.test.ts` and `saveround.test.ts`.
 * - **Write it as `export const FARM = { … } satisfies RoundPart<"farm">`,** and never as `const FARM: RoundPart<"farm"> = { … }`. With
 *   that second one nobody can see any more which of the methods it has, so nobody is told that it is not in the list of a tick. The lists
 *   refuse it.
 * - **Whatever changes is news.** Every other device only has what it hears: a part that changes its field says so with an event of its own
 *   name, and does with that in `hears` what it did itself. Nothing changed: no event. **Nothing says that you forgot it:** then the owner
 *   sees something else than all the others, until their page loads again. So a test asks for that event.
 * - **Only the owner's device** runs what gets a `Tick`. The rest runs on every device, or on the page that opens a save. All of it is pure:
 *   chance comes from `ctx.random`, and the time from `ctx.world.time`.
 *
 * What a town hears of the day is no part: that is `today` of a system, see `play/systems.ts`. The run, who plays, and the rules that the
 * owner picks are none either: `game.ts` keeps those.
 */
import type { RealtimeContext } from "@games/realtime";
import type { Town } from "../play/town";
import type { LiveCity } from "./city";
import type { Head, HeadParts } from "./head";
import type { PageTown } from "./pagetown";
import type { TownEvent } from "./wire/events";

/** One tick on the owner's device: the city in `world`, the dice, who plays, and `emit` for what everybody has to hear. */
export type Tick = RealtimeContext<TownEvent, LiveCity>;
/** The news with the name of a part. */
export type NewsOf<K extends keyof HeadParts> = Extract<TownEvent, { k: K }>;

/** `Memory`: what the owner's device remembers of it from one tick to the next, see `remembers`. */
export interface RoundPart<K extends keyof HeadParts = keyof HeadParts, Memory = unknown> {
  /** Its field in the head, and the kind of its news. */
  readonly name: K;
  /** What a new round begins with. And one that goes on from a save that has nothing of it, because it is older. */
  begins(): HeadParts[K];
  /** What a save has of it: anything, because it can come from a file. */
  reads(raw: unknown): HeadParts[K];
  /** What a device makes of the news. */
  hears(own: HeadParts[K], news: NewsOf<K>): HeadParts[K];
  /** A save in another room, where people sit on other seats: from the old one to the new one. Who is not there has none. */
  reseats?(own: HeadParts[K], seats: ReadonlyMap<string, string>): HeadParts[K];
  /**
   * They go on in another city: what goes along. At another Start of who roams free with Random, or at any moment of a round when this is a
   * world of another release. Without this all of it does, as it is.
   */
  travels?(own: HeadParts[K], head: Head): HeadParts[K];

  /**
   * What a town has to know of it: that on the owner's device before every step, and that of every page with everything that comes in. So it
   * is said again and again, and says nothing new when nothing changed.
   */
  tells?(town: Town, own: HeadParts[K], head: Head): void;
  /** The same, but only for a page. `me`: who plays there. */
  shows?(page: PageTown, own: HeadParts[K], me: string): void;

  /** The first tick, also of a round that goes on from a save: what the town has to know once. */
  opens?(own: HeadParts[K], city: LiveCity): void;
  /** The day is over and it is evening now. */
  dusk?(head: Head, ctx: Tick): void;
  /** Another day begins, in a town where nothing happened yet. */
  dawn?(head: Head, ctx: Tick): void;
  /**
   * What no other device has to know and no save keeps. After a load it begins like this again. It is an object, and `steps` changes what is
   * in it. That of all parts is one object together, so a name in there says whose it is.
   */
  remembers?(): Memory;
  /** Every tick, after the step of the town and after the day had its turn. */
  steps?(head: Head, ctx: Tick, memory: Memory): void;
}

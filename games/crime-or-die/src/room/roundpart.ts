/**
 * What a feature keeps in the head of a round, such as the cars of the team: only the types of it. Every device knows the head, and it is
 * in the save. The parts themselves are in the lists of `roundparts.ts`.
 *
 * - **A part has one field in the head,** with its name: a line in `HeadParts` of `head.ts`. What it keeps in there is plain data, because
 *   it goes over the line and into a save.
 * - **A save never changes.** People have them, and each has to open for ever. So `reads` goes on taking what it takes today, also what it
 *   forgives, and refuses the rest with an error: then the save as a whole does not open. `oldsave.test.ts` and `saveround.test.ts`.
 * - **Whatever changes is news.** Every other device only has what it hears: a part that changes its field says so with an event of its own
 *   name, and does with that in `hears` what it did itself. Nothing changed: no event.
 * - **Only the owner's device** runs what gets a `Tick`. The rest runs on every device, or on the page that opens a save. All of it is pure:
 *   chance comes from `ctx.random`, and the time from `ctx.world.time`.
 *
 * What a town hears of the day is no part: that is `today` of a system, see `play/systems.ts`. The run, who plays, and the rules that the
 * owner picks are none either: `game.ts` keeps those.
 */
import type { RealtimeContext } from "@games/realtime";
import type { LiveCity } from "./city";
import type { Head, HeadParts } from "./head";
import type { TownEvent } from "./wire/events";

/** One tick on the owner's device: the city in `world`, the dice, who plays, and `emit` for what everybody has to hear. */
export type Tick = RealtimeContext<TownEvent, LiveCity>;
/** The news with the name of a part. */
export type NewsOf<K extends keyof HeadParts> = Extract<TownEvent, { k: K }>;

export interface RoundPart<K extends keyof HeadParts = keyof HeadParts> {
  /** Its field in the head, and the kind of its news. */
  readonly name: K;
  /** What a new round begins with. And one that goes on from a save that has nothing of it, because it is older. */
  begins(): HeadParts[K];
  /** What a save has of it: anything, because it can come from a file. */
  reads(raw: unknown): HeadParts[K];
  /** What a device makes of the news. */
  hears(own: HeadParts[K], news: NewsOf<K>): HeadParts[K];
  /** Another Start of who roams free, in another city: what goes along. Without this all of it does, as it is. */
  travels?(own: HeadParts[K]): HeadParts[K];

  /** The day is over and it is evening now. */
  dusk?(head: Head, ctx: Tick): void;
  /** Another day begins, in a town where nothing happened yet. */
  dawn?(head: Head, ctx: Tick): void;
  /** Every tick, after the step of the town and after the day had its turn. */
  steps?(head: Head, ctx: Tick): void;
}

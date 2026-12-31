/**
 * What a page does with something that happened: only the types of it. The owner's device says that once, to everybody: see `TownEvent` in
 * `wire/events.ts`. The table with all of them is `happenings.ts`.
 *
 * - **A happening is a method with the name of its event,** in one object for each file, such as `EVENTS`. It says
 *   `satisfies Partial<Happenings>`: then the compiler knows what is in its event, and refuses a name that is none.
 * - **Whom it is for each page finds out by itself:** `myself` is who plays there. Most events say `to` or `by`. Whoever did it saw it already.
 * - **There can be nobody on the page yet.** Then `page.me` is null, and nothing may go wrong.
 * - **A feature takes `PageTown`,** as its class on a page does. What stands in `mirror/` takes `ThisPage`, that knows the cars too:
 *   `satisfies Partial<Happenings<ThisPage>>`.
 *
 * What an event does to the head of the round is not in here: that is `hears` of a part, see `roundpart.ts`. Nor is what the screen says
 * about it: that is `says` of a part of the board, see `boardpart.ts`.
 */
import type { PageTown } from "./pagetown";
import type { TownEvent } from "./wire/events";

export type EventOf<K extends TownEvent["k"]> = Extract<TownEvent, { k: K }>;
export type Happens<K extends TownEvent["k"], Page = PageTown> = (
  page: Page,
  e: EventOf<K>,
  myself: string | null,
) => void;
export type Happenings<Page = PageTown> = {
  readonly [K in TownEvent["k"]]: Happens<K, Page>;
};

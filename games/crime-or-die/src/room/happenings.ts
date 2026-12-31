/**
 * What a page does with everything that can happen. A list by hand: nothing adds itself. What a happening is: `happening.ts`.
 *
 * **Every event has one, or stands in `QUIET`.** The compiler says so here when somebody forgot one, or when two of them take the same. Which
 * file comes first does not matter: an event is found by its name, and each page takes them in the order in which they came.
 */
import type { Happenings, Happens } from "./happening";
import { EVENTS } from "./mirror/events";
import { HIT_NEWS } from "./mirror/hits";
import type { ThisPage } from "./mirror/piece";
import type { NamesIn, Some, WrongFor } from "./table";
import type { TownEvent } from "./wire/events";

const LIST = [
  // Each on a line of its own, so two features that come at the same time do not change the same one.
  EVENTS,
  HIT_NEWS,
] as const;

/** With these the town on a page does nothing. The head has them already, and some of them the screen shows. */
const QUIET = [
  ...(["city", "who", "left", "rules", "mood", "run"] as const),
  ...(["jobs", "garage", "wanted", "hits"] as const),
  ...(["banked", "wish", "till"] as const),
] as const;

/** What is wrong with such a list: the events that nobody takes, those that two of them do, and those that are quiet and are not. */
export type WrongHappenings<List extends Some, Quiet extends TownEvent["k"]> =
  | WrongFor<Exclude<TownEvent["k"], Quiet>, List>
  | Extract<NamesIn<List>, Quiet>;
type Table = Partial<Happenings<ThisPage>>;
const together = <List extends Some>(
  list: List,
  _wrong: Record<WrongHappenings<List, (typeof QUIET)[number]>, never>,
): Table => Object.assign({}, ...list);
export const HAPPENINGS = together(LIST, {});

/** Something happened. `myself`: who plays on this page. Of an event that nobody knows nothing comes. */
export function happened(page: ThisPage, e: TownEvent, myself: string | null) {
  if (!Object.hasOwn(HAPPENINGS, e.k)) return;
  // The one with the name of an event takes that event. TypeScript only knows that when it knows which one it is.
  const happens = HAPPENINGS[e.k] as Happens<TownEvent["k"], ThisPage>;
  happens(page, e, myself);
}

/**
 * What a page does with everything that can happen. A list by hand: nothing adds itself. What a happening is: `happening.ts`.
 *
 * **Every event has one, or stands in `QUIET`.** The compiler says so here when somebody forgot one, or when two of them take the same. Which
 * file comes first does not matter: an event is found by its name, and each page takes them in the order in which they came.
 */
import { BURGLARY } from "../features/burglary/page";
import { CALLERS } from "../features/callers/page";
import { HIT_NEWS } from "../features/hitlist/page";
import { HOLDUPS } from "../features/holdups/page";
import { SHELLS } from "../features/shells/page";
import type { Happenings, Happens } from "./happening";
import type { HeadParts } from "./head";
import { EVENTS } from "./mirror/events";
import type { ThisPage } from "./mirror/piece";
import type { NamesIn, Some, WrongFor } from "./table";
import type { TownEvent } from "./wire/events";

const LIST = [
  // Each on a line of its own, so two features that come at the same time do not change the same one.
  EVENTS,
  CALLERS,
  BURGLARY,
  HIT_NEWS,
  HOLDUPS,
  SHELLS,
] as const;

/**
 * With these the town on a page does nothing: the head has them already, or only the screen says something of it. The news of a part has the
 * name of that part, and need not be in here.
 */
const QUIET = [
  ...(["city", "who", "left", "rules", "mood", "run"] as const),
  ...(["banked", "wish", "till"] as const),
] as const;

/** What is wrong with such a list: the events that nobody takes, those that two of them do, and those that are quiet and are not. */
export type WrongHappenings<List extends Some, Quiet extends TownEvent["k"]> =
  | WrongFor<Exclude<TownEvent["k"], Quiet | keyof HeadParts>, List>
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

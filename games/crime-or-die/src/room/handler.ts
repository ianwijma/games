/**
 * What the owner's device does with a report of a player: only the types of it. The handlers themselves are in the list in `handlers.ts`,
 * and that one says what goes on around them.
 *
 * - **A handler is a method with the name of its report,** in one object for each file, such as `BOATS`. It says
 *   `satisfies Partial<Handlers>`: then the compiler knows what is in its report, and refuses a name that is none.
 * - **It gets the `Host`,** who sent the report, and the report itself with its name in front. Every value in there was checked: it is a
 *   number in its range or a text that is not too long. Whether it can be true is for the handler to ask: is it close enough, do they have
 *   that weapon, does somebody else drive it? `reach.ts` has how far is too far.
 * - **It gives nothing back.** What the pages have to know goes into `host.town.events`, or shows in what is near.
 */
import type { Host } from "./part";
import type { Visitor } from "./visitor";
import type { Report } from "./wire/report";

/** What a report of this kind looks like. Kinds that share a type are one, such as "smash" and "cart". */
type ReportOf<K extends Report[0], R extends Report = Report> = R extends Report
  ? K & R[0] extends never
    ? never
    : R
  : never;

export type Hears<K extends Report[0]> = (host: Host, v: Visitor, r: ReportOf<K>) => void;
export type Handlers = { readonly [K in Report[0]]: Hears<K> };

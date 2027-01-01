/**
 * What the owner's device does with each kind of report. A list by hand: nothing adds itself. What a handler is: `handler.ts`.
 *
 * **Every kind has one handler.** The compiler says so here when one has none, or has two. Which file comes first does not matter: a report
 * is found by its name.
 *
 * What goes on around it is in `city.ts`. In `take`: each report is heard once, in the order in which it was sent, while the town knows
 * whose it is and in which shop they are. All of a message are heard before anybody looks at where that same message says they are. In
 * `hear`: in handcuffs nobody gets in or out of a car.
 */
import { BANKS } from "../features/banks/host";
import { BOATS } from "../features/boats/host";
import { BURGLARY } from "../features/burglary/host";
import { CALLERS } from "../features/callers/host";
import { CASINO } from "../features/casino/host";
import { DEALERS } from "../features/dealers/host";
import { FINDS } from "../features/finds/host";
import { FIRES } from "../features/fire/host";
import { GARAGE } from "../features/garages/host";
import { HEALTH } from "../features/health/host";
import { HELICOPTERS } from "../features/helicopters/host";
import { HOLDUPS } from "../features/holdups/host";
import { JOBS } from "../features/jobs/host";
import { POLICE } from "../features/police/host";
import { RACES } from "../features/races/host";
import { SHELLS } from "../features/shells/host";
import { SHIPS } from "../features/ships/host";
import { WAREHOUSES } from "../features/warehouses/host";
import type { Handlers, Hears } from "./handler";
import { BREAKING } from "./hear/breaking";
import { DRIVING } from "./hear/driving";
import { FIGHT } from "./hear/fight";
import { LIFE } from "./hear/life";
import { MONEY } from "./hear/money";
import type { Host } from "./part";
import type { Some, WrongFor } from "./table";
import type { Visitor } from "./visitor";
import type { Report } from "./wire/report";

const LIST = [
  // Each on a line of its own, so two features that come at the same time do not change the same one.
  DRIVING,
  BOATS,
  SHIPS,
  RACES,
  BREAKING,
  FIGHT,
  SHELLS,
  FIRES,
  HELICOPTERS,
  MONEY,
  GARAGE,
  DEALERS,
  FINDS,
  BANKS,
  JOBS,
  WAREHOUSES,
  CALLERS,
  HOLDUPS,
  BURGLARY,
  POLICE,
  CASINO,
  HEALTH,
  LIFE,
] as const;

/** What is wrong with such a list: the kinds that nobody hears, and those that two of them hear. */
export type Wrong<List extends Some> = WrongFor<Report[0], List>;

/** The compiler says here which kinds are wrong: as names that are missing in `{}`. */
const together = <List extends Some>(list: List, _wrong: Record<Wrong<List>, never>): Handlers =>
  Object.assign({}, ...list);
export const HANDLERS = together(LIST, {});

/** Does what one report asks for. Of a kind that nobody knows nothing: an error would take the rest of the message along. */
export function handle(host: Host, v: Visitor, r: Report) {
  // The check of the wire lets none of those through. This is for when it does.
  if (!Object.hasOwn(HANDLERS, r[0])) return;
  // The one with the name of a report takes that report. TypeScript only knows that when it knows which one it is.
  const hears = HANDLERS[r[0]] as Hears<Report[0]>;
  hears(host, v, r);
}

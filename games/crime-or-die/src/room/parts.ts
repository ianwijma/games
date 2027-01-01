/**
 * The message for one player, part by part. Three lists by hand of the same parts, because the order counts three times, and it is never the
 * same one: nothing adds itself. What a part is: `part.ts`.
 *
 * - `LIST` is the order of the bytes.
 * - `GATHERS` is the order in which the owner's device looks round a player.
 * - `HEARS` is the order in which a page takes the message in.
 *
 * **Nothing in here ever changes places.** A feature that moves takes the place of its own line in all three, whatever the others did
 * already.
 *
 * **Something new goes in all three:** the compiler says so when a name of `Near` is in one of them and not in another, or twice. When it
 * gives out no numbers and looks at nothing else on the page, the end is a good place in each.
 *
 * **Two features that share a byte** have one line in `LIST` together, and each their own one in the other two: `AFLOAT` packs what `RAFTS` and
 * `OIL` tell.
 */
import { BARRED, TABLE, WATCHED } from "../features/casino/wire";
import { CRANES } from "../features/docks/wire";
import { BAGS, DROPS } from "../features/finds/wire";
import { FIRES, HOSES, JETS } from "../features/fire/wire";
import { AIR } from "../features/helicopters/wire";
import { JOB, LOCKED } from "../features/jobs/wire";
import { OIL } from "../features/oil/wire";
import { CLOSED, LAW, STRIPS } from "../features/police/wire";
import { RACES } from "../features/races/wire";
import { RAFTS } from "../features/rafts/wire";
import type { Around } from "./around";
import type { Hearing, Host, PageHost, TellPart } from "./part";
import type { Visitor } from "./visitor";
import { AFLOAT } from "./wire/afloat";
import { CARS, TRAILERS } from "./wire/cars";
import type { Near, Packs } from "./wire/near";
import { WALKERS } from "./wire/people";
import { PLAYER } from "./wire/player";
import { POOLS } from "./wire/pools";
import { BODIES, MISSING } from "./wire/traffic";

/**
 * **The order of the bytes,** so it is a part of the wire. The first one says where the player is, and all others measure from there. Each
 * may fill the message up to its own share, so what matters most comes early.
 */
const LIST = [
  PLAYER,
  LAW,
  TABLE,
  JOB,
  RACES,
  LOCKED,
  BARRED,
  WATCHED,
  AFLOAT,
  CARS,
  TRAILERS,
  FIRES,
  JETS,
  CRANES,
  MISSING,
  DROPS,
  POOLS,
  HOSES,
  STRIPS,
  CLOSED,
  BAGS,
  AIR,
  BODIES,
  WALKERS,
] as const satisfies readonly Packs[];

/**
 * **The order in which the owner's device looks round one player.** What leans on it:
 *
 * - **`BODIES` before `WALKERS`.** Only these two ask `host.handleOf`, that gives something its number at the first mention. In another
 *   order everybody has another number, and that is in the bytes, in the reports of a page (`b:7`) and in what is told a second time.
 * - **The first five come with looks.** Each list has a share of its own there, and the numbers under which `Around` keeps them never
 *   meet, so among those five only the first point counts.
 * - **Behind the last one, `gathers` throws old names away:** `Around.forgets`. That is no part. What asked for its looks in this message
 *   is still there and stays known, so it can only come after everybody who asks. Any earlier, and a raft would come with its looks again.
 *
 * All others only look, and none asks what another one filled in. They stand as they always did, so nobody has to think about it.
 */
const GATHERS = [
  BODIES,
  WALKERS,
  CARS,
  RAFTS,
  OIL,
  FIRES,
  POOLS,
  PLAYER,
  LAW,
  TRAILERS,
  JETS,
  CRANES,
  MISSING,
  DROPS,
  HOSES,
  STRIPS,
  CLOSED,
  BAGS,
  AIR,
  TABLE,
  WATCHED,
  BARRED,
  JOB,
  LOCKED,
  RACES,
] as const satisfies readonly TellPart[];

/**
 * What the page itself does between two parts. That is no part: it is about its own row of reports and about who sits where, for which it
 * looks at the whole message.
 */
interface Step {
  hear(page: PageHost, near: Near, hearing: Hearing): void;
}
/** The first message after a break, or of a page that is new. */
const BEGINS: Step = { hear: (page, near) => page.begins(near) };
const UPS: Step = {
  hear({ me }, { ups }) {
    if (me) me.ups = ups;
  },
};
/** The car that they took loose themselves has a number now. */
const NUMBERED: Step = { hear: (page, near) => page.getsNumber(near) };
/** Whether they sit where the town has them. */
const SITS: Step = { hear: (page, near) => page.sits(near) };

/**
 * **The order in which a page takes a message in.** What leans on it:
 *
 * - **`BEGINS` first.** It throws away what waited for a town that is not there any more.
 * - **`LAW` before `PLAYER`.** Who was brought to a station is free of the cuffs there, that `LAW` just put on.
 * - **`PLAYER` before all that asks `ack`:** `TABLE`, `NUMBERED`, `DROPS` and `SITS`. When the town counted further than this page did, the
 *   reports get other numbers in there.
 * - **`BODIES` before `CARS`.** A car that came loose goes on from where it was in the traffic of this page.
 * - **`NUMBERED` before `CARS`,** or their own car would be there twice.
 * - **`RAFTS` before `CARS`.** A car that was hosed down falls into the water when there is no floor below it, and a raft is one.
 * - **`CARS` before `CRANES`, `DROPS`, `BAGS`, `POOLS` and `SITS`.** Those look a car up by its number: what is on their hook, the ship on
 *   whose deck something lies, the car they sit in.
 * - **`LOCKED` anywhere,** as long as nobody in here asks `hasSeat`. Nobody does.
 *
 * Of the others nobody found a reason. They stand as they always did, so nobody has to think about it.
 */
const HEARS = [
  BEGINS,
  LAW,
  UPS,
  STRIPS,
  CLOSED,
  AIR,
  PLAYER,
  TABLE,
  WATCHED,
  BARRED,
  JOB,
  LOCKED,
  MISSING,
  JETS,
  HOSES,
  BODIES,
  WALKERS,
  NUMBERED,
  RAFTS,
  OIL,
  CARS,
  CRANES,
  TRAILERS,
  FIRES,
  DROPS,
  BAGS,
  POOLS,
  SITS,
  RACES,
] as const satisfies readonly (TellPart | Step)[];

/** What a part is about, by its names in `Near`. A step of the page has none. */
type NamesOf<P> = P extends Packs<infer K> ? K : P extends TellPart<infer K, infer _> ? K : never;
/** The names that are in more than one of them. */
type Twice<List extends readonly unknown[]> = List extends readonly [infer First, ...infer Rest]
  ? (NamesOf<First> & NamesOf<Rest[number]>) | Twice<Rest>
  : never;
/** What is wrong with such a list: what of a message is in no part of it, and what is in two. */
export type Wrong<List extends readonly unknown[]> =
  | Exclude<keyof Near, NamesOf<List[number]>>
  | Twice<List>;
/** The compiler says here what somebody forgot in a list, or put in it twice: a name that is missing in `{}`. */
const whole = <Part, const List extends readonly Part[]>(
  list: List & readonly Part[],
  _wrong: Record<Wrong<List>, never>,
): readonly Part[] => list;
export const PARTS: readonly Packs[] = whole(LIST, {});
export const GATHERING: readonly TellPart[] = whole(GATHERS, {});
export const HEARING: readonly Step[] = whole(HEARS, {});

/** All that one player has to know now. */
export function gathers(host: Host, v: Visitor, around: Around): Near {
  const near = {} as Near;
  for (const part of GATHERING) part.near(host, v, near, around);
  around.forgets();
  return near;
}
/** A page takes in what came. */
export function hears(page: PageHost, near: Near, hearing: Hearing) {
  for (const part of HEARING) part.hear(page, near, hearing);
}

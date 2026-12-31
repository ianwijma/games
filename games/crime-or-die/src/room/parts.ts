/**
 * The message for one player, part by part. Two lists by hand of the same parts, because the order counts twice, and it is not the same
 * one: nothing adds itself. What a part is: `part.ts`.
 *
 * - `LIST` is the order of the bytes.
 * - `GATHERS` is the order in which the owner's device looks round a player.
 *
 * **Nothing in here ever changes places.** A feature that moves takes the place of its own line in both, whatever the others did already.
 * **Something new goes in both:** the compiler says so when a name of `Near` is in one of them and not in the other, or twice.
 *
 * A page takes the features in here in at the end of a message. That is right for what a player only sees. The rest is still called by
 * name, in the order of `hear` in `mirror.ts`.
 */
import { RACES } from "../features/races/wire";
import type { Around } from "./around";
import type { Host, Tells, WirePart } from "./part";
import type { Visitor } from "./visitor";
import { AFLOAT } from "./wire/afloat";
import { AIR } from "./wire/air";
import { CARS, TRAILERS } from "./wire/cars";
import { BARRED, TABLE, WATCHED } from "./wire/casino";
import { CRANES } from "./wire/cranes";
import { BAGS, DROPS } from "./wire/finds";
import { FIRES, HOSES, JETS, POOLS } from "./wire/fire";
import { JOB, LOCKED } from "./wire/job";
import { CLOSED, LAW, STRIPS } from "./wire/law";
import type { Near, Packs } from "./wire/near";
import { WALKERS } from "./wire/people";
import { PLAYER } from "./wire/player";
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
] as const satisfies readonly Tells[];

/**
 * **The order in which the owner's device looks round one player.** What leans on it:
 *
 * - **`BODIES` before `WALKERS`.** Only these two ask `host.handleOf`, that gives something its number at the first mention. In another
 *   order everybody has another number, and that is in the bytes, in the reports of a page (`b:7`) and in what is told a second time.
 * - **The first four come with looks.** Each list has a share of its own there, and the numbers under which `Around` keeps them never
 *   meet, so among those four only the first point counts.
 * - **Behind the last one, `gathers` throws old names away:** `Around.forgets`. That is no part. What asked for its looks in this message
 *   is still there and stays known, so it can only come after everybody who asks. Any earlier, and a raft would come with its looks again.
 *
 * All others only look, and none asks what another one filled in. They stand as they always did, so nobody has to think about it.
 */
const GATHERS = [
  BODIES,
  WALKERS,
  CARS,
  AFLOAT,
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
] as const satisfies readonly Tells[];

/** What a part is about, by its names in `Near`. */
type NamesOf<P> = P extends Packs<infer K> ? K : never;
/** The names that are in more than one of them. */
type Twice<List extends readonly Packs[]> = List extends readonly [
  infer First,
  ...infer Rest extends readonly Packs[],
]
  ? (NamesOf<First> & NamesOf<Rest[number]>) | Twice<Rest>
  : never;
/** What is wrong with such a list: what of a message is in no part of it, and what is in two. */
export type Wrong<List extends readonly Packs[]> =
  | Exclude<keyof Near, NamesOf<List[number]>>
  | Twice<List>;
/** The compiler says here what somebody forgot in a list, or put in it twice: a name that is missing in `{}`. */
const whole = <List extends readonly Tells[]>(
  list: List,
  _wrong: Record<Wrong<List>, never>,
): readonly Tells[] => list;
export const PARTS = whole(LIST, {});
export const GATHERING = whole(GATHERS, {});

/** Those that do all of it themselves. */
export const FEATURES = PARTS.filter((part): part is WirePart => "hear" in part);

/** All that one player has to know now. */
export function gathers(host: Host, v: Visitor, around: Around): Near {
  const near = {} as Near;
  for (const part of GATHERING) part.near(host, v, near, around);
  around.forgets();
  return near;
}

/**
 * The message for one player, stretch by stretch. A list by hand: nothing adds itself. What can be in it: `part.ts`.
 *
 * **The order is the order of the bytes,** so it is a part of the wire. Nothing in here ever changes places. The first one says where the
 * player is, and all others measure from there. Each may fill the message up to its own share, so what matters most comes early.
 *
 * **A feature that moves takes the place of its own line,** whatever the others did already: `today("race")` becomes `RACES`, a
 * `WirePart`. Until then only its bytes are here, out of `wire/`, and `near` in `city.ts` and `hear` in `mirror.ts` do the rest by name.
 *
 * Those two walk the features in here as well, at their end. That is right for what a player only sees. It is not for what moves: cars,
 * people, the traffic, rafts, oil, and what lies on a deck. Numbers are given out in the order of `near`, and a page takes the traffic in
 * before the cars that came out of it. Neither is the order of the bytes, so those stay named calls until they get an order of their own.
 */
import type { Host, WirePart } from "./part";
import type { Visitor } from "./visitor";
import type { Pieces } from "./wire";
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
 * A stretch that `wire.ts` still packs and reads, by its name there. Taken from that file itself it would be a circle. Only the race: when
 * that is a feature, this goes, and so do `Pieces`, `PACKS` and `READS` in `wire.ts`.
 */
interface Today<P extends keyof Pieces = keyof Pieces> {
  readonly today: P;
}
const today = <P extends keyof Pieces>(piece: P): Today<P> => ({ today: piece });
export type Part = Packs | Today;

const LIST = [
  PLAYER,
  LAW,
  TABLE,
  JOB,
  today("race"),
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
] as const satisfies readonly Part[];

/** What a part is about, by its names in `Near`. */
type NamesOf<P> =
  P extends Today<infer Piece>
    ? keyof Parameters<Pieces[Piece]>[1]
    : P extends Packs<infer K>
      ? K
      : never;
/** What of a message is in no part of such a list. */
export type LeftOut<List extends readonly Part[]> = Exclude<keyof Near, NamesOf<List[number]>>;
/** The compiler says here what somebody took out of the list and did not put back: a name that is missing in `{}`. */
const whole = <List extends readonly Part[]>(
  list: List,
  _leftOut: Record<LeftOut<List>, never>,
): readonly Part[] => list;
export const PARTS = whole(LIST, {});

/** Those that do all of it themselves. */
export const FEATURES = PARTS.filter((part): part is WirePart => "near" in part);
type Told<P> = P extends WirePart<infer K> ? K : never;
/** What `near` in `city.ts` still says by name: everything, but for what the features in the list fill in. */
export type ByName = Omit<Near, Told<(typeof LIST)[number]>>;

/** The rest of what one player has to know. */
export function withFeatures(host: Host, v: Visitor, near: ByName): Near {
  for (const part of FEATURES) part.near(host, v, near as Near);
  return near as Near;
}

/**
 * What features keep in the head of a round. Lists by hand: nothing adds itself. What a part is: `roundpart.ts`.
 *
 * **There are two orders, and they are not the same.** `KEPT` is how the fields stand in the head, and so in every save. `STEPS` is who does
 * something first in a tick: they throw the same dice one after the other, and some pay out of the same wallet. Neither of them ever
 * changes, and whoever moves a feature leaves its lines where they are. `roundparts.test.ts` has both written out.
 *
 * The compiler says here what somebody forgot: a field of the head without a part, and a part that does something in a tick and is not in
 * `STEPS`. As names that are missing in `{}`.
 */
import type { Bag } from "./checks";
import type { Head, HeadParts } from "./head";
import { GARAGE } from "./round/garage";
import type { RoundPart, Tick } from "./roundpart";
import type { TownEvent } from "./wire/events";

const KEEPS = [
  // Each on a line of its own, so two features that come at the same time do not change the same one.
  GARAGE,
] as const;
const DOES = [
  // The same.
  GARAGE,
] as const;

type Some = readonly { readonly name: keyof HeadParts }[];
type NamesIn<List extends Some> = List[number]["name"];
/** The names that are in there more than once. */
type Twice<List extends Some> = List extends readonly [infer First, ...infer Rest extends Some]
  ? (First extends Some[number] ? Extract<First["name"], NamesIn<Rest>> : never) | Twice<Rest>
  : never;
/** Of a list the names of those that have something to do in a tick. */
type Busy<List extends Some> = Extract<
  List[number],
  { steps: unknown } | { dusk: unknown } | { dawn: unknown }
>["name"];
/** What is wrong with the first list: the fields that no part keeps, and those that two of them do. */
export type WrongIn<List extends Some> = Exclude<keyof HeadParts, NamesIn<List>> | Twice<List>;
/** What is wrong with the second one: who does something and is not in there, and who is in there without doing anything, or twice. */
export type WrongAmong<List extends Some, Kept extends Some> =
  | Exclude<Busy<Kept>, NamesIn<List>>
  | Exclude<NamesIn<List>, Busy<Kept>>
  | Twice<List>;

const whole = <List extends Some>(list: List, _wrong: Record<WrongIn<List>, never>) =>
  list as unknown as readonly RoundPart[];
const busy = <List extends Some>(
  list: List,
  _wrong: Record<WrongAmong<List, typeof KEEPS>, never>,
) => list as unknown as readonly RoundPart[];

/** All of them, in the order of the fields in the head. */
export const KEPT = whole(KEEPS, {});
/** Those that do something in a tick, in the order in which they do it. */
export const STEPS = busy(DOES, {});

/** Something for every field of the head that a part keeps, in the order of the save. */
function each(what: (part: RoundPart) => HeadParts[keyof HeadParts]): HeadParts {
  return Object.fromEntries(KEPT.map((part) => [part.name, what(part)])) as unknown as HeadParts;
}
/** What a new round begins with. */
export const newParts = (): HeadParts => each((part) => part.begins());
/** What a save has of all of them. A field that is not in there is of before that feature: then it begins. */
export const readParts = (raw: Bag): HeadParts =>
  each((part) => {
    const own = raw[part.name];
    return own === undefined ? part.begins() : part.reads(own);
  });
/** What goes along to another city: only of those that do not go as they are. */
export function travelled(head: Head): Partial<HeadParts> {
  const those = KEPT.filter((part) => part.travels);
  return Object.fromEntries(those.map((part) => [part.name, part.travels?.(head[part.name])]));
}

const named = new Map<string, RoundPart>(KEPT.map((part) => [part.name, part]));
/** News for one of them, on every device. False: it is about something else. */
export function hearsPart(head: Head, news: TownEvent): boolean {
  const part = named.get(news.k);
  // The part with that name takes that news. TypeScript only knows that when it knows which one it is.
  if (part) Object.assign(head, { [part.name]: part.hears(head[part.name], news as never) });
  return part !== undefined;
}

export const duskFalls = (head: Head, ctx: Tick) => {
  for (const part of STEPS) part.dusk?.(head, ctx);
};
export const dayBreaks = (head: Head, ctx: Tick) => {
  for (const part of STEPS) part.dawn?.(head, ctx);
};
export const partsStep = (head: Head, ctx: Tick) => {
  for (const part of STEPS) part.steps?.(head, ctx);
};

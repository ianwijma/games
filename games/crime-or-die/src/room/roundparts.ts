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
import { WANTED } from "../features/dealers/round";
import { GARAGE } from "../features/garages/round";
import { HITS } from "../features/hitlist/round";
import { JOBS } from "../features/jobs/round";
import type { Town } from "../play/town";
import type { Bag } from "./checks";
import type { LiveCity } from "./city";
import type { Head, HeadParts } from "./head";
import type { PageTown } from "./pagetown";
import type { RoundPart, Tick } from "./roundpart";
import type { Twice } from "./table";
import type { TownEvent } from "./wire/events";

const KEEPS = [
  // Each on a line of its own, so two features that come at the same time do not change the same one.
  JOBS,
  GARAGE,
  WANTED,
  HITS,
] as const;
const DOES = [
  // Not the order above: see the top. The jobs come last here.
  GARAGE,
  WANTED,
  HITS,
  JOBS,
] as const;

type Parts = readonly { readonly name: keyof HeadParts }[];
type NamesOf<List extends Parts> = List[number]["name"];
/** The parts that are in there more than once. */
type Again<List extends Parts> = List extends readonly [infer First, ...infer Rest extends Parts]
  ? (First extends Parts[number] ? Extract<First["name"], NamesOf<Rest>> : never) | Again<Rest>
  : never;
/** Of a list the names of those that have something to do in a tick. */
type Busy<List extends Parts> = Extract<
  List[number],
  { steps: unknown } | { dusk: unknown } | { dawn: unknown }
>["name"];
/** A part with something in it that is only there maybe: it was written as `: RoundPart<…>`, so nobody knows what it does. */
type Vague<Part> = Part extends { readonly name: infer Name extends string }
  ? true extends { [K in keyof Part]-?: object extends Pick<Part, K> ? true : never }[keyof Part]
    ? `${Name}: write it with satisfies`
    : never
  : never;
/** What the `steps` of a part reckons with from one tick to the next. One that takes nothing there is fine with anything. */
type Wants<Part> = Part extends { steps(...given: infer Given): void }
  ? Given extends [unknown, unknown, infer Memory]
    ? Memory
    : unknown
  : unknown;
/** A part that takes in `steps` what it does not remember: what it reckons with is not there. Or what it remembers is no object to write in. */
type Forgetful<Part> = Part extends { readonly name: infer Name extends string }
  ? Part extends { remembers(): infer Memory }
    ? Memory extends object
      ? Memory extends Wants<Part>
        ? never
        : `${Name}: its steps takes something else than it remembers`
      : `${Name}: what it remembers has to be an object`
    : unknown extends Wants<Part>
      ? never
      : `${Name}: it has no remembers`
  : never;
/** What is wrong with the first list: the fields that no part keeps, those that two of them do, and what is wrong with a part itself. */
export type WrongIn<List extends Parts> =
  | Exclude<keyof HeadParts, NamesOf<List>>
  | Again<List>
  | Vague<List[number]>
  | Forgetful<List[number]>;
/** What is wrong with the second one: who does something and is not in there, and who is in there without doing anything, or twice. */
export type WrongAmong<List extends Parts, Kept extends Parts> =
  | Exclude<Busy<Kept>, NamesOf<List>>
  | Exclude<NamesOf<List>, Busy<Kept>>
  | Again<List>;

const whole = <List extends Parts>(list: List, _wrong: Record<WrongIn<List>, never>) =>
  list as unknown as readonly RoundPart[];
const busy = <List extends Parts>(
  list: List,
  _wrong: Record<WrongAmong<List, typeof KEEPS>, never>,
) => list as unknown as readonly RoundPart[];

/** All of them, in the order of the fields in the head. */
export const KEPT = whole(KEEPS, {});
/** Those that do something in a tick, in the order in which they do it. */
export const STEPS = busy(DOES, {});

/** Something of these parts, each under its name and in the order of the save. */
const each = (parts: readonly RoundPart[], what: (part: RoundPart) => unknown) =>
  Object.fromEntries(parts.map((part) => [part.name, what(part)]));

/** What a new round begins with. */
export const newParts = () => each(KEPT, (part) => part.begins()) as unknown as HeadParts;
/** What a save has of all of them. A field that is not in there is of before that feature: then it begins. */
export const readParts = (raw: Bag) =>
  each(KEPT, (part) => {
    const own = raw[part.name];
    return own === undefined ? part.begins() : part.reads(own);
  }) as unknown as HeadParts;

/** What is another one when people sit on other seats. The rest stays as it is. */
export const reseated = (head: Head, seats: ReadonlyMap<string, string>): Partial<HeadParts> => {
  const sitting = KEPT.filter((part) => part.reseats);
  return each(sitting, (part) => part.reseats?.(head[part.name], seats));
};
/** What is another one in another city. */
export const travelled = (head: Head): Partial<HeadParts> => {
  const staying = KEPT.filter((part) => part.travels);
  return each(staying, (part) => part.travels?.(head[part.name], head));
};

/** News for one of them, on every device. False: it is about something else. */
export function hearsPart(head: Head, news: TownEvent): boolean {
  const part = KEPT.find(({ name }) => name === news.k);
  // The part with that name takes that news. TypeScript only knows that when it knows which one it is.
  if (part) Object.assign(head, { [part.name]: part.hears(head[part.name], news as never) });
  return part !== undefined;
}

/** What the town of the owner's device hears of them, and that of a page. */
export function partsTell(town: Town, head: Head) {
  for (const part of KEPT) part.tells?.(town, head[part.name], head);
}
/** What only that of a page hears. */
export function partsShow(page: PageTown, head: Head, me: string) {
  for (const part of KEPT) part.shows?.(page, head[part.name], me);
}

/** What each of them remembers. One that remembers nothing has no names in there. */
type Remembered<List extends readonly unknown[]> = {
  readonly [I in keyof List]: List[I] extends { remembers(): infer Memory extends object }
    ? Memory
    : object;
};
type Together<All> = (All extends unknown ? (one: All) => void : never) extends (
  all: infer One,
) => void
  ? One
  : never;
/** What the owner's device remembers of all of them: their names stand beside each other, and beside those of `Scratch` in `game.ts`. */
export type Memories = Together<Remembered<typeof KEEPS>[number]>;
/** The names that two of them use for what they remember. Then one of them would write in that of the other. */
export type TwiceRemembered<List extends readonly unknown[]> = Twice<Remembered<List>>;

const remembers = (_twice: Record<TwiceRemembered<typeof KEEPS>, never>) => (): Memories =>
  Object.assign({}, ...KEPT.map((part) => part.remembers?.()));
export const newMemories = remembers({});

export function roundOpens(head: Head, city: LiveCity) {
  for (const part of KEPT) part.opens?.(head[part.name], city);
}
export function duskFalls(head: Head, ctx: Tick) {
  for (const part of STEPS) part.dusk?.(head, ctx);
}
export function dayBreaks(head: Head, ctx: Tick) {
  for (const part of STEPS) part.dawn?.(head, ctx);
}
export function partsStep(head: Head, ctx: Tick, memories: Memories) {
  for (const part of STEPS) part.steps?.(head, ctx, memories);
}

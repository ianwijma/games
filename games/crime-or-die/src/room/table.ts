/**
 * For a table that is put together out of what features bring: one object from each, with some of its names. Only types. With these the
 * compiler says what is wrong with such a list, as names that are missing in `{}`: see `handlers.ts`, that did it first, and `acts.ts`.
 */
export type Some = readonly object[];
/** Every name in any of these. */
export type NamesIn<List extends Some> = { [I in keyof List]: keyof List[I] }[number];
/** The names that are in more than one of them. */
export type Twice<List extends Some> = List extends readonly [
  infer First,
  ...infer Rest extends Some,
]
  ? (keyof First & NamesIn<Rest>) | Twice<Rest>
  : never;
/** Of all these names the ones that nobody brings, and those that two of them do. */
export type WrongFor<Names extends PropertyKey, List extends Some> =
  | Exclude<Names, NamesIn<List>>
  | Twice<List>;

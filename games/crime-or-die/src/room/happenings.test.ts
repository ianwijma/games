/**
 * The list of what a page does with everything that can happen, and what the compiler says about it. What each of them does: the tests of
 * what it is about, `pageevents.test.ts` first.
 */
import { expect, test, vi } from "vitest";
import type { Happenings } from "./happening";
import { HAPPENINGS, happened, type WrongHappenings } from "./happenings";
import type { ThisPage } from "./mirror/piece";
import type { TownEvent } from "./wire/events";

/** Everything that a page does something with today. A new one need not be in here: the compiler says it when nobody takes it. */
const DOES = [
  ...["bill", "blow", "boom", "burn", "caller", "fled", "gain", "got", "haul", "hit", "holdup"],
  ...["inside", "ram", "see", "shell", "shot", "stats", "took"],
];

test("what a page does something with", () => {
  expect(Object.keys(HAPPENINGS)).toEqual(expect.arrayContaining(DOES));
});

test("nothing happens with what the head has, with what only the screen says, and with what nobody knows", () => {
  // Whoever touches anything of the page falls over it.
  const page = new Proxy({}, { get: () => expect.unreachable() }) as unknown as ThisPage;
  const quiet = ["city", "who", "left", "rules", "mood", "run", "jobs", "garage", "wanted", "hits"];
  for (const k of [...quiet, "banked", "wish", "till", "constructor", "toString", "nothing"]) {
    expect(() => happened(page, { k } as unknown as TownEvent, "ann"), k).not.toThrow();
  }
});

test("each gets the page, the event itself, and who plays there", () => {
  const spy = vi.spyOn(HAPPENINGS as Happenings<ThisPage>, "burn").mockImplementation(() => {});
  try {
    const [page, e] = [{} as ThisPage, { k: "burn", to: "bo", much: 1 } as TownEvent];
    happened(page, e, "ann");
    happened(page, e, null);
    expect(spy.mock.calls).toEqual([
      [page, e, "ann"],
      [page, e, null],
    ]);
  } finally {
    spy.mockRestore();
  }
});

test("the list does not compile when nobody takes an event, two of them do, or it is quiet and somebody takes it", () => {
  type Quiet = Exclude<TownEvent["k"], "blow" | "burn">;
  type Blow = { blow: unknown };
  type Burn = { burn: unknown };
  // @ts-expect-error: nobody does anything with a burn. When this line is an error, nobody is told any more what they forgot.
  const forgot: Record<WrongHappenings<readonly [Blow], Quiet>, never> = {};
  // @ts-expect-error: only the last one of the two would do something.
  const twice: Record<WrongHappenings<readonly [Blow, Burn, Blow], Quiet>, never> = {};
  // @ts-expect-error: it stands with those that do nothing, and it does something.
  const loud: Record<WrongHappenings<readonly [Blow, Burn], Quiet | "burn">, never> = {};
  const whole: Record<WrongHappenings<readonly [Blow, Burn], Quiet>, never> = {};
  expect([forgot, twice, loud, whole]).toEqual([{}, {}, {}, {}]);
});

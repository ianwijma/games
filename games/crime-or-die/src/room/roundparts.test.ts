/**
 * The two lists of what features keep in the head of a round, and what the compiler says about them. What each part does in a round:
 * `garageround.test.ts`. The whole save with the order of all its fields: `saveround.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import type { Head } from "./head";
import {
  dayBreaks,
  duskFalls,
  hearsPart,
  KEPT,
  partsStep,
  readParts,
  STEPS,
  travelled,
  type WrongAmong,
  type WrongIn,
} from "./roundparts";
import { TestDay } from "./testday";

const names = (list: readonly { name: string }[]) => list.map((part) => part.name);

describe("the two orders", () => {
  /** That of the fields in the head, and so in every save that people have. Whoever changes this changes those. */
  test("of the fields", () => {
    expect(names(KEPT)).toEqual(["garage"]);
  });

  /** That of the dice: who comes first in a tick throws first, and pays first. It is not the one above. */
  test("of a tick", () => {
    expect(names(STEPS)).toEqual(["garage"]);
  });
});

describe("the lists do not compile", () => {
  type Garage = { name: "garage"; steps: unknown };
  type Quiet = { name: "garage" };

  test("when a field of the head has no part, or two of them", () => {
    // @ts-expect-error: nobody keeps the garage. When this line is an error, nobody is told any more what they forgot.
    const forgot: Record<WrongIn<readonly []>, never> = {};
    // @ts-expect-error: two of them keep the garage, and only the last one would be asked.
    const twice: Record<WrongIn<readonly [Garage, Garage]>, never> = {};
    const whole: Record<WrongIn<readonly [Garage]>, never> = {};
    expect([forgot, twice, whole]).toEqual([{}, {}, {}]);
  });

  test("when a part does something in a tick and is not in the list for that, or is in there twice or for nothing", () => {
    type Kept = readonly [Garage];
    // @ts-expect-error: the garage has steps, and nobody would take them.
    const forgot: Record<WrongAmong<readonly [], Kept>, never> = {};
    // @ts-expect-error: it would take each step twice.
    const twice: Record<WrongAmong<readonly [Garage, Garage], Kept>, never> = {};
    // @ts-expect-error: it has nothing to do in a tick.
    const idle: Record<WrongAmong<readonly [Quiet], readonly [Quiet]>, never> = {};
    const whole: Record<WrongAmong<readonly [Garage], Kept>, never> = {};
    const quiet: Record<WrongAmong<readonly [], readonly [Quiet]>, never> = {};
    expect([forgot, twice, idle, whole, quiet]).toEqual([{}, {}, {}, {}, {}]);
  });

  test("for each of what a part can do in a tick", () => {
    // @ts-expect-error: nobody would tell it that the evening is there.
    const dusk: Record<WrongAmong<[], [{ name: "garage"; dusk: unknown }]>, never> = {};
    // @ts-expect-error: nor that it is morning.
    const dawn: Record<WrongAmong<[], [{ name: "garage"; dawn: unknown }]>, never> = {};
    expect([dusk, dawn]).toEqual([{}, {}]);
  });
});

describe("every part", () => {
  test("is asked as itself, so it can use what it has", () => {
    const { head, live } = new TestDay();
    const own = [...KEPT];
    const asked: string[] = [];
    // A part that has something of its own, and does not get it when somebody takes the function out of it.
    const spies = own.flatMap((part) =>
      (["begins", "reads", "hears", "travels", "dusk", "dawn", "steps"] as const).flatMap(
        (what) => {
          if (!part[what]) return [];
          return vi.spyOn(part, what as "begins").mockImplementation(function (this: unknown) {
            expect(this).toBe(part);
            asked.push(`${part.name} ${what}`);
            return head[part.name];
          });
        },
      ),
    );
    try {
      const ctx = { world: live } as never;
      readParts({});
      readParts(Object.fromEntries(own.map(({ name }) => [name, "something"])));
      for (const { name } of own) hearsPart(head, { k: name } as never);
      travelled(head);
      for (const tells of [duskFalls, dayBreaks, partsStep]) tells(head, ctx);
    } finally {
      for (const spy of spies) spy.mockRestore();
    }
    const all = own.flatMap((part) => {
      return ["begins", "reads", "hears", "travels", "dusk", "dawn", "steps"]
        .filter((what) => what in part)
        .map((what) => `${part.name} ${what}`);
    });
    expect(asked.sort()).toEqual(all.sort());
  });

  test("begins anew for every round: what one of them changes the next one does not have", () => {
    for (const part of KEPT) {
      const [one, other] = [part.begins(), part.begins()];
      expect(one).toEqual(other);
      if (Object.keys(one).length === 0) expect(one, part.name).not.toBe(other);
    }
  });
});

test("news that is about no part is left for the game", () => {
  const { head } = new TestDay();
  const before = JSON.stringify(head);
  for (const k of ["run", "left", "constructor", "__proto__"]) {
    expect(hearsPart(head as Head, { k } as never), k).toBe(false);
  }
  expect(JSON.stringify(head)).toBe(before);
});

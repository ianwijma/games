/**
 * The two lists of what features keep in the head of a round, and what the compiler says about them. What each part does in a round:
 * `garageround.test.ts`, and `round.test.ts` in `features/dealers/`, `features/hitlist/` and `features/jobs/`. The whole save with the order of
 * all its fields: `saveround.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import type { GARAGE } from "../features/garages/round";
import type { Head, HeadParts } from "./head";
import type { RoundPart, Tick } from "./roundpart";
import {
  dayBreaks,
  duskFalls,
  hearsPart,
  KEPT,
  newMemories,
  newParts,
  partsShow,
  partsStep,
  partsTell,
  readParts,
  reseated,
  roundOpens,
  STEPS,
  type TwiceRemembered,
  travelled,
  type WrongAmong,
  type WrongIn,
} from "./roundparts";
import { about, kindsOf, TestDay } from "./testday";

const names = (list: readonly { name: string }[]) => list.map((part) => part.name);

describe("the two orders", () => {
  /** That of the fields in the head, and so in every save that people have. Whoever changes this changes those. */
  test("of the fields", () => {
    expect(names(KEPT)).toEqual(["jobs", "garage", "wanted", "hits"]);
  });

  /** That of the dice: who comes first in a tick throws first, and pays first. It is not the one above, and it is not wrong. */
  test("of a tick", () => {
    expect(names(STEPS)).toEqual(["garage", "wanted", "hits", "jobs"]);
  });

  test("two that throw in the same tick: first the colour of the car that somebody buys, then where a wanted one is hidden", () => {
    const day = new TestDay({ mode: "quota" });
    day.live.hides = () => ({ colour: [1, 2, 3], x: 1, y: 2, area: "A" });
    day.live.hidden = (k) => (k === 0 ? null : ({} as never));
    day.begins();
    day.run.wallet = 5000;
    day.ticks = 2;
    day.live.deals.push({ by: "bo", place: 0, deal: { what: "buy", stock: 0 } });
    day.live.deals.push({ by: "ann", place: 1, deal: { what: "buy", stock: 0 } });
    const events = day.goes();
    const [colours, , islands] = day.sides;
    expect(day.sides).toEqual([colours, colours, islands]);
    expect([colours === islands, islands]).toEqual([false, 2]);
    // Each deal is paid before the next one, and all of the garage comes before the cars that somebody wants.
    expect(day.run.wallet).toBe(5000 - 2 * 1200);
    expect(kindsOf(about(events, "run", "garage", "wanted", "hits"))).toEqual([
      ...["run", "run", "garage", "wanted", "hits"],
    ]);
  });
});

describe("the lists do not compile", () => {
  type Garage = { name: "garage"; steps: unknown };
  type Quiet = { name: "garage" };
  type Others = { name: Exclude<keyof HeadParts, "garage"> };

  test("when a field of the head has no part, or two of them", () => {
    // @ts-expect-error: nobody keeps the garage. When this line is an error, nobody is told any more what they forgot.
    const forgot: Record<WrongIn<readonly [Others]>, never> = {};
    // @ts-expect-error: two of them keep the garage, and only the last one would be asked.
    const twice: Record<WrongIn<readonly [Garage, Others, Garage]>, never> = {};
    const whole: Record<WrongIn<readonly [Garage, Others]>, never> = {};
    expect([forgot, twice, whole]).toEqual([{}, {}, {}]);
  });

  test("when a part does not say what it does: `satisfies` keeps that, and a type before the `=` does not", () => {
    // @ts-expect-error: whether it has steps nobody knows, so nobody would miss it in the list of a tick.
    const vague: Record<WrongIn<readonly [RoundPart<"garage">, Others]>, never> = {};
    const said: Record<WrongIn<readonly [typeof GARAGE, Others]>, never> = {};
    expect([vague, said]).toEqual([{}, {}]);
  });

  test("when a part steps with something that it does not remember, or that nobody can write in", () => {
    type Steps = (head: Head, ctx: Tick, memory: { empty: number }) => void;
    type Forgot = { name: "garage"; steps: Steps };
    // @ts-expect-error: there is no `empty`, so all that it reckons with it is no number.
    const forgot: Record<WrongIn<readonly [Forgot, Others]>, never> = {};
    type Loose = { name: "garage"; steps: Steps; remembers: () => number };
    // @ts-expect-error: a number stays what it was, whatever `steps` makes of it.
    const loose: Record<WrongIn<readonly [Loose, Others]>, never> = {};
    type Odd = { name: "garage"; steps: Steps; remembers: () => { odd: number } };
    // @ts-expect-error: it remembers something, and not what `steps` takes.
    const odd: Record<WrongIn<readonly [Odd, Others]>, never> = {};
    type Knows = { name: "garage"; steps: Steps; remembers: () => { empty: number } };
    const knows: Record<WrongIn<readonly [Knows, Others]>, never> = {};
    type Needs = { name: "garage"; steps: (head: Head, ctx: Tick) => void };
    const needs: Record<WrongIn<readonly [Needs, Others]>, never> = {};
    expect([forgot, loose, odd, knows, needs]).toEqual([{}, {}, {}, {}, {}]);
  });

  test("also when a part is written as the guide says it, without what it remembers in its type", () => {
    const FARM = {
      name: "garage",
      ...{ begins: () => [], reads: () => [], hears: () => [] },
      remembers: () => ({ odd: 0 }),
      steps(_head: Head, _ctx: Tick, memory: { empty: number }) {
        memory.empty++;
      },
    } satisfies RoundPart<"garage">;
    // @ts-expect-error: `satisfies` lets this through, because it does not know what a part remembers. The list does not.
    const wrong: Record<WrongIn<readonly [typeof FARM, Others]>, never> = {};
    expect([wrong, FARM.remembers()]).toEqual([{}, { odd: 0 }]);
  });

  test("when a part does something in a tick and is not in the list for that, or is in there twice or for nothing", () => {
    type Kept = readonly [Garage, Others];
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

/** Everything that a part can have. A new one here is one that `is asked as itself` has to call. */
const ALL = {
  ...{ begins: 0, reads: 0, hears: 0, reseats: 0, travels: 0 },
  ...{ tells: 0, shows: 0, opens: 0, dusk: 0, dawn: 0, remembers: 0, steps: 0 },
} satisfies Record<Exclude<keyof RoundPart, "name">, 0>;
const WHAT = Object.keys(ALL) as (keyof typeof ALL)[];

describe("every part", () => {
  test("is asked as itself, so it can use what it has", () => {
    const { head, live } = new TestDay();
    const asked: string[] = [];
    // A part that has something of its own does not get it when somebody takes the function out of it.
    const spies = KEPT.flatMap((part) =>
      WHAT.filter((what) => what in part).map((what) =>
        vi.spyOn(part, what as "begins").mockImplementation(function (this: unknown) {
          expect(this).toBe(part);
          asked.push(`${part.name} ${what}`);
          return (what === "remembers" ? {} : head[part.name]) as never;
        }),
      ),
    );
    try {
      const ctx = { world: live } as never;
      readParts({});
      readParts(Object.fromEntries(KEPT.map(({ name }) => [name, "something"])));
      for (const { name } of KEPT) hearsPart(head, { k: name } as never);
      reseated(head, new Map());
      travelled(head);
      partsTell(live.town, head);
      partsShow(live.town as never, head, "ann");
      roundOpens(head, live);
      for (const tells of [duskFalls, dayBreaks]) tells(head, ctx);
      partsStep(head, ctx, newMemories());
    } finally {
      for (const spy of spies) spy.mockRestore();
    }
    const all = KEPT.flatMap((part) =>
      WHAT.filter((what) => what in part).map((what) => `${part.name} ${what}`),
    );
    expect(asked.sort()).toEqual(all.sort());
  });

  test("begins anew for every round: what one of them changes the next one does not have", () => {
    const before = structuredClone(newParts());
    const day = new TestDay();
    day.live.hides = () => ({ colour: [1, 2, 3], x: 1, y: 2, area: "A" });
    day.live.hidden = () => ({}) as never;
    day.arrives();
    day.goes(2);
    day.guest("bo").money = 9000;
    day.live.deals.push({ by: "bo", place: 0, deal: { what: "buy", stock: 0 } });
    Object.assign(day.live.town.systems.jobs, { fresh: true, done: ["slow-money"] });
    day.goes(4);
    // Something happened to each of these four.
    for (const name of ["jobs", "garage", "wanted", "hits"] as const) {
      expect(day.head[name], name).not.toEqual(before[name]);
    }
    expect(newParts()).toEqual(before);
    // A list to buy in and one to add to are never the same one in two rounds.
    const [one, other] = [newParts(), newParts()];
    expect([one.garage === other.garage, one.hits === other.hits]).toEqual([false, false]);
  });

  test("gets what they remember, and writes in that. Another round remembers nothing", () => {
    const [one, other] = [newMemories(), newMemories()];
    expect(one).toMatchObject({ empty: 0 });
    expect(other).toEqual(one);
    expect(other).not.toBe(one);
    const heard: unknown[] = [];
    const spies = STEPS.map((part) =>
      vi.spyOn(part as Required<RoundPart>, "steps").mockImplementation((_head, _ctx, memory) => {
        expect(memory).toBe(one);
        heard.push(part.name);
      }),
    );
    try {
      partsStep({} as never, {} as never, one);
    } finally {
      for (const spy of spies) spy.mockRestore();
    }
    expect(heard).toEqual(names(STEPS));
  });

  /** A scene has all of it in its fingerprint, by its name in here: another name or another place is another fingerprint. */
  test("remembers it in the scratch itself, beside what the game has there", () => {
    const own = ["forced", "leavers", "next", "ready", "seats", "standers", "told"];
    const { scratch } = new TestDay();
    expect(scratch).toHaveProperty("empty", 0);
    expect(Object.keys(scratch).sort()).toEqual([...own, ...Object.keys(newMemories())].sort());
  });

  test("does not compile when two of them remember something under one name", () => {
    type Empty = { remembers(): { empty: number } };
    type Full = { remembers(): { full: boolean } };
    // @ts-expect-error: one would write in what the other one remembers.
    const twice: Record<TwiceRemembered<[Empty, Full, object, Empty]>, never> = {};
    const apart: Record<TwiceRemembered<[Empty, object, Full]>, never> = {};
    expect([twice, apart]).toEqual([{}, {}]);
  });
});

test("news that is about no part is left for the game", () => {
  const { head } = new TestDay();
  const before = JSON.stringify(head);
  for (const k of ["run", "left", "constructor", "__proto__"]) {
    expect(hearsPart(head, { k } as never), k).toBe(false);
  }
  expect(JSON.stringify(head)).toBe(before);
});

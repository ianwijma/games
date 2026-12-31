/** What the compiler says about the table of reports. What each handler does: `hear.test.ts`. */
import { afterEach, expect, test, vi } from "vitest";
import type { Handlers } from "./handler";
import { HANDLERS, type Wrong } from "./handlers";
import { inner, open } from "./testreports";
import { REPORTS } from "./testsays";
import { NEUTRAL, parseControls, type Report } from "./wire";

afterEach(() => {
  vi.restoreAllMocks();
});

test("the table does not compile when nobody hears a report, or when two do", () => {
  type Others = Omit<Handlers, "race" | "moor">;
  type Race = Pick<Handlers, "race">;
  type Moor = Pick<Handlers, "moor">;
  // @ts-expect-error: nobody hears the race. When this line is an error, nobody is told any more what they forgot.
  const forgot: Record<Wrong<readonly [Others, Moor]>, never> = {};
  // @ts-expect-error: two of them hear the race, and only the last one would be asked.
  const twice: Record<Wrong<readonly [Others, Race, Moor, Race]>, never> = {};
  const whole: Record<Wrong<readonly [Others, Race, Moor]>, never> = {};
  expect([forgot, twice, whole]).toEqual([{}, {}, {}]);
});

test("a handler that has the name of no report does not compile, nor one that reads what is not in it", () => {
  const own = {
    // @ts-expect-error: there is no such report.
    races() {},
  } satisfies Partial<Handlers>;
  const other = {
    // @ts-expect-error: a report about a race has one number.
    race: (_host, _v, r) => r[2],
  } satisfies Partial<Handlers>;
  expect([own, other]).toHaveLength(2);
});

test("every kind is in the table when the game runs, and nothing else", () => {
  expect(Object.keys(HANDLERS).sort()).toEqual(Object.keys(REPORTS).sort());
  // `race: undefined` compiles.
  const none = Object.entries(HANDLERS).filter(([, hears]) => typeof hears !== "function");
  expect(none).toEqual([]);
});

test.each(["dance", "constructor", "__proto__"])(
  "of a report called %s nothing comes, and the rest of the message is heard",
  (kind) => {
    const { live, town, ann } = open();
    // The wire refuses it, so it goes in behind that.
    const r = [["pay", 12], [kind], ["pay", 13]] as unknown as Report[];
    expect(parseControls({ ...NEUTRAL, r })).toBeNull();
    inner(live).take(ann, { ...NEUTRAL, n: 1, r });
    expect([ann.money, ann.done, town.by]).toEqual([250 - 12 - 13, 3, null]);
  },
);

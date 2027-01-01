/**
 * What you hear of a day: that the quota is in, and the bell when it is almost over. Where it stands between the other sounds is in
 * `sound/order.test.ts`.
 */
import { describe, expect, test } from "vitest";
import type { DayNow } from "../../play/daynow";
import type { Hearing } from "../../sound/part";
import { bells } from "./sound";

/** Somebody who listens: gives what they hear of each moment. */
function somebody() {
  const ear = bells();
  const heard: string[] = [];
  const out = { play: (name: string) => heard.push(name) };
  return (day: DayNow | null): string[] => {
    ear.listen({ day, out } as unknown as Hearing);
    return heard.splice(0);
  };
}
const day = (left: number | null, banked = 0, more: Partial<DayNow> = {}): DayNow => ({
  ...{ day: 1, left, banked, quota: 5000 },
  ...more,
});

describe("the bell", () => {
  test("rings at two minutes, at half a minute and at ten seconds, each once", () => {
    const hears = somebody();
    for (const [left, sound] of [
      [130, []],
      [120.1, []],
      [120, ["bong"]],
      [119.9, []],
      [30.1, []],
      [29.9, ["bong"]],
      [29, []],
      [10.1, []],
      [10, ["bong"]],
      [9, []],
      [0, []],
    ] as const) {
      expect(hears(day(left)), `${left}`).toEqual(sound);
    }
  });
  test("once for a jump over two of them, and again when a cheat puts the clock back", () => {
    const hears = somebody();
    hears(day(200));
    expect(hears(day(15))).toEqual(["bong"]);
    expect(hears(day(130))).toEqual([]);
    expect(hears(day(119))).toEqual(["bong"]);
  });
});

describe("the quota is in", () => {
  test("once, with the last dollar of it, and not for more", () => {
    const hears = somebody();
    expect(hears(day(300, 4999))).toEqual([]);
    expect(hears(day(299, 5000))).toEqual(["quota"]);
    expect(hears(day(298, 9000))).toEqual([]);
  });
  test("a friend comes in, so it is not there any more. Then the second time counts too", () => {
    const hears = somebody();
    hears(day(300, 0));
    hears(day(299, 5000));
    expect(hears(day(298, 5000, { quota: 6250 }))).toEqual([]);
    expect(hears(day(297, 6250, { quota: 6250 }))).toEqual(["quota"]);
  });
  test("at the same moment as the bell: first the quota", () => {
    const hears = somebody();
    hears(day(121, 0));
    expect(hears(day(120, 5000))).toEqual(["quota", "bong"]);
  });
});

test("what was so when they came in is no news, and neither is the morning of the second day", () => {
  const hears = somebody();
  expect(hears(day(100, 6000))).toEqual([]);
  expect(hears(day(99, 6000))).toEqual([]);
  // At night there is no clock. Then the next day begins, and they come in when it is nearly over already.
  expect(hears(day(null, 6000))).toEqual([]);
  expect(hears(day(25, 7000, { day: 2 }))).toEqual([]);
  expect(hears(day(9, 7000, { day: 2 }))).toEqual(["bong"]);
  // Who roams free has no day at all.
  expect(hears(null)).toEqual([]);
  expect(hears(day(5, 9000))).toEqual([]);
});

test("two who listen each hear it for themselves", () => {
  const [ann, bo] = [somebody(), somebody()];
  ann(day(121));
  // Bo comes in between two moments of Ann: what Ann heard last is no news for Bo.
  expect(bo(day(119, 5000))).toEqual([]);
  expect(ann(day(119, 5000))).toEqual(["quota", "bong"]);
  expect(bo(day(30, 5000))).toEqual(["bong"]);
});

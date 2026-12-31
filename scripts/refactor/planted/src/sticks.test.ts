/** Only for the tests of `plant/`, that run this with many mistakes in `sticks.ts`. */
import { beforeAll, describe, expect, test, vi } from "vitest";
import { Sticks } from "./sticks";

test("it runs", () => {
  expect(Sticks.runs(4)).toBe(4);
});
test("it jumps", () => {
  expect(Sticks.jumps(4)).toBe(4);
});
test("it knows how far", () => {
  expect(Sticks.far(2)).toBe(6);
});
test("it asks only once", () => {
  let asked = 0;
  const who = {
    get score() {
      asked++;
      return 2;
    },
  };
  expect([Sticks.asks(who), asked]).toEqual([3, 1]);
});
describe("with one spy for all, and one for each", () => {
  const place = { all: () => 1, own: () => 2 };
  beforeAll(() => {
    vi.spyOn(place, "all").mockReturnValue(3);
  });
  test("it waits one more", () => {
    expect([place.all(), place.own()]).toEqual([3, 2]);
    vi.spyOn(place, "own").mockReturnValue(4);
    expect(Sticks.waits(1)).toBe(2);
  });
});

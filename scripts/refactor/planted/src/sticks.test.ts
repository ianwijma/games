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
/** Somebody who counts how often they are asked. */
const counts = () => ({
  asked: 0,
  get score() {
    this.asked++;
    return 2;
  },
});
test("it asks once at most", () => {
  const who = counts();
  expect([Sticks.keeps(who), who.asked < 2]).toEqual([8, true]);
});
test("it asks only once", () => {
  const who = counts();
  expect([Sticks.asks(who), who.asked]).toEqual([3, 1]);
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

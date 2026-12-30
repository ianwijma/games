import { describe, expect, it } from "vitest";
import { type Dice, newGame } from "./game";
import { CALM, endRun, isBetter, newRun, pushDone, quotaOf, ROUND_CHIPS, timesOf } from "./quota";

const dice = (seed: number): Dice => {
  let state = seed;
  return (n) => {
    state = (state * 1103515245 + 12345) & 0x7fffffff;
    return Math.floor((state / 0x80000000) * n);
  };
};
const start = () => {
  const { game } = newGame(dice(1), { start: 1, token: false, wheel: false });
  game.run = newRun();
  return game;
};

describe("a big push", () => {
  it("counts more times the more chips fall together", () => {
    expect([1, 4, 5, 9, 10, 19, 20, 39, 40, 99].map(timesOf)).toEqual([
      1, 1, 2, 2, 3, 3, 5, 5, 10, 10,
    ]);
    const game = start();
    // Three chips of 5, and then ten of them.
    expect(pushDone(game, [1, 1, 1], dice(1))).toEqual({
      ...{ chips: 3, times: 1, points: 15, round: null },
    });
    expect(pushDone(game, Array(10).fill(1), dice(1))?.points).toBe(150);
    expect(game.run?.points).toBe(165);
  });

  it("is nothing without chips, in the endless game, and when it is over", () => {
    const game = start();
    expect(pushDone(game, [], dice(1))).toBeNull();
    game.run = { round: 1, points: 0, over: true };
    expect(pushDone(game, [4], dice(1))).toBeNull();
    game.run = null;
    expect(pushDone(game, [4], dice(1))).toBeNull();
  });
});

describe("a round", () => {
  it("ends when the quota is there, and the next one is harder and gives new chips", () => {
    const game = start();
    const before = game.rack.length;
    expect(quotaOf(2)).toBeGreaterThan(quotaOf(1));
    if (game.run) game.run.points = quotaOf(1) - 1;
    expect(pushDone(game, [0], dice(1))?.round).toBe(2);
    expect(game.run).toEqual({ round: 2, points: 0, over: false });
    expect(game.rack).toHaveLength(before + ROUND_CHIPS);
  });

  it("is the last one when there is nothing left to drop, and nothing falls any more", () => {
    const game = start();
    expect(endRun(game, 99)).toBe(false);
    game.rack = [];
    expect(endRun(game, CALM - 1)).toBe(false);
    expect(endRun(game, CALM)).toBe(true);
    expect(game.run?.over).toBe(true);
    // It ends once.
    expect(endRun(game, CALM)).toBe(false);
    expect(endRun({ ...game, run: null }, CALM)).toBe(false);
  });
});

it("knows what is further", () => {
  expect(isBetter({ round: 1, points: 0 }, null)).toBe(true);
  expect(isBetter({ round: 2, points: 0 }, { round: 1, points: 900 })).toBe(true);
  expect(isBetter({ round: 2, points: 5 }, { round: 2, points: 5 })).toBe(false);
});

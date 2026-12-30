import { describe, expect, it, test } from "vitest";
import {
  CHIPS,
  canBet,
  chipsAt,
  chipsOf,
  costs,
  EACH,
  grainOf,
  type Money,
  newIn,
  PURSES,
  pileOf,
  prizeOf,
  smallest,
} from "./money";

const every: Money[] = [
  ...EACH.map((each): Money => ({ mode: "new", each, purse: 1000 })),
  ...PURSES.map((purse): Money => ({ mode: "own", each: 100, purse })),
];
const HUNDRED: Money = { mode: "new", each: 100, purse: 1000 };

describe("chips", () => {
  it("begin at 10 dollars, as the owner asked, and go up to all you have", () => {
    expect(chipsAt(HUNDRED, 100)).toEqual([10, 25, 50, 100]);
    expect(chipsAt({ ...HUNDRED, mode: "own" }, 1000)).toEqual([10, 25, 50, 100, 250, 500, 1000]);
    // Nearly broke: there is still a chip to look at.
    expect(chipsAt(HUNDRED, 5)).toEqual([10]);
  });

  test.each(every)("exist for the smallest amount of $mode $each $purse", (money) => {
    expect(CHIPS).toContain(smallest(money));
    expect(money.each % grainOf(money)).toBe(0);
    for (const chip of chipsAt(money, 1e6)) expect(chip % grainOf(money)).toBe(0);
  });

  test.each(every)("make every amount exactly, with $mode $each $purse", (money) => {
    const [least, grain] = [smallest(money), grainOf(money)];
    for (let amount = grain; amount <= least * 130; amount += grain) {
      const chips = chipsOf(amount, least);
      expect(chips.reduce((a, b) => a + b, 0)).toBe(amount);
      expect(chips).toEqual([...chips].sort((a, b) => b - a));
      // Only the amounts that no chips can make have a chip of their own: half a small one, or one and a half.
      const odd = chips.filter((c) => !(CHIPS as readonly number[]).includes(c) || c < least);
      expect(odd.length).toBe([least / 2, least * 1.5].includes(amount) ? 1 : 0);
      expect(chips.length).toBeLessThan(10);
    }
  });

  it("are few for a lot of money", () => {
    expect(chipsOf(35, 10)).toEqual([25, 10]);
    expect(chipsOf(30, 10)).toEqual([10, 10, 10]);
    expect(chipsOf(115, 10)).toEqual([50, 25, 10, 10, 10, 10]);
    expect(chipsOf(3480, 10, 4)).toEqual([2500, 500, 250, 100]);
  });

  it("are the ones that you chose, until the stack gets too high", () => {
    expect(pileOf(75, 10, [25, 50])).toEqual([25, 50]);
    expect(pileOf(30, 10, [10, 10, 10])).toEqual([10, 10, 10]);
    // What was left was no chip.
    expect(pileOf(65, 10, [65]).reduce((a, b) => a + b, 0)).toBe(65);
    const ten = Array.from({ length: 10 }, () => 10);
    expect(pileOf(100, 10, ten)).toEqual([100]);
    // After a reload nobody knows what you tapped.
    expect(pileOf(60, 10, [])).toEqual([50, 10]);
    // And of somebody else it is only a small stack.
    expect(pileOf(115, 10, null)).toHaveLength(4);
  });
});

describe("the three ways to play", () => {
  const add: Money = { ...HUNDRED, mode: "add" };
  const own: Money = { ...HUNDRED, mode: "own" };

  it("new money every spin: what you win stays yours, and you cannot bet it", () => {
    expect(canBet(HUNDRED, 740, 3, 10)).toBe(100);
    expect(costs(HUNDRED, 100, 3, 10)).toBe(0);
    expect(newIn(HUNDRED, 10, 10)).toBe(300);
    expect(prizeOf(HUNDRED, 3, 10)).toBe(200);
    expect(prizeOf(HUNDRED, 10, 10)).toBe(600);
  });

  it("with what you won added: the new money goes first", () => {
    expect(canBet(add, 740, 3, 10)).toBe(840);
    expect(costs(add, 60, 3, 10)).toBe(0);
    expect(costs(add, 250, 3, 10)).toBe(150);
  });

  it("your own money: nothing new, also not in the last spin", () => {
    expect(canBet(own, 740, 10, 10)).toBe(740);
    expect(costs(own, 250, 10, 10)).toBe(250);
    expect(newIn(own, 10, 10)).toBe(0);
    expect(prizeOf(own, 10, 10)).toBe(200);
  });
});

/** How often everybody wins: against numbers that anybody can look up, and never more than you may know. */
import { expect, test } from "vitest";
import { type Dice, RANKS, SUITS } from "../cards";
import { openOdds } from "./odds";

const luck = (seed: number): Dice => {
  let s = seed;
  return {
    int(below) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return Math.floor((s / 2 ** 32) * below);
    },
  };
};
const cards = (text: string): number[] =>
  text.split(" ").map((w) => {
    const suit = SUITS.findIndex((s) => s[0] === w.at(-1));
    return suit * 13 + RANKS.indexOf(w.slice(0, -1) as (typeof RANKS)[number]);
  });
function often(
  hands: readonly (string | null)[],
  board = "",
  { gone = "", ways = 10_000, seed = 3 } = {},
): number[] {
  const odds = openOdds(
    hands.map((h) => (h === null ? null : cards(h))),
    board ? cards(board) : [],
    luck(seed),
    gone ? cards(gone) : [],
  );
  expect(odds.more(ways)).toBe(true);
  return odds.often();
}
const near = (all: readonly number[], wanted: readonly number[], by = 3) => {
  expect(all).toHaveLength(wanted.length);
  for (const [k, w] of wanted.entries()) expect(Math.abs((all[k] as number) - w)).toBeLessThan(by);
};

test("before there is a card on the table, against any cards", () => {
  // As in every table of odds: aces 85%, and seven and two the worst with 35%.
  near(often(["Ah As", null]), [85, 15]);
  near(often(["7h 2d", null]), [35, 65]);
  // Against more of them even aces win less.
  near(often(["Ah As", null, null, null]).slice(0, 1), [64]);
});

test("with open cards: a pair against two higher ones is nearly a coin", () => {
  near(often(["8h 8d", "As Ks"]), [52, 48]);
});

test("with two cards to come every way is counted, so it is exact", () => {
  // Five hearts, and nine more of them: 35% with two to come.
  const [flush = 0, pair = 0] = often(["Ah 2h", "Ks Kd"], "Kh 7h 9c");
  expect(flush + pair).toBeCloseTo(100, 6);
  expect(often(["Ah 2h", "Ks Kd"], "Kh 7h 9c", { seed: 99 })).toEqual([flush, pair]);
  // One to come, and only the two other eights help: 2 of 44.
  expect(often(["8h 8d", "Ks Kd"], "2c 5d 9h Js")[0]).toBeCloseTo(200 / 44, 6);
  // All five lie there.
  expect(often(["8h 8d", "Ks Kd"], "2c 5d 9h Js 3s")).toEqual([0, 100]);
});

test("a draw is shared", () => {
  expect(often(["2h 3d", "2s 3c"], "Ah Kh Qh Jh 10h")).toEqual([50, 50]);
});

test("a card that lies open somewhere else does not come any more", () => {
  const board = "2c 5d 9h Js";
  expect(often(["8h 8d", "Ks Kd"], board, { gone: "8s 3h" })[0]).toBeCloseTo(100 / 42, 6);
});

test("in small pieces it comes to the same, and it says when it is done", () => {
  const hands = [cards("Ah Kh"), null, null];
  const [whole, parts] = [0, 1].map(() => openOdds(hands, cards("2h 7h 9c"), luck(8)));
  expect(whole?.often()).toEqual([0, 0, 0]);
  whole?.more(10_000);
  let pieces = 0;
  while (!parts?.more(50)) pieces++;
  expect(pieces).toBeGreaterThan(10);
  expect(parts?.often()).toEqual(whole?.often());
});

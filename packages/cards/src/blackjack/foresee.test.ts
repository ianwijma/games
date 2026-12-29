/** What a page shows before the host has answered, and chips of another table. */
import { describe, expect, test } from "vitest";
import { chipsFor } from "../motion/chip";
import { foreseeBet } from "./foresee";
import { createShow } from "./show";
import { bet, choose, clear, deal, openTable, RULES, seatOf, sit, undo, viewOf } from "./table";

const dice = { int: (below: number) => below >> 1 };
const [TWO, SIX, NINE, TEN, KING] = [1, 5, 8, 9, 12] as const;
function table(...cards: number[]) {
  const own = openTable(RULES, dice);
  for (const seat of [0, 1]) sit(own, seat);
  own.shoe.cards.push(...cards.reverse());
  return own;
}

describe("chips that you put down", () => {
  test("it looks as it will when the host has heard it", () => {
    const own = table();
    for (const much of [5, 30, 10]) {
      const before = viewOf(own);
      undo(own, 0);
      bet(own, 0, much);
      expect(foreseeBet(before, 0, much)).toEqual(viewOf(own));
    }
  });
  test("after a round they take the cards away, and during one nothing changes", () => {
    const own = table(TEN, SIX, NINE, TWO, TEN + 13, KING);
    bet(own, 0, 10);
    deal(own, RULES, dice);
    const turn = viewOf(own);
    expect(foreseeBet(turn, 0, 50)).toBe(turn);
    choose(own, RULES, 0, "stand", dice);
    const paid = viewOf(own);
    expect(paid.phase).toBe("paid");
    clear(own);
    bet(own, 0, 25);
    expect(foreseeBet(paid, 0, 25)).toEqual(viewOf(own));
    expect(foreseeBet(paid, 7, 25)).toBe(paid);
  });
});

test("half a chip is for who won it", () => {
  // An ace with a ten, for a bet of 5: that is 7.50 on top of it.
  const own = table(0, SIX, KING, NINE);
  bet(own, 0, 5);
  deal(own, RULES, dice);
  expect(seatOf(own, 0)?.hands[0]).toMatchObject({ outcome: "natural", got: 13 });
});

test("a table can have chips of its own", () => {
  const values = [250, 100, 50, 25, 5, 1];
  expect(chipsFor(330, 12, values)).toEqual([250, 50, 25, 5]);
  const own = table();
  const show = createShow(0, values);
  show.next(viewOf(own), 0);
  bet(own, 0, 250);
  const done = show.next(viewOf(own), 1);
  expect(show.at(done).map((chip) => chip.face)).toEqual([250]);
});

/** What the blackjack table says, and that a picture keeps its seats. */
import type { Hand, Outcome, Seat, TableView } from "@games/cards";
import { describe, expect, test } from "vitest";
import { DETAILS } from "../../draw/detail";
import { casinoLook, chipText, valuesOf } from "./look";
import { betsOf, countText, endText, mateText, withSeats } from "./words";

const [ACE, SIX, SEVEN, EIGHT, NINE, TEN, KING] = [0, 5, 6, 7, 8, 9, 12] as const;
const hand = (cards: number[], outcome: Outcome, got: number, bet = 50): Hand => ({
  ...{ bet, cards, split: false, doubled: false, done: true, outcome, got },
});
const seat = (n: number, ...hands: Hand[]): Seat => ({
  ...{ seat: n, bet: 50, last: 50, ready: false, hands },
});
const table = (dealer: number[], ...seats: Seat[]): TableView => ({
  ...{ round: 3, phase: "paid", seats, dealer, shoe: { left: 80, of: 104, shuffles: 1 } },
});
const says = (cards: TableView) => endText({ cards, seat: 1 });

test("an ace is two numbers, until no more cards come", () => {
  expect(countText([], false)).toBe("");
  expect(countText([ACE, SIX], false)).toBe("7 / 17");
  expect(countText([ACE, SIX], true)).toBe("17");
  expect(countText([ACE, KING], false)).toBe("21");
});

describe("how it ended", () => {
  test("won, lost, a draw, and why", () => {
    const [good, bad] = [
      [KING, NINE],
      [KING, SEVEN],
    ];
    expect(says(table([TEN, SIX, KING], seat(1, hand(good, "won", 100))))).toBe(
      "Dealer over 21! +$50",
    );
    expect(says(table([TEN, EIGHT], seat(1, hand(good, "won", 100))))).toBe("You win +$50");
    expect(says(table([TEN, EIGHT], seat(1, hand(bad, "lost", 0))))).toBe("You lose $50");
    expect(says(table([TEN, EIGHT], seat(1, hand([...good, SIX], "lost", 0))))).toBe(
      "Over 21. You lose $50",
    );
    expect(says(table([TEN, NINE], seat(1, hand(good, "draw", 50))))).toBe(
      "A draw. You keep your bet",
    );
    expect(says(table([TEN, NINE], seat(1, hand([ACE, KING], "natural", 125))))).toBe(
      "Blackjack! +$75",
    );
  });
  test("two hands are one sum, and with friends it says when all of you win", () => {
    const split = seat(1, hand([EIGHT, KING], "won", 100), hand([EIGHT, SIX], "lost", 0));
    expect(says(table([TEN, SEVEN], split))).toBe("A draw. You keep your bet");
    const both = table(
      [TEN, SIX, KING],
      seat(1, hand([KING, NINE], "won", 100)),
      seat(4, hand([KING, SEVEN], "won", 20, 10)),
    );
    expect(says(both)).toBe("Dealer over 21, all win! +$50");
    expect(mateText(both.seats[1] ?? null)).toBe("+$10");
  });
  test("nothing for who was not in it, or before the end", () => {
    expect(says(table([TEN, NINE], seat(1), seat(2, hand([KING, NINE], "draw", 50))))).toBeNull();
    const turn = { ...table([TEN, -1], seat(1, hand([KING, NINE], "won", 0))), phase: "turn" };
    expect(says(turn as TableView)).toBeNull();
    expect(mateText(seat(2))).toBe("");
  });
});

test("whoever comes or goes in the middle of a round does not move the others", () => {
  const now = table([TEN, NINE], seat(1, hand([KING, NINE], "draw", 50)), seat(3));
  const seen = withSeats(now, [0, 1]);
  expect(seen.seats.map((s) => s.seat)).toEqual([0, 1]);
  expect(seen.seats[0]).toMatchObject({ bet: 0, hands: [] });
  expect(seen.seats[1]).toBe(now.seats[0]);
});

test("what lies there: one bet before the cards, and then one for each hand", () => {
  const split = seat(1, hand([EIGHT, KING], "won", 100), hand([EIGHT, SIX], "lost", 0, 100));
  expect(betsOf(split, "bet")).toEqual([["1.0", 50]]);
  expect(betsOf(split, "turn")).toEqual([
    ["1.0", 50],
    ["1.1", 100],
  ]);
  expect(betsOf({ ...seat(2), bet: 0 }, "bet")).toEqual([]);
});

test("a chip never has more than four figures on it", () => {
  const all = [5, 25, 250, 500, 1000, 1600, 4000, 8000, 16_000].map(chipText);
  expect(all).toEqual(["5", "25", "250", "500", "1K", "1600", "4K", "8K", "16K"]);
});

test("the slider for the graphics makes the pixels of the table bigger and smaller", () => {
  const sizes = DETAILS.map(({ pixel }) => casinoLook([5, 10, 25, 50], pixel).pixels?.size);
  expect(sizes).toEqual([3, 2, 2, 1]);
});

test("every bet of a house can be laid down in its own chips", () => {
  expect(valuesOf([50, 100, 250, 500])).toEqual([500, 250, 100, 50, 25, 10, 5, 1]);
  expect(valuesOf([5, 10, 25, 50])).toEqual([50, 25, 10, 5, 1]);
  // On a day that asks a lot they are worth more.
  expect(valuesOf([400, 800, 2000, 4000])).toEqual([4000, 2000, 800, 400, 25, 10, 5, 1]);
});

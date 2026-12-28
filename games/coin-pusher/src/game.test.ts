import { describe, expect, it } from "vitest";
import {
  CARDS,
  CARDS_ON_TABLE,
  cardOf,
  type Dice,
  drop,
  FREE,
  fell,
  type Game,
  newGame,
  refill,
  VALUES,
  worth,
} from "./game";

/** Dice that give the same game every time. */
const dice = (seed: number): Dice => {
  let state = seed;
  return (n) => {
    state = (state * 1103515245 + 12345) & 0x7fffffff;
    return Math.floor((state / 0x80000000) * n);
  };
};
const game = (over: Partial<Game> = {}): Game => ({
  rack: [0, 1, 2],
  pot: [2],
  deck: [5, 6, 7],
  owed: 0,
  wait: 0,
  cards: 0,
  best: 31,
  ...over,
});
const front = { front: true, card: false };
const side = { front: false, card: false };

describe("chips", () => {
  it("are dropped in the order you won them", () => {
    const g = game();
    fell(g, { ...front, tag: 4 });
    const out = [0, 1, 2, 3].map(() => drop(g, dice(1))?.chip);
    expect(out).toEqual([0, 1, 2, 4]);
    expect(drop(g, dice(1))).toBeNull();
  });

  it("are yours over the front, and go to the jackpot at the side", () => {
    const g = game();
    expect(fell(g, { ...front, tag: 3 })).toEqual({ what: "won", value: 100 });
    expect(fell(g, { ...side, tag: 1 })).toEqual({ what: "lost", value: 5 });
    expect(worth(g.rack)).toBe(131);
    expect(worth(g.pot)).toBe(30);
    expect(g.best).toBe(131);
  });

  it("come for free when you have none, and the jackpot starts over", () => {
    const g = game({ pot: [2, 4] });
    expect(refill(g)).toBe(false);
    g.rack = [];
    expect(refill(g)).toBe(true);
    expect(g.rack).toHaveLength(FREE);
    expect(worth(g.rack)).toBe(FREE);
    expect(worth(g.pot)).toBe(25);
  });
});

describe("cards", () => {
  it("win the jackpot over the front", () => {
    const g = game({ pot: [2, 4, 0] });
    expect(fell(g, { front: true, card: true, tag: 9 })).toEqual({ what: "jackpot", value: 526 });
    expect(g.rack).toEqual([0, 1, 2, 2, 4, 0]);
    expect(g.pot).toEqual([2]);
    expect(g.cards).toBe(1);
  });

  it("win nothing at the side", () => {
    const g = game();
    expect(fell(g, { front: false, card: true, tag: 9 })).toEqual({ what: "card lost" });
    expect(g.rack).toHaveLength(3);
    expect(g.cards).toBe(0);
  });

  it("are dealt again after ten chips, one by one, from the deck", () => {
    const g = game({ rack: Array(40).fill(0) });
    fell(g, { front: true, card: true, tag: 1 });
    fell(g, { front: false, card: true, tag: 2 });
    const dealt = Array.from({ length: 30 }, () => drop(g, dice(1))?.card ?? null);
    expect(dealt.flatMap((card, i) => (card === null ? [] : [[i, card]]))).toEqual([
      [9, 5],
      [19, 6],
    ]);
  });

  it("start a new deck when it is empty", () => {
    const g = game({ rack: Array(20).fill(0), deck: [] });
    fell(g, { front: true, card: true, tag: 1 });
    for (let i = 0; i < 10; i++) drop(g, dice(3));
    expect(g.deck).toHaveLength(CARDS - 1);
    expect(new Set(g.deck).size).toBe(CARDS - 1);
  });

  it("are the 52 of a real deck", () => {
    const names = Array.from({ length: CARDS }, (_, tag) => {
      const { rank, suit } = cardOf(tag);
      return `${rank} of ${suit}`;
    });
    expect(new Set(names).size).toBe(52);
    expect(names).toContain("A of spades");
    expect(names).toContain("10 of hearts");
  });
});

it("starts with chips, a table and a jackpot that is not empty", () => {
  const { game: g, table } = newGame(dice(7));
  expect(g.rack).toHaveLength(40);
  expect(worth(g.pot)).toBe(25);
  expect(table.cards).toHaveLength(CARDS_ON_TABLE);
  expect(g.deck).toHaveLength(CARDS - CARDS_ON_TABLE);
  expect(table.cards.some((card) => g.deck.includes(card))).toBe(false);
  // Every value lies on the table.
  expect(new Set(table.chips)).toEqual(new Set(VALUES.map((_, tag) => tag)));
});

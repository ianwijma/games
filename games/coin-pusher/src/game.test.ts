import { describe, expect, it } from "vitest";
import {
  BONUS,
  CARDS,
  CARDS_ON_TABLE,
  cardOf,
  type Dice,
  drop,
  FREE,
  fell,
  type Game,
  isFull,
  LANE,
  light,
  METER,
  MOST_CARDS,
  newGame,
  prize,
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
  lit: 0,
  out: 3,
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
    expect([0, 1, 2, 3].map(() => drop(g))).toEqual([0, 1, 2, 4]);
    expect(drop(g)).toBeNull();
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

describe("the lamps", () => {
  it("light one for every chip you win, and none for what is lost or dropped", () => {
    const g = game();
    fell(g, { ...front, tag: 4 });
    fell(g, { ...front, tag: 0 });
    fell(g, { ...side, tag: 0 });
    drop(g);
    expect(g.lit).toBe(2);
    light(g, LANE);
    expect(g.lit).toBe(2 + LANE);
  });

  it("bring a card when all are on, and start again", () => {
    const g = game({ lit: METER - 1 });
    expect(isFull(g)).toBe(false);
    light(g, LANE);
    expect(g.lit).toBe(METER);
    expect(isFull(g)).toBe(true);
    expect(prize(g, dice(1))).toEqual({ card: 5 });
    expect(g).toMatchObject({ lit: 0, out: 4, deck: [6, 7] });
    expect(isFull(g)).toBe(false);
  });

  it("bring chips when there are cards enough: something always comes", () => {
    const g = game({ lit: METER, out: MOST_CARDS });
    expect(isFull(g)).toBe(true);
    const got = prize(g, dice(1)) as { chips: number[] };
    expect(got.chips).toHaveLength(BONUS);
    expect(got.chips.every((tag) => tag in VALUES)).toBe(true);
    expect(g).toMatchObject({ lit: 0, out: MOST_CARDS, deck: [5, 6, 7] });
    // One falls, and the next prize is a card again.
    fell(g, { front: true, card: true, tag: 9 });
    expect(prize(g, dice(1))).toEqual({ card: 5 });
  });

  it("count what you drop on a machine that says nothing", () => {
    const g = game();
    fell(g, { ...front, tag: 4 }, "drops");
    expect(g.lit).toBe(0);
    drop(g, "drops");
    expect(g.lit).toBe(1);
    g.rack = [];
    drop(g, "drops");
    expect(g.lit).toBe(1);
  });
});

describe("cards", () => {
  it("win the jackpot over the front", () => {
    const g = game({ pot: [2, 4, 0] });
    expect(fell(g, { front: true, card: true, tag: 9 })).toEqual({ what: "jackpot", value: 526 });
    expect(g.rack).toEqual([0, 1, 2, 2, 4, 0]);
    expect(g.pot).toEqual([2]);
    expect(g).toMatchObject({ cards: 1, out: 2 });
  });

  it("win nothing at the side", () => {
    const g = game();
    expect(fell(g, { front: false, card: true, tag: 9 })).toEqual({ what: "card lost" });
    expect(g.rack).toHaveLength(3);
    expect(g).toMatchObject({ cards: 0, out: 2 });
  });

  it("start a new deck when it is empty", () => {
    const g = game({ deck: [] });
    prize(g, dice(3));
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
  expect(g).toMatchObject({ lit: 0, out: CARDS_ON_TABLE });
  expect(g.deck).toHaveLength(CARDS - CARDS_ON_TABLE);
  expect(table.cards.some((card) => g.deck.includes(card))).toBe(false);
  // Every value lies on the table.
  expect(new Set(table.chips)).toEqual(new Set(VALUES.map((_, tag) => tag)));
});

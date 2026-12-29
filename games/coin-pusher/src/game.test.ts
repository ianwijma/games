import { describe, expect, it } from "vitest";
import {
  BONUS,
  CARDS,
  cardOf,
  type Dice,
  drop,
  FREE,
  fell,
  fullAt,
  type Game,
  isFull,
  LANE,
  light,
  METER,
  newGame,
  prize,
  type Rules,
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
const rules: Rules = { counts: "wins", each: 2, start: 3, most: 4 };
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
    fell(g, { ...front, tag: 4 }, rules);
    expect([0, 1, 2, 3].map(() => drop(g, rules))).toEqual([0, 1, 2, 4]);
    expect(drop(g, rules)).toBeNull();
  });

  it("are yours over the front, and go to the jackpot at the side", () => {
    const g = game();
    expect(fell(g, { ...front, tag: 3 }, rules)).toEqual({ what: "won", value: 100 });
    expect(fell(g, { ...side, tag: 1 }, rules)).toEqual({ what: "lost", value: 5 });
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
  it("count the chips you win, and none that are lost or dropped", () => {
    const g = game();
    fell(g, { ...front, tag: 4 }, rules);
    fell(g, { ...front, tag: 0 }, rules);
    fell(g, { ...side, tag: 0 }, rules);
    drop(g, rules);
    expect(g.lit).toBe(2);
    light(g, LANE, rules);
    expect(g.lit).toBe(2 + LANE);
  });

  it("need more chips on a machine that is less generous", () => {
    expect(fullAt({ each: 1 })).toBe(METER);
    expect(fullAt({ each: 3 })).toBe(METER * 3);
    const g = game({ lit: METER });
    expect(isFull(g, { ...rules, each: 1 })).toBe(true);
    expect(isFull(g, rules)).toBe(false);
  });

  it("bring a card when all are on, and start again", () => {
    const g = game({ lit: fullAt(rules) - 1 });
    expect(isFull(g, rules)).toBe(false);
    light(g, LANE, rules);
    expect(g.lit).toBe(fullAt(rules));
    expect(isFull(g, rules)).toBe(true);
    expect(prize(g, dice(1), rules)).toEqual({ card: 5 });
    expect(g).toMatchObject({ lit: 0, out: 4, deck: [6, 7] });
    expect(isFull(g, rules)).toBe(false);
  });

  it("bring chips when there are cards enough: something always comes", () => {
    const g = game({ lit: fullAt(rules), out: rules.most });
    expect(isFull(g, rules)).toBe(true);
    const got = prize(g, dice(1), rules) as { chips: number[] };
    expect(got.chips).toHaveLength(BONUS);
    expect(got.chips.every((tag) => tag in VALUES)).toBe(true);
    expect(g).toMatchObject({ lit: 0, out: rules.most, deck: [5, 6, 7] });
    // One falls, and the next prize is a card again.
    fell(g, { front: true, card: true, tag: 9 }, rules);
    expect(prize(g, dice(1), rules)).toEqual({ card: 5 });
  });

  it("count what you drop on a machine that says nothing", () => {
    const g = game();
    const quiet: Rules = { ...rules, counts: "drops" };
    fell(g, { ...front, tag: 4 }, quiet);
    expect(g.lit).toBe(0);
    drop(g, quiet);
    expect(g.lit).toBe(1);
    g.rack = [];
    drop(g, quiet);
    expect(g.lit).toBe(1);
  });
});

describe("cards", () => {
  it("win the jackpot over the front", () => {
    const g = game({ pot: [2, 4, 0] });
    expect(fell(g, { front: true, card: true, tag: 9 }, rules)).toEqual({
      what: "jackpot",
      value: 526,
    });
    expect(g.rack).toEqual([0, 1, 2, 2, 4, 0]);
    expect(g.pot).toEqual([2]);
    expect(g).toMatchObject({ cards: 1, out: 2 });
  });

  it("win nothing at the side", () => {
    const g = game();
    expect(fell(g, { front: false, card: true, tag: 9 }, rules)).toEqual({ what: "card lost" });
    expect(g.rack).toHaveLength(3);
    expect(g).toMatchObject({ cards: 0, out: 2 });
  });

  it("start a new deck when it is empty", () => {
    const g = game({ deck: [] });
    prize(g, dice(3), rules);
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
  for (const start of [1, 3]) {
    const { game: g, table } = newGame(dice(7), { start });
    expect(g.rack).toHaveLength(40);
    expect(worth(g.pot)).toBe(25);
    expect(table.cards).toHaveLength(start);
    expect(g).toMatchObject({ lit: 0, out: start });
    expect(g.deck).toHaveLength(CARDS - start);
    expect(table.cards.some((card) => g.deck.includes(card))).toBe(false);
    // Every value lies on the table.
    expect(new Set(table.chips)).toEqual(new Set(VALUES.map((_, tag) => tag)));
  }
});

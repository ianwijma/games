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
  GIFTS,
  isFull,
  isFullHouse,
  LANE,
  light,
  METER,
  newGame,
  openPresent,
  PRESENTS,
  type Rules,
  refill,
  STOPS,
  TOWER,
  takeCard,
  takeGift,
  takeStop,
  takeTower,
  towerDue,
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
/** Without towers. Their own rules are below. */
const rules: Rules = {
  ...{ counts: "wins", each: 2, start: 3, gifts: true, towers: false },
  ...{ token: false, wheel: false, flaps: false, stops: true },
};
const game = (over: Partial<Game> = {}): Game => ({
  rack: [0, 1, 2],
  pot: [2],
  deck: [5, 6, 7],
  lit: 0,
  gifts: 0,
  stops: 1,
  cards: 0,
  best: 31,
  toTower: 0,
  hand: [],
  ...{ tokens: 0, owed: [], spins: [], flaps: 0 },
  run: null,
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
    const g = game({ lit: fullAt(rules) - 1, gifts: GIFTS.length });
    expect(isFull(g, rules)).toBe(false);
    light(g, LANE, rules);
    expect(g.lit).toBe(fullAt(rules));
    expect(isFull(g, rules)).toBe(true);
    expect(takeCard(g, dice(1), rules)).toBe(5);
    expect(g).toMatchObject({ lit: 0, gifts: 0, deck: [6, 7] });
    expect(isFull(g, rules)).toBe(false);
  });

  it("bring chips at every blue one on the way, once", () => {
    const g = game();
    const at: number[] = [];
    while (!isFull(g, rules)) {
      light(g, 1, rules);
      const chips = takeGift(g, dice(1), rules);
      if (!chips) continue;
      at.push(g.lit / rules.each);
      expect(chips).toHaveLength(BONUS);
      expect(chips.every((tag) => tag in VALUES)).toBe(true);
      expect(takeGift(g, dice(1), rules)).toBeNull();
    }
    expect(at).toEqual(GIFTS);
    takeCard(g, dice(1), rules);
    light(g, 5 * rules.each, rules);
    expect(takeGift(g, dice(1), rules)).toHaveLength(BONUS);
  });

  it("bring only the card on a machine without gifts", () => {
    const g = game({ lit: 5 * rules.each });
    expect(takeGift(g, dice(1), { ...rules, gifts: false })).toEqual([]);
    // It is a blue lamp all the same: you get a stop back.
    expect(g).toMatchObject({ gifts: 1, stops: 2 });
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

it("lets you stop the shelf a few times, and gives those back one by one", () => {
  const g = game({ stops: STOPS });
  expect(Array.from({ length: STOPS + 1 }, () => takeStop(g))).toEqual([
    ...Array(STOPS).fill(true),
    false,
  ]);
  expect(g.stops).toBe(0);
  takeCard(g, dice(1), rules);
  expect(g.stops).toBe(1);
  // Never more than on a new machine.
  for (let i = 0; i < STOPS + 2; i++) takeCard(g, dice(1), rules);
  expect(g.stops).toBe(STOPS);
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
    expect(g.cards).toBe(1);
  });

  it("win nothing at the side", () => {
    const g = game();
    expect(fell(g, { front: false, card: true, tag: 9 }, rules)).toEqual({ what: "card lost" });
    expect(g.rack).toHaveLength(3);
    expect(g.cards).toBe(0);
  });

  it("start a new deck when it is empty", () => {
    const g = game({ deck: [] });
    takeCard(g, dice(3), rules);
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

describe("towers", () => {
  const towers: Rules = { ...rules, towers: true };
  const card = (g: Game, tag: number) => fell(g, { front: true, card: true, tag }, towers);

  it("come after three cards, and until then the jackpot waits", () => {
    const g = game({ pot: [2, 4, 0] });
    expect([1, 2, 3].map((tag) => card(g, tag))).toEqual([
      { what: "card", left: 2 },
      { what: "card", left: 1 },
      { what: "card", left: 0 },
    ]);
    expect(g).toMatchObject({ pot: [2, 4, 0], rack: [0, 1, 2], cards: 3 });
    expect(towerDue(g, 0, towers)).toBe("cards");
    // One at the side does not count.
    expect(fell(g, { front: false, card: true, tag: 9 }, towers)).toEqual({ what: "card lost" });
    expect(g.toTower).toBe(3);
  });

  it("are made of the jackpot, with new chips when that is too little", () => {
    const g = game({ pot: Array(100).fill(4), toTower: 3 });
    expect(takeTower(g, "cards", dice(1))).toEqual(Array(100).fill(4));
    // A new jackpot begins, and so do the cards.
    expect(g).toMatchObject({ pot: [2], toTower: 0 });
    const small = takeTower(g, "push", dice(1));
    expect(small).toHaveLength(TOWER.least);
    expect(small.every((tag) => tag in VALUES)).toBe(true);
    // What does not fit waits for the next one.
    const full = game({ pot: Array(TOWER.most + 7).fill(1) });
    expect(takeTower(full, "cards", dice(1))).toHaveLength(TOWER.most);
    expect(full.pot).toHaveLength(7);
  });

  it("come for a big push, and for a full house of all the cards you won", () => {
    const g = game();
    expect(towerDue(g, TOWER.push - 1, towers)).toBeNull();
    expect(towerDue(g, TOWER.push, towers)).toBe("push");
    // Two aces and three kings, with others in between.
    g.hand = [0, 13, 12, 25, 5, 7];
    expect(towerDue(g, 0, towers)).toBeNull();
    g.hand.push(38);
    expect(towerDue(g, 0, towers)).toBe("house");
    expect(takeTower(g, "house", dice(1))).toHaveLength(TOWER.most);
    expect(g.hand).toEqual([]);
  });

  it("know a full house", () => {
    expect(isFullHouse([])).toBe(false);
    expect(isFullHouse([1, 14, 27, 40])).toBe(false);
    expect(isFullHouse([1, 14, 27, 40, 3, 16])).toBe(true);
    expect(isFullHouse([1, 14, 3, 16, 5, 18])).toBe(false);
  });

  it("are never there on a machine without them", () => {
    expect(towerDue(game({ toTower: 9, hand: [1, 14, 27, 3, 16] }), 99, rules)).toBeNull();
  });

  it("have a present with something in it", () => {
    const found = (flaps: boolean) => {
      const names = new Set<string>();
      for (let seed = 1; seed < 60; seed++) {
        const g = game({ stops: 0 });
        const { name, rain } = openPresent(g, dice(seed * 7919), { flaps });
        names.add(name);
        // Whatever it is, you are never worse off.
        expect(rain.length + g.rack.length - 3 + g.stops + g.flaps).toBeGreaterThan(0);
      }
      return names;
    };
    expect(found(true).size).toBe(PRESENTS.length);
    // No flaps on a machine that has none.
    expect(found(false).size).toBe(PRESENTS.length - 1);
    expect(found(false)).not.toContain("The side flaps");
  });

  it("make a new game begin close to one, or not", () => {
    expect(newGame(dice(1), towers, "near").game.toTower).toBe(TOWER.cards - 1);
    for (const begin of ["tower", "empty"] as const) {
      expect(newGame(dice(1), towers, begin).game.toTower).toBe(0);
    }
  });
});

it("starts with chips, a table and a jackpot that is not empty", () => {
  for (const start of [1, 3]) {
    const { game: g, table } = newGame(dice(7), { ...rules, start });
    expect(g.rack).toHaveLength(40);
    expect(worth(g.pot)).toBe(25);
    expect(table.cards).toHaveLength(start);
    expect(g).toMatchObject({ lit: 0, gifts: 0, stops: STOPS });
    expect(g.deck).toHaveLength(CARDS - start);
    expect(table.cards.some((card) => g.deck.includes(card))).toBe(false);
    // Every value lies on the table.
    expect(new Set(table.chips)).toEqual(new Set(VALUES.map((_, tag) => tag)));
  }
});

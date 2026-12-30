import { describe, expect, it } from "vitest";
import {
  type Dice,
  FLAPS,
  fell,
  GIFT_CARD,
  GIFT_CARD_EVERY,
  isFullHouse,
  newGame,
  STOPS,
  TOKEN,
  takeCard,
  takeToken,
  takeTower,
  towerDue,
} from "./game";
import { type Slot, slotsOf } from "./hand";
import { rulesOf, SETUP } from "./setup";
import { PARTS, spin, takePrize, wheelOf } from "./wheel";

const dice = (seed: number): Dice => {
  let state = seed;
  return (n) => {
    state = (state * 1103515245 + 12345) & 0x7fffffff;
    return Math.floor((state / 0x80000000) * n);
  };
};
/** Dice that give every number as often: one after the other. */
const fair = (): Dice => {
  const last = new Map<number, number>();
  return (n) => {
    last.set(n, ((last.get(n) ?? -1) + 1) % n);
    return last.get(n) as number;
  };
};
const rules = rulesOf(SETUP);
const start = () => newGame(dice(1), rules).game;

describe("the gold token", () => {
  const token = (front: boolean) => ({ front, card: false, tag: TOKEN });

  it("brings a tower over the front, and is never one of your chips", () => {
    const g = start();
    const chips = [...g.rack];
    expect(g.tokens).toBe(1);
    expect(fell(g, token(true), rules)).toEqual({ what: "token" });
    expect(g).toMatchObject({ tokens: 0, rack: chips, lit: 0 });
    expect(towerDue(g, 0, rules)).toBe("token");
    takeTower(g, "token", dice(1));
    expect(towerDue(g, 0, rules)).toBeNull();
  });

  it("is gone at the side, and a new one comes with a card", () => {
    const g = start();
    expect(takeToken(g, rules)).toBe(false);
    const pot = [...g.pot];
    expect(fell(g, token(false), rules)).toEqual({ what: "token lost" });
    expect(g).toMatchObject({ pot, owed: [] });
    expect(takeToken(g, rules)).toBe(true);
    // Only one at a time.
    expect(takeToken(g, rules)).toBe(false);
  });

  it("is not lost when a tower for something else comes first", () => {
    const g = start();
    g.toTower = 3;
    fell(g, token(true), rules);
    expect(towerDue(g, 0, rules)).toBe("cards");
    takeTower(g, "cards", dice(1));
    expect(towerDue(g, 0, rules)).toBe("token");
  });

  it("needs towers", () => {
    const without = rulesOf({ ...SETUP, towers: false });
    expect(without.token).toBe(false);
    expect(newGame(dice(1), without).game.tokens).toBe(0);
  });
});

describe("the gift cards", () => {
  it("are about one card in six, and one lies on a new table", () => {
    expect(newGame(dice(1), rules).table.cards).toContain(GIFT_CARD);
    /** The next card, for every number that the dice can give. */
    const cards = (its: typeof rules) => {
      const [g, roll] = [start(), fair()];
      return Array.from({ length: GIFT_CARD_EVERY }, () => takeCard(g, roll, its));
    };
    expect(cards(rules).filter((tag) => tag === GIFT_CARD)).toHaveLength(1);
    const none = { ...rules, wheel: false };
    expect(newGame(dice(1), none).table.cards).not.toContain(GIFT_CARD);
    expect(cards(none)).not.toContain(GIFT_CARD);
  });

  it("do not count for a tower or a full house", () => {
    const g = start();
    const gift = { front: true, card: true, tag: GIFT_CARD };
    expect(fell(g, gift, rules)).toEqual({ what: "gift" });
    expect(g).toMatchObject({ toTower: 0, hand: [], cards: 1 });
  });
});

describe("the wheel", () => {
  it("has eight parts, and only what the machine has", () => {
    const all = (setup: Partial<typeof SETUP>) =>
      wheelOf(rulesOf({ ...SETUP, ...setup })).map(({ what }) => what);
    expect(all({})).toHaveLength(PARTS);
    expect(new Set(all({}))).toEqual(new Set(["chips", "flaps", "stops", "token", "tower"]));
    // Without towers there is no token either.
    expect(new Set(all({ towers: false }))).toEqual(new Set(["chips", "flaps", "stops"]));
    expect(all({ towers: false, flaps: false, stop: false })).toEqual(Array(PARTS).fill("chips"));
  });

  it("gives what it stops at, one card after the other", () => {
    for (const [i, part] of wheelOf(rules).entries()) {
      const g = { ...start(), stops: 0, spins: [i, 0] };
      const prize = takePrize(g, dice(1), rules);
      expect(prize?.part).toEqual(part);
      expect(g.spins).toEqual([0]);
      expect(prize?.rain).toHaveLength(part.what === "chips" ? part.chips : 0);
      expect(g.flaps).toBe(part.what === "flaps" ? FLAPS : 0);
      expect(g.stops).toBe(part.what === "stops" ? STOPS : 0);
      expect(g.tokens).toBe(part.what === "token" ? 2 : 1);
      expect(towerDue(g, 0, rules)).toBe(part.what === "tower" ? "wheel" : null);
    }
    expect(takePrize(start(), dice(1), rules)).toBeNull();
  });

  it("stops at every part as often", () => {
    const [g, roll] = [start(), fair()];
    for (let i = 0; i < PARTS * 3; i++) spin(g, roll);
    for (let part = 0; part < PARTS; part++) {
      expect(g.spins.filter((to) => to === part)).toHaveLength(3);
    }
  });
});

describe("the board with your cards", () => {
  // The number of a rank in the deck: an ace is 0 and a king is 12. Another suit is 13 more.
  const [ACE, FOUR, NINE, KING] = [0, 3, 8, 12] as const;
  const suits = (rank: number, count: number) =>
    Array.from({ length: count }, (_, i) => rank + 13 * i);
  const text = (slots: Slot[]) =>
    slots.map((slot) => ("tag" in slot ? slot.tag : slot.needs.join("/") || "?"));

  it("has five places, and shows what they are for", () => {
    expect(text(slotsOf([]))).toEqual(["?", "?", "?", "?", "?"]);
    expect(text(slotsOf([KING]))).toEqual([KING, "K", "K", "?", "?"]);
    // The most of one first, whatever came first.
    expect(text(slotsOf([ACE, ...suits(NINE, 2)]))).toEqual([NINE, NINE + 13, "9", ACE, "A"]);
  });

  it("says which card you still need", () => {
    expect(text(slotsOf([...suits(KING, 3), NINE])).at(-1)).toBe("9");
    // Any pair would do.
    expect(text(slotsOf([...suits(KING, 3), NINE, FOUR])).at(-1)).toBe("4/9");
    const pairs = [...suits(KING, 2), ...suits(NINE, 2)];
    expect(text(slotsOf(pairs))).toEqual([KING, KING + 13, "9/K", NINE, NINE + 13]);
    // And with it, it is there.
    expect(isFullHouse([...pairs, NINE + 26])).toBe(true);
    expect(text(slotsOf([...pairs, NINE + 26])).every((it) => typeof it === "number")).toBe(true);
  });
});

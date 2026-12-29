/** The rules of blackjack, and that no chip appears or vanishes. */
import { describe, expect, test } from "vitest";
import { type Dice, HIDDEN } from "../cards";
import { countOf, isNatural } from "./count";
import { bestChoice, chanceOf, tensionOf, worthOfChoices } from "./odds";
import {
  bet,
  type Choice,
  choose,
  clear,
  costOf,
  deal,
  finish,
  gotOf,
  handOf,
  leave,
  openTable,
  owed,
  putOf,
  RULES,
  type Rules,
  ready,
  seatOf,
  secretOf,
  sit,
  type Table,
  undo,
  viewOf,
} from "./table";

const [ACE, TWO, THREE, FIVE, SIX, SEVEN, EIGHT, NINE, TEN, KING] = [
  0, 1, 2, 4, 5, 6, 7, 8, 9, 12,
] as const;

/** The same luck every time. */
function dice(seed: number): Dice {
  let s = seed >>> 0;
  return {
    int(below) {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), s | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * below);
    },
  };
}
const luck = dice(7);

/** A round with these cards, in the order in which they are dealt. Everybody bets 10. */
function dealt(cards: readonly number[], seats = 1, rules: Rules = RULES): Table {
  const table = openTable(rules, luck);
  for (let k = 0; k < seats; k++) {
    sit(table, k);
    bet(table, k, 10);
  }
  table.shoe.cards.push(...[...cards].reverse());
  deal(table, rules, luck);
  return table;
}
const does = (table: Table, choice: Choice, seat = 0) => choose(table, RULES, seat, choice, luck);
const hands = (table: Table, seat = 0) => seatOf(table, seat)?.hands ?? [];

describe("counting", () => {
  test("an ace is 11 as long as that fits", () => {
    expect(countOf([ACE, SIX])).toEqual({ sum: 17, soft: true });
    expect(countOf([ACE, SIX, TEN])).toEqual({ sum: 17, soft: false });
    expect(countOf([ACE, ACE, NINE])).toEqual({ sum: 21, soft: true });
    expect(countOf([KING, HIDDEN]).sum).toBe(10);
    expect([isNatural([ACE, KING]), isNatural([FIVE, SIX, TEN])]).toEqual([true, false]);
  });
});

describe("a round", () => {
  test("one each and one for the dealer, twice, and the second one of the dealer is hidden", () => {
    const table = dealt([TWO, THREE, NINE, FIVE, SIX, SEVEN], 2);
    expect(hands(table, 0)[0]?.cards).toEqual([TWO, FIVE]);
    expect(hands(table, 1)[0]?.cards).toEqual([THREE, SIX]);
    expect(viewOf(table).dealer).toEqual([NINE, HIDDEN]);
    expect(secretOf(table)).toBe(SEVEN);
    // Not in there under another name either.
    expect(JSON.stringify(viewOf(table))).not.toContain('"cards":[0,');
    expect(viewOf(table)).not.toHaveProperty("shoe.cards");
  });
  test("a card comes at once, and nobody waits for somebody else", () => {
    const table = dealt([TWO, THREE, NINE, FIVE, SIX, SEVEN, TWO, KING], 2);
    does(table, "hit", 1);
    expect(hands(table, 1)[0]?.cards).toEqual([THREE, SIX, TWO]);
    expect(hands(table, 0)[0]?.cards).toHaveLength(2);
    does(table, "stand", 1);
    expect(table.phase).toBe("turn");
    does(table, "hit", 0);
    does(table, "stand", 0);
    expect(table.phase).toBe("paid");
  });
  test("the dealer draws up to 16 and stands on 17", () => {
    const table = dealt([TEN, NINE, KING, SEVEN, TWO]);
    does(table, "stand");
    expect(table.dealer).toEqual([NINE, SEVEN, TWO]);
    expect(hands(table)[0]).toMatchObject({ outcome: "won", got: 20 });
    const soft = dealt([TEN, ACE, SEVEN, SIX]);
    does(soft, "stand");
    expect(soft.dealer).toEqual([ACE, SIX]);
    expect(hands(soft)[0]).toMatchObject({ outcome: "draw", got: 10 });
  });
  test("over 21 is lost at once, and the dealer draws nothing when nobody is left", () => {
    const table = dealt([TEN, NINE, SIX, SEVEN, KING]);
    does(table, "hit");
    expect(hands(table)[0]).toMatchObject({ outcome: "lost", got: 0 });
    expect(table.phase).toBe("paid");
    expect(table.dealer).toEqual([NINE, SEVEN]);
  });
  test("an ace with a ten pays 3 to 2, unless the dealer has that too", () => {
    const table = dealt([ACE, NINE, KING, SEVEN]);
    expect(table.phase).toBe("paid");
    expect(hands(table)[0]).toMatchObject({ outcome: "natural", got: 25 });
    const both = dealt([ACE, KING, KING, ACE]);
    expect(hands(both)[0]).toMatchObject({ outcome: "draw", got: 10 });
    const theirs = dealt([TEN, KING, KING, ACE]);
    expect(theirs.phase).toBe("paid");
    expect(hands(theirs)[0]).toMatchObject({ outcome: "lost", got: 0 });
  });
  test("six cards and not over 21 have won", () => {
    const table = dealt([TWO, KING, TWO, KING, TWO, TWO, THREE, THREE]);
    for (let k = 0; k < 4; k++) does(table, "hit");
    expect(hands(table)[0]).toMatchObject({ outcome: "many", got: 20 });
  });
  test("time is up: who said nothing stands", () => {
    const table = dealt([TEN, TWO, NINE, KING, FIVE, EIGHT], 2);
    finish(table, RULES, luck);
    expect(table.phase).toBe("paid");
    expect(hands(table, 1)[0]?.cards).toEqual([TWO, FIVE]);
    clear(table);
    expect(table).toMatchObject({ phase: "bet", dealer: [] });
    expect(table.seats).toEqual([
      { seat: 0, bet: 0, last: 10, ready: false, hands: [] },
      { seat: 1, bet: 0, last: 10, ready: false, hands: [] },
    ]);
  });
});

describe("double and split", () => {
  test("double: twice the bet, one card, done", () => {
    const table = dealt([SIX, NINE, FIVE, KING, TEN]);
    expect(costOf(table, RULES, 0, "double")).toBe(10);
    expect(does(table, "double")).toBe(10);
    expect(hands(table)[0]).toMatchObject({ bet: 20, doubled: true, outcome: "won", got: 40 });
  });
  test("split: two hands with a bet each, the first one goes first", () => {
    const table = dealt([EIGHT, NINE, EIGHT, KING, TWO, THREE, KING]);
    expect(does(table, "split")).toBe(10);
    expect(hands(table).map((h) => h.cards)).toEqual([
      [EIGHT, TWO],
      [EIGHT, THREE],
    ]);
    // Once in a round.
    expect(costOf(table, RULES, 0, "split")).toBeNull();
    does(table, "hit");
    expect(hands(table)[0]?.cards).toEqual([EIGHT, TWO, KING]);
    does(table, "stand");
    does(table, "stand");
    expect(hands(table).map((h) => h.outcome)).toEqual(["won", "lost"]);
  });
  test("a king and a ten are the same worth, an ace and a ten after a split only 21", () => {
    const table = dealt([KING, NINE, TEN, KING, ACE, FIVE]);
    expect(does(table, "split")).toBe(10);
    expect(hands(table)[0]).toMatchObject({ done: true, outcome: null });
    does(table, "stand");
    expect(hands(table)[0]).toMatchObject({ outcome: "won", got: 20 });
  });
  test("not with other cards, not with three, and not when it is off", () => {
    const table = dealt([EIGHT, NINE, SEVEN, KING, TWO]);
    expect(costOf(table, RULES, 0, "split")).toBeNull();
    does(table, "hit");
    expect(costOf(table, RULES, 0, "double")).toBeNull();
    const without = { ...RULES, split: false, double: false };
    const plain = dealt([EIGHT, NINE, EIGHT, KING], 1, without);
    expect(costOf(plain, without, 0, "split")).toBeNull();
    expect(costOf(plain, without, 0, "double")).toBeNull();
  });
});

describe("rules that a dealer can have", () => {
  const plays = (cards: readonly number[], rules: Partial<Rules>) => {
    const own = { ...RULES, ...rules };
    const table = dealt(cards, 1, own);
    choose(table, own, 0, "stand", luck);
    return table;
  };
  test("a draw is for the dealer, also with an ace and a ten", () => {
    const table = plays([TEN, NINE, NINE, KING], { draws: false });
    expect(hands(table)[0]).toMatchObject({ outcome: "lost", got: 0 });
    const both = dealt([ACE, KING, KING, ACE], 1, { ...RULES, draws: false });
    expect(hands(both)[0]).toMatchObject({ outcome: "lost", got: 0 });
  });
  test("the dealer goes on until 18", () => {
    const table = plays([TEN, NINE, KING, EIGHT, FIVE], { stands: 18 });
    expect(table.dealer).toEqual([NINE, EIGHT, FIVE]);
    expect(hands(table)[0]).toMatchObject({ outcome: "won" });
  });
  test("both cards lie open, and then there is no secret", () => {
    const table = dealt([TEN, NINE, TWO, SEVEN], 1, { ...RULES, open: true });
    expect(viewOf(table, { open: true }).dealer).toEqual([NINE, SEVEN]);
    expect(secretOf(table, { open: true })).toBeNull();
    // Whoever sees 16 there stands on 12.
    const hand = { cards: [TEN, TWO], split: false };
    expect(bestChoice(hand, [NINE, SEVEN], RULES)).toBe("stand");
    expect(bestChoice(hand, NINE, RULES)).toBe("hit");
  });
});

describe("bets, and going away", () => {
  test("chips can go on and off until somebody is ready", () => {
    const table = openTable(RULES, luck);
    expect(bet(table, 0, 5)).toBe(false);
    sit(table, 0);
    for (const much of [0, -5, 2.5, Number.NaN]) expect(bet(table, 0, much)).toBe(false);
    expect([bet(table, 0, 5), bet(table, 0, 25), undo(table, 0)]).toEqual([true, true, 30]);
    bet(table, 0, 5);
    expect(ready(table, 0)).toBe(true);
    expect(bet(table, 0, 5)).toBe(false);
  });
  test("ready is for one deal: when the round is over nobody is", () => {
    const table = openTable(RULES, luck);
    for (const seat of [0, 1]) sit(table, seat);
    bet(table, 0, 5);
    for (const seat of [0, 1]) ready(table, seat);
    deal(table, RULES, luck);
    expect(table.seats.map((s) => s.ready)).toEqual([false, false]);
  });
  test("nobody plays without a bet", () => {
    const table = openTable(RULES, luck);
    sit(table, 0);
    ready(table, 0);
    expect(deal(table, RULES, luck)).toBe(false);
    expect(table.phase).toBe("bet");
  });
  test("whoever leaves in the middle of a hand gets half of it", () => {
    const table = dealt([TEN, TWO, NINE, SIX, FIVE, EIGHT], 2);
    expect(owed(table, 0)).toBe(5);
    expect(leave(table, 0)).toBe(5);
    does(table, "stand", 1);
    expect(table.phase).toBe("paid");
    expect(owed(table, 1)).toBe(0);
  });
});

describe("the odds", () => {
  test("a good player does what every table of blackjack says", () => {
    const does = (cards: number[], open: number) =>
      bestChoice({ cards, split: false }, open, RULES);
    expect(does([TEN, SIX], SIX)).toBe("stand");
    expect(does([TEN, SIX], SEVEN)).toBe("hit");
    expect(does([SIX, FIVE], SIX)).toBe("double");
    expect(does([EIGHT, EIGHT], TEN)).toBe("split");
    expect(does([ACE, ACE], NINE)).toBe("split");
    expect(does([TEN, KING], SIX)).toBe("stand");
    expect(does([ACE, SEVEN], NINE)).toBe("hit");
  });
  test("what a hand is worth", () => {
    // 20 against a 6 wins seven times out of ten.
    const { stand } = worthOfChoices({ cards: [TEN, KING], split: false }, SIX, RULES);
    expect(stand).toBeCloseTo(0.704, 2);
    expect(chanceOf({ cards: [TEN, KING], outcome: "lost" }, [SIX])).toBe(-1);
  });
  test("what it remembers for one dealer does not count for another", () => {
    const hand = { cards: [TEN, SEVEN], split: false };
    const stand = (rules: Rules) => worthOfChoices(hand, TEN, rules).stand as number;
    const before = stand(RULES);
    // A draw that is lost, and a dealer who goes on until 18: both are another answer.
    expect(stand({ ...RULES, draws: false })).toBeLessThan(before - 0.05);
    expect(stand({ ...RULES, stands: 18 })).not.toBeCloseTo(before, 2);
    expect(stand(RULES)).toBe(before);
    const few = { cards: [TWO, TWO, TWO, TWO, THREE], split: false };
    const hit = (many: number) => worthOfChoices(few, TEN, { ...RULES, many }).hit as number;
    expect(hit(6)).toBeGreaterThan(hit(0) + 0.3);
  });
  test("how much hangs on the next card", () => {
    const with20 = { cards: [TEN, KING], outcome: null };
    // The dealer has 16: over 21 or not, that decides it for whoever has 12.
    expect(tensionOf({ cards: [TEN, TWO], outcome: null }, [TEN, SIX])).toBeCloseTo(0.973, 2);
    expect(tensionOf(with20, [TEN, SIX])).toBeLessThan(0.6);
    // The dealer is done, or the hand is.
    expect(tensionOf(with20, [TEN, SEVEN])).toBe(0);
    expect(tensionOf({ cards: [TEN, KING, FIVE], outcome: "lost" }, [TEN, SIX])).toBe(0);
  });
});

test("a thousand rounds with five: no chip appears or vanishes, and the house keeps very little", () => {
  const fate = dice(20261229);
  const table = openTable(RULES, fate);
  for (let k = 0; k < 5; k++) sit(table, k);
  let [put, got] = [0, 0];
  for (let round = 0; round < 1000; round++) {
    for (let k = 0; k < 5; k++) bet(table, k, 10);
    let cost = 50;
    deal(table, RULES, fate);
    for (let k = 0; k < 5; k++) {
      for (let hand = handOf(seatOf(table, k)); hand; hand = handOf(seatOf(table, k))) {
        cost += choose(table, RULES, k, bestChoice(hand, table.dealer[0] ?? 0, RULES), fate) ?? 0;
      }
    }
    expect(table.phase).toBe("paid");
    expect(table.seats.reduce((sum, s) => sum + putOf(s), 0)).toBe(cost);
    put += cost;
    got += table.seats.reduce((sum, s) => sum + gotOf(s), 0);
    const round = [...table.dealer, ...table.seats.flatMap((s) => s.hands.flatMap((h) => h.cards))];
    for (const card of new Set(round)) {
      expect(round.filter((c) => c === card).length).toBeLessThanOrEqual(RULES.decks);
    }
    clear(table);
  }
  expect(got / put).toBeGreaterThan(0.93);
  expect(got / put).toBeLessThan(1.05);
});

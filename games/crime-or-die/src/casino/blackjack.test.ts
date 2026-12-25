/** The rules of blackjack, and that nobody can win or lose a dollar that is not there. */
import { describe, expect, test, vi } from "vitest";
import { Rng } from "../map/index";
import {
  BET,
  BETS,
  Blackjack,
  type BlackjackView,
  CHOOSES,
  DEAL,
  DOUBLE,
  HIT,
  STAND,
  UNDO,
} from "./blackjack";
import { countOf, HIDDEN, isNatural, Shoe, worthOf } from "./cards";
import { FREE, House } from "./house";

vi.setConfig({ testTimeout: 60_000 });
const [ACE, TWO, FIVE, SIX, NINE, TEN, KING] = [0, 1, 4, 5, 8, 9, 12] as const;

describe("cards", () => {
  test("an ace is 11 as long as that fits", () => {
    expect(countOf([ACE, SIX])).toEqual({ sum: 17, soft: true });
    expect(countOf([ACE, SIX, TEN])).toEqual({ sum: 17, soft: false });
    expect(countOf([ACE, ACE, NINE])).toEqual({ sum: 21, soft: true });
    expect(countOf([KING, TEN, TWO])).toEqual({ sum: 22, soft: false });
    expect(countOf([KING, HIDDEN]).sum).toBe(10);
    expect([isNatural([ACE, KING]), isNatural([FIVE, SIX, TEN])]).toEqual([true, false]);
  });
  test("a shoe has four of every card, and is shuffled between two rounds when it is nearly empty", () => {
    const shoe = new Shoe(new Rng(3, 3));
    const seen = new Map<number, number>();
    for (let k = 0; k < 208; k++) {
      const c = shoe.draw();
      seen.set(c, (seen.get(c) ?? 0) + 1);
    }
    expect(seen.size).toBe(52);
    expect([...seen.values()].every((n) => n === 4)).toBe(true);
    expect(shoe.shuffles).toBe(1);
    shoe.tidy();
    expect(shoe.shuffles).toBe(2);
    shoe.tidy();
    expect(shoe.shuffles).toBe(2);
  });
});

/** A table, and somebody with a lot of cash on every seat. */
function sits(seats: number, level: 0 | 1 | 2 | 3 = 3, seed = 11) {
  const house = new House(level, FREE);
  const table = new Blackjack(house, new Rng(seed, 1));
  const cash = Array.from({ length: seats }, () => 1e6);
  for (let k = 0; k < seats; k++) table.sit(k);
  const ask = (seat: number, what: number, much = 0) => {
    const costs = table.ask(seat, what, much, cash[seat] as number);
    cash[seat] = (cash[seat] as number) - costs;
    return costs;
  };
  const view = (seat = 0) => table.view(seat) as BlackjackView;
  const own = (seat = 0) => view(seat).hands.find((h) => h.seat === seat);
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 0.05) {
      for (const { seat, much } of table.step(0.05)) cash[seat] = (cash[seat] as number) + much;
    }
  };
  /** Until they can bet again. */
  const ends = () => {
    for (let k = 0; k < 2000 && view().phase !== "bet"; k++) run(0.05);
  };
  return { house, table, cash, ask, view, own, run, ends };
}

/** What somebody does who knows the odds: without splitting, as nobody can do that here. */
function plays(cards: readonly number[], up: number): number {
  const { sum, soft } = countOf(cards);
  const d = worthOf(up);
  const two = cards.length === 2;
  if (soft) {
    if (two && ((sum <= 14 && d >= 5 && d <= 6) || (sum <= 16 && d >= 4 && d <= 6))) return DOUBLE;
    if (two && sum >= 17 && sum <= 18 && d >= 3 && d <= 6) return DOUBLE;
    return sum >= 19 || (sum === 18 && d <= 8) ? STAND : HIT;
  }
  const strong = (sum === 11 && d <= 10) || (sum === 10 && d <= 9);
  if (two && (strong || (sum === 9 && d >= 3 && d <= 6))) return DOUBLE;
  if (sum >= 17) return STAND;
  if (sum >= 13) return d <= 6 ? STAND : HIT;
  return sum === 12 && d >= 4 && d <= 6 ? STAND : HIT;
}

describe("a round", () => {
  test("alone nobody is in a hurry, and only one card of the dealer is open", () => {
    const t = sits(1);
    expect(t.ask(0, BET, 50)).toBe(50);
    expect(t.ask(0, BET, 100)).toBe(100);
    t.run(60);
    expect(t.view()).toMatchObject({ phase: "bet", left: null });
    t.ask(0, DEAL);
    t.run(0.1);
    // Until a round in which somebody can choose.
    for (let k = 0; k < 20 && t.view().phase !== "turn"; k++) {
      t.ends();
      t.run(5);
      t.ends();
      t.ask(0, BET, 50);
      t.ask(0, DEAL);
      t.run(0.1);
    }
    const now = t.view();
    expect(now.phase).toBe("turn");
    expect(now.dealer[1]).toBe(HIDDEN);
    expect(now.left).toBeNull();
    // Nor in anything else that goes to a page.
    expect(t.table.secret).not.toBeNull();
    expect(JSON.stringify(now)).not.toContain("secret");
    t.run(60);
    expect(t.view().phase).toBe("turn");
    t.ask(0, STAND);
    t.ends();
    expect(t.view().phase).toBe("bet");
  });

  test("chips come back until the cards do", () => {
    const t = sits(1);
    t.ask(0, BET, 250);
    expect(t.ask(0, UNDO)).toBe(-250);
    expect(t.cash[0]).toBe(1e6);
    expect(t.own()?.bet).toBe(0);
    // No more than a tenth of the purse, and only chips that there are.
    expect(t.ask(0, BET, 500)).toBe(500);
    expect(t.ask(0, BET, 50)).toBe(0);
    t.ask(0, UNDO);
    expect(t.ask(0, BET, 70)).toBe(0);
    expect(t.table.ask(0, BET, 100, 99)).toBe(0);
  });

  test("friends choose at the same moment, and whoever says nothing stands", () => {
    const t = sits(3, 3, 4);
    t.ask(0, BET, 50);
    t.run(1);
    expect(t.view().left).toBeLessThan(BETS);
    t.ask(1, BET, 100);
    // The third one does not bet, so the clock has to run out.
    t.ask(0, DEAL);
    t.ask(1, DEAL);
    t.run(5);
    expect(t.view().phase).toBe("bet");
    t.run(BETS - 5);
    expect(t.view().phase).not.toBe("bet");
    expect(t.own(2)?.cards).toEqual([]);
    for (let k = 0; k < 30 && t.view().phase !== "turn"; k++) {
      t.ends();
      for (const s of [0, 1]) t.ask(s, BET, 50);
      for (const s of [0, 1, 2]) t.ask(s, DEAL);
      t.run(BETS + 0.2);
    }
    const before = t.view().hands.map((h) => h.cards.length);
    const open = [0, 1].filter((s) => !t.own(s)?.done);
    const [first] = open as [number];
    t.ask(first, HIT);
    if (open.length > 1) {
      t.run(1);
      // Nothing happens before the other one chose, or time is up.
      expect(t.view().hands.map((h) => h.cards.length)).toEqual(before);
      expect(t.own(first)?.done).toBe(true);
    }
    t.run(CHOOSES);
    expect(t.own(first)?.cards.length).toBe((before[first] ?? 0) + 1);
  });

  test("doubling is one card for twice the bet, and only with the first two", () => {
    const t = sits(1, 3, 8);
    let done = 0;
    for (let k = 0; k < 60 && done < 5; k++) {
      t.ask(0, BET, 100);
      t.ask(0, DEAL);
      t.run(0.1);
      if (t.view().phase === "turn") {
        if (k % 2 === 0) {
          expect(t.ask(0, DOUBLE, 50)).toBe(0);
          expect(t.ask(0, DOUBLE, 100)).toBe(100);
          t.run(0.1);
          expect(t.own()).toMatchObject({ bet: 200, done: true });
          expect(t.own()?.cards.length).toBe(3);
          done++;
        } else {
          t.ask(0, HIT);
          t.run(0.1);
          if (t.view().phase === "turn") expect(t.ask(0, DOUBLE, 100)).toBe(0);
          t.ask(0, STAND);
        }
      }
      t.ends();
    }
    expect(done).toBe(5);
  });
});

describe("money", () => {
  test("in the long run whoever plays well loses about one dollar of a hundred", () => {
    const house = new House(3, FREE);
    const table = new Blackjack(house, new Rng(2026, 7));
    table.sit(0);
    let [put, back] = [0, 0];
    for (let k = 0; k < 250_000; k++) {
      // A purse that never runs out, for the odds alone.
      house.purse = 1e6;
      put += table.ask(0, BET, 100, 1e6);
      table.ask(0, DEAL, 0, 1e6);
      table.step(0.01);
      for (let step = 0; step < 40; step++) {
        const v = table.view(0) as BlackjackView;
        if (v.phase === "bet") break;
        const own = v.hands[0];
        if (v.phase === "turn" && own) {
          const what = plays(own.cards, v.dealer[0] as number);
          put += table.ask(0, what, what === DOUBLE ? own.bet : 0, 1e6);
        }
        for (const { much } of table.step(10)) back += much;
      }
    }
    // Of the first bet, as books count it.
    const edge = (put - back) / (250_000 * 100);
    expect(edge).toBeGreaterThan(0.003);
    expect(edge).toBeLessThan(0.019);
  });

  test("no dollar comes or goes, also when somebody leaves in the middle of a hand", () => {
    const rng = new Rng(9, 9);
    const t = sits(5, 1, 21);
    const all = () => {
      let sum = t.house.purse;
      for (const c of t.cash) sum += c;
      // What lies there before the cards is in nobody's purse.
      if (t.view().phase === "bet") for (const h of t.view().hands) sum += h.bet;
      return sum;
    };
    const begin = all();
    for (let k = 0; k < 6000; k++) {
      const seat = rng.int(5);
      const v = t.view(seat);
      const roll = rng.int(12);
      if (roll === 0) {
        t.cash[seat] = (t.cash[seat] as number) + t.table.leave(seat);
        t.table.sit(seat);
      } else if (v.phase === "bet") {
        const what = [BET, BET, BET, UNDO, DEAL, DEAL][roll % 6] as number;
        t.ask(seat, what, what === BET ? (v.chips[rng.int(4)] ?? 0) : 0);
      } else t.ask(seat, [HIT, STAND, DOUBLE][roll % 3] as number, t.own(seat)?.bet ?? 0);
      t.run(rng.next() * 1.2);
      expect(all()).toBe(begin);
      expect(t.house.purse).toBeGreaterThanOrEqual(0);
    }
    expect(t.view().round).toBeGreaterThan(120);
  });

  test("when all of them win more than there is, they share it, and nobody gets less than their bet", () => {
    let broke = 0;
    for (let seed = 0; seed < 60 && broke < 3; seed++) {
      const t = sits(5, 3, seed);
      t.house.gives(4999);
      for (let s = 0; s < 5; s++) {
        t.ask(s, BET, 500);
        t.ask(s, DEAL);
      }
      t.run(0.1);
      for (let k = 0; k < 5; k++) t.ask(k, STAND);
      for (let k = 0; k < 400 && t.view().phase !== "paid"; k++) t.run(0.05);
      const wins = t.view().hands.filter((h) => h.outcome === "won" || h.outcome === "natural");
      for (const h of wins) expect(h.got).toBeGreaterThanOrEqual(h.bet);
      if (wins.length >= 3 && t.house.purse < 5) broke++;
    }
    expect(broke).toBeGreaterThan(0);
  });

  test("before the cards a save has the whole bet, and in the middle of a hand half of it", () => {
    const t = sits(1, 3, 5);
    t.ask(0, BET, 100);
    expect(t.table.owed(0)).toBe(100);
    for (let k = 0; k < 30; k++) {
      t.ask(0, DEAL);
      t.run(0.1);
      if (t.view().phase === "turn") break;
      t.ends();
      t.ask(0, BET, 100);
    }
    expect(t.table.owed(0)).toBe(50);
  });
});

/**
 * Blackjack in a casino: its money, its clock, and when somebody gets what they won. The rules of the cards themselves are tested
 * in `@games/cards`.
 */
import { bestChoice, HIDDEN, handOf, seatOf, type Table } from "@games/cards";
import { describe, expect, test, vi } from "vitest";
import { Rng } from "../map/index";
import {
  ASKS,
  BET,
  Blackjack,
  type BlackjackView,
  DEAL,
  DOUBLE,
  HIT,
  SEEN,
  SPLIT,
  STAND,
  TABLE,
  UNDO,
  WAITS,
} from "./blackjack";
import { FREE, House } from "./house";

vi.setConfig({ testTimeout: 60_000 });
const [ACE, SIX, SEVEN, EIGHT, NINE, TEN, KING] = [0, 5, 6, 7, 8, 9, 12] as const;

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
  const own = (seat = 0) => seatOf(view().cards, seat);
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 0.05) {
      for (const { seat, much } of table.step(0.05)) cash[seat] = (cash[seat] as number) + much;
    }
  };
  /** The next cards that come out of the shoe: one for everybody, one for the dealer, and that twice. */
  const cards = (...next: number[]) => {
    (table as unknown as { table: Table }).table.shoe.cards.push(...next.reverse());
  };
  /** They all put this down, and are ready. */
  const bets = (much: number) => {
    for (let k = 0; k < seats; k++) {
      ask(k, BET, much);
      ask(k, DEAL);
    }
  };
  return { house, table, cash, ask, view, own, run, cards, bets };
}

describe("a round", () => {
  test("alone nobody is in a hurry, and nobody's page has the hidden card", () => {
    const t = sits(1);
    expect(t.ask(0, BET, 50)).toBe(50);
    expect(t.ask(0, BET, 100)).toBe(100);
    t.run(60);
    expect(t.view()).toMatchObject({ left: null, cards: { phase: "bet" } });
    t.cards(TEN, NINE, SEVEN, SIX);
    t.ask(0, DEAL);
    expect(t.view()).toMatchObject({
      left: null,
      cards: { phase: "turn", dealer: [NINE, HIDDEN] },
    });
    expect(t.table.secret).toBe(SIX);
    expect(JSON.stringify(t.view())).not.toContain("secret");
    t.run(60);
    expect(t.view().cards.phase).toBe("turn");
    t.ask(0, STAND);
    // The dealer plays at once, and the pages take their time to show it.
    expect(t.view().cards.phase).toBe("paid");
    expect(t.table.secret).toBeNull();
  });

  test("chips come back until the cards do", () => {
    const t = sits(1);
    t.ask(0, BET, 250);
    expect(t.ask(0, UNDO)).toBe(-250);
    expect(t.cash[0]).toBe(1e6);
    expect(t.own()?.bet).toBe(0);
    // No more than a tenth of the safe, no less than a chip, and no more than they have.
    expect(t.ask(0, BET, 500)).toBe(500);
    expect(t.ask(0, BET, 50)).toBe(0);
    t.ask(0, UNDO);
    for (const much of [49, 0, -50, 501, 75.5, Number.NaN]) expect(t.ask(0, BET, much)).toBe(0);
    expect(t.table.ask(0, BET, 100, 99)).toBe(0);
    expect(t.cash[0]).toBe(1e6);
    expect(t.table.ask(7, BET, 100, 1000)).toBe(0);
  });

  test("everybody takes cards at their own pace", () => {
    const t = sits(2);
    // Two, two, and the dealer. Then one more for the first, while the other one still thinks.
    t.cards(TEN, NINE, SEVEN, SIX, SIX, TEN, EIGHT);
    t.bets(100);
    t.ask(0, HIT);
    expect(t.own(0)?.hands[0]?.cards).toHaveLength(3);
    expect(t.own(1)?.hands[0]?.cards).toHaveLength(2);
    expect(t.view().cards.phase).toBe("turn");
  });

  test("double and split cost as much again, and what they saw may be over already", () => {
    const t = sits(1);
    t.cards(EIGHT, SIX, EIGHT + 13, TEN, NINE, TEN);
    t.bets(100);
    expect(t.ask(0, SPLIT, 50)).toBe(0);
    expect(t.table.ask(0, SPLIT, 100, 99)).toBe(0);
    expect(t.ask(0, SPLIT, 100)).toBe(100);
    expect(t.own()?.hands.map((h) => h.cards)).toEqual([
      [EIGHT, NINE],
      [EIGHT + 13, TEN],
    ]);
    // Once in a round.
    expect(t.ask(0, SPLIT, 100)).toBe(0);
    expect(t.ask(0, DOUBLE, 100)).toBe(100);
    expect(t.own()?.hands[0]).toMatchObject({ bet: 200, done: true });
    expect(t.cash[0]).toBe(1e6 - 300);
  });
});

describe("the clock", () => {
  test("it runs when somebody waits, and then the cards come without the others", () => {
    const t = sits(3);
    t.ask(0, BET, 50);
    t.run(5);
    expect(t.view().left).toBeNull();
    t.ask(1, BET, 100);
    t.ask(0, DEAL);
    expect(t.view().left).toBe(WAITS);
    t.run(WAITS - 1);
    expect(t.view().cards.phase).toBe("bet");
    t.run(1.2);
    // Chips that lie there play, also without "ready". The third one has none.
    expect(t.view().cards.seats.map((s) => s.hands.length)).toEqual([1, 1, 0]);
  });

  test("whoever says nothing stands, and after two times nobody waits for them", () => {
    const t = sits(2);
    t.cards(TEN, NINE, SEVEN, SIX, SEVEN, TEN);
    t.bets(50);
    t.ask(0, STAND);
    expect(t.view().left).toBe(WAITS);
    t.run(WAITS + 0.2);
    expect(t.view().cards.phase).toBe("paid");
    expect(t.own(1)?.hands[0]?.cards).toHaveLength(2);
    // Now they do not even bet.
    t.run(20);
    t.ask(0, BET, 50);
    t.ask(0, DEAL);
    expect(t.view().cards.phase).toBe("bet");
    t.run(WAITS + 0.2);
    expect(t.view().cards.phase).not.toBe("bet");
    if (t.view().cards.phase === "turn") t.ask(0, STAND);
    t.run(20);
    t.ask(0, BET, 50);
    t.ask(0, DEAL);
    // No waiting this time, until they do something again.
    expect(t.view().cards.phase).not.toBe("bet");
  });

  test("whoever stands up does not hold up the others", () => {
    const t = sits(2);
    t.ask(0, BET, 50);
    t.ask(0, DEAL);
    expect(t.view().cards.phase).toBe("bet");
    t.table.leave(1);
    expect(t.view().cards.phase).not.toBe("bet");
  });
});

describe("money", () => {
  /** 20 against 17, for 100. */
  const wins = () => {
    const t = sits(1);
    t.cards(TEN, SEVEN, KING, TEN + 13);
    t.bets(100);
    t.ask(0, STAND);
    return t;
  };
  test("they get it when their page has shown it, and otherwise a bit later", () => {
    const t = wins();
    t.run(0.3);
    expect(t.cash[0]).toBe(1e6 - 100);
    // It is theirs already.
    expect(t.table.owed(0)).toBe(200);
    t.ask(0, SEEN);
    t.run(0.05);
    expect(t.cash[0]).toBe(1e6 + 100);
    expect(t.table.owed(0)).toBe(0);
    // Not twice.
    t.ask(0, SEEN);
    t.run(30);
    expect(t.cash[0]).toBe(1e6 + 100);

    const late = wins();
    late.run(3);
    expect(late.cash[0]).toBe(1e6 - 100);
    late.run(9);
    expect(late.cash[0]).toBe(1e6 + 100);
  });
  test("with the next bet or on their feet they have it at once", () => {
    const next = wins();
    next.ask(0, BET, 50);
    next.run(0.05);
    expect(next.cash[0]).toBe(1e6 + 50);
    const up = wins();
    expect(up.table.leave(0)).toBe(200);
    up.run(30);
    expect(up.cash[0]).toBe(1e6 - 100);
    // And whoever comes then finds an empty table.
    up.table.sit(0);
    expect(up.view().cards).toMatchObject({ phase: "bet", dealer: [] });
  });
  test("a win that is on its way does not get lost when they get up in that same moment", () => {
    // The next round is over at once, before the money of the last one was given out.
    const again = () => {
      const t = wins();
      t.cards(ACE, SEVEN, KING, TEN + 13);
      t.bets(100);
      expect(t.view().cards.phase).toBe("paid");
      expect(t.table.owed(0)).toBe(200 + 250);
      return t;
    };
    const up = again();
    expect(up.table.leave(0)).toBe(200 + 250);
    expect(up.table.owed(0)).toBe(0);
    // And not twice, also not to who sits down there next.
    up.table.sit(0);
    up.run(30);
    expect(up.cash[0]).toBe(1e6 - 200);
    const stays = again();
    stays.run(30);
    expect(stays.cash[0]).toBe(1e6 - 200 + 450);
  });
  test("an ace with a ten pays 3 to 2, and half a dollar is for them", () => {
    const t = sits(1, 0);
    t.cards(ACE, SEVEN, KING, TEN);
    t.bets(5);
    expect(t.table.owed(0)).toBe(13);
  });
  test("before the cards a save has the whole bet, and in the middle of a hand half of it", () => {
    const t = sits(1, 3, 5);
    t.cards(TEN, NINE, SEVEN, SIX);
    t.ask(0, BET, 100);
    expect(t.table.owed(0)).toBe(100);
    t.ask(0, DEAL);
    expect(t.table.owed(0)).toBe(50);
  });

  test("no dollar comes or goes, also when somebody leaves in the middle of a hand", () => {
    const rng = new Rng(9, 9);
    const t = sits(5, 1, 21);
    const all = () => {
      let sum = t.house.won;
      for (const [k, c] of t.cash.entries()) {
        sum += c;
        const lies = t.view().cards.phase === "bet" ? (t.own(k)?.bet ?? 0) : 0;
        // What lies there before the cards is nobody's yet, and what they won is on its way.
        const half = (t.own(k)?.hands ?? []).filter((h) => !h.done);
        sum += lies + won(k, lies, half);
      }
      return sum;
    };
    const won = (k: number, lies: number, half: { bet: number }[]) =>
      t.table.owed(k) - lies - half.reduce((s, h) => s + Math.floor(h.bet / 2), 0);
    const begin = all();
    let splits = 0;
    for (let k = 0; k < 12_000; k++) {
      const seat = rng.int(5);
      const { phase } = t.view().cards;
      const roll = rng.int(12);
      if (roll === 0) {
        t.cash[seat] = (t.cash[seat] as number) + t.table.leave(seat);
        t.table.sit(seat);
      } else if (phase === "turn") {
        const bet = handOf(t.own(seat))?.bet ?? 0;
        const what = [HIT, STAND, DOUBLE, SPLIT][roll % 4] as number;
        if (t.ask(seat, what, what === DOUBLE || what === SPLIT ? bet : 0) > 0) splits++;
      } else {
        const what = [BET, BET, SEEN, UNDO, DEAL, DEAL][roll % 6] as number;
        t.ask(seat, what, what === BET ? (t.view().chips[rng.int(4)] ?? 0) : 0);
      }
      t.run(rng.next() * 1.2);
      expect(all()).toBe(begin);
    }
    expect(t.view().round).toBeGreaterThan(120);
    expect(splits).toBeGreaterThan(50);
  });

  test("whoever plays well loses nothing in the long run, and wins nothing either", () => {
    // Exactly it is measured with 27 million rounds: 0.00%. Here only that nothing is broken.
    const table = new Blackjack(new House(3, FREE), new Rng(2026, 7));
    table.sit(0);
    const known = new Map<string, number>();
    let [put, back] = [0, 0];
    const rounds = 60_000;
    for (let k = 0; k < rounds; k++) {
      put += table.ask(0, BET, 100, 1e6);
      table.ask(0, DEAL, 0, 1e6);
      for (let step = 0; step < 24; step++) {
        const { cards } = table.view(0) as BlackjackView;
        const own = seatOf(cards, 0);
        const hand = handOf(own);
        if (cards.phase !== "turn" || !own || !hand) break;
        const low = (c: number) => Math.min(c % 13, 9);
        const key = `${hand.cards.map(low).sort()}|${low(cards.dealer[0] ?? 0)}|${own.hands.length}`;
        const rules = own.hands.length > 1 ? { ...TABLE, split: false } : TABLE;
        const what = known.get(key) ?? ASKS[bestChoice(hand, cards.dealer.slice(0, 1), rules)];
        known.set(key, what);
        put += table.ask(0, what, what === DOUBLE || what === SPLIT ? hand.bet : 0, 1e6);
      }
      for (const { much } of table.step(60)) back += much;
    }
    const edge = (put - back) / (rounds * 100);
    expect(Math.abs(edge)).toBeLessThan(0.017);
  });
});

test("five friends never run out of cards, and no card is there more often than in two decks", () => {
  const t = sits(5, 3, 4);
  for (let k = 0; k < 120; k++) {
    t.bets(50);
    for (let seat = 0; seat < 5; seat++) {
      for (let n = 0; n < 12 && t.view().cards.phase === "turn"; n++) {
        const hand = handOf(t.own(seat));
        if (!hand) break;
        const split = t.ask(seat, SPLIT, hand.bet) > 0;
        if (!split) t.ask(seat, HIT);
      }
    }
    const { dealer, seats, phase } = t.view().cards;
    expect(phase).toBe("paid");
    const seen = new Map<number, number>();
    for (const c of [...dealer, ...seats.flatMap((s) => s.hands.flatMap((h) => h.cards))]) {
      seen.set(c, (seen.get(c) ?? 0) + 1);
    }
    expect(Math.max(...seen.values())).toBeLessThanOrEqual(2);
    t.run(0.1);
  }
});

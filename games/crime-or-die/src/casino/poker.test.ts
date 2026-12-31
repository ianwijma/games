/**
 * Fast poker in a casino: who pays what and when, the guests of the house, the clock, and that nobody sees what they should not.
 * The rules themselves are tested in `packages/cards`.
 */
import { DEAREST, HIDDEN, pokerSeat, priceOf } from "@games/cards/poker";
import { describe, expect, test, vi } from "vitest";
import { Rng } from "../map/num";
import { FREE, House, type Level } from "./house";
import { entryOf, IN, OUT, Poker, SEEN, SHOW, STAY, TWICE, WAITS } from "./poker";
import { GUESTS, habitsOf, nextGuest } from "./pokerguests";
import type { PokerView } from "./pokerview";

vi.setConfig({ testTimeout: 60_000 });
const CHOICE = { [OUT]: "out", [STAY]: "stay", [TWICE]: "double" } as const;
type Choice = keyof typeof CHOICE;

function sits(seats: number, level: Level = 3, seed = 6) {
  const house = new House(level, FREE);
  const table = new Poker(house, new Rng(seed, 3), level);
  const cash = Array.from({ length: seats }, () => 100_000);
  for (let k = 0; k < seats; k++) table.sit(k);
  const view = (seat = 0) => table.view(seat) as PokerView;
  const own = (seat = 0) => pokerSeat(view(seat).cards, seat);
  const asks = (seat: number, what: number, much: number) => {
    const costs = table.ask(seat, what, much, cash[seat] as number);
    cash[seat] = (cash[seat] as number) - costs;
    return costs;
  };
  /** In the next hand, for what that costs. */
  const enters = (seat = 0) => asks(seat, IN, entryOf(view(seat), cash[seat] as number));
  /** What the page asks: a choice with its price. Staying when they cannot double. */
  const picks = (seat: number, what: Choice): number => {
    const price = priceOf(view(seat).cards, seat, CHOICE[what], cash[seat]);
    if (price !== null) return asks(seat, what, price);
    return what === TWICE ? picks(seat, STAY) : 0;
  };
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 0.05) {
      for (const { seat, much } of table.step(0.05)) cash[seat] = (cash[seat] as number) + much;
    }
  };
  /** Everybody who is asked does this, until the hand is over. */
  const ends = (what: Choice = STAY) => {
    for (let k = 0; k < 40 && !["show", "rest"].includes(view().cards.phase); k++) {
      for (let s = 0; s < seats; s++) picks(s, what);
    }
    expect(view().cards.phase).toBe("show");
  };
  return { house, table, cash, view, own, asks, enters, picks, run, ends };
}

describe("a hand", () => {
  test("guests of the house fill up the table, and alone nobody is in a hurry", () => {
    const t = sits(1);
    expect(t.view().guests).toHaveLength(3);
    expect(t.view().cards.phase).toBe("rest");
    // In for the first step, and the cards come at once.
    expect(t.enters()).toBe(50);
    const { cards, left, first } = t.view();
    expect(cards).toMatchObject({ phase: "choose", step: 0, unit: 50, pot: 200 });
    expect([left, first]).toEqual([null, 50]);
    // They have chosen already, and nobody knows what.
    expect(cards.seats.filter((s) => s.seat !== 0).every((s) => s.chose)).toBe(true);
    t.run(200);
    expect(t.view().cards.step).toBe(0);
    expect(t.picks(0, STAY)).toBe(50);
  });

  test("a tap that is too late, or for another price, does nothing", () => {
    const t = sits(1);
    expect(t.asks(0, STAY, 50)).toBe(0);
    expect(t.asks(0, IN, 40)).toBe(0);
    t.enters();
    expect(t.asks(0, IN, 50)).toBe(0);
    expect(t.asks(0, STAY, 100)).toBe(0);
    expect(t.asks(0, TWICE, 50)).toBe(0);
    expect(t.own()?.choice).toBeNull();
  });

  test("whoever said that they play can still change their mind", () => {
    const t = sits(2);
    expect(t.enters(0)).toBe(50);
    expect(t.view(1).ready).toEqual([0]);
    expect(t.table.owed(0)).toBe(50);
    expect(t.asks(0, OUT, 0)).toBe(-50);
    expect([t.view().ready, t.cash[0]]).toEqual([[], 100_000]);
  });

  test("nobody sees the cards or the choice of somebody else", () => {
    const t = sits(3, 0);
    for (let hand = 0; hand < 30; hand++) {
      for (const s of [0, 1, 2]) t.enters(s);
      for (let k = 0; k < 12; k++) {
        for (const me of [0, 1, 2]) {
          const { cards } = t.view(me);
          expect(cards).not.toHaveProperty("deck");
          for (const s of cards.seats) {
            if (s.seat === me) continue;
            expect([s.choice, s.under]).toEqual([null, null]);
            if (!s.open) expect(s.cards.every((c) => c === HIDDEN)).toBe(true);
            if (cards.phase !== "show") expect(s.open).toBe(false);
          }
        }
        t.picks(k % 3, k % 5 === 4 ? TWICE : STAY);
      }
      t.ends();
      t.run(30);
    }
  });

  test("a hand costs at most fifteen steps, and with less somebody is all in", () => {
    const rich = sits(1, 0, 4);
    rich.enters();
    rich.ends(TWICE);
    expect(100_000 - (rich.cash[0] as number)).toBeLessThanOrEqual(5 * DEAREST);
    const poor = sits(1, 0, 4);
    poor.cash[0] = 12;
    expect(poor.enters()).toBe(5);
    let paid = 5;
    for (let k = 0; k < 6; k++) paid += poor.picks(0, STAY);
    expect(paid).toBe(12);
    expect(poor.cash[0]).toBe(0);
    // They stay until the end without paying more.
    expect(poor.view().cards.phase).toBe("show");
    expect(poor.own()).toMatchObject({ out: false, all: true });
  });

  test("after a hand somebody may show what they had", () => {
    const t = sits(2);
    for (const s of [0, 1]) t.enters(s);
    t.picks(0, OUT);
    t.ends();
    expect(pokerSeat(t.view(1).cards, 0)?.cards).toEqual([HIDDEN, HIDDEN]);
    t.asks(0, SHOW, 0);
    expect(pokerSeat(t.view(1).cards, 0)?.cards).toEqual(t.own(0)?.cards);
  });
});

describe("friends at one table", () => {
  test("a guest gets up for each of them, and there are always four", () => {
    const t = sits(1);
    const names = () => t.view().guests.map(([, who]) => who);
    expect(new Set(names()).size).toBe(3);
    t.table.sit(5);
    // Only between two hands, so nothing jumps.
    expect(t.view().guests).toHaveLength(2);
    t.cash[5] = 1000;
    for (const s of [0, 5]) t.enters(s);
    t.table.sit(6);
    expect(t.view().cards.phase).toBe("choose");
    expect(t.view().guests.length).toBeGreaterThan(0);
    expect(pokerSeat(t.view(6).cards, 6)?.plays).toBe(false);
  });

  test("the clock only runs when somebody waits, and whoever says nothing is out", () => {
    const t = sits(2);
    t.run(60);
    expect(t.view().left).toBeNull();
    t.enters(0);
    expect(t.view().left).toBe(WAITS);
    t.enters(1);
    expect(t.view()).toMatchObject({ left: null, cards: { phase: "choose" } });
    t.picks(0, STAY);
    expect(t.view().left).toBe(WAITS);
    t.run(WAITS + 0.2);
    expect(t.own(1)?.out).toBe(true);
    expect(t.own(0)?.out).toBe(false);
  });

  test("after two times nobody waits for them any more, until they do something", () => {
    const t = sits(2);
    for (let k = 0; k < 2; k++) {
      t.enters(0);
      t.run(WAITS + 0.2);
      expect(t.own(1)?.plays).toBe(false);
      t.ends();
    }
    t.enters(0);
    expect(t.view().cards.phase).toBe("choose");
    t.ends();
    t.enters(1);
    // Now the other one waits again.
    expect(t.view().left).toBe(WAITS);
  });

  test("seven friends play without any guest", () => {
    const t = sits(7);
    for (let s = 0; s < 7; s++) t.enters(s);
    expect(t.view().guests).toEqual([]);
    expect(t.view().cards.seats.filter((s) => s.plays)).toHaveLength(7);
  });
});

describe("money", () => {
  test("no dollar comes or goes, whatever they do", () => {
    const rng = new Rng(12, 7);
    const t = sits(5, 2, 9);
    t.cash[4] = 90;
    /** What is on its way to somebody, or what they paid for the next hand. In a hand that lies in the pot already. */
    const owed = () => {
      const plays = !["rest", "show"].includes(t.view().cards.phase);
      return [0, 1, 2, 3, 4].reduce((sum, s) => {
        const own = pokerSeat(t.view(s).cards, s);
        const lies = plays && own ? own.put + (own.under?.much ?? 0) : 0;
        return sum + t.table.owed(s) - lies;
      }, 0);
    };
    const all = () => t.cash.reduce((sum, c) => sum + c, 0) + t.house.won + t.table.pot + owed();
    const begin = all();
    let hands = 0;
    for (let k = 0; k < 3000; k++) {
      const seat = rng.int(5);
      const roll = rng.int(24);
      if (roll === 0) {
        t.cash[seat] = (t.cash[seat] as number) + t.table.leave(seat);
        t.table.sit(seat);
      } else if (roll === 6) t.asks(seat, OUT, 0);
      else if (roll === 7) t.asks(seat, SEEN, 0);
      else if (["rest", "show"].includes(t.view().cards.phase)) t.enters(seat);
      else t.picks(seat, ([STAY, STAY, STAY, TWICE, OUT] as const)[roll % 5] as Choice);
      // Now and then a long time, so the clock ends some hands too.
      if (k % 9 === 0) t.run(rng.next() * (k % 5 === 0 ? 70 : 6));
      if (all() !== begin) throw new Error(`${all() - begin} dollars after ${k} times`);
      if (Math.min(...t.cash) < 0) throw new Error("Somebody paid more than they had");
      hands = t.view().round;
    }
    expect(hands).toBeGreaterThan(40);
  });

  test("what they won comes when their page has shown it, and else a while later", () => {
    const wins = (says: boolean) => {
      for (let seed = 1; seed < 60; seed++) {
        const t = sits(1, 2, seed);
        t.enters();
        t.ends();
        const own = t.own();
        if (!own || own.got === 0) continue;
        const had = t.cash[0] as number;
        t.run(0.3);
        expect(t.cash[0]).toBe(had);
        // In a save it is theirs already.
        expect(t.table.owed(0)).toBe(own.got + own.back);
        if (says) t.asks(0, SEEN, 0);
        t.run(says ? 0.1 : 60);
        expect(t.cash[0]).toBe(had + own.got + own.back);
        t.run(60);
        expect(t.cash[0]).toBe(had + own.got + own.back);
        return;
      }
      throw new Error("Nobody ever wins");
    };
    wins(true);
    wins(false);
  });

  test("when all of them go the pot stays, and it is for the house when nobody is left", () => {
    // Seven friends, so there is no guest who may want to stay.
    const all = [0, 1, 2, 3, 4, 5, 6];
    const t = sits(7, 0);
    for (let hand = 1; hand <= 2; hand++) {
      for (const s of all) t.enters(s);
      expect(t.view().cards.pot).toBe(hand * 35);
      for (const s of all) t.picks(s, OUT);
      expect(t.view().cards).toMatchObject({ phase: "show", left: hand * 35 });
    }
    for (const s of all) expect(t.table.leave(s)).toBe(0);
    expect([t.house.won, t.table.pot]).toEqual([70, 0]);
  });

  test("a win is theirs at every moment, also when they get up while the next hand begins", () => {
    const t = sits(2, 0, 3);
    for (const s of [0, 1]) t.enters(s);
    t.picks(1, OUT);
    // The guests may win some of them. Then they play another one.
    for (let hand = 0; hand < 40; hand++) {
      t.ends();
      const own = t.own();
      const won = (own?.got ?? 0) + (own?.back ?? 0);
      for (const s of [0, 1]) t.enters(s);
      if (won === 0) continue;
      expect(t.view().cards.phase).toBe("choose");
      expect(t.table.leave(0)).toBe(won);
      expect(t.table.step(0.05).filter((p) => p.seat === 0)).toEqual([]);
      return;
    }
    throw new Error("Nobody ever wins");
  });

  test("whoever gets up in the middle of a hand leaves it in the pot, and a save gives it back", () => {
    const t = sits(2);
    for (const s of [0, 1]) t.enters(s);
    t.picks(0, STAY);
    expect(t.table.owed(0)).toBe(100);
    const { pot } = t.table;
    expect(t.table.leave(0)).toBe(0);
    expect(t.table.pot).toBe(pot);
  });
});

test("guests: everybody once, and each with habits of their own", () => {
  const rng = new Rng(3, 3);
  const there: number[] = [];
  for (let k = 0; k < GUESTS.length; k++) there.push(nextGuest(there, rng));
  expect(new Set(there).size).toBe(GUESTS.length);
  expect(new Set(GUESTS.map((g) => JSON.stringify(g.habits))).size).toBe(GUESTS.length);
  expect(habitsOf(2, 0).dull).toBeGreaterThan(habitsOf(2, 3).dull ?? 1);
});

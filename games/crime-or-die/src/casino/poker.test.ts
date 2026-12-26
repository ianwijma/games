/** Fast poker: which hand wins, who pays what, and that nobody sees a card they should not. */
import { describe, expect, test, vi } from "vitest";
import { Rng } from "../map/index";
import { HIDDEN, RANKS, SUITS } from "./cards";
import { FREE, House } from "./house";
import { feels, IN, MOST, OUT, POKER_TIME, Poker, type PokerView, STAY, TWICE } from "./poker";
import { worthOf } from "./ranks";

vi.setConfig({ testTimeout: 60_000 });
/** "Ah Kd 10s", as people write them. */
const cards = (text: string) =>
  text.split(" ").map((w) => {
    const suit = SUITS.findIndex((s) => s[0] === w.at(-1));
    return suit * 13 + RANKS.indexOf(w.slice(0, -1) as (typeof RANKS)[number]);
  });
const name = (text: string) => worthOf(cards(text)).name;
const beats = (a: string, b: string) => worthOf(cards(a)).score - worthOf(cards(b)).score;

describe("hands", () => {
  test("every kind has its name, also out of seven cards", () => {
    expect(name("Ah Kd 9s 7c 2h")).toBe("High card");
    expect(name("Ah Ad 9s 7c 2h 4d 5s")).toBe("A pair");
    expect(name("Ah Ad 9s 9c 2h 2d 5s")).toBe("Two pair");
    expect(name("Ah Ad As 9c 2h 4d 5s")).toBe("Three of a kind");
    expect(name("Ah 2d 3s 4c 5h Kd Ks")).toBe("A straight");
    expect(name("10h Jd Qs Kc Ah 2d 3s")).toBe("A straight");
    expect(name("2h 5h 9h Jh Kh Kd Ks")).toBe("A flush");
    expect(name("2h 2d 2s Kc Kh 7d 7s")).toBe("A full house");
    expect(name("2h 2d 2s 2c Kh Kd Ks")).toBe("Four of a kind");
    expect(name("5h 6h 7h 8h 9h Ad As")).toBe("A straight flush");
    // Round the corner is no straight.
    expect(name("Qh Kd As 2c 3h 7d 8s")).toBe("High card");
  });
  test("the highest cards decide when the kind is the same, and suits never do", () => {
    expect(beats("Ah Ad Ks 7c 2h", "Ac As Qs Jc 10h")).toBeGreaterThan(0);
    expect(beats("Kh Kd 2s 2c 3h", "Qh Qd Js Jc Ah")).toBeGreaterThan(0);
    expect(beats("2h 3d 4s 5c 6h", "Ah 2d 3s 4c 5h")).toBeGreaterThan(0);
    expect(beats("Ah Kh 9h 5h 3h", "As Ks 9s 5s 2s")).toBeGreaterThan(0);
    expect(beats("Ah Kd 9s 7c 2h", "Ad Ks 9c 7h 2s")).toBe(0);
    // The sixth card says nothing.
    expect(beats("Ah Ad Ks Qc Jh 3d 2s", "Ac As Kd Qh Jd 9c 8h")).toBe(0);
  });
  test("how often each comes in seven cards is what the books say", () => {
    const rng = new Rng(4, 4);
    const count = Array.from({ length: 9 }, () => 0);
    const many = 60_000;
    for (let k = 0; k < many; k++) {
      const own = new Set<number>();
      while (own.size < 7) own.add(rng.int(52));
      const { kind } = worthOf([...own]);
      count[kind] = (count[kind] ?? 0) + 1;
    }
    const books = [17.4, 43.8, 23.5, 4.83, 4.62, 3.03, 2.6, 0.168];
    books.forEach((part, kind) => {
      const real = ((count[kind] ?? 0) / many) * 100;
      expect(Math.abs(real - part), `${kind}`).toBeLessThan(0.7);
    });
  });
  test("a guest likes a good hand better", () => {
    expect(feels(cards("Ah Ad"), [])).toBeGreaterThan(feels(cards("Ah Kd"), []));
    expect(feels(cards("Ah Kd"), [])).toBeGreaterThan(feels(cards("7h 2d"), []));
    const board = cards("Kh 7s 2c");
    expect(feels(cards("Kd Kc"), board)).toBeGreaterThan(feels(cards("Kd 9c"), board));
    expect(feels(cards("Kd 9c"), board)).toBeGreaterThan(feels(cards("Qd 9c"), board));
    // A pair that lies on the table is of everybody.
    expect(feels(cards("Qd 9c"), cards("7h 7s 2c"))).toBeLessThan(0.4);
  });
});

function sits(seats: number, level: 0 | 1 | 2 | 3 = 3, seed = 6) {
  const house = new House(level, FREE);
  const table = new Poker(house, new Rng(seed, 3));
  const cash = Array.from({ length: seats }, () => 100_000);
  for (let k = 0; k < seats; k++) table.sit(k);
  const view = (seat = 0) => table.view(seat) as PokerView;
  const ask = (seat: number, what: number) => {
    const costs = table.ask(seat, what, 0, cash[seat] as number);
    cash[seat] = (cash[seat] as number) - costs;
    return costs;
  };
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 0.05) {
      for (const { seat, much } of table.step(0.05)) cash[seat] = (cash[seat] as number) + much;
    }
  };
  const own = (seat = 0) => view(seat).seats.find((s) => s.seat === seat);
  return { house, table, cash, view, ask, run, own };
}

describe("a hand", () => {
  test("alone the guests of the house fill up the table, and nobody is in a hurry", () => {
    const t = sits(1);
    t.ask(0, IN);
    t.run(0.1);
    const v = t.view();
    expect(v).toMatchObject({ phase: "step", step: 0, first: 50, price: 50, left: null });
    expect(v.board).toEqual([]);
    expect(v.seats.filter((s) => s.guest)).toHaveLength(3);
    t.run(60);
    expect(t.view().step).toBe(0);
    expect(t.ask(0, STAY)).toBe(50);
    // Twice is one time too many.
    expect(t.ask(0, STAY)).toBe(0);
  });

  test("nobody sees the cards of somebody else before the end", () => {
    const t = sits(3);
    let shown = 0;
    for (let hand = 0; hand < 40; hand++) {
      for (const s of [0, 1, 2]) t.ask(s, IN);
      for (let k = 0; k < 400 && t.view().phase !== "wait"; k++) {
        t.run(0.05);
        for (const me of [0, 1, 2]) {
          const v = t.view(me);
          for (const s of v.seats) {
            if (s.seat === me || s.cards.length === 0) continue;
            const open = s.cards.some((c) => c !== HIDDEN);
            if (v.phase !== "show") expect(open).toBe(false);
            else if (open) shown++;
            // Who went does not have to show.
            if (s.out) expect(open).toBe(false);
          }
        }
        for (const s of [0, 1, 2]) t.ask(s, STAY);
      }
      t.run(0.2);
    }
    expect(shown).toBeGreaterThan(0);
  });

  test("somebody doubles: the others pay as much, or go and lose what they put in", () => {
    const t = sits(3, 3, 2);
    for (const s of [0, 1, 2]) t.ask(s, IN);
    t.run(0.1);
    expect(t.ask(0, TWICE)).toBe(100);
    // That they chose everybody sees, and what is nobody's business yet: not in what they paid either.
    expect(t.view(1).seats.find((s) => s.seat === 0)).toMatchObject({ done: true, put: 0 });
    expect([t.view(1).pot, t.view(0).pot]).toEqual([0, 100]);
    expect(t.house.purse).toBe(5000);
    expect([t.ask(1, STAY), t.ask(2, STAY)]).toEqual([50, 50]);
    t.run(0.1);
    expect(t.view(1)).toMatchObject({ phase: "raised", price: 50 });
    expect(t.view(1).seats.find((s) => s.seat === 0)).toMatchObject({ twice: true, put: 100 });
    expect(t.view(1).pot).toBeGreaterThanOrEqual(200);
    expect(t.ask(0, STAY)).toBe(0);
    expect(t.ask(1, STAY)).toBe(50);
    expect(t.ask(2, OUT)).toBe(0);
    t.run(0.1);
    expect(t.view(1)).toMatchObject({ phase: "step", step: 1, price: 100 });
    expect(t.view().board).toHaveLength(3);
    expect(t.own(2)).toMatchObject({ out: true, put: 50 });
  });

  test("it never costs more than fourteen times the first step, and whoever has less cannot begin", () => {
    const t = sits(2, 0);
    t.cash[1] = 5 * MOST - 1;
    for (const s of [0, 1]) t.ask(s, IN);
    expect(t.own(1)?.plays).toBe(false);
    t.cash[1] = 5 * MOST;
    t.ask(1, IN);
    let least = t.cash[1] as number;
    for (let k = 0; k < 3000 && t.view().phase !== "show"; k++) {
      t.run(0.05);
      for (const s of [0, 1]) {
        t.ask(s, TWICE);
        t.ask(s, STAY);
      }
      least = Math.min(least, t.cash[1] as number);
    }
    expect(least).toBe(0);
  });

  test("whoever wants to go on does not have to wait at the end of a hand", () => {
    const t = sits(2);
    for (const s of [0, 1]) t.ask(s, IN);
    t.run(0.1);
    t.ask(0, OUT);
    for (let k = 0; k < 60 && t.view().phase !== "show"; k++) {
      t.ask(1, STAY);
      t.run(0.1);
    }
    t.ask(0, IN);
    t.run(0.2);
    expect(t.view().phase).toBe("show");
    t.ask(1, IN);
    t.run(0.2);
    expect(t.view()).toMatchObject({ phase: "step", round: 2 });
    expect([t.own(0)?.plays, t.own(1)?.plays]).toEqual([true, true]);
  });

  test("whoever says nothing is out when the time is over, and the others go on", () => {
    const t = sits(2);
    for (const s of [0, 1]) t.ask(s, IN);
    t.run(0.1);
    t.ask(0, STAY);
    t.run(POKER_TIME.step + 0.2);
    expect(t.own(1)?.out).toBe(true);
    expect(t.own(0)?.out).toBe(false);
  });
});

describe("money", () => {
  test("no dollar comes or goes, whatever they do", () => {
    const rng = new Rng(12, 7);
    const t = sits(5, 2, 9);
    /** What lies in the pot of who left is nobody's any more, until somebody wins it. */
    const all = () => {
      const lies = t.view().phase === "show" ? 0 : t.table.pot;
      return t.cash.reduce((sum, c) => sum + c, 0) + t.house.purse + lies;
    };
    const begin = all();
    for (let k = 0; k < 6000; k++) {
      const seat = rng.int(5);
      const roll = rng.int(16);
      if (roll === 0) {
        t.cash[seat] = (t.cash[seat] as number) + t.table.leave(seat);
        t.table.sit(seat);
      } else t.ask(seat, [IN, IN, STAY, STAY, STAY, TWICE, OUT][roll % 7] as number);
      t.run(rng.next() * 1.1);
      expect(all()).toBe(begin);
      expect(t.house.purse).toBeGreaterThanOrEqual(0);
    }
    expect(t.view().round).toBeGreaterThan(100);
  });

  test("against the guests nobody gets rich without thinking", () => {
    const plays = (choose: (v: PokerView) => number) => {
      const house = new House(2, FREE);
      const table = new Poker(house, new Rng(31, 1));
      table.sit(0);
      let cash = 0;
      const many = 20_000;
      for (let k = 0; k < many; k++) {
        house.purse = 1e6;
        table.ask(0, IN, 0, 1e6);
        for (let s = 0; s < 40; s++) {
          for (const { much } of table.step(10)) cash += much;
          const v = table.view(0) as PokerView;
          if (v.phase === "wait") break;
          cash -= table.ask(0, v.phase === "raised" ? STAY : choose(v), 0, 1e6);
        }
      }
      // In first steps of a hand.
      return cash / many / 25;
    };
    expect(plays(() => STAY)).toBeLessThan(0.1);
    expect(plays(() => TWICE)).toBeLessThan(0.1);
  });
});

/** Fast poker: which hand wins, who pays what, and that nobody knows more than they should. */
import { describe, expect, test } from "vitest";
import { type Dice, HIDDEN, RANKS, SUITS } from "../cards";
import { chanceToWin, guestPicks, PLAIN } from "./guests";
import { handText, handWorth } from "./ranks";
import {
  alive,
  chipsOn,
  clearPoker,
  DEAREST,
  dealPoker,
  finishPoker,
  getUp,
  openPoker,
  type PokerChoice,
  type PokerTable,
  pick,
  pokerSeat,
  pokerView,
  priceOf,
  showCards,
  sitDown,
} from "./table";

/** "Ah Kd 10s", as people write them. */
const cards = (text: string) =>
  text.split(" ").map((w) => {
    const suit = SUITS.findIndex((s) => s[0] === w.at(-1));
    return suit * 13 + RANKS.indexOf(w.slice(0, -1) as (typeof RANKS)[number]);
  });
const luck = (seed: number): Dice => {
  let s = seed;
  return {
    int(below) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return Math.floor((s / 2 ** 32) * below);
    },
  };
};
/** A table with so many, and the first hand dealt. */
function sits(many: number, seed = 1, unit = 5): PokerTable {
  const table = openPoker();
  for (let k = 0; k < many; k++) sitDown(table, k);
  dealPoker(table, [...Array(many).keys()], unit, luck(seed));
  return table;
}
const all = (table: PokerTable, what: PokerChoice) => {
  for (const s of table.seats) if (s.asked) pick(table, s.seat, what);
};

describe("what a hand is worth", () => {
  const name = (text: string) => handWorth(cards(text)).name;
  const beats = (a: string, b: string) => handWorth(cards(a)).score - handWorth(cards(b)).score;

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
    expect(beats("3h 3d 3s 2c 2h", "2d 2s 2c Ah Ad")).toBeGreaterThan(0);
    expect(beats("Ah Kd 9s 7c 2h", "Ad Ks 9c 7h 2s")).toBe(0);
    // The sixth card says nothing.
    expect(beats("Ah Ad Ks Qc Jh 3d 2s", "Ac As Kd Qh Jd 9c 8h")).toBe(0);
    // Three pairs: the third one is only a card beside them.
    expect(beats("Ah Ad 9s 9c 2h 2d 5s", "Ac As 9h 9d 5c 4d 3s")).toBe(0);
  });

  test("the five that make it are the ones that count", () => {
    const best = (text: string) => [...handWorth(cards(text)).best].sort((a, b) => a - b);
    const same = (text: string, five: string) =>
      expect(best(text)).toEqual(cards(five).sort((a, b) => a - b));
    same("Ah Ad 9s 9c 2h 2d 5s", "Ah Ad 9s 9c 5s");
    same("Ah 2d 3s 4c 5h Kd Ks", "Ah 2d 3s 4c 5h");
    same("2h 5h 9h Jh Kh Kd Ah", "5h 9h Jh Kh Ah");
    same("2h 2d 2s Kc Kh 7d 7s", "2h 2d 2s Kc Kh");
  });

  test("in words that say which cards count", () => {
    const says = (text: string) => handText(handWorth(cards(text)));
    expect(says("Ah Kd")).toBe("Ace high");
    expect(says("7h 7d")).toBe("A pair of 7s");
    expect(says("Kh Kd 7s 7c 2h")).toBe("Two pair, kings and 7s");
    expect(says("Qh Qd Qs 7c 2h")).toBe("Three queens");
    expect(says("5h 6h 7d 8h 9h")).toBe("A straight to the 9");
    expect(says("2h 2d 2s Kc Kh")).toBe("A full house, 2s and kings");
  });

  test("how often each comes in seven cards is what the books say", () => {
    const dice = luck(4);
    const count = Array.from({ length: 9 }, () => 0);
    const many = 40_000;
    for (let k = 0; k < many; k++) {
      const own = new Set<number>();
      while (own.size < 7) own.add(dice.int(52));
      const { kind } = handWorth([...own]);
      count[kind] = (count[kind] ?? 0) + 1;
    }
    const books = [17.4, 43.8, 23.5, 4.83, 4.62, 3.03, 2.6, 0.168];
    for (const [kind, part] of books.entries()) {
      expect(Math.abs(((count[kind] ?? 0) / many) * 100 - part), `${kind}`).toBeLessThan(0.8);
    }
  });
});

describe("a hand", () => {
  test("everybody puts in a step, chooses three times, and then it is shown", () => {
    const table = sits(3);
    expect(table).toMatchObject({ phase: "choose", step: 0, pot: 15, board: [] });
    all(table, "stay");
    expect(table).toMatchObject({ phase: "choose", step: 1, pot: 30 });
    expect(table.board).toHaveLength(3);
    all(table, "stay");
    expect(table).toMatchObject({ phase: "choose", step: 2, pot: 60 });
    expect(table.board).toHaveLength(5);
    all(table, "stay");
    expect(table).toMatchObject({ phase: "show", pot: 120 });
    expect(table.seats.reduce((sum, s) => sum + s.got, 0)).toBe(120);
    expect(table.seats.every((s) => s.open)).toBe(true);
  });

  test("somebody doubles: who stayed follows or goes, and who doubled is done", () => {
    const table = sits(3);
    expect(pick(table, 0, "double")).toBe(10);
    expect(pick(table, 1, "stay")).toBe(5);
    expect(pick(table, 2, "stay")).toBe(5);
    expect(table).toMatchObject({ phase: "follow", pot: 35 });
    expect(table.seats.map((s) => s.asked)).toEqual([false, true, true]);
    expect(pick(table, 0, "stay")).toBe(null);
    // Doubling goes only once.
    expect(priceOf(table, 1, "double")).toBe(null);
    expect(pick(table, 1, "stay")).toBe(5);
    expect(pick(table, 2, "out")).toBe(0);
    expect(table).toMatchObject({ phase: "choose", step: 1, pot: 40 });
    expect(pokerSeat(table, 2)).toMatchObject({ out: true, put: 10 });
    expect(alive(table).map((s) => s.seat)).toEqual([0, 1]);
  });

  test("all of them double: nobody has to follow", () => {
    const table = sits(3);
    all(table, "double");
    expect(table).toMatchObject({ phase: "choose", step: 1, pot: 45 });
  });

  test("the last one wins at once, and does not have to show anything", () => {
    const table = sits(3);
    pick(table, 0, "out");
    pick(table, 1, "stay");
    pick(table, 2, "out");
    expect(table).toMatchObject({ phase: "show", pot: 20 });
    expect(table.seats.map((s) => [s.got, s.open])).toEqual([
      [0, false],
      [20, false],
      [0, false],
    ]);
    expect(pokerView(table, 0).seats[1]?.cards).toEqual([HIDDEN, HIDDEN]);
    // But they may.
    expect(showCards(table, 1)).toBe(true);
    expect(pokerView(table, 0).seats[1]?.cards).not.toContain(HIDDEN);
  });

  test("all of them go: the pot stays for the next hand", () => {
    const table = sits(3);
    all(table, "out");
    expect(table).toMatchObject({ phase: "show", left: 15 });
    clearPoker(table);
    expect(table).toMatchObject({ phase: "rest", pot: 15 });
    dealPoker(table, [0, 1, 2], 5, luck(3));
    expect(table).toMatchObject({ pot: 30, left: 0, hand: 2 });
  });

  test("time is up: who said nothing is out", () => {
    const table = sits(3);
    pick(table, 0, "stay");
    pick(table, 1, "stay");
    finishPoker(table);
    expect(table).toMatchObject({ phase: "choose", step: 1 });
    expect(table.seats.map((s) => s.out)).toEqual([false, false, true]);
  });

  test("somebody gets up: the others go on, and the last one wins", () => {
    const table = sits(3);
    pick(table, 0, "stay");
    pick(table, 1, "double");
    // They were the only one who still thought.
    getUp(table, 2);
    expect(table).toMatchObject({ phase: "follow", pot: 30 });
    getUp(table, 0);
    expect(table).toMatchObject({ phase: "show", pot: 30 });
    expect(pokerSeat(table, 1)?.got).toBe(30);
  });

  test("a pot that cannot be shared: the odd chip goes to the first of them", () => {
    const table = sits(2);
    table.board = cards("Ah Kd Qs Jc 10h");
    table.pot = 21;
    Object.assign(table, { step: 2 });
    all(table, "stay");
    expect(table.seats.map((s) => s.got)).toEqual([31, 30]);
  });

  test("somebody who sits down in the middle has no cards until the next hand", () => {
    const table = sits(2);
    sitDown(table, 5);
    expect(pick(table, 5, "stay")).toBe(null);
    all(table, "stay");
    expect(pokerSeat(table, 5)).toMatchObject({ plays: false, cards: [] });
  });
});

describe("all in", () => {
  /** Everybody has this much, and a hand that we choose. The best one is the first. */
  function short(purses: number[], hands: string[], unit = 10) {
    const table = openPoker();
    for (const k of purses.keys()) sitDown(table, k);
    const has = [...purses];
    const paid = dealPoker(table, [...purses.keys()], unit, luck(1), (s) => has[s] as number);
    for (const { seat, much } of paid ?? []) has[seat] = (has[seat] as number) - much;
    for (const s of table.seats) s.cards = cards(hands[s.seat] as string);
    // Nothing on the table that helps anybody.
    table.deck = cards("2c 7d 9s Jh 4d");
    const does = (seat: number, what: PokerChoice) => {
      const much = pick(table, seat, what, has[seat]);
      if (much !== null) has[seat] = (has[seat] as number) - much;
      return much;
    };
    return { table, has, does };
  }

  test("with less than it costs you put in all you have, and stay to the end", () => {
    const { table, has, does } = short([14, 200, 200], ["As Ad", "Ks Kd", "Qs Qd"]);
    // Doubling is only for who has more than it costs to stay.
    expect(priceOf(table, 0, "double", 4)).toBe(null);
    expect(does(0, "stay")).toBe(4);
    does(1, "stay");
    does(2, "stay");
    expect(pokerSeat(table, 0)).toMatchObject({ all: true, asked: false, put: 14 });
    for (const _ of [1, 2]) for (const k of [1, 2]) expect(does(k, "stay")).not.toBe(null);
    expect(table.phase).toBe("show");
    // From each of the two at most 14, and the rest is for the next best.
    expect(table.seats.map((s) => s.got)).toEqual([42, 132, 0]);
    expect(has[0]).toBe(0);
  });

  test("all but one are all in: nobody has to choose, and the rest of the cards just comes", () => {
    const { table, does } = short([15, 200], ["As Ad", "Ks Kd"]);
    does(0, "stay");
    does(1, "double");
    // Nothing more to follow with: what the other one put in on top of it comes back.
    expect(table).toMatchObject({ phase: "show", ran: 0, pot: 30 });
    expect(table.board).toHaveLength(5);
    expect(table.seats.map((s) => [s.put, s.got, s.back])).toEqual([
      [15, 30, 0],
      [15, 0, 15],
    ]);
    expect(table.seats.every((s) => s.open)).toBe(true);
  });

  test("not even enough for the first step: they play for that", () => {
    const { table } = short([3, 10], ["As Ad", "Ks Kd"]);
    expect(table).toMatchObject({ phase: "show", ran: 0 });
    expect(table.seats.map((s) => [s.got, s.back])).toEqual([
      [6, 0],
      [0, 7],
    ]);
  });

  test("who has nothing gets no cards", () => {
    const table = openPoker();
    for (const k of [0, 1, 2]) sitDown(table, k);
    const paid = dealPoker(table, [0, 1, 2], 5, luck(1), (s) => (s === 1 ? 0 : 100));
    expect(paid).toEqual([
      { seat: 0, much: 5 },
      { seat: 2, much: 5 },
    ]);
    expect(pokerSeat(table, 1)?.plays).toBe(false);
  });

  test("under a cup nobody sees that it is all somebody has", () => {
    const seen = [15, 500].map((much) => {
      const { table, does } = short([much, 500, 500], ["As Ad", "Ks Kd", "Qs Qd"]);
      does(0, "stay");
      return [1, 2, null].map((v) => JSON.stringify(pokerView(table, v)));
    });
    expect(seen[0]).toEqual(seen[1]);
  });
});

describe("secrets", () => {
  /** What everybody but this one can see, as text. */
  const others = (table: PokerTable, but: number) =>
    JSON.stringify(
      [null, ...table.seats.map((s) => s.seat).filter((s) => s !== but)].map((v) =>
        pokerView(table, v),
      ),
    );

  test("what somebody chose looks the same for everybody else, whatever it is", () => {
    for (const step of [0, 1, 2]) {
      const seen = (["out", "stay", "double"] as const).map((what) => {
        const table = sits(4, 7);
        for (let k = 0; k < step; k++) all(table, "stay");
        pick(table, 2, what);
        return others(table, 2);
      });
      expect(new Set(seen).size).toBe(1);
      expect(seen[0]).toContain('"chose":true');
    }
  });

  test("and also when they follow or go", () => {
    const seen = (["out", "stay"] as const).map((what) => {
      const table = sits(4, 7);
      pick(table, 0, "double");
      for (const s of [1, 2, 3]) pick(table, s, "stay");
      pick(table, 2, what);
      return others(table, 2);
    });
    expect(new Set(seen).size).toBe(1);
  });

  test("other cards in a hand look the same for everybody else until they lie open", () => {
    const look = (own: number[], deck: number[]) => {
      const table = sits(3, 9);
      (pokerSeat(table, 1) as { cards: number[] }).cards = own;
      table.deck = [...deck, ...table.deck.slice(deck.length)];
      return [0, 2, null].map((v) => JSON.stringify(pokerView(table, v)));
    };
    expect(look(cards("Ah Ad"), [1, 2, 3])).toEqual(look(cards("7h 2d"), [4, 5, 6]));
  });

  test("the deck never leaves, and at the end only who stayed shows", () => {
    const table = sits(4, 2);
    pick(table, 3, "out");
    for (const s of [0, 1, 2]) pick(table, s, "stay");
    for (const _ of [1, 2]) all(table, "stay");
    expect(table.phase).toBe("show");
    for (const v of [0, null]) {
      const view = pokerView(table, v);
      expect(view).not.toHaveProperty("deck");
      expect(view.seats.map((s) => s.cards.includes(HIDDEN))).toEqual([false, false, false, true]);
    }
    expect(pokerView(table, 3).seats[3]?.cards).not.toContain(HIDDEN);
  });
});

test("no chip comes or goes, whatever they do, and a hand never costs more than it says", () => {
  const dice = luck(12);
  const table = openPoker();
  const purse = Array(6).fill(200) as number[];
  let given = 1200;
  const spent = Array(6).fill(0) as number[];
  const pays = (seat: number, much: number) => {
    purse[seat] = (purse[seat] as number) - much;
    spent[seat] = (spent[seat] as number) + much;
  };
  const wrong: string[] = [];
  let hands = 0;
  for (let k = 0; k < 20_000; k++) {
    const before = table.phase;
    const seat = dice.int(6);
    const roll = dice.int(40);
    if (roll === 0) getUp(table, seat);
    else if (roll < 4) sitDown(table, seat);
    else if (roll === 5) finishPoker(table);
    else {
      const choice = (["out", "stay", "stay", "double"] as const)[roll % 4] as PokerChoice;
      pays(seat, pick(table, seat, choice, purse[seat]) ?? 0);
    }
    if (table.phase === "show" && before !== "show") {
      expect(table.seats.reduce((sum, s) => sum + s.got, 0) + table.left).toBe(table.pot);
      for (const s of table.seats) purse[s.seat] = (purse[s.seat] as number) + s.got + s.back;
      hands++;
    }
    if (table.phase === "show" || table.phase === "rest") {
      spent.fill(0);
      // Who has nothing left gets some new ones, but not always enough for a whole hand.
      for (const s of table.seats) {
        if (purse[s.seat] !== 0) continue;
        purse[s.seat] = 20;
        given += 20;
      }
      const who = table.seats.map((s) => s.seat);
      const all_ = dealPoker(table, who, 1 + dice.int(5), dice, (s) => purse[s] as number);
      for (const { seat: s, much } of all_ ?? []) pays(s, much);
      // All in from the first step on: then it is over before anybody chose.
      if (all_ && (table.phase as string) === "show") {
        for (const s of table.seats) purse[s.seat] = (purse[s.seat] as number) + s.got + s.back;
      }
    }
    // Compared here and not with `expect`: twenty thousand times that is slow on the machines of CI.
    if (purse.reduce((a, b) => a + b, 0) + chipsOn(table) !== given) wrong.push(`${k}: chips`);
    if (Math.min(...purse) < 0) wrong.push(`${k}: less than nothing`);
    if (Math.max(...spent) > DEAREST * Math.max(1, table.unit)) wrong.push(`${k}: too dear`);
    if (k % 200 === 0) expect(structuredClone(table)).toEqual(JSON.parse(JSON.stringify(table)));
  }
  expect(wrong).toEqual([]);
  // Enough of them to say something.
  expect(hands).toBeGreaterThan(500);
});

describe("guests", () => {
  test("know how good their cards are", () => {
    const good = (own: string, board: string, many = 1) =>
      chanceToWin(cards(own), board ? cards(board) : [], many, luck(3), 1500);
    expect(good("Ah Ad", "")).toBeCloseTo(0.85, 1);
    expect(good("7h 2d", "")).toBeCloseTo(0.35, 1);
    expect(good("Ah Ad", "", 3)).toBeCloseTo(0.64, 1);
    expect(good("Ah Kh", "Qh Jh 10h 2d 3s")).toBe(1);
  });

  test("choose only what is possible, and see only what their chair can see", () => {
    const dice = luck(5);
    for (let hand = 0; hand < 12; hand++) {
      const table = sits(4, hand + 1);
      while (table.phase !== "show") {
        for (const s of table.seats.filter((o) => o.asked)) {
          const view = pokerView(table, s.seat);
          expect(pick(table, s.seat, guestPicks(view, s.seat, PLAIN, dice))).not.toBe(null);
        }
      }
    }
    // With the view of somebody else they do not know their own cards, and go.
    const table = sits(4);
    expect(guestPicks(pokerView(table, 0), 1, PLAIN, dice)).toBe("out");
  });
});

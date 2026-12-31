/** Baccarat for real money: who may do what, what is fair, what a page may know, and that no dollar comes or goes. */
import { HIDDEN } from "@games/cards";
import {
  digit,
  isNatural,
  isUndecided,
  kindOf,
  LONGSIDE,
  moreWins,
  SHORT,
  worth,
  worthNow,
} from "@games/cards/baccarat";
import { describe, expect, test } from "vitest";
import { Rng } from "../map/num";
import {
  AGAINST,
  BANK,
  BaccaratGame,
  BENDS_FOR,
  BETS,
  bendAt,
  CARD,
  CHOOSES,
  chancesAt,
  choiceFor,
  LOOKED,
  moreAt,
  ON,
  PAYS_MOST,
  STAY,
  TAKE,
  takeAt,
} from "./baccarat";
import type { BaccaratView, Dealt, Way } from "./baccaratview";
import { AGAIN, FIELD, GO, LATE, UNDO } from "./board";
import { FREE, House } from "./house";

/** A grand casino, where everybody begins with so many dollars on them. */
function sits(way: Way, many = 1, seed = 1, cash = 1e6) {
  const house = new House(3, FREE);
  const game = new BaccaratGame(way, house, new Rng(seed, 3, 71));
  const bags = Array.from({ length: many }, () => cash);
  for (let seat = 0; seat < many; seat++) game.sit(seat);
  const view = (seat = 0) => game.view(seat) as BaccaratView;
  const ask = (seat: number, what: number, much = 0) => {
    const costs = game.ask(seat, what, much, Math.floor(bags[seat] ?? 0));
    bags[seat] = (bags[seat] ?? 0) - costs;
    return costs;
  };
  const step = (seconds: number) => {
    const paid = [];
    for (let t = 0; t < seconds - 1e-9; t += 0.1) {
      for (const p of game.step(0.1)) {
        bags[p.seat] = (bags[p.seat] ?? 0) + p.much;
        paid.push(p);
      }
    }
    return paid;
  };
  /** Until the table is somewhere else. */
  const until = (test: (v: BaccaratView) => boolean, most = 60) => {
    for (let t = 0; t < most * 10 && !test(view()); t++) step(0.1);
    expect(test(view())).toBe(true);
  };
  const leaves = (seat: number) => {
    const much = game.leave(seat);
    bags[seat] = (bags[seat] ?? 0) + much;
    return much;
  };
  /** The card that is bent now falls open. */
  const opens = () => {
    const { bend } = view();
    if (bend?.turner != null) ask(bend.turner, bendAt(bend.id, 0));
    else step(0.1);
  };
  return { game, house, bags, view, ask, step, until, leaves, opens };
}
type Sits = ReturnType<typeof sits>;
/** What everybody has together, with what the house won and what still lies on the table. */
const all = ({ bags, house, game }: Sits) =>
  bags.reduce((a, b, seat) => a + b + game.owed(seat), 0) + house.won;
const numberOf = (hand: readonly Dealt[]) => digit(hand.map(({ card }) => card));

describe("the squeeze", () => {
  test("chips go to one side, come back one by one, and never more than the house can bear", () => {
    const t = sits("squeeze");
    expect(t.view()).toMatchObject({ phase: "bet", most: 500, left: null });
    expect(t.ask(0, FIELD, 250)).toBe(250);
    expect(t.ask(0, FIELD, 100)).toBe(100);
    // On the other side: all of it goes there, and that costs nothing.
    expect(t.ask(0, FIELD + 1, 100)).toBe(0);
    expect(t.view().mine).toMatchObject({ side: 1, much: 350 });
    expect(t.ask(0, FIELD + 1, 250)).toBe(0);
    expect([t.ask(0, UNDO), t.ask(0, UNDO), t.ask(0, UNDO)]).toEqual([-100, -250, -0]);
    // With nothing there is nothing to deal for.
    t.ask(0, GO);
    t.step(3);
    expect(t.view().phase).toBe("bet");
    expect(t.bags).toEqual([1e6]);
  });

  test("both sides have one rule, and the money comes after the last card lies there", () => {
    const seen = { third: 0, natural: 0 };
    for (let seed = 1; seed < 120; seed++) {
      const t = sits("squeeze", 1, seed);
      const side = (seed % 2) as 0 | 1;
      t.ask(0, FIELD + side, 100);
      t.ask(0, GO);
      t.step(0.1);
      for (let k = 0; k < 400 && t.view().phase === "bend"; k++) t.opens();
      expect(t.view().phase).toBe("show");
      expect(t.view().won).toBeNull();
      const { hands } = t.view();
      const two = hands.map((hand) => numberOf(hand.slice(0, 2)));
      if (two.some(isNatural)) {
        seen.natural++;
        expect(hands.map((h) => h.length)).toEqual([2, 2]);
      } else {
        seen.third++;
        expect(hands.map((h) => h.length)).toEqual(two.map((d) => (d <= 5 ? 3 : 2)));
      }
      expect(t.step(1.2)).toEqual([]);
      const paid = t.step(0.5);
      const [a, b] = hands.map(numberOf) as [number, number];
      const back = a === b ? 100 : a > b === (side === 0) ? 200 : 0;
      expect(paid.map((p) => p.much)).toEqual(back > 0 ? [back] : []);
      expect(t.view()).toMatchObject({ phase: "told", got: back, put: 100 });
    }
    expect(seen.third).toBeGreaterThan(40);
    expect(seen.natural).toBeGreaterThan(20);
  });

  test("who has the most on a side bends its cards, and the lightest side comes first", () => {
    const t = sits("squeeze", 3, 5);
    t.ask(0, FIELD, 50);
    t.ask(1, FIELD, 100);
    t.ask(2, FIELD + 1, 50);
    for (const seat of [0, 1, 2]) t.ask(seat, GO);
    t.step(0.1);
    const { bend, hands } = t.view();
    expect(hands[1].map(({ id }) => id)).toContain(bend?.id);
    expect(bend?.turner).toBe(2);
    // Nobody else can open it, or look at its edge.
    t.ask(1, bendAt(bend?.id ?? 0, 0));
    t.ask(1, bendAt(bend?.id ?? 0, SHORT));
    expect(t.view().bend).toEqual(bend);
    t.ask(2, bendAt(bend?.id ?? 0, LONGSIDE));
    expect(t.view(0).bend?.edges).toBe(LONGSIDE);
    expect(t.view(0).peek).toEqual(t.view(2).peek);
    // Twice the same, as from a page with a bad line: it does not open the next one.
    for (let k = 0; k < 2; k++) t.ask(2, bendAt(bend?.id ?? 0, 0));
    expect(t.view().hands[1].filter(({ card }) => card !== HIDDEN)).toHaveLength(1);
  });

  test("who lets a card lie does not get the next one, and alone nobody hurries you", () => {
    const t = sits("squeeze", 2, 5);
    t.ask(0, FIELD, 100);
    t.ask(1, FIELD, 50);
    for (const seat of [0, 1]) t.ask(seat, GO);
    t.until((v) => v.bend?.turner != null);
    expect(t.view()).toMatchObject({ bend: { turner: 0 }, of: BENDS_FOR });
    t.step(BENDS_FOR + 0.2);
    t.until((v) => v.phase !== "bend" || v.bend?.turner != null);
    expect(t.view().bend?.turner ?? 1).toBe(1);

    const alone = sits("squeeze", 1, 5);
    alone.ask(0, FIELD, 100);
    alone.ask(0, GO);
    alone.until((v) => v.bend?.turner != null);
    alone.step(90);
    expect(alone.view()).toMatchObject({ phase: "bend", left: null, bend: { turner: 0 } });
  });

  test("take and more go by the price that everybody can see, once, and not for one that is gone", () => {
    const halfway = (seed: number) => {
      const t = sits("squeeze", 1, seed);
      t.ask(0, FIELD, 100);
      t.ask(0, GO);
      t.until((v) => v.bend?.turner != null);
      return t;
    };
    const t = halfway(5);
    const now = t.view();
    const chances = chancesAt(now, 0);
    expect(isUndecided(chances)).toBe(true);
    const wins = moreWins({ much: 100 }, chances) as number;
    expect(t.ask(0, moreAt(now.step + 1), 100)).toBe(0);
    expect(t.ask(0, moreAt(now.step), 50)).toBe(0);
    expect(t.ask(0, moreAt(now.step), 100)).toBe(100);
    expect(t.view().mine).toMatchObject({ much: 100, more: { much: 100, wins } });
    expect(t.ask(0, moreAt(t.view().step), 100)).toBe(0);

    const u = halfway(5);
    const price = worthNow({ much: 100, more: null }, chances);
    u.ask(0, takeAt(u.view().step));
    expect(u.step(0.1)).toEqual([{ seat: 0, much: price, bet: 100 }]);
    // Then nobody bends for them any more, and at the end they get nothing more.
    expect(u.view().bend?.turner ?? null).not.toBe(undefined);
    u.ask(0, takeAt(u.view().step));
    for (let k = 0; k < 400 && u.view().phase === "bend"; k++) u.opens();
    u.until((v) => v.phase === "told");
    expect(u.bags).toEqual([1e6 - 100 + price]);
  });

  test("the house keeps nothing, whatever they do halfway", () => {
    for (const does of ["look", "take", "more"] as const) {
      let [put, back] = [0, 0];
      for (let seed = 1; seed <= 1500; seed++) {
        const t = sits("squeeze", 1, seed * 7 + does.length);
        t.ask(0, FIELD + (seed % 2), 500);
        t.ask(0, GO);
        let v = t.view();
        for (let k = 0, own = 0; k < 40 && v.phase !== "told"; k++, v = t.view()) {
          // Alone nothing happens in between, so the clock may take big steps.
          if (v.bend?.turner !== 0) t.game.step(2);
          else {
            if (own++ === 1 && does === "take") t.ask(0, takeAt(v.step));
            if (own === 2 && does === "more") t.ask(0, moreAt(v.step), 500);
            t.opens();
          }
        }
        expect(v.phase).toBe("told");
        put += v.put;
        back += v.got;
      }
      // Give or take three times what chance does in so few rounds. It was measured with 400,000: see docs/crime-or-die/casino.md.
      expect(back / put, does).toBeGreaterThan(0.925);
      expect(back / put, does).toBeLessThan(1.075);
    }
  });

  test("while nobody looks a chip still fits on what won, once", () => {
    const t = sits("squeeze", 1, 3);
    t.game.blind = true;
    t.ask(0, FIELD, 100);
    t.ask(0, GO);
    t.step(0.1);
    for (let k = 0; k < 400 && t.view().phase === "bend"; k++) t.opens();
    expect(t.ask(0, LATE, 500)).toBe(0);
    t.until((v) => v.phase === "told");
    const { won, late } = t.view();
    expect(late).toEqual(won === 2 ? undefined : [won, 500]);
    if (won === 2) return;
    expect(t.ask(0, LATE, 500)).toBe(500);
    expect(t.ask(0, LATE, 500)).toBe(0);
    expect(t.step(0.1)).toEqual([{ seat: 0, much: 1000, bet: 500 }]);
  });
});

describe("the bank", () => {
  /** Alone: puts chips in, and looks at both cards. */
  const banks = (seed: number, much = 100) => {
    const t = sits("bank", 1, seed);
    t.ask(0, FIELD, much);
    t.ask(0, GO);
    t.step(0.1);
    return t;
  };
  /** Does what is best with a third card, until all of it lies open. */
  const plays = (t: Sits, seat = 0) => {
    for (let k = 0; k < 900; k++) {
      const v = t.view(seat);
      if (v.phase === "look") t.ask(seat, LOOKED);
      const choice = choiceFor(v);
      if (choice) {
        const value = ({ win, tie }: { win: number; tie: number }) => win * 2 + tie;
        t.ask(seat, value(choice.card) >= value(choice.stay) ? CARD : STAY);
      }
      if (v.phase === "bend") t.opens();
      if (v.phase === "hold" || v.phase === "told") return v;
      t.step(0.1);
    }
    throw new Error("It never ended");
  };

  test("doubles with every win, stays with a draw, and is gone with a loss", () => {
    const ends = new Map<string, number>();
    for (let seed = 1; seed < 80; seed++) {
      const t = banks(seed);
      expect(t.view()).toMatchObject({ phase: "look", pot: 100, began: 100, house: 100 });
      const v = plays(t);
      const [a, b] = v.hands.map(numberOf) as [number, number];
      const end = a === b ? "draw" : b > a ? "won" : "lost";
      ends.set(end, (ends.get(end) ?? 0) + 1);
      expect(v.phase).toBe(end === "lost" ? "told" : "hold");
      expect(v.pot).toBe({ draw: 100, won: 200, lost: 0 }[end]);
      expect(v.won).toBe({ draw: 2, won: BANK, lost: AGAINST }[end]);
      if (end === "lost") continue;
      t.ask(0, TAKE);
      t.step(0.1);
      expect(t.bags).toEqual([1e6 - 100 + v.pot]);
      expect(t.view()).toMatchObject({ phase: "told", got: v.pot, put: 100 });
    }
    expect(ends.size).toBe(3);
  });

  test("goes on with all of it, until there is not more in the safe", () => {
    let most = 0;
    for (let seed = 1; seed < 900 && most < 8000; seed++) {
      const t = banks(seed, 500);
      let v = plays(t);
      while (v.phase === "hold" && !v.full) {
        t.ask(0, ON);
        expect(t.view()).toMatchObject({ phase: "look", pot: v.pot });
        v = plays(t);
      }
      most = Math.max(most, v.pot);
      if (!v.full) continue;
      expect(v.pot * 2).toBeGreaterThan(t.house.most * PAYS_MOST);
      // Then it is theirs without a word.
      t.ask(0, ON);
      t.step(3);
      expect(t.bags).toEqual([1e6 - 500 + v.pot]);
    }
    expect(most).toBe(4000);
  });

  test("when one of them bets against all of it, nobody waits for the others", () => {
    const t = sits("bank", 4, 9);
    t.ask(0, FIELD, 100);
    t.ask(0, GO);
    t.step(0.1);
    t.ask(2, FIELD, 100);
    t.step(0.1);
    // They can still take it back.
    expect(t.view()).toMatchObject({ phase: "dare" });
    expect(t.ask(1, FIELD, 50)).toBe(0);
    t.ask(2, GO);
    t.step(0.1);
    expect(t.view()).toMatchObject({ phase: "look", leader: 2, house: 0 });
  });

  test("only you see your two cards, and a third one nobody before it is bent", () => {
    const t = sits("bank", 3, 9);
    t.ask(0, FIELD, 100);
    t.ask(0, GO);
    t.step(0.1);
    expect(t.view(1)).toMatchObject({ phase: "dare", most: 100, holder: 0 });
    expect(t.ask(0, FIELD, 50)).toBe(0);
    t.ask(1, FIELD, 50);
    // What is left of it, and not more.
    expect(t.view(2).most).toBe(50);
    expect(t.ask(2, FIELD, 100)).toBe(0);
    for (const seat of [1, 2]) t.ask(seat, GO);
    t.step(0.1);
    expect(t.view()).toMatchObject({ phase: "look", leader: 1, house: 50 });
    const open = (seat: number) =>
      t.view(seat).hands.map((h) => h.map(({ card }) => card !== HIDDEN));
    expect(open(0)).toEqual([
      [false, false],
      [true, true],
    ]);
    expect(open(1)).toEqual([
      [true, true],
      [false, false],
    ]);
    expect(open(2).flat()).toEqual([false, false, false, false]);
  });

  test("somebody new sees a hand that is worth the same, whatever they do with it", () => {
    // Getting up is worth just what the cards are worth: over many hands that is what lay there.
    let [put, back] = [0, 0];
    for (let seed = 1; seed <= 6000; seed++) {
      const t = banks(seed, 500);
      put += 500;
      back += t.leaves(0);
    }
    expect(back / put).toBeGreaterThan(0.95);
    expect(back / put).toBeLessThan(1.05);
  });

  test("a good player gets a bit more out of it than they put in", () => {
    let [put, back] = [0, 0];
    for (let seed = 1; seed <= 6000; seed++) {
      const t = banks(seed, 500);
      const v = plays(t);
      put += 500;
      back += v.pot;
    }
    // It sees what the others took before it has to choose. Give or take three times what chance does.
    expect(back / put).toBeGreaterThan(0.975);
    expect(back / put).toBeLessThan(1.055);
  });

  test("goes round the table, and to the next one when nobody puts anything in", () => {
    const t = sits("bank", 3, 4);
    expect(t.view().holder).toBe(0);
    t.step(BETS + 0.2);
    expect(t.view()).toMatchObject({ phase: "bet", holder: 1 });
    // The others cannot do that for them.
    expect(t.ask(0, FIELD, 100)).toBe(0);
    expect(t.ask(1, FIELD, 100)).toBe(100);
    t.ask(1, GO);
    t.step(BETS + 0.2);
    expect(t.view(1)).toMatchObject({ phase: "look", house: 100, leader: null });
    t.until((v) => v.phase === "told" || v.phase === "bet", 90);
    t.until((v) => v.phase === "bet" && v.holder === 2);
  });

  test("who does not choose gets what is best, and with friends nobody waits for ever", () => {
    const t = sits("bank", 2, 12);
    for (let k = 0; k < 40; k++) {
      const { phase, holder } = t.view();
      if (phase === "bet") {
        t.ask(holder, FIELD, 100);
        t.ask(holder, GO);
      }
      t.step(CHOOSES);
    }
    expect(t.view().round).toBeGreaterThan(5);
  });
});

describe("both", () => {
  test("no dollar comes or goes, whatever four of them do and whoever walks away", () => {
    for (const way of ["squeeze", "bank"] as const) {
      const rng = new Rng(77, 7);
      const t = sits(way, 4, 31);
      const begin = all(t);
      /** What lies there is worth now more and then less than what was bet, so only at the end of a round it is exact. */
      let exact = 0;
      for (let k = 0; k < 9000; k++) {
        const seat = rng.int(4);
        const v = t.view(seat);
        const { bend, step } = v;
        const roll = rng.int(way === "bank" ? 60 : 40);
        if (roll === 0) {
          t.leaves(seat);
          t.game.sit(seat);
        } else if (roll < 4) t.ask(seat, UNDO);
        else if (roll < 10) t.ask(seat, GO);
        else if (roll < 12) t.ask(seat, AGAIN, v.again.much);
        else if (roll < 18) t.ask(seat, FIELD + rng.int(2), v.chips[rng.int(4)] ?? 0);
        else if (roll < 20) t.ask(seat, takeAt(step));
        else if (roll < 22) t.ask(seat, moreAt(step), v.mine?.much ?? 0);
        else if (roll < 34 && bend)
          t.ask(seat, bendAt(bend.id, ([0, SHORT, LONGSIDE] as const)[rng.int(3)] ?? 0));
        else t.ask(seat, [LOOKED, CARD, STAY, ON, TAKE][rng.int(5)] ?? LOOKED);
        t.step(rng.next() * 0.8);
        if (t.view().phase !== "bet") continue;
        exact++;
        expect(all(t), way).toBe(begin);
      }
      expect(exact, way).toBeGreaterThan(200);
      expect(t.view().round, way).toBeGreaterThan(40);
    }
  });

  test("a page never gets a card that nobody has seen, and an edge tells only what an edge tells", () => {
    for (const way of ["squeeze", "bank"] as const) {
      const t = sits(way, 2, 8);
      let looked = 0;
      for (let k = 0; k < 4000; k++) {
        const v = t.view(k % 2);
        const { bend, peek, phase } = v;
        if (phase === "bend" && bend) {
          const card = v.hands.flat().find(({ id }) => id === bend.id);
          expect(card?.card).toBe(HIDDEN);
          expect(peek?.may.length).toBeGreaterThan(bend.edges === 0 ? 10 : 0);
          if (bend.edges === 0) expect(peek?.suit).toBe(-1);
          else looked++;
          const { turner } = bend;
          if (turner !== null)
            t.ask(turner, bendAt(bend.id, ([SHORT, LONGSIDE, 0] as const)[k % 3] ?? 0));
        } else {
          expect(peek).toBeNull();
          const seat = k % 2;
          t.ask(seat, FIELD + (k % 2), 50);
          t.ask(seat, GO);
          for (const what of [LOOKED, CARD, ON]) t.ask(seat, what);
        }
        t.step(0.3);
      }
      expect(looked, way).toBeGreaterThan(30);
    }
  });

  test("somebody who gets up gets what theirs is worth, and the table goes on for the others", () => {
    const t = sits("squeeze", 2, 5);
    t.ask(0, FIELD, 100);
    t.ask(1, FIELD, 50);
    for (const seat of [0, 1]) t.ask(seat, GO);
    t.until((v) => v.bend?.turner === 0);
    const { bend } = t.view();
    const price = worthNow({ much: 100, more: null }, chancesAt(t.view(), 0));
    expect(t.game.owed(0)).toBe(price);
    expect(t.leaves(0)).toBe(price);
    // The same card, and now it is the other one who has it.
    expect(t.view(1).bend).toEqual({ ...bend, turner: 1 });

    const u = sits("bank", 2, 5);
    u.ask(0, FIELD, 100);
    u.ask(0, GO);
    u.step(0.1);
    u.ask(1, FIELD, 100);
    u.ask(1, GO);
    u.step(0.1);
    expect(u.view().phase).toBe("look");
    u.leaves(0);
    u.step(0.1);
    expect(u.view(1)).toMatchObject({ phase: "bet", holder: 1 });
    // Together they have what they came with: what the one gets, the other does not.
    expect(all(u)).toBe(2e6);
    expect(Math.abs(u.house.won)).toBeLessThanOrEqual(1);
  });

  test("the numbers go into a byte", () => {
    const high = Math.max(...Array.from({ length: 200 }, (_, id) => bendAt(id, LONGSIDE)));
    expect(high).toBeLessThan(256);
    expect(
      new Set([LOOKED, CARD, STAY, ON, TAKE, FIELD, FIELD + 1, takeAt(3), moreAt(3)]).size,
    ).toBe(9);
    expect(worth(kindOf(12))).toBe(0);
  });
});

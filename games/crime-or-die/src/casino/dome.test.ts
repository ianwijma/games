/** Three dice under a dome for real money: that every way to play is fair, that nobody sees too much, and that no dollar is lost. */
import { BIG, chanceOn, dieField, FIELDS, SAME, SMALL, totalField } from "@games/tumble/sicbo";
import { describe, expect, test } from "vitest";
import { Rng } from "../map/num";
import { AGAIN, FIELD, GO, LATE, UNDO } from "./board";
import {
  BELIEVE,
  BETS,
  CHOOSES,
  capOf,
  DOUBT,
  type DomeTable,
  type DomeWay,
  HIGHER,
  HOLD,
  IN,
  KEEP,
  LIFT,
  LOWER,
  OUT,
  SHAKE,
  SHAKES,
  sum,
  TAKE,
  timed,
  WAIT,
} from "./dome";
import { HEARTS, Liar, sayOf } from "./domeliar";
import type { LiarView } from "./domeliarview";
import { fitsOn, OpenUp } from "./domeopen";
import type { OpenView } from "./domeopenview";
import { growsTo, Streak } from "./domestreak";
import type { StreakView } from "./domestreakview";
import type { Paid } from "./game";
import { FREE, House, type Level } from "./house";
import type { DomeTableView } from "./table";

const WAYS = { liar: [Liar, 0], streak: [Streak, 1], open: [OpenUp, 2] } as const;
type Views = { liar: LiarView; streak: StreakView; open: OpenView };
/** A table in its own kind of house, where everybody begins with so many dollars on them. */
function sits<W extends DomeWay>(way: W, many: number, seed = 1, cash = 1e6) {
  const [Kind, level] = WAYS[way];
  const house = new House(level as Level, FREE);
  const game: DomeTable = new Kind(house, new Rng(seed, 5, 71)) as never;
  const bags = Array.from({ length: many }, () => cash);
  for (let seat = 0; seat < many; seat++) game.sit(seat);
  const view = (seat = 0) => game.view(seat) as unknown as Views[W];
  const ask = (seat: number, what: number, much = 0) => {
    const costs = game.ask(seat, what, much, Math.floor(bags[seat] ?? 0));
    bags[seat] = (bags[seat] ?? 0) - costs;
    return costs;
  };
  /** About the dice that lie there now. */
  const now = (seat: number, what: number) =>
    ask(seat, timed(what, view(seat) as unknown as DomeTableView));
  const step = (seconds: number) => {
    const paid: Paid[] = [];
    for (let t = 0; t < seconds - 1e-9; t += 0.1) {
      for (const p of game.step(0.1)) {
        bags[p.seat] = (bags[p.seat] ?? 0) + p.much;
        paid.push(p);
      }
    }
    return paid;
  };
  const leaves = (seat: number) => {
    const much = game.leave(seat);
    bags[seat] = (bags[seat] ?? 0) + much;
    return much;
  };
  /** What everybody has together, with what the house won. */
  const all = () => sum(bags) + house.won;
  return { game, house, bags, view, ask, now, step, leaves, all };
}
type Table = ReturnType<typeof sits>;
/** The dice that lie there: only the table knows them. */
const eyesOf = (t: { game: DomeTable }) => (t.game as unknown as { eyes: number[] }).eyes;

describe("the dome", () => {
  test("is only for who has it, and a tap that comes too late does nothing", () => {
    const t = sits("open", 2);
    t.now(1, SHAKE);
    expect(t.view()).toMatchObject({ phase: "shake", turn: 0, n: 0 });
    // The first tap was for this shake, and the same one again is not for the next.
    const late = timed(SHAKE, t.view());
    t.ask(0, late);
    expect(t.view()).toMatchObject({ phase: "bet", n: 1 });
    t.ask(0, late);
    expect(t.view().n).toBe(1);
  });

  test("tells nobody what is under it, but who has hold of it", () => {
    for (const way of ["open", "streak"] as const) {
      const t = sits(way, 2);
      const chip = t.view().chips[0] as number;
      if (way === "streak") {
        for (const s of [0, 1]) t.ask(s, FIELD, chip);
        for (const s of [0, 1]) t.ask(s, GO);
        t.step(0.1);
      }
      const { turn } = t.view();
      t.now(turn, SHAKE);
      const other = 1 - turn;
      const eyes = eyesOf(t as never);
      /** With other dice there, everything that a page gets is the same. */
      const same = (seat: number) => {
        const was = JSON.stringify(t.view(seat));
        const real = [...eyes];
        for (let k = t.view().opened.length; k < 3; k++) eyes[k] = 7 - (real[k] as number);
        const is = JSON.stringify(t.view(seat));
        eyes.splice(0, 3, ...real);
        return was === is;
      };
      expect([same(0), same(1)]).toEqual([true, true]);
      if (way === "open") for (const s of [0, 1]) t.ask(s, FIELD, chip);
      for (const s of [0, 1]) way === "open" ? t.ask(s, GO) : t.now(s, HIGHER);
      t.step(0.1);
      expect(t.view()).toMatchObject({ phase: "open", next: null });
      t.now(turn, HOLD);
      expect(t.view(turn).next).toEqual([eyes[0]]);
      expect(t.view(other).next).toBeNull();
      expect([same(turn), same(other)]).toEqual([false, true]);
    }
  });

  test("with friends the clock runs, and the table does it for who does not. Alone nobody is in a hurry", () => {
    const alone = sits("open", 1);
    alone.step(60);
    expect(alone.view()).toMatchObject({ phase: "shake", left: null, n: 0 });
    const two = sits("open", 2);
    expect(two.view().left).toBe(SHAKES);
    two.step(SHAKES + 0.2);
    expect(two.view()).toMatchObject({ phase: "bet", n: 1 });
  });

  test("people come and go in the middle of everything: no dollar is lost, and it goes on", () => {
    for (const way of ["open", "streak", "liar"] as const) {
      for (let seed = 0; seed < 25; seed++) {
        const t = sits(way, 4, 100 + seed);
        const rng = new Rng(seed, 77);
        const from = t.all();
        const there = [true, true, true, true];
        for (let k = 0; k < 700; k++) {
          const s = rng.int(4);
          if (rng.int(12) === 0) {
            if (there[s]) {
              // What a save would give them back is never less than what they take along.
              const owed = t.game.owed(s);
              const took = t.leaves(s);
              if (way === "liar") expect(took).toBeLessThanOrEqual(owed);
              else expect(Math.abs(took - owed)).toBeLessThanOrEqual(1);
            } else t.game.sit(s);
            there[s] = !there[s];
          } else if (there[s]) {
            const v = t.view(s) as unknown as DomeTableView;
            const all: number[] = [SHAKE, SHAKE, HOLD, LIFT, LIFT, TAKE, KEEP, HIGHER, LOWER];
            all.push(WAIT, BELIEVE, DOUBT, sayOf(6 + rng.int(13), rng.int(3)));
            if (rng.int(3)) t.now(s, all[rng.int(all.length)] as number);
            else if (rng.int(2)) t.ask(s, FIELD + rng.int(FIELDS), v.chips[rng.int(4)] as number);
            else t.ask(s, [GO, GO, UNDO, IN, OUT][rng.int(5)] as number, 25);
          }
          t.step(rng.int(12) / 10);
        }
        // Nobody does anything any more, and the clock takes it to the end of what was begun.
        for (let s = 0; s < 4; s++) if (!there[s]) t.game.sit(s);
        for (let s = 0; s < 4; s++) t.ask(s, way === "liar" ? IN : FIELD, 25);
        // At Open up somebody can always shake once more. A game of Liar has an end, however long it takes.
        const ends = way === "open" ? "shake" : "bet";
        const phase = () => (t.view() as unknown as DomeTableView).phase;
        for (let k = 0; k < 900 && phase() !== ends; k++) t.step(1);
        expect(phase(), `${way} ${seed}`).toBe(ends);
        for (let s = 0; s < 4; s++) t.leaves(s);
        expect(t.all(), `${way} ${seed}`).toBeCloseTo(from, 6);
      }
    }
  });

  test("throws every number as often", () => {
    const t = sits("open", 1);
    const many = [0, 0, 0, 0, 0, 0, 0];
    for (let k = 0; k < 4000; k++) {
      t.now(0, SHAKE);
      for (const n of eyesOf(t as never)) many[n] = (many[n] ?? 0) + 1;
      t.ask(0, FIELD, 25);
      for (let die = 0; die < 3; die++) {
        t.now(0, LIFT);
        t.step(0.1);
      }
      t.step(3);
    }
    for (const n of many.slice(1)) expect(Math.abs(n - 2000)).toBeLessThan(170);
  });
});

describe("open up", () => {
  /** Shaken, and with this under it. */
  function shaken(many: number, dice: number[], seed = 1) {
    const t = sits("open", many, seed);
    t.now(t.view().turn, SHAKE);
    eyesOf(t as never).splice(0, 3, ...dice);
    return t;
  }
  test("alone: a chip, and then the dome. No other button", () => {
    const t = shaken(1, [6, 1, 2]);
    expect(t.view()).toMatchObject({ phase: "bet", left: null, asks: true });
    expect(t.ask(0, FIELD + SMALL, 50)).toBe(50);
    expect(t.view()).toMatchObject({ phase: "open", field: SMALL, pot: 50, laid: 50 });
    // Also after that they can still change their mind.
    expect(t.ask(0, UNDO)).toBe(-50);
    expect(t.view()).toMatchObject({ phase: "bet", field: null, pot: 0 });
    t.ask(0, FIELD + SMALL, 50);
    t.now(0, LIFT);
    t.step(0.1);
    // After a six it is small once in six times, so it is worth a third.
    expect(t.view()).toMatchObject({ phase: "open", opened: [6], laid: 0, put: 50 });
    expect(t.view().pot).toBeCloseTo((50 * 2 * 6) / 36);
    t.now(0, LIFT);
    t.step(0.1);
    t.now(0, LIFT);
    expect(t.view()).toMatchObject({ phase: "told", won: 100, bet: 50, gain: 50, round: 1 });
    expect(t.step(0.1)).toEqual([{ seat: 0, much: 100, bet: 50 }]);
    t.step(3);
    expect(t.view()).toMatchObject({ phase: "shake", turn: 0, again: null });
    t.now(0, SHAKE);
    expect(t.view().again).toEqual([SMALL, 50]);
    expect(t.ask(0, AGAIN, 50)).toBe(50);
    expect(t.view()).toMatchObject({ field: SMALL, pot: 50, won: 0 });
  });

  test("money moves for what it is worth, more can come, and it can be taken", () => {
    const t = shaken(1, [6, 5, 4]);
    t.ask(0, FIELD + BIG, 100);
    // Before the first die it is only on another field.
    t.ask(0, FIELD + SAME);
    expect(t.view()).toMatchObject({ field: SAME, pot: 100 });
    t.ask(0, FIELD + BIG);
    // A second chip only fits on the same pile.
    expect(t.ask(0, FIELD + SMALL, 25)).toBe(0);
    t.now(0, LIFT);
    t.step(0.1);
    const { pot } = t.view();
    expect(pot).toBeCloseTo((100 * 2 * 30) / 36);
    // A total that cannot come any more is closed.
    t.ask(0, FIELD + totalField(3));
    expect(t.view().field).toBe(BIG);
    t.ask(0, FIELD + totalField(15));
    expect(t.view()).toMatchObject({ field: totalField(15), pot });
    expect(t.ask(0, FIELD + totalField(15), 50)).toBe(50);
    expect(t.view()).toMatchObject({ laid: 50, put: 150 });
    t.now(0, LIFT);
    t.step(0.1);
    // Now it is one of six, and before that it was four of 36.
    expect(t.view().pot).toBeCloseTo(((pot + 50) * 6) / 4);
    const had = t.bags[0] as number;
    t.now(0, TAKE);
    expect(t.view()).toMatchObject({ field: null, pot: 0, bet: 150, round: 1 });
    const [paid] = t.step(0.1);
    expect(Math.abs((paid?.much ?? 0) - ((pot + 50) * 6) / 4)).toBeLessThan(1);
    expect(t.bags[0]).toBe(had + (paid?.much ?? 0));
    // What is still under it they can also just look at.
    expect(t.view().phase).toBe("open");
  });

  test("no bet brings more than there is, and the smallest chip fits everywhere", () => {
    for (const level of [2, 3] as const) {
      const house = new House(level, FREE);
      const cap = capOf(house);
      for (let f = 0; f < FIELDS; f++) {
        expect(fitsOn(f, house.chips[0] as number, [], cap)).toBe(true);
        if (f !== SMALL && f !== BIG && chanceOn(f, []).most > 36)
          expect(fitsOn(f, house.most, [], cap)).toBe(false);
      }
      expect(fitsOn(BIG, house.most, [], cap)).toBe(true);
    }
    const t = shaken(1, [1, 1, 1]);
    const { most } = t.view();
    let put = 0;
    for (let k = 0; k < 40; k++) put += t.ask(0, FIELD + SMALL, 50);
    expect(put).toBe(most);
  });

  test("with friends: everybody at the same moment, and one of them opens it", () => {
    const t = shaken(3, [2, 2, 5]);
    t.ask(0, FIELD + SMALL, 100);
    expect(t.view().left).toBe(BETS);
    t.ask(1, FIELD + dieField(2), 50);
    for (const s of [0, 1]) t.ask(s, GO);
    t.step(0.1);
    expect(t.view().phase).toBe("bet");
    expect(t.view(2).others.map((o) => [o.field, o.pot, o.ready])).toEqual([
      [SMALL, 100, true],
      [dieField(2), 50, true],
    ]);
    // The third one only looks.
    t.ask(2, GO);
    t.step(0.1);
    expect(t.view()).toMatchObject({ phase: "open", turn: 0 });
    for (let die = 0; die < 3; die++) {
      t.now(0, LIFT);
      t.step(1.3);
      for (const s of [0, 1]) t.ask(s, GO);
      t.step(0.1);
    }
    expect([t.view(0).won, t.view(1).won]).toEqual([200, 200]);
    t.step(3);
    expect(t.view()).toMatchObject({ phase: "shake", turn: 1 });
    // Nobody who only looks ever paid.
    expect(t.bags[2]).toBe(1e6);
  });

  test("the money comes when the slowest page can have shown it", () => {
    const t = shaken(2, [1, 2, 3]);
    for (const s of [0, 1]) t.ask(s, FIELD + SMALL, 100);
    for (let die = 0; die < 3; die++) {
      for (const s of [0, 1]) t.ask(s, GO);
      t.step(0.1);
      if (die < 2) {
        t.now(0, LIFT);
        t.step(1.3);
      }
    }
    t.now(0, HOLD);
    t.now(0, LIFT);
    expect(t.step(0.2).map((p) => p.seat)).toEqual([0]);
    expect(t.step(0.8)).toEqual([]);
    expect(t.step(0.4).map((p) => p.seat)).toEqual([1]);
  });

  test("who has hold of the dome cannot change a thing any more, also not by walking away", () => {
    const t = shaken(1, [6, 6, 6]);
    t.ask(0, FIELD + SMALL, 100);
    t.now(0, LIFT);
    t.step(0.1);
    const { pot } = t.view();
    expect(t.game.owed(0)).toBe(Math.floor(pot));
    t.now(0, HOLD);
    expect(t.view().next).toEqual([6]);
    expect(t.game.owed(0)).toBe(0);
    t.now(0, TAKE);
    t.ask(0, FIELD + BIG);
    expect(t.view()).toMatchObject({ field: SMALL, pot });
    expect(t.leaves(0)).toBe(0);
  });

  test("nobody looks: one chip more on what came out already", () => {
    const t = shaken(1, [4, 4, 2]);
    t.ask(0, FIELD + BIG, 25);
    t.game.blind = true;
    for (let die = 0; die < 3; die++) {
      expect(t.view().late).toBeUndefined();
      t.now(0, LIFT);
      t.step(0.1);
    }
    const { late, most } = t.view();
    const [field = 0, chip = 0] = late ?? [];
    expect(chanceOn(field, [4, 4, 2]).worth * chip).toBeLessThanOrEqual(most * 4);
    expect(t.ask(0, LATE, chip)).toBe(chip);
    expect(t.ask(0, LATE, chip)).toBe(0);
    expect(t.view().won).toBe(chanceOn(field, [4, 4, 2]).worth * chip);
    t.game.blind = false;
    expect(t.view().late).toBeUndefined();
  });

  test("a thousand rounds of anything at all: no dollar comes or goes, and it is fair", () => {
    let [put, back] = [0, 0];
    const rng = new Rng(7, 7);
    for (let seed = 0; seed < 60; seed++) {
      const t = sits("open", 1 + (seed % 3), seed);
      const from = t.all();
      const seats = [...t.bags.keys()];
      for (let k = 0; k < 900; k++) {
        const seat = rng.int(seats.length);
        const v = t.view(seat);
        const what = rng.int(9);
        if (what < 3) t.ask(seat, FIELD + rng.int(FIELDS), v.chips[rng.int(4)] as number);
        else if (what === 3) t.ask(seat, FIELD + rng.int(FIELDS));
        else if (what === 4) t.ask(seat, [UNDO, GO, GO][rng.int(3)] as number);
        else if (what === 5) t.now(seat, TAKE);
        else t.now(seat, [SHAKE, LIFT, HOLD][rng.int(3)] as number);
        t.step(0.1 + rng.int(8) / 10);
        expect(v.pot).not.toBeNaN();
      }
      for (const s of seats) t.leaves(s);
      expect(t.all()).toBeCloseTo(from, 6);
      put += 1;
      back += sum(t.bags) - seats.length * 1e6;
    }
    // On average nobody wins or loses: a biggest bet is 250, and there were thousands of them.
    expect(Math.abs(back / put)).toBeLessThan(2500);
  });

  test("whatever somebody does after the first die, a dollar stays a dollar", () => {
    const ways: Record<string, (t: Table) => void> = {
      stay: () => {},
      take: (t) => void t.now(0, TAKE),
      leave: (t) => void t.leaves(0),
      move: (t) => void t.ask(0, FIELD + BIG),
      more: (t) => void t.ask(0, FIELD + ((t.view() as unknown as OpenView).field ?? 0), 25),
    };
    for (const [name, does] of Object.entries(ways)) {
      const t = sits("open", 1, 12);
      let bets = 0;
      for (let k = 0; k < 6000; k++) {
        t.now(0, SHAKE);
        const had = t.bags[0] as number;
        t.ask(0, FIELD + (k % 2 ? dieField(3) : SMALL), 100);
        t.now(0, LIFT);
        t.step(0.1);
        if (t.view().pot > 0) does(t as never);
        bets += had - (t.bags[0] as number) > 100 ? 125 : 100;
        if (name === "leave") t.game.sit(0);
        else for (let die = 0; die < 2; die++) t.now(0, LIFT);
        t.step(2);
      }
      expect(Math.abs(((t.bags[0] as number) - 1e6) / bets), name).toBeLessThan(0.05);
    }
  });
});

describe("streak", () => {
  /** On, with these under the dome. The last one was `than`. */
  function goes(many: number, than: number, dice: number[], chip = 50) {
    const t = sits("streak", many);
    const inside = t.game as unknown as { than: number; last: number };
    inside.than = inside.last = than;
    for (let s = 0; s < many; s++) t.ask(s, FIELD, chip);
    for (let s = 0; s < many; s++) t.ask(s, GO);
    t.step(0.1);
    t.now(t.view().turn, SHAKE);
    eyesOf(t as never).splice(0, 3, ...dice);
    return t;
  }
  const opens = (t: Table, times: number) => {
    for (let k = 0; k < times; k++) {
      t.now(t.view().turn, LIFT);
      t.step(0.1);
    }
  };

  test("alone: a chip, shake, say it, and open it", () => {
    const t = sits("streak", 1);
    expect(t.view()).toMatchObject({ phase: "bet", pot: 0 });
    t.ask(0, FIELD, 50);
    expect(t.view()).toMatchObject({ phase: "shake", laid: 50, opened: [] });
    t.ask(0, UNDO);
    expect(t.view().phase).toBe("bet");
    const own = goes(1, 10, [6, 4, 1]);
    // They can say it, or lift it first.
    expect(own.view()).toMatchObject({ phase: "open", asks: true, than: 10, pot: 50 });
    own.now(0, HIGHER);
    // As high as the last one is right too: 135 of the 216.
    expect(own.view().guess?.to).toBeCloseTo((50 * 216) / 135);
    own.now(0, LOWER);
    expect(own.view().guess?.up).toBe(false);
    own.now(0, HIGHER);
    opens(own as never, 3);
    expect(own.view()).toMatchObject({ phase: "told", run: 1 });
    expect(own.view().pot).toBeCloseTo(80);
    own.step(3);
    // Now it is about the new one, and the money can be taken or not.
    expect(own.view()).toMatchObject({ phase: "shake", than: 11, asks: true });
    own.now(0, TAKE);
    expect(own.step(0.1)).toEqual([{ seat: 0, much: 80, bet: 50 }]);
    expect(own.view()).toMatchObject({ phase: "bet", pot: 0, won: 80, bet: 50, round: 1 });
  });

  test("a die first pays less when it helps, and after two of them you have to say it", () => {
    const t = goes(1, 10, [6, 1, 1]);
    opens(t as never, 1);
    expect(t.view()).toMatchObject({ phase: "open", opened: [6], guess: null });
    const up = growsTo(t.view(), true) as number;
    expect(up).toBeCloseTo((50 * 36) / 33);
    opens(t as never, 1);
    // It does not open without a word now.
    expect(t.view()).toMatchObject({ phase: "guess", opened: [6, 1] });
    opens(t as never, 1);
    t.now(0, WAIT);
    expect(t.view().opened).toHaveLength(2);
    t.now(0, HIGHER);
    expect(t.view().phase).toBe("open");
    opens(t as never, 1);
    expect(t.view()).toMatchObject({ phase: "told", pot: 0, gain: -50, run: 0 });
    t.step(3);
    expect(t.view()).toMatchObject({ phase: "bet", again: 50 });
  });

  test("friends say it at the same moment, and see it from each other when all did", () => {
    const t = goes(3, 10, [1, 1, 2]);
    expect(t.view()).toMatchObject({ phase: "guess", asks: true });
    t.now(0, LOWER);
    t.now(1, HIGHER);
    expect(t.view(2).others.map((o) => o.up)).toEqual([null, null]);
    expect(t.view(2).others.map((o) => o.ready)).toEqual([true, true]);
    t.now(2, WAIT);
    t.step(0.1);
    expect(t.view().phase).toBe("open");
    expect(t.view(2).others.map((o) => o.up)).toEqual([false, true]);
    t.now(t.view().turn, LIFT);
    t.step(1.4);
    // Only the third one still has to say it.
    expect(t.view().phase).toBe("guess");
    t.now(0, HIGHER);
    expect(t.view(0).guess?.up).toBe(false);
    t.step(CHOOSES + 0.2);
    // They let the clock run out, so they wait for another die.
    expect(t.view().phase).toBe("open");
  });

  test("somebody who is off can be on again, and who takes it does not stop the others", () => {
    const t = goes(2, 10, [1, 2, 3]);
    t.now(0, LOWER);
    t.now(1, HIGHER);
    t.step(0.1);
    for (let k = 0; k < 3; k++) {
      t.now(t.view().turn, LIFT);
      t.step(1.3);
    }
    t.step(3);
    expect(t.view(0)).toMatchObject({ phase: "bet", run: 1 });
    expect(t.view(1)).toMatchObject({ pot: 0, gain: -50 });
    expect(t.ask(1, FIELD, 25)).toBe(25);
    // Whoever is on cannot put down more.
    expect(t.ask(0, FIELD, 25)).toBe(0);
    t.now(0, TAKE);
    t.ask(1, GO);
    t.ask(0, GO);
    t.step(0.1);
    expect(t.view()).toMatchObject({ phase: "shake", turn: 1 });
  });

  test("who says nothing between two shakes has their money, and does not lose it while they are away", () => {
    const t = goes(2, 10, [1, 2, 3]);
    for (const s of [0, 1]) t.now(s, LOWER);
    t.step(0.1);
    for (let k = 0; k < 3; k++) {
      t.now(t.view().turn, LIFT);
      t.step(1.3);
    }
    t.step(2);
    expect(t.view(0)).toMatchObject({ phase: "bet", run: 1 });
    t.ask(1, GO);
    t.step(BETS);
    expect(t.view(0)).toMatchObject({ pot: 0, bet: 50, round: 1 });
    expect(t.view(0).won).toBeGreaterThanOrEqual(80);
    expect(t.view(1)).toMatchObject({ phase: "shake", turn: 1, run: 1 });
  });

  test("it never grows above what there is, and the likely guess is always open", () => {
    const t = sits("streak", 1, 4);
    const cap = capOf(t.house);
    let most = 0;
    for (let k = 0; k < 4000; k++) {
      const v = t.view();
      if (v.phase === "bet") t.ask(0, FIELD, 100);
      else if (v.phase === "shake") t.now(0, SHAKE);
      else if (v.asks && v.guess === null) {
        const [up, down] = [growsTo(v, true), growsTo(v, false)];
        expect(up ?? down).not.toBeNull();
        most = Math.max(most, up ?? 0, down ?? 0);
        t.now(0, down === null || (up !== null && up < down) ? HIGHER : LOWER);
      } else t.now(0, LIFT);
      t.step(0.5);
      expect(t.view().pot).toBeLessThanOrEqual(cap / 2 + 1);
    }
    expect(most).toBeLessThanOrEqual(cap + 1e-6);
    // It paid by itself, again and again.
    expect(t.view().round).toBeGreaterThan(5);
  });

  test("whoever leaves takes what it is worth at that moment, and no way to play is better than another", () => {
    const rng = new Rng(3, 9);
    const ways: Record<string, number> = { early: 0, late: 1, leaves: 2, unlikely: 3 };
    for (const [name, way] of Object.entries(ways)) {
      const t = sits("streak", 1, 40 + way);
      let bets = 0;
      for (let k = 0; k < 5000; k++) {
        const [first = 0] = [t.ask(0, FIELD, 100)];
        bets += first;
        t.now(0, SHAKE);
        if (way === 1) {
          t.now(0, LIFT);
          t.step(0.1);
          t.now(0, LIFT);
          t.step(0.1);
        }
        const v = t.view();
        const up = growsTo(v, true) ?? Number.POSITIVE_INFINITY;
        const down = growsTo(v, false) ?? Number.POSITIVE_INFINITY;
        const likely = up < down;
        const other = Math.max(up, down) < Number.POSITIVE_INFINITY;
        t.now(0, likely !== (way === 3 && other) ? HIGHER : LOWER);
        if (way === 2) {
          for (let die = 0; die < rng.int(3); die++) {
            t.now(0, LIFT);
            t.step(0.1);
          }
          t.leaves(0);
          t.game.sit(0);
          continue;
        }
        for (let die = v.opened.length; die < 3; die++) {
          t.now(0, LIFT);
          t.step(0.1);
        }
        t.step(2);
        t.now(0, TAKE);
        t.step(0.2);
      }
      const wins = ((t.bags[0] as number) - 1e6) / bets;
      expect(Math.abs(wins), name).toBeLessThan(name === "unlikely" ? 0.16 : 0.05);
      expect(t.all() + 0).toBeCloseTo(1e6, 6);
    }
  });
});

describe("liar", () => {
  /** Somebody says the truth, as far as that goes, and believes what can be. */
  function plays(t: Table, seat: number, rng: Rng) {
    const v = t.view(seat) as unknown as LiarView;
    if (v.phase === "shake" && v.turn === seat)
      t.now(seat, v.out !== null && rng.int(2) ? KEEP : SHAKE);
    else if (v.phase === "look" && v.turn === seat && v.mine) {
      const many = Math.min(18, Math.max(v.bar + 1, sum(v.mine)));
      t.now(seat, sayOf(many, rng.int(3)));
    } else if (v.phase === "judge" && v.judge === seat) {
      t.now(seat, (v.said?.many ?? 18) > 11 + rng.int(3) ? DOUBT : BELIEVE);
    } else if (v.phase === "open") t.now(seat, LIFT);
  }
  const begins = (many: number, seed = 1) => {
    const t = sits("liar", many, seed);
    for (let s = 0; s < many; s++) t.ask(s, IN, 25);
    t.step(0.1);
    return t;
  };

  test("everybody puts in as much, and crooks fill up the table", () => {
    const t = sits("liar", 1);
    expect(t.view()).toMatchObject({ phase: "bet", stake: 0, chairs: [], left: null });
    expect(t.ask(0, IN, 26)).toBe(0);
    expect(t.ask(0, IN, 25)).toBe(25);
    t.step(0.1);
    const v = t.view();
    expect(v).toMatchObject({ phase: "shake", turn: 0, stake: 25, pot: 75, plays: true });
    expect(v.chairs.map((c) => c.hearts)).toEqual([HEARTS, HEARTS, HEARTS]);
    expect(new Set(v.chairs.map((c) => c.guest)).size).toBe(3);
    const two = sits("liar", 2);
    two.ask(0, IN, 10);
    // The second one plays for as much as the first one said.
    expect(two.ask(1, IN, 25)).toBe(0);
    expect(two.ask(0, OUT)).toBe(-10);
    expect(two.ask(1, IN, 25)).toBe(25);
    expect(two.ask(0, IN, 25)).toBe(25);
    two.step(0.1);
    expect(two.view().chairs.filter((c) => c.guest !== null)).toHaveLength(1);
  });

  test("only who has the dome sees all three, and one die lies outside for everybody", () => {
    const t = begins(2);
    t.now(0, SHAKE);
    eyesOf(t as never).splice(0, 3, 2, 6, 3);
    expect(t.view(0)).toMatchObject({ phase: "look", mine: [2, 6, 3], out: null });
    expect(t.view(1)).toMatchObject({ phase: "look", mine: null });
    const page = JSON.stringify(t.view(1));
    eyesOf(t as never).splice(0, 3, 1, 1, 1);
    expect(JSON.stringify(t.view(1))).toBe(page);
    eyesOf(t as never).splice(0, 3, 2, 6, 3);
    t.now(0, sayOf(13, 1));
    expect(t.view(1)).toMatchObject({ phase: "judge", judge: 1, out: 6, mine: null });
    expect(t.view(1).said).toEqual({ seat: 0, many: 13 });
    // Only the one it was said to can believe it.
    t.now(0, BELIEVE);
    expect(t.view().phase).toBe("judge");
    t.now(1, BELIEVE);
    expect(t.view(1)).toMatchObject({ phase: "shake", turn: 1, bar: 13, out: 6 });
    // They leave the six there, and shake the other two.
    t.now(1, KEEP);
    expect(t.view(1)).toMatchObject({ phase: "look", out: 6, stays: true });
    expect(t.view(1).mine?.[0]).toBe(6);
    t.now(1, sayOf(13, 0));
    expect(t.view(1).phase).toBe("look");
  });

  test("who was wrong loses a heart: the liar, or who did not believe the truth", () => {
    for (const [many, loser] of [
      [12, 0],
      [11, 1],
    ] as const) {
      const t = begins(2);
      t.now(0, SHAKE);
      eyesOf(t as never).splice(0, 3, 2, 6, 3);
      t.now(0, sayOf(many, 0));
      t.now(1, DOUBT);
      for (let k = 0; k < 2; k++) {
        t.now(1, LIFT);
        t.step(1.3);
      }
      expect(t.view().verdict).toEqual({ lie: many > 11, loser });
      expect(t.view().chairs.find((c) => c.seat === loser)?.hearts).toBe(HEARTS - 1);
      t.step(3);
      expect(t.view()).toMatchObject({ phase: "shake", turn: loser, bar: 5, out: null });
    }
  });

  test("the last one takes it all, no dollar comes or goes, and it never hangs", () => {
    const rng = new Rng(2, 8);
    let [games, mine] = [0, 0];
    for (let seed = 0; seed < 90; seed++) {
      const many = 1 + (seed % 4);
      const t = sits("liar", many, seed);
      const from = t.all();
      for (let k = 0, over = 0; over < 4; k++) {
        expect(k, `table ${seed}`).toBeLessThan(6000);
        const v = t.view() as unknown as LiarView;
        if (v.phase === "bet") {
          if (v.winner !== null && k > 0) {
            over++;
            games++;
            const people = v.chairs.filter((c) => c.guest === null).map((c) => c.seat);
            if (people.includes(v.winner)) mine++;
          }
          for (let s = 0; s < many; s++) t.ask(s, IN, 10);
          expect(t.view().phase).toBe("bet");
        } else for (let s = 0; s < many; s++) plays(t as never, s, rng);
        t.step(0.3);
      }
      for (let s = 0; s < many; s++) t.leaves(s);
      expect(t.all()).toBe(from);
    }
    // With four at a table there are no crooks. With fewer both win sometimes.
    expect(mine).toBeGreaterThan(games * 0.3);
    expect(mine).toBeLessThan(games * 0.9);
  });

  test("alone against two crooks you win about as often as they do", () => {
    const rng = new Rng(5, 8);
    let [won, games] = [0, 0];
    const t = sits("liar", 1, 77);
    for (let k = 0; games < 900 && k < 400_000; k++) {
      const v = t.view() as unknown as LiarView;
      if (v.phase === "bet") {
        if (v.winner !== null) games++;
        if (v.winner === 0) won++;
        t.ask(0, IN, 10);
      } else plays(t as never, 0, rng);
      t.step(0.3);
    }
    expect(games).toBe(900);
    expect(won / games).toBeGreaterThan(0.2);
    expect(won / games).toBeLessThan(0.45);
  });

  test("walking away leaves it in the middle, and after a reload they have their own money back", () => {
    const t = begins(2);
    expect([t.game.owed(0), t.game.owed(1)]).toEqual([25, 25]);
    t.now(0, SHAKE);
    expect(t.leaves(0)).toBe(0);
    expect(t.view(1)).toMatchObject({ phase: "shake", pot: 75, bar: 5 });
    expect(t.view(1).turn).not.toBe(0);
    t.leaves(1);
    // Nobody won it, so it is for the house: also what the crook put in.
    expect(t.all()).toBe(2e6);
    expect(t.house.won).toBe(50);
    // Before it begins it is just theirs.
    const early = sits("liar", 2);
    early.ask(0, IN, 25);
    expect(early.leaves(0)).toBe(25);
    expect(early.view(1).stake).toBe(0);
    expect(early.all()).toBe(2e6);
  });
});

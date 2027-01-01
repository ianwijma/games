/**
 * Three dice under a dome for real money: that it is fair, that nobody sees too much, and that no dollar is lost. Here the dome itself and
 * Open up. Streak and Liar: `dome-ways.test.ts`.
 */
import { BIG, chanceOn, dieField, FIELDS, SAME, SMALL, totalField } from "@games/tumble/sicbo";
import { describe, expect, test } from "vitest";
import { Rng } from "../map/num";
import { AGAIN, FIELD, GO, LATE, UNDO } from "./board";
import {
  BELIEVE,
  BETS,
  capOf,
  DOUBT,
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
import { sayOf } from "./domeliar";
import { fitsOn } from "./domeopen";
import type { OpenView } from "./domeopenview";
import { FREE, House } from "./house";
import type { DomeTableView } from "./table";
import { eyesOf, sits, type Table } from "./testdome";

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

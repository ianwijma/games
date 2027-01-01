/** The two other ways to play with three dice under a dome: Streak and Liar. See `dome.test.ts`. */
import { describe, expect, test } from "vitest";
import { Rng } from "../map/num";
import { FIELD, GO, UNDO } from "./board";
import {
  BELIEVE,
  BETS,
  CHOOSES,
  capOf,
  DOUBT,
  HIGHER,
  IN,
  KEEP,
  LIFT,
  LOWER,
  OUT,
  SHAKE,
  sum,
  TAKE,
  WAIT,
} from "./dome";
import { HEARTS, sayOf } from "./domeliar";
import type { LiarView } from "./domeliarview";
import { growsTo } from "./domestreak";
import { eyesOf, sits, type Table } from "./testdome";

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

/** Roulette: that it pays what it says, and that no dollar comes or goes. */
import { findSpin } from "@games/wheels";
import { PACE } from "@games/wheels/table";
import { describe, expect, test, vi } from "vitest";
import { Rng } from "../map/num";
import { AGAIN, BOARD_BETS, BoardGame, FIELD, GO, mostOn, UNDO } from "./board";
import { NUMBERS, ROULETTE } from "./boards";
import type { BoardView } from "./boardview";
import { FREE, House } from "./house";

vi.setConfig({ testTimeout: 60_000 });

describe("the fields", () => {
  test("every number is drawn as often, so every field gives back what it takes", () => {
    const { draw, fields, worth } = ROULETTE;
    const rng = new Rng(41, 3);
    const many = 400_000;
    const back = fields.map(() => 0);
    for (let k = 0; k < many; k++) {
      const result = draw(rng);
      for (let f = 0; f < back.length; f++) back[f] = (back[f] as number) + worth(f, result);
    }
    back.forEach((sum, f) => {
      const kept = 100 - (sum / many) * 100;
      // A number pays so much and so rarely that chance is wider there.
      const wide = (fields[f]?.pays ?? 1) > 10 ? 4.5 : 1;
      expect(Math.abs(kept), fields[f]?.label).toBeLessThan(wide);
    });
  });

  test("it is fair to the last dollar, and pays what it says", () => {
    const { fields, worth } = ROULETTE;
    const numbers = Array.from({ length: NUMBERS }, (_, n) => n);
    for (const [f, { label, pays }] of fields.entries()) {
      const all = numbers.map((n) => worth(f, [n]));
      expect(
        all.reduce((a, b) => a + b, 0),
        label,
      ).toBe(NUMBERS);
      expect(Math.max(...all), label).toBe(pays + 1);
      // On zero everybody has their bet back.
      if (f > 0) expect(all[0], label).toBe(1);
    }
    const wins = (label: string) => {
      const f = fields.findIndex((o) => o.label === label);
      return numbers.filter((n) => worth(f, [n]) > 1);
    };
    expect(wins("19 to 36")).toEqual(numbers.slice(19));
    expect(wins("The second twelve")).toEqual(numbers.slice(13, 25));
    expect(wins("0")).toEqual([0]);
    expect(wins("Red")).toHaveLength(18);
  });
});

function sits(seats: number, level: 0 | 1 | 2 | 3 = 3, seed = 5) {
  const house = new House(level, FREE);
  const table = new BoardGame(house, new Rng(seed, 2));
  const cash = Array.from({ length: seats }, () => 100_000);
  for (let k = 0; k < seats; k++) table.sit(k);
  const ask = (seat: number, what: number, much = 0) => {
    const costs = table.ask(seat, what, much, cash[seat] as number);
    cash[seat] = (cash[seat] as number) - costs;
    return costs;
  };
  const view = (seat = 0) => table.view(seat) as BoardView;
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 0.05) {
      for (const { seat, much } of table.step(0.05)) cash[seat] = (cash[seat] as number) + much;
    }
  };
  /** Until everybody has seen what came out: for how many seconds. A ball takes as long as it takes. */
  const ends = () => {
    let seconds = 0;
    for (; view().phase === "shows"; seconds += 0.05) run(0.05);
    return seconds;
  };
  return { house, table, cash, ask, view, run, ends };
}

describe("a round", () => {
  test("chips come back one by one, and only as much fits as the house can bear", () => {
    const t = sits(1, 2);
    const red = FIELD + NUMBERS;
    expect(t.ask(0, red, 100)).toBe(100);
    expect(t.ask(0, red, 100)).toBe(100);
    // 250 is the most on something simple in this one, and a tenth of that on a number.
    expect(t.ask(0, red, 100)).toBe(0);
    expect(t.ask(0, red, 50)).toBe(50);
    expect(t.ask(0, FIELD + 17, 50)).toBe(0);
    expect(t.ask(0, FIELD + 17, 25)).toBe(25);
    expect(t.view().mine).toEqual([
      [NUMBERS, 250],
      [17, 25],
    ]);
    expect([t.ask(0, UNDO), t.ask(0, UNDO)]).toEqual([-25, -50]);
    expect(t.ask(0, FIELD + 99, 25)).toBe(0);
    for (let n = 1; n < 20; n++) t.ask(0, FIELD + n, 25);
    expect(t.view().mine).toHaveLength(10);
    expect(mostOn(3, 50, [5, 10, 25, 50])).toBe(5);
  });

  test("nothing of the result goes to a page before the last bet, and then nobody can bet", () => {
    const t = sits(2);
    t.ask(0, FIELD + 40, 50);
    t.run(1);
    expect(t.view().left).toBeLessThan(BOARD_BETS);
    expect(t.view().result).toEqual([]);
    t.ask(0, GO);
    t.run(3);
    // The other one can still bet, until the clock is empty.
    expect(t.view().phase).toBe("bet");
    t.ask(1, FIELD + 41, 100);
    t.ask(1, GO);
    t.run(0.1);
    expect(t.view().phase).toBe("shows");
    expect(t.view().result).toHaveLength(1);
    expect(t.view().others).toMatchObject([{ seat: 1, bets: [[41, 100]] }]);
    expect(t.ask(1, FIELD + 41, 100)).toBe(0);
    // Who won what is only said when everybody saw it.
    expect(t.view(1).won + t.view(0).won).toBe(0);
    t.ends();
    expect(t.view().phase).toBe("paid");
    const last = t.view().result;
    t.run(5.2);
    expect(t.view()).toMatchObject({ phase: "bet", result: [], again: 50 });
    expect(t.view().before[0]).toEqual(last);
    expect(t.ask(0, AGAIN, 50)).toBe(50);
    expect(t.view().mine).toEqual([[40, 50]]);
  });

  test("the money comes when the ball lies still, on every page the same one", () => {
    for (let seed = 1; seed <= 25; seed++) {
      const t = sits(1, 2, seed);
      t.ask(0, FIELD + NUMBERS, 25);
      t.ask(0, GO);
      t.run(0.05);
      // A page only knows this. It finds the ball by itself, and must not see it later than the money comes.
      const { roll, result } = JSON.parse(JSON.stringify(t.view())) as BoardView;
      if (!roll) throw new Error("There is no ball");
      const { thrown, seed: ball, since } = roll;
      const spin = findSpin(thrown, { number: result[0] as number, seed: ball, closed: 0 });
      const lies = PACE.lead + spin.lies - since;
      const seconds = t.ends();
      expect(seconds).toBeGreaterThan(lies);
      expect(seconds).toBeLessThan(lies + 0.25);
      expect(seconds).toBeLessThan(ROULETTE.shows + 0.2);
    }
  });

  test("alone they go on as soon as they have seen it, and with a friend when both have", () => {
    const t = sits(2);
    const spin = () => {
      for (const seat of [0, 1]) {
        t.ask(seat, FIELD + NUMBERS, 50);
        t.ask(seat, GO);
      }
      t.run(0.1);
      // Not before the ball lies still.
      t.ask(0, GO);
      t.run(1);
      expect(t.view().phase).toBe("shows");
      t.ends();
    };
    spin();
    t.ask(0, GO);
    t.run(1);
    expect(t.view().phase).toBe("paid");
    t.ask(1, GO);
    t.run(0.05);
    expect(t.view()).toMatchObject({ phase: "bet", ready: false });
    spin();
    // Nobody asked: then it goes on by itself.
    t.run(4.5);
    expect(t.view().phase).toBe("paid");
    t.run(0.8);
    expect(t.view().phase).toBe("bet");
  });

  test("no dollar comes or goes, whatever they do", () => {
    const rng = new Rng(77, 7);
    const t = sits(4, 1, 31);
    const all = () => t.cash.reduce((sum, c, k) => sum + c + t.table.owed(k), t.house.won);
    const begin = all();
    for (let k = 0; k < 3000; k++) {
      const seat = rng.int(4);
      const v = t.view(seat);
      const roll = rng.int(14);
      if (roll === 0) {
        t.cash[seat] = (t.cash[seat] as number) + t.table.leave(seat);
        t.table.sit(seat);
      } else if (roll < 3) t.ask(seat, UNDO);
      else if (roll < 6) t.ask(seat, GO);
      else if (roll === 6) t.ask(seat, AGAIN, v.again);
      else t.ask(seat, FIELD + rng.int(ROULETTE.fields.length), v.chips[rng.int(4)] ?? 0);
      t.run(rng.next() * 1.4);
      expect(all()).toBe(begin);
    }
    expect(t.view().round).toBeGreaterThan(60);
  });

  test("a big win is paid out, also when the house lost a lot already", () => {
    let paid = false;
    for (let seed = 0; seed < 400 && !paid; seed++) {
      const t = sits(1, 3, seed);
      t.house.gives(1e6);
      for (let n = 1; n <= 10; n++) t.ask(0, FIELD + n, 50);
      t.ask(0, GO);
      t.run(0.1);
      t.ends();
      const { won, result } = t.view();
      if ((result[0] ?? 0) < 1 || (result[0] ?? 0) > 10) continue;
      paid = true;
      // Thirty-five times the chip, and the chip itself.
      expect(won).toBe(36 * 50);
    }
    expect(paid).toBe(true);
  });
});

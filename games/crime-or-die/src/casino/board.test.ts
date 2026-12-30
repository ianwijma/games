/** Roulette and the tables like it: that they pay what they say, and that no dollar comes or goes. */
import { findSpin } from "@games/wheels";
import { PACE } from "@games/wheels/table";
import { describe, expect, test, vi } from "vitest";
import { Rng } from "../map/index";
import {
  AGAIN,
  BETWEEN,
  BOARD_BETS,
  BoardGame,
  type BoardView,
  FIELD,
  GO,
  mostOn,
  UNDO,
} from "./board";
import {
  AGAINST,
  BOARDS,
  type BoardName,
  boardOf,
  digit,
  luckOf,
  NUMBERS,
  ONCE,
  RIM,
  sides,
  thrown,
  WITH,
} from "./boards";
import { FREE, House } from "./house";
import { NAMES as CROOKS, copAt, ODDS, placeAt } from "./race";

vi.setConfig({ testTimeout: 60_000 });
const NAMES = Object.keys(BOARDS) as BoardName[];

describe("the boards", () => {
  test("every field gives back what the books say, and never more than it takes", () => {
    /** What the house keeps of a dollar on this field, in percent: research 50. */
    const keeps: Record<BoardName, (field: number) => number> = {
      roulette: () => 0,
      moneywheel: () => 4,
      dice: (f) => (f < 2 ? 2.78 : f < 8 ? 7.87 : 13.89),
      baccarat: (f) => [1.24, 1.06, 14.36][f] ?? 0,
      craps: (f) => [1.41, 1.36, 2.78][f] ?? 0,
      race: () => 8.4,
    };
    for (const name of NAMES) {
      const board = boardOf(name);
      const rng = new Rng(41, 3);
      const many = 400_000;
      const back = board.fields.map(() => 0);
      for (let k = 0; k < many; k++) {
        const first = board.draw(rng, board.begin?.(rng, null) ?? []);
        for (let f = 0; f < back.length; f++) {
          // What stays on the table is only over when a throw decides it.
          let result = first;
          let worth = board.worth(f, result);
          for (; worth === null; worth = board.worth(f, result)) {
            result = board.draw(rng, board.begin?.(rng, result) ?? []);
          }
          back[f] = (back[f] as number) + worth;
        }
      }
      back.forEach((sum, f) => {
        const kept = 100 - (sum / many) * 100;
        // A number at roulette pays so much and so rarely that chance is wider there.
        const wide = (board.fields[f]?.pays ?? 1) > 10 ? 4.5 : 1;
        expect(Math.abs(kept - keeps[name](f)), `${name} ${board.fields[f]?.label}`).toBeLessThan(
          wide,
        );
      });
    }
  });

  test("roulette is fair to the last dollar, and pays what it says", () => {
    const { fields, worth } = BOARDS.roulette;
    const numbers = Array.from({ length: NUMBERS }, (_, n) => n);
    for (const [f, { label, pays }] of fields.entries()) {
      const all = numbers.map((n) => worth(f, [n]) ?? 0);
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
      return numbers.filter((n) => (worth(f, [n]) ?? 0) > 1);
    };
    expect(wins("19 to 36")).toEqual(numbers.slice(19));
    expect(wins("The second twelve")).toEqual(numbers.slice(13, 25));
    expect(wins("0")).toEqual([0]);
    expect(wins("Red")).toHaveLength(18);
  });

  test("the money wheel has fifty stops, and the rare ones are not beside each other", () => {
    const many = [24, 12, 8, 4, 2];
    expect(many.map((_, f) => RIM.filter((o) => o === f).length)).toEqual(many);
    const crowns = RIM.flatMap((f, k) => (f === 4 ? [k] : []));
    expect(Math.abs((crowns[0] as number) - (crowns[1] as number))).toBeGreaterThan(15);
  });

  test("three dice of the same lose for small and big, and pay three times on their number", () => {
    const { worth } = BOARDS.dice;
    expect([0, 1, 8].map((f) => worth(f, [2, 2, 2]))).toEqual([0, 0, 31]);
    expect(worth(3, [2, 2, 2])).toBe(4);
    expect([worth(3, [2, 2, 5]), worth(3, [2, 4, 5]), worth(3, [1, 4, 5])]).toEqual([3, 2, 0]);
    expect([worth(0, [1, 2, 7 - 1]), worth(1, [4, 4, 3])]).toEqual([2, 2]);
  });

  test("baccarat draws a third card by its own rules", () => {
    const rng = new Rng(8, 8);
    let third = 0;
    for (let k = 0; k < 20_000; k++) {
      const [player, banker] = sides(BOARDS.baccarat.draw(rng, [])) as [number[], number[]];
      const [p, b] = [digit(player.slice(0, 2)), digit(banker.slice(0, 2))];
      if (p >= 8 || b >= 8) expect([player.length, banker.length]).toEqual([2, 2]);
      else {
        expect(player.length).toBe(p <= 5 ? 3 : 2);
        if (b <= 2) expect(banker.length).toBe(3);
        if (b === 7) expect(banker.length).toBe(2);
      }
      if (player.length === 3) third++;
    }
    expect(third).toBeGreaterThan(5000);
  });

  test("two dice: the first throw wins, loses or makes the number, and then that or a 7 decides", () => {
    const { worth, begin, open } = BOARDS.craps;
    const all = (r: number[]) => [WITH, AGAINST, ONCE].map((f) => worth(f, r));
    expect(all([3, 4, 0])).toEqual([2, 0, 0]);
    expect(all([6, 5, 0])).toEqual([2, 0, 2]);
    expect(all([1, 1, 0])).toEqual([0, 2, 3]);
    // Against the thrower a 12 is a draw.
    expect(all([6, 6, 0])).toEqual([0, 1, 4]);
    expect(all([2, 4, 0])).toEqual([null, null, 0]);
    expect(all([3, 3, 6])).toEqual([2, 0, 0]);
    expect(all([3, 4, 6])).toEqual([0, 2, 0]);
    expect(all([5, 6, 6])).toEqual([null, null, 2]);
    const rng = new Rng(1, 1);
    const next = (r: number[]) => begin?.(rng, r)?.[0];
    expect([next([2, 4, 0]), next([5, 6, 6]), next([3, 3, 6]), next([3, 4, 6])]).toEqual([
      ...[6, 6, 0, 0],
    ]);
    expect([open?.(WITH, [0]), open?.(WITH, [6]), open?.(ONCE, [6])]).toEqual([true, false, true]);
  });

  test("the race: every list of odds is as good for the house, and the picture ends as it was drawn", () => {
    for (const list of ODDS) {
      expect(list).toHaveLength(CROOKS.length);
      expect(list.reduce((sum, p) => sum + 1 / p, 0)).toBeCloseTo(1.0917, 3);
    }
    const { begin, draw } = BOARDS.race;
    const rng = new Rng(3, 9);
    let leads = 0;
    for (let k = 0; k < 400; k++) {
      const odds = begin?.(rng, null) ?? [];
      const result = draw(rng, odds);
      const order = result.slice(0, 6);
      expect([...order].sort()).toEqual([0, 1, 2, 3, 4, 5]);
      expect(result[6]).toBe(odds[order[0] as number]);
      const at = (t: number) => order.map((who) => placeAt(order, luckOf(result), who, t));
      let last = at(0);
      expect(last).toEqual([0, 0, 0, 0, 0, 0]);
      for (let t = 0.02; t < 1.01; t += 0.02) {
        const now = at(t);
        // Nobody runs back, and nobody jumps.
        now.forEach((a, n) => {
          expect(a).toBeGreaterThanOrEqual(last[n] as number);
          expect(a - (last[n] as number)).toBeLessThan(0.09);
        });
        expect(copAt(order, luckOf(result), t)).toBeLessThan(1);
        last = now;
      }
      const end = at(1);
      expect(end[0]).toBe(1);
      expect([...end].sort((p, q) => q - p)).toEqual(end);
      const half = at(0.6);
      if (Math.max(...half) === half[0]) leads++;
    }
    // Halfway it is hardly ever the one who wins.
    expect(leads).toBeLessThan(130);
  });
});

function sits(name: BoardName, seats: number, level: 0 | 1 | 2 | 3 = 3, seed = 5) {
  const house = new House(level, FREE);
  const table = new BoardGame(name, house, new Rng(seed, 2));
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
  /** Until everybody has seen what came out: for how many seconds. A real ball takes as long as it takes. */
  const ends = () => {
    let seconds = 0;
    for (; view().phase === "shows"; seconds += 0.05) run(0.05);
    return seconds;
  };
  return { house, table, cash, ask, view, run, ends };
}

describe("a round", () => {
  test("chips come back one by one, and only as much fits as the house can bear", () => {
    const t = sits("roulette", 1, 2);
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
    expect(mostOn(BOARDS.roulette, 3, 50, [5, 10, 25, 50])).toBe(5);
  });

  test("nothing of the result goes to a page before the last bet, and then nobody can bet", () => {
    const t = sits("roulette", 2);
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

  test("roulette: the money comes when the ball lies still, on every page the same one", () => {
    for (let seed = 1; seed <= 25; seed++) {
      const t = sits("roulette", 1, 2, seed);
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
      expect(seconds).toBeLessThan(BOARDS.roulette.shows + 0.2);
    }
  });

  test("roulette: alone they go on as soon as they have seen it, and with a friend when both have", () => {
    const t = sits("roulette", 2);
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

  test("no dollar comes or goes, on any board, whatever they do", () => {
    for (const name of NAMES) {
      const rng = new Rng(77, 7);
      const t = sits(name, 4, 1, 31);
      const all = () => {
        let sum = t.house.won;
        for (const [k, c] of t.cash.entries()) {
          // Whoever leaves gets half of what stays on the table.
          const { stays } = t.view(k);
          sum += c + t.table.owed(k) + stays - Math.floor(stays / 2);
        }
        return sum;
      };
      const begin = all();
      const { fields } = BOARDS[name];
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
        else t.ask(seat, FIELD + rng.int(fields.length), v.chips[rng.int(4)] ?? 0);
        t.run(rng.next() * 1.4);
        expect(all(), name).toBe(begin);
      }
      expect(t.view().round, name).toBeGreaterThan(60);
    }
  });

  test("two dice: a bet stays until it is decided, and after a 7 that loses somebody else throws", () => {
    let [made, lost, passed] = [0, 0, 0];
    for (let seed = 0; seed < 60; seed++) {
      const t = sits("craps", 2, 2, seed);
      t.ask(0, FIELD + WITH, 100);
      t.ask(1, FIELD + AGAINST, 100);
      let sum = 0;
      for (let k = 0; k < 400 && t.view().round < 14; k++) {
        const v = t.view();
        if (v.phase === "bet") {
          const [point = 0] = v.state;
          if (point > 0 && v.stays > 0) {
            // It lies there, and nobody can take it back or put more on it.
            expect(t.ask(0, UNDO)).toBe(-0);
            expect(t.ask(0, FIELD + WITH, 25)).toBe(0);
            expect(t.view().mine).toEqual([[WITH, 100]]);
            expect(t.view().of).toBe(BETWEEN);
            made++;
          } else if (v.mine.length === 0) t.ask(0, FIELD + WITH, 100);
          t.ask(0, GO);
          t.ask(1, GO);
        }
        const [thrower, phase] = [v.thrower, v.phase];
        t.run(0.5);
        const now = t.view();
        if (phase === "shows" && now.phase === "paid") {
          sum = thrown(now.result).sum;
          if (now.decided > 0 && now.won === 0) lost++;
          expect(now.decided === 0 || now.decided === 100).toBe(true);
        }
        if (phase === "paid" && now.phase === "bet") {
          const over = sum === 7 && (v.result[2] ?? 0) > 0;
          expect(now.thrower === thrower).toBe(!over);
          if (over) passed++;
        }
      }
    }
    expect(Math.min(made, lost, passed)).toBeGreaterThan(20);
  });

  test("two dice: whoever gets up in the middle leaves half of it to the house", () => {
    for (let seed = 0; seed < 30; seed++) {
      const t = sits("craps", 1, 2, seed);
      t.ask(0, FIELD + WITH, 25);
      t.ask(0, GO);
      t.run(BOARDS.craps.shows + 2.2);
      if (t.view().stays === 0) continue;
      const { won } = t.house;
      expect(t.table.leave(0)).toBe(12);
      expect(t.house.won).toBe(won + 13);
      return;
    }
    throw new Error("Nobody ever threw a number");
  });

  test("a big win is paid out, also when the house lost a lot already", () => {
    let paid = false;
    for (let seed = 0; seed < 400 && !paid; seed++) {
      const t = sits("roulette", 1, 3, seed);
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

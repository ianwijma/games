/** The money wheel: that both ways to play are fair, that nobody can change a thing once it turns, and that no dollar comes or goes. */
import { swingOf } from "@games/wheels/upright";
import { describe, expect, test, vi } from "vitest";
import { Rng } from "../map/num";
import { AGAIN, FIELD, GO, LATE, UNDO } from "./board";
import { capOf, sum } from "./dome";
import { FREE, House } from "./house";
import { BETS, CHOOSES, FEEL, handOf, SWINGS, TAKE, WEDGES, type WheelTable } from "./wheel";
import { COLOURS, FiveColours, mostOn, RING } from "./wheelcolours";
import type { ColoursView } from "./wheelcoloursview";
import { freshWheel, redsOf, StayOn, timesOn } from "./wheelstay";
import type { StayView } from "./wheelstayview";

vi.setConfig({ testTimeout: 60_000 });
const [COIN, CLOVER, , , CROWN] = [0, 1, 2, 3, 4] as const;

/** `skips`: a swing is over at once, for who needs thousands of them. Where it ends is the same. */
function sits<V extends ColoursView | StayView>(
  make: (house: House, rng: Rng) => WheelTable<never> | WheelTable,
  many: number,
  { level = 2 as 0 | 1 | 2 | 3, seed = 5, skips = false } = {},
) {
  const house = new House(level, FREE);
  const table = make(house, new Rng(seed, 2)) as WheelTable;
  const bags = Array.from({ length: many }, () => 100_000);
  const inside = table as unknown as { seek: unknown; swing: unknown; since: number };
  const view = (seat = 0) => table.view(seat) as unknown as V;
  const has = (seat: number, more: number) => {
    bags[seat] = (bags[seat] as number) + more;
  };
  for (let k = 0; k < many; k++) table.sit(k);
  const own = {
    ...{ house, table, bags, view },
    ask(seat: number, what: number, much = 0) {
      const costs = table.ask(seat, what, much, bags[seat] as number);
      has(seat, -costs);
      return costs;
    },
    swing(seat: number, speed = 1.2, n = view(seat).n + 1) {
      const { hangs } = view(seat);
      table.throws(seat, n, handOf(speed, hangs));
      if (!skips || !inside.seek) return;
      const end = { at: hangs.at, peg: hangs.peg };
      Object.assign(inside, { seek: null, swing: { sure: 0, end }, since: 1 });
    },
    run(seconds: number, dt = 0.05) {
      for (let t = 0; t < seconds - 1e-9; t += dt) {
        for (const { seat, much } of table.step(dt)) has(seat, much);
      }
    },
    /** Until it stands: for how many seconds. */
    ends() {
      let seconds = 0;
      for (; view().phase === "turns" && seconds < 20; seconds += 0.05) own.run(0.05);
      return seconds;
    },
    /** All the money there is. */
    all: () => bags.reduce((all, bag, k) => all + bag + table.owed(k), house.won),
    leave(seat: number) {
      has(seat, table.leave(seat));
    },
  };
  return own;
}
const colours = (many: number, how: Parameters<typeof sits>[2] = {}) =>
  sits<ColoursView>((house, rng) => new FiveColours(house, rng), many, { level: 1, ...how });
const stay = (many: number, how: Parameters<typeof sits>[2] = {}) =>
  sits<StayView>(
    (house, rng) => new StayOn(house, rng, how.level === 3 ? "grand" : "casino"),
    many,
    how,
  );

describe("the wheel", () => {
  test("a swing by hand: every page finds the same one, and the money never comes before it stands", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const t = colours(1, { seed });
      for (let c = 0; c < COLOURS.length; c++) t.ask(0, FIELD + c, 10);
      const speed = (0.5 + (seed % 8) * 0.19) * (seed % 2 ? 1 : -1);
      t.swing(0, speed);
      expect(t.view()).toMatchObject({ phase: "turns", swings: false, n: 1, won: 0 });
      // This is all that a page knows.
      const { roll, before } = JSON.parse(JSON.stringify(t.view())) as ColoursView;
      if (!roll?.drawn) throw new Error("no swing");
      expect(roll).toMatchObject({ id: 1, seat: 0, speed, since: 0 });
      const swing = swingOf(roll, WEDGES, FEEL);
      expect(swing.wedge).toBe(roll.drawn.wedge);
      const seconds = t.ends();
      expect(seconds).toBeGreaterThan(swing.sure + 0.12);
      expect(seconds).toBeLessThan(swing.sure + 0.4);
      expect(seconds).toBeLessThan(11);
      const { hangs, phase } = t.view();
      expect([phase, hangs.peg]).toEqual(["told", swing.end.peg]);
      expect(hangs.at).toBe(swing.end.at);
      // The colour that came is only on the sign for the next round.
      expect(t.view().before).toEqual(before);
      t.run(3);
      expect(t.view().before[0]).toBe(RING[roll.drawn.wedge]);
    }
  });

  test("only who has it swings it, once, and not too soft or too hard", () => {
    const t = colours(2);
    // Nothing is on it yet.
    t.swing(0);
    expect(t.view().n).toBe(0);
    t.ask(0, FIELD, 10);
    t.ask(1, FIELD, 10);
    // With friends it waits until everybody is ready.
    t.swing(0);
    expect(t.view()).toMatchObject({ n: 0, swings: false });
    t.ask(0, GO);
    t.ask(1, GO);
    t.run(0.05);
    const { turn } = t.view();
    expect(t.view()).toMatchObject({ phase: "swing", left: SWINGS });
    expect([t.view(turn).swings, t.view(1 - turn).swings]).toEqual([true, false]);
    t.swing(1 - turn);
    for (const wrong of [0, 0.49, -0.3, 1.91, 50, Number.NaN]) t.swing(turn, wrong);
    t.swing(turn, 1, 7);
    t.table.throws(turn, 1, []);
    expect(t.view().n).toBe(0);
    // From where it cannot hang: then it goes from where it hangs.
    t.table.throws(turn, 1, handOf(1, { at: 999, peg: 4 }));
    expect(t.view().n).toBe(1);
    expect(t.view().roll?.from).toEqual(t.view().hangs);
    t.swing(turn);
    expect(t.view().n).toBe(1);
  });

  test("who has it and does not swing it: the table does it for them. Alone nobody is in a hurry", () => {
    const t = colours(2);
    t.ask(1, FIELD, 10);
    expect(t.view().left).toBe(BETS);
    t.run(BETS + 0.1);
    // Who has nothing on it does not swing for the others.
    expect(t.view()).toMatchObject({ phase: "swing", turn: 1 });
    t.run(SWINGS + 0.1);
    expect(t.view()).toMatchObject({ phase: "turns", n: 1 });
    expect(t.view().roll?.seat).toBe(1);
    const alone = colours(1);
    alone.ask(0, FIELD, 10);
    alone.run(300, 0.5);
    expect(alone.view()).toMatchObject({ phase: "bet", left: null, swings: true, n: 0 });
  });

  test("every wedge comes up as often as any other", () => {
    const t = colours(1, { skips: true });
    const counts = new Array<number>(WEDGES).fill(0);
    for (let k = 0; k < 24_000; k++) {
      t.ask(0, FIELD, 10);
      t.swing(0);
      const wedge = t.view().roll?.drawn?.wedge ?? -1;
      counts[wedge] = (counts[wedge] ?? 0) + 1;
      t.run(0.05);
      t.ask(0, GO);
    }
    // A thousand each: four times the spread that luck has.
    for (const n of counts) expect(Math.abs(n - 1000)).toBeLessThan(125);
  });
});

describe("five colours", () => {
  test("what is rare pays more, by exactly as much as it is rare", () => {
    expect(RING).toHaveLength(WEDGES);
    for (const [c, { many, times }] of COLOURS.entries()) {
      expect(RING.filter((one) => one === c)).toHaveLength(many);
      expect(many * times).toBe(WEDGES);
    }
    // No two of the same beside each other, and also not over the end.
    expect(RING.every((c, k) => c !== RING[(k + 1) % WEDGES])).toBe(true);
  });

  test("alone: chips, a swing, and the money. Again is the same as the last time", () => {
    const t = colours(1);
    expect(t.view()).toMatchObject({ way: "colours", phase: "bet", swings: false, again: 0 });
    expect(t.ask(0, FIELD + COIN, 25)).toBe(25);
    expect(t.ask(0, FIELD + CLOVER, 10)).toBe(10);
    expect(t.ask(0, UNDO)).toBe(-10);
    expect(t.ask(0, FIELD + CLOVER, 25)).toBe(25);
    // A third of what fits on a coin.
    expect(t.ask(0, FIELD + CLOVER, 10)).toBe(0);
    expect(mostOn(CROWN, 100, [10, 25, 50, 100])).toBe(10);
    expect(t.view()).toMatchObject({ swings: true, mine: [[COIN, 25], [CLOVER, 25]] }); // biome-ignore format: one line
    t.swing(0, -1.5);
    // Too late.
    expect(t.ask(0, FIELD + COIN, 25) + t.ask(0, UNDO)).toBe(0);
    const came = RING[t.view().roll?.drawn?.wedge ?? 0] as number;
    const times = came === COIN ? 2 : came === CLOVER ? 4 : 0;
    t.ends();
    expect(t.view()).toMatchObject({ phase: "told", won: 25 * times, bet: 50 });
    expect(t.view().gain).toBe(25 * times - 50);
    expect(t.bags[0]).toBe(100_000 - 50 + 25 * times);
    t.run(3);
    expect(t.view()).toMatchObject({ phase: "bet", mine: [], again: 50 });
    expect(t.ask(0, AGAIN, 50)).toBe(50);
    expect(t.view().mine).toEqual([[COIN, 25], [CLOVER, 25]]); // biome-ignore format: one line
  });

  test("friends: one swing for both of them, by turns, and it goes on when both have seen it", () => {
    const t = colours(2, { skips: true });
    const turns = [0, 1, 2, 3].map(() => {
      t.ask(0, FIELD + COIN, 10);
      t.ask(1, FIELD + CLOVER, 10);
      expect(t.view(0).others).toMatchObject([{ seat: 1, bets: [[CLOVER, 10]] }]);
      t.ask(0, GO);
      expect(t.view(1).others[0]).toMatchObject({ seat: 0, ready: true });
      t.ask(1, GO);
      t.run(0.05);
      const { turn } = t.view();
      t.swing(turn);
      expect(t.view(0).roll).toEqual(t.view(1).roll);
      t.run(0.05);
      expect(t.view(0).phase).toBe("told");
      t.ask(0, GO);
      expect(t.view(0).phase).toBe("told");
      t.ask(1, GO);
      expect(t.view(0).phase).toBe("bet");
      return turn;
    });
    expect(turns).toEqual([1, 0, 1, 0]);
  });

  test("the house keeps nothing on any colour", () => {
    for (let c = 0; c < COLOURS.length; c++) {
      const t = colours(1, { skips: true, seed: 30 + c });
      const many = 40_000;
      for (let k = 0; k < many; k++) {
        t.ask(0, FIELD + c, 10);
        t.swing(0);
        t.run(0.05);
        t.ask(0, GO);
      }
      const back = 1 + ((t.bags[0] as number) - 100_000) / (many * 10);
      const { times } = COLOURS[c] as (typeof COLOURS)[number];
      // Four times the spread that luck has: wider for what comes hardly ever.
      expect(Math.abs(back - 1), COLOURS[c]?.name).toBeLessThan(4 * Math.sqrt((times - 1) / many));
    }
  });

  test("nobody looks: one chip more on the colour that came", () => {
    const t = colours(1);
    t.ask(0, FIELD + COIN, 10);
    t.swing(0);
    t.table.blind = true;
    t.ends();
    const { late, won, bet } = t.view();
    const came = RING[t.view().roll?.drawn?.wedge ?? 0] as 0 | 1 | 2 | 3 | 4;
    expect(late?.[0]).toBe(came);
    const chip = late?.[1] as number;
    expect(chip).toBeLessThanOrEqual(mostOn(came, t.view().most, t.view().chips));
    const before = t.all();
    const bag = t.bags[0] as number;
    expect(t.ask(0, LATE, chip)).toBe(chip);
    t.run(0.05);
    const more = chip * COLOURS[came].times;
    expect(t.bags[0]).toBe(bag - chip + more);
    expect(t.view()).toMatchObject({ won: won + more, bet: bet + chip });
    expect(t.view().late).toBeUndefined();
    expect(t.ask(0, LATE, chip)).toBe(0);
    expect(t.all()).toBe(before);
  });
});

describe("stay on", () => {
  test("what is on it is worth 24 times your money before every swing, however red it gets", () => {
    for (const [nerve, reds] of [
      ["casino", 6],
      ["grand", 8],
    ] as const) {
      const rng = new Rng(9, 9);
      const wedges = freshWheel(nerve, rng);
      expect(wedges).toHaveLength(WEDGES);
      expect(redsOf(wedges)).toBe(reds);
      // No two red ones beside each other in the beginning.
      expect(wedges.some((w, k) => w === 0 && wedges[(k + 1) % WEDGES] === 0)).toBe(false);
      while (redsOf(wedges) < WEDGES) {
        expect(sum(wedges.map((_, k) => timesOn(wedges, k)))).toBeCloseTo(WEDGES, 9);
        const open = wedges.flatMap((w, k) => (w > 0 ? [k] : []));
        wedges[open[rng.int(open.length)] as number] = 0;
      }
      expect(timesOn(wedges, 3)).toBe(0);
    }
  });

  test("alone: bet once, and then swing it or take it", () => {
    let [reds, grown] = [0, 0];
    for (let seed = 1; seed <= 24; seed++) {
      const t = stay(1, { seed, skips: true });
      expect(t.view()).toMatchObject({ way: "stay", phase: "bet", swings: false, pot: 0 });
      expect(t.ask(0, FIELD, 50)).toBe(50);
      expect(t.ask(0, FIELD, 100)).toBe(100);
      // A tenth of what is in the safe.
      expect(t.ask(0, FIELD, 250)).toBe(0);
      expect(t.ask(0, UNDO)).toBe(-100);
      expect(t.view()).toMatchObject({ swings: true, pot: 50, laid: 50, put: 50 });
      const { wedges } = t.view();
      t.swing(0);
      const wedge = t.view().roll?.drawn?.wedge as number;
      // It does not turn red before everybody saw it.
      expect(t.view().wedges).toEqual(wedges);
      t.run(0.05);
      const times = timesOn(wedges, wedge);
      expect(t.view().last).toEqual({ wedge, times });
      expect(t.view().wedges[wedge]).toBe(0);
      if (times === 0) {
        reds++;
        expect(t.view()).toMatchObject({ phase: "told", pot: 0, gain: -50, won: 0, bet: 50 });
        expect(t.bags[0]).toBe(100_000 - 50);
        t.run(3);
        expect(t.view()).toMatchObject({ phase: "bet", again: 50, last: null });
        expect(redsOf(t.view().wedges)).toBe(6);
        continue;
      }
      grown++;
      expect(t.view()).toMatchObject({ phase: "choose", swings: true, left: null, run: 1 });
      expect(redsOf(t.view().wedges)).toBe(7);
      expect(t.view().pot).toBeCloseTo(50 * times, 9);
      // No more chips on it now.
      expect(t.ask(0, FIELD, 25) + t.ask(0, UNDO)).toBe(0);
      t.ask(0, TAKE);
      t.run(0.05);
      expect(Math.abs((t.bags[0] as number) - (100_000 - 50 + 50 * times))).toBeLessThan(1);
      expect(t.view()).toMatchObject({ phase: "bet", pot: 0, bet: 50, round: 1, again: 50 });
      expect(t.view().won).toBe((t.bags[0] as number) - 100_000 + 50);
    }
    expect(reds).toBeGreaterThan(1);
    expect(grown).toBeGreaterThan(8);
  });

  test("friends ride the same wheel, and choose at the same moment. Who says nothing has their money", () => {
    let checked = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const t = stay(3, { seed, skips: true });
      t.ask(0, FIELD, 25);
      t.ask(1, FIELD, 100);
      for (const seat of [0, 1, 2]) t.ask(seat, GO);
      t.run(0.05);
      expect([0, 1]).toContain(t.view().turn);
      t.swing(t.view().turn);
      t.run(0.05);
      if (t.view().phase !== "choose") continue;
      checked++;
      const { times } = t.view().last as { times: number };
      expect(t.view(1).pot).toBeCloseTo(100 * times, 9);
      expect(t.view(2)).toMatchObject({ pot: 0, swings: false });
      expect(t.view(2).others).toMatchObject([{ seat: 0 }, { seat: 1, run: 1, ready: false }]);
      t.ask(1, GO);
      t.run(1);
      expect(t.view()).toMatchObject({ phase: "choose", of: CHOOSES });
      const bag = t.bags[0] as number;
      t.run(CHOOSES);
      // The first one said nothing, so they are off with their money. The other one goes on alone.
      expect((t.bags[0] as number) - bag).toBeGreaterThanOrEqual(Math.floor(25 * times));
      expect(t.view()).toMatchObject({ phase: "swing", turn: 1, pot: 0, round: 1 });
      expect(t.view(1).swings).toBe(true);
    }
    expect(checked).toBeGreaterThan(8);
  });

  test("it ends at what is in the safe, and then what they have is theirs", () => {
    let most = 0;
    const cap = capOf(new House(3, FREE));
    for (let seed = 1; seed <= 60; seed++) {
      const t = stay(1, { seed, level: 3, skips: true });
      for (let k = 0; k < 400; k++) {
        const { phase, pot } = t.view();
        expect(pot).toBeLessThanOrEqual(cap + 1e-6);
        if (phase === "bet") t.ask(0, FIELD, 500);
        t.swing(0);
        t.run(0.05);
        if (t.view().won > 0) most = Math.max(most, t.view().won);
        if (t.view().phase === "told") t.ask(0, GO);
      }
    }
    expect(most).toBeGreaterThan(cap / 5);
    expect(most).toBeLessThanOrEqual(cap + 1);
  });

  test("the house keeps nothing, whether somebody goes at once or stays on for ever", () => {
    for (const level of [2, 3] as const) {
      for (const [k, stops] of [1, 2, 4, 99].entries()) {
        const t = stay(1, { seed: 60 + k + level * 10, level, skips: true });
        const chip = t.view().chips[0] as number;
        const many = 30_000;
        let [back, squares] = [0, 0];
        for (let n = 0; n < many; n++) {
          const bag = t.bags[0] as number;
          t.ask(0, FIELD, chip);
          for (let s = 0; s < 40; s++) {
            t.swing(0);
            t.run(0.05);
            if (t.view().phase !== "choose") break;
            if (t.view().run >= stops) t.ask(0, TAKE);
            t.run(0.05);
            if (t.view().phase !== "choose") break;
          }
          if (t.view().phase === "told") t.ask(0, GO);
          const got = ((t.bags[0] as number) - bag) / chip + 1;
          back += got;
          squares += got * got;
        }
        const mean = back / many;
        const luck = Math.sqrt((squares / many - mean * mean) / many);
        const what = `level ${level}, ${stops} stops: ${mean}`;
        expect(Math.abs(mean - 1), what).toBeLessThan(luck * 4);
      }
    }
  });

  test("nobody looks: who stands on red takes their own bet back, once", () => {
    for (let seed = 1; ; seed++) {
      const t = stay(2, { seed, skips: true });
      t.ask(0, FIELD, 100);
      t.ask(0, GO);
      t.ask(1, GO);
      t.run(0.05);
      t.table.blind = true;
      t.swing(0);
      t.run(0.05);
      if (t.view().phase !== "told") {
        expect(t.view().late).toBeUndefined();
        continue;
      }
      const before = t.all();
      expect(t.view().late).toBe(100);
      // Only who had something on it.
      expect(t.view(1).late).toBeUndefined();
      expect(t.ask(1, LATE)).toBe(0);
      expect(t.ask(0, LATE)).toBe(-100);
      expect(t.bags[0]).toBe(100_000);
      expect(t.view()).toMatchObject({ gain: 0 });
      expect(t.ask(0, LATE)).toBe(0);
      expect(t.all()).toBe(before);
      break;
    }
  });
});

test("people come and go in the middle of everything: no dollar is lost, and it goes on", () => {
  for (const make of [colours, stay] as const) {
    const t = make(4, { seed: 31, skips: true });
    const rng = new Rng(77, 7);
    const begin = t.all();
    let gone = 0;
    for (let k = 0; k < 6000; k++) {
      const seat = rng.int(4);
      const v = t.view(seat);
      const roll = rng.int(16);
      if (roll === 0) {
        t.leave(seat);
        gone++;
        t.table.sit(seat);
      } else if (roll < 3) t.ask(seat, UNDO);
      else if (roll < 7) t.ask(seat, GO);
      else if (roll === 7) t.ask(seat, AGAIN, v.again);
      else if (roll === 8) t.ask(seat, TAKE);
      else if (v.swings) t.swing(seat);
      else t.ask(seat, FIELD + rng.int(5), v.chips[rng.int(4)] ?? 0);
      t.run(rng.next() * 1.5);
      // While it turns, or money grows on it, the house did not pay for that yet.
      if (["bet", "told"].includes(t.view().phase)) expect(t.all()).toBe(begin);
    }
    for (let k = 0; k < 4; k++) t.leave(k);
    const over = t.bags.reduce((a, b) => a + b, 0) + t.house.won;
    expect(over, "all of it").toBe(400_000);
    expect(gone).toBeGreaterThan(200);
    expect(t.view().n).toBeGreaterThan(120);
  }
});

test("somebody who comes in between gets all the time to bet, and holds up nobody who looks at a result", () => {
  for (const make of [colours, stay] as const) {
    for (let seed = 1; seed <= 6; seed++) {
      const t = make(1, { seed, skips: true });
      t.ask(0, FIELD, 25);
      t.run(60);
      expect(t.view().phase).toBe("bet");
      // Until now nobody was in a hurry.
      t.table.sit(1);
      expect(t.view().left).toBe(BETS);
      t.leave(1);
      t.swing(0);
      t.run(0.05);
      if (t.view().phase !== "told") continue;
      t.run(2);
      t.table.sit(1);
      t.run(1);
      expect(t.view().phase).toBe("bet");
    }
  }
});

test("who gets up while it turns takes what it brings them, and before that what lies there", () => {
  for (let seed = 1; seed <= 12; seed++) {
    const t = colours(2, { seed });
    t.ask(0, FIELD + COIN, 50);
    t.ask(1, FIELD + CLOVER, 25);
    t.ask(0, GO);
    t.ask(1, GO);
    t.run(0.05);
    const first = t.view().turn;
    // Somebody else gets it, with all the time for it.
    t.leave(first);
    expect(t.bags[first]).toBe(100_000);
    expect(t.view(1 - first)).toMatchObject({ phase: "swing", turn: 1 - first, swings: true });
    t.swing(1 - first);
    t.run(1);
    const came = RING[t.view(1 - first).roll?.drawn?.wedge ?? 0];
    const [on, much] = first === 1 ? [COIN, 50] : [CLOVER, 25];
    t.leave(1 - first);
    const won = came === on ? much * COLOURS[on].times : 0;
    expect(t.bags[1 - first]).toBe(100_000 - much + won);
    t.run(3);
    expect(t.table.owed(0) + t.table.owed(1)).toBe(0);
  }
});

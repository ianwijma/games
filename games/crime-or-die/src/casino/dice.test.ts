/** Two dice for real money: who may do what, and that no dollar comes or goes. */
import { readFileSync } from "node:fs";
import { createDiceShow, loadEngine, readThrown } from "@games/tumble";
import { BOXES, boxField, FIELDS, isBox, isOpen, SEVEN } from "@games/tumble/craps";
import { describe, expect, test } from "vitest";
import { Rng } from "../map/index";
import { AGAIN, FIELD, GO, LATE, UNDO } from "./board";
import {
  CHOOSES,
  DiceGame,
  type DiceTableView,
  HANDS,
  handOf,
  LOW,
  mostOn,
  PAYS_MOST,
  TAKE,
  THROWS,
  type Way,
} from "./dice";
import { FREE, House } from "./house";

const THROWN = { from: [0, 6, 7], aside: 0.1, speed: 240, seed: 7 } as const;
/** A grand casino, where everybody begins with so many dollars on them. */
function sits(way: Way, many: number, seed = 1, cash = 1e6) {
  const house = new House(3, FREE);
  const game = new DiceGame(way, house, new Rng(seed, 3, 71));
  const bags = Array.from({ length: many }, () => cash);
  for (let seat = 0; seat < many; seat++) game.sit(seat);
  const view = (seat = 0) => game.view(seat) as DiceTableView;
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
  const throws = (seat = view().thrower, n = view().thrown + 1) =>
    game.throws(seat, n, handOf(THROWN as never, 800));
  /** Until the table asks something again. */
  const settles = () => {
    for (let k = 0; k < 90 && ["roll", "told"].includes(view().phase); k++) step(0.1);
  };
  /** A number, so chips can go down. */
  const number = () => {
    for (let k = 0; k < 200 && view().phase !== "bet"; k++) {
      throws();
      settles();
    }
    return view().point as number;
  };
  const leaves = (seat: number) => {
    const much = game.leave(seat);
    bags[seat] = (bags[seat] ?? 0) + much;
    return much;
  };
  return { game, house, bags, view, ask, step, throws, settles, number, leaves };
}
const sumOf = (v: DiceTableView) => (v.roll ? v.roll.eyes[0] + v.roll.eyes[1] : 0);
/** What everybody has together, with what the house won and what still lies on the table. */
const all = ({ bags, house, game }: ReturnType<typeof sits>) =>
  bags.reduce((a, b, seat) => a + b + game.owed(seat), 0) + house.won;

describe("a throw", () => {
  test("only counts from who has the dice, once, and when it can be one", () => {
    const t = sits("number", 2);
    const before = t.view().thrown;
    t.throws(1);
    t.throws(0, 9);
    t.game.throws(0, 1, handOf({ ...THROWN, speed: 9000 } as never, 800));
    t.game.throws(0, 1, handOf(THROWN as never, 60_000));
    t.game.throws(0, 1, [1, 2]);
    expect(t.view()).toMatchObject({ phase: "throw", thrown: before });
    t.throws(0);
    expect(t.view()).toMatchObject({ phase: "roll", thrown: before + 1 });
    expect(t.view(1).roll).toEqual(t.view(0).roll);
    t.throws(0);
    expect(t.view().thrown).toBe(before + 1);
  });

  test("of the table itself fits on it, and takes as long as it says", async () => {
    const engine = await loadEngine(
      new Uint8Array(
        readFileSync(new URL("../../../../packages/tumble/src/engine.wasm", import.meta.url)),
      ),
    );
    const show = createDiceShow(engine, { table: LOW });
    for (const [aside, speed, seed, takes] of HANDS) {
      const thrown = readThrown({ from: [0, 6, 7], aside, speed, seed }, LOW);
      expect(thrown).not.toBeNull();
      if (thrown) expect(Math.round(show.lasts(thrown) * 1000)).toBe(takes);
    }
  });

  test("comes from the table when somebody lets the others wait, and never when they are alone", () => {
    const alone = sits("number", 1);
    alone.step(60);
    expect(alone.view()).toMatchObject({ phase: "throw", thrown: 0, left: null });
    const two = sits("number", 2);
    expect(two.view().left).toBe(THROWS);
    two.step(THROWS + 0.2);
    expect(two.view().thrown).toBe(1);
  });

  test("brings its money a moment after the dice lie still, never before", () => {
    const t = sits("jump", 1, 20);
    t.ask(0, FIELD, 50);
    t.ask(0, GO);
    t.step(0.1);
    t.throws();
    // Thrown with 0.8 seconds. A page of a friend hears of it a bit later than this.
    t.step(1);
    expect(t.view()).toMatchObject({ phase: "roll", pot: 50, gain: 0 });
    t.step(0.1);
    expect(t.view().phase).toBe("told");
  });

  test("draws every pair as often", () => {
    const t = sits("number", 1);
    const many = new Map<string, number>();
    for (let k = 0; k < 7200; k++) {
      if (t.view().phase === "bet") t.ask(0, GO);
      t.step(0.1);
      t.throws();
      const [a, b] = t.view().roll?.eyes ?? [0, 0];
      many.set(`${a}.${b}`, (many.get(`${a}.${b}`) ?? 0) + 1);
      t.settles();
    }
    expect(many.size).toBe(36);
    for (const n of many.values()) expect(Math.abs(n - 200)).toBeLessThan(70);
  });
});

describe("number", () => {
  test("first a number, then the bets, and then that number or a 7", () => {
    const t = sits("number", 1);
    expect(t.ask(0, FIELD, 50)).toBe(0);
    const point = t.number();
    expect(isBox(point)).toBe(true);
    expect(t.ask(0, FIELD, 50)).toBe(50);
    expect(t.ask(0, FIELD + SEVEN, 100)).toBe(100);
    // Its own box is the same bet, and this is no chip.
    expect(t.ask(0, FIELD + boxField(point), 50)).toBe(0);
    expect(t.ask(0, FIELD, 51)).toBe(0);
    expect(t.ask(0, UNDO)).toBe(-100);
    t.ask(0, GO);
    t.step(0.1);
    expect(t.view()).toMatchObject({ phase: "throw", first: true, mine: [[0, 50]] });
    // No more bets now.
    expect(t.ask(0, FIELD, 50)).toBe(0);
    for (let k = 0; k < 60 && t.view().phase === "throw" && t.view().point; k++) {
      t.throws();
      t.settles();
    }
    expect([7, point]).toContain(sumOf(t.view()));
    expect(t.view()).toMatchObject({ point: null, mine: [] });
  });

  test("never more than there may be on a field, and the same again as far as it fits", () => {
    const t = sits("number", 1);
    const { most, chips } = t.house;
    t.number();
    const field = [3, 4].find((f) => isOpen(f, t.view().point as number)) as number;
    expect(mostOn(field, most, chips)).toBe(most / 2);
    expect(t.ask(0, FIELD + field, 250)).toBe(250);
    expect(t.ask(0, FIELD + field, 50)).toBe(0);
    expect(t.ask(0, FIELD, 500)).toBe(500);
    t.ask(0, GO);
    t.step(0.1);
    while (t.view().point !== null) {
      t.throws();
      t.settles();
    }
    const point = t.number();
    const again = isOpen(field, point) ? 750 : 500;
    expect(t.view().again).toBe(again);
    expect(t.ask(0, AGAIN, again - 1)).toBe(0);
    expect(t.ask(0, AGAIN, again)).toBe(again);
  });

  test("a friend can also only look, and a 7 gives them the dice", () => {
    const t = sits("number", 2, 3);
    while (t.view().thrower === 0) {
      t.number();
      if (t.view().phase !== "bet") continue;
      t.ask(0, FIELD, 100);
      t.ask(0, GO);
      expect(t.view().phase).toBe("bet");
      t.ask(1, GO);
      t.step(0.1);
      while (t.view().point !== null) {
        t.throws();
        t.settles();
      }
    }
    expect(sumOf(t.view())).toBe(7);
  });

  test("while the dealer looks away one more chip goes on what came out", () => {
    const t = sits("number", 1, 5);
    const point = t.number();
    t.ask(0, FIELD, 50);
    t.ask(0, GO);
    t.step(0.1);
    t.game.blind = true;
    while (t.view().phase !== "told") {
      t.throws();
      while (t.view().phase === "roll") t.step(0.1);
      if (t.view().late) break;
      t.settles();
    }
    const [field, much] = t.view().late as [number, number];
    expect(isOpen(field, point)).toBe(true);
    const had = t.bags[0] as number;
    expect(t.ask(0, LATE, much)).toBe(much);
    expect(t.ask(0, LATE, much)).toBe(0);
    t.step(0.1);
    expect(t.bags[0]).toBeGreaterThan(had);
  });
});

describe("jump off", () => {
  /** A bet, and one throw that is no 7. */
  const grows = (many: number, seed: number) => {
    for (let s = seed; ; s++) {
      const t = sits("jump", many, s);
      for (let seat = 0; seat < many; seat++) {
        t.ask(seat, FIELD, 100);
        t.ask(seat, GO);
      }
      t.step(0.1);
      t.throws();
      t.settles();
      if (t.view().phase !== "bet") return t;
    }
  };

  test("your bet grows, and is yours when you take it", () => {
    const t = grows(1, 4);
    const { pot, put } = t.view();
    expect(put).toBe(100);
    expect(pot).toBeGreaterThan(104);
    // Alone nobody has to choose: they take it, or they throw again.
    expect(t.view().phase).toBe("throw");
    t.ask(0, TAKE);
    const [paid] = t.step(0.1);
    expect(paid).toMatchObject({ seat: 0, bet: 100 });
    expect(Math.abs((paid?.much ?? 0) - pot)).toBeLessThan(1);
    expect(t.view()).toMatchObject({ phase: "bet", pot: 0 });
    expect(t.ask(0, TAKE)).toBe(0);
  });

  test("not before the first throw, and not while the dice fly", () => {
    const t = sits("jump", 1);
    t.ask(0, GO);
    expect(t.view().ready).toBe(false);
    t.ask(0, FIELD, 100);
    t.ask(0, GO);
    t.step(0.1);
    t.ask(0, TAKE);
    expect(t.view().pot).toBe(100);
    t.throws();
    t.ask(0, TAKE);
    expect(t.step(0.1)).toEqual([]);
  });

  test("a friend says whether they stay on, before the next throw", () => {
    const t = grows(2, 20);
    expect(t.view()).toMatchObject({ phase: "choose", left: CHOOSES });
    const { thrown, thrower } = t.view();
    t.throws();
    expect(t.view().thrown).toBe(thrown);
    t.ask(1 - thrower, GO);
    t.step(0.1);
    expect(t.view().phase).toBe("throw");
    // Whoever has the dice takes the money: then the other one throws.
    t.ask(thrower, TAKE);
    t.step(0.1);
    expect(t.view()).toMatchObject({ phase: "throw", thrower: 1 - thrower });
    t.ask(1 - thrower, TAKE);
    t.step(0.1);
    expect(t.view().phase).toBe("bet");
  });

  test("ends when it is as much as there is in the safe", () => {
    let highest = 0;
    for (let seed = 1; seed < 400; seed++) {
      const t = sits("jump", 1, seed);
      t.ask(0, FIELD, 500);
      t.ask(0, GO);
      t.step(0.1);
      while (t.view().phase !== "bet") {
        highest = Math.max(highest, t.view().pot);
        t.throws();
        t.settles();
      }
      if ((t.bags[0] ?? 0) > 1e6) {
        const won = (t.bags[0] as number) - 1e6 + 500;
        expect(won).toBeGreaterThanOrEqual(t.house.most * PAYS_MOST);
        expect(won).toBeLessThan(t.house.most * PAYS_MOST * 1.76);
      }
    }
    expect(highest).toBeLessThan(5000);
  });
});

/** Does something that somebody could do, now and then something silly, and walks away in the middle of it. */
function plays(t: ReturnType<typeof sits>, seat: number, rng: Rng) {
  const { phase, point, thrower, chips } = t.view(seat);
  const chip = chips[rng.int(chips.length)] as number;
  if (rng.int(40) === 0) {
    t.leaves(seat);
    t.game.sit(seat);
  } else if (phase === "bet") {
    const what = rng.int(8);
    if (what < 2) t.ask(seat, GO);
    else if (what === 2) t.ask(seat, UNDO);
    else if (what === 3) t.ask(seat, AGAIN, t.view(seat).again);
    else t.ask(seat, FIELD + (point === null ? 0 : rng.int(FIELDS)), chip);
  } else if (phase === "choose") t.ask(seat, rng.int(3) === 0 ? TAKE : GO);
  else if (phase === "throw") {
    if (rng.int(8) === 0) t.ask(seat, TAKE);
    else if (seat === thrower) t.throws(seat);
  }
}

describe.each(["number", "jump"] as const)("the money at %s", (way) => {
  test("no dollar comes or goes, whatever they do", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const t = sits(way, 3, seed);
      const rng = new Rng(seed, 9);
      const began = all(t);
      for (let k = 0; k < 1500; k++) {
        plays(t, rng.int(3), rng);
        t.step(0.1 * rng.int(4));
      }
      for (let seat = 0; seat < 3; seat++) t.leaves(seat);
      const sum = t.bags.reduce((a, b) => a + b, 0) + t.house.won;
      expect(sum).toBe(began);
      for (const much of t.bags) expect(Number.isInteger(much)).toBe(true);
    }
  });

  test("nobody wins or loses in the long run, and walking away halfway neither", () => {
    let [put, got] = [0, 0];
    const rng = new Rng(4, 4);
    const t = sits(way, 1, 77, 1e9);
    for (let k = 0; k < 40_000; k++) {
      if (way === "number") t.number();
      const had = t.bags[0] as number;
      const { point } = t.view();
      const open = Array.from({ length: FIELDS }, (_, f) => f).filter((f) =>
        point === null ? f === 0 : isOpen(f, point),
      );
      put += t.ask(0, FIELD + (open[rng.int(open.length)] ?? 0), 50);
      const paid = 50;
      t.ask(0, GO);
      t.step(0.1);
      // Some leave after a throw or two, some while the dice fly, and some take their money.
      for (let n = 0; t.view().phase === "throw" && (way === "jump" || t.view().point); n++) {
        if (n > 0 && rng.int(5) === 0) {
          if (way === "jump") t.ask(0, TAKE);
          t.step(0.1);
          break;
        }
        t.throws();
        if (rng.int(9) === 0) break;
        t.settles();
      }
      t.leaves(0);
      t.game.sit(0);
      got += (t.bags[0] as number) - had + paid;
    }
    expect(put).toBe(40_000 * 50);
    expect(Math.abs(got / put - 1)).toBeLessThan(0.02);
  }, 60_000);
});

test("the boxes are where a page looks for them", () => {
  expect(BOXES.map(boxField)).toEqual([3, 4, 5, 6, 7, 8]);
});

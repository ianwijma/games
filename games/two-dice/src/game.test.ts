/** An evening: the three ways to play, who has the dice, the clock, secrets, and a host that goes away. */
import { readFileSync } from "node:fs";
import { createRandom, GameError } from "@games/game";
import { createTable, type Table, useFastPackCodec } from "@games/game/testing";
import { createDiceShow, loadEngine, type Thrown } from "@games/tumble";
import { describe, expect, test } from "vitest";
import {
  type Action,
  type Config,
  DEFAULTS,
  game,
  type Roll,
  type Stake,
  type State,
  total,
  type View,
} from "./game";
import { anyHand, HANDS } from "./hands";
import { BOARD_TURNS, BOXES, boxField, FIRST, growsBy, isBox, landsOn, ONCE, SEVEN } from "./odds";

// biome-ignore lint/correctness/useHookAtTopLevel: not a React hook, only named like one
useFastPackCodec();
type T = Table<Action, View, Config>;
const ALONE: Partial<Config> = { fill: 0 };
const THROWN: Thrown = { from: [0, 6, 12], aside: 0.1, speed: 240, seed: 7 };

function evening(friends: number, chosen: Partial<Config> = {}, seed = 5) {
  const random = createRandom(seed);
  /** What the dice have to be next, or null: as they fall. */
  let next: number[][] = [];
  const loaded = {
    ...random,
    get state() {
      return random.state;
    },
    int: (most: number) => {
      const [pair] = next;
      if (most !== 6 || !pair) return random.int(most);
      const eyes = pair.shift() as number;
      if (pair.length === 0) next.shift();
      return eyes - 1;
    },
  };
  const players = Array.from({ length: friends }, (_, k) => `p${k}`);
  const ctx = { now: 1000, random: loaded };
  const state = game.setup({ ...ctx, players, config: { ...DEFAULTS, ...ALONE, ...chosen } });
  const does = (seat: number, action: Action) =>
    game.apply(state, action, { ...ctx, actor: `p${seat}` });
  const late = () => {
    ctx.now = (state.deadline as number) + 1;
    game.onDeadline?.(state, ctx);
  };
  const throws = (seat = state.thrower) =>
    does(seat, { type: "throw", n: state.thrown + 1, thrown: THROWN, takes: 1200 });
  const own = {
    ...{ state, ctx, does, late, throws },
    /** Two dice that are together this, for the next throws. */
    load(...sums: number[]) {
      next = sums.map((sum) => {
        const a = Math.max(1, sum - 6);
        return [a, sum - a];
      });
    },
    /** Somebody throws this, it lies there, and everybody has seen it. */
    roll(sum: number) {
      own.load(sum);
      const guest = state.chairs[state.thrower]?.guest;
      if (guest === null) throws();
      else late();
      expect(state.phase).toBe("roll");
      late();
      const { gains, losses } = structuredClone(state);
      expect(state.phase).toBe("told");
      late();
      return { gains, losses };
    },
    bets: (seat: number, bets: Stake[], ready = true) =>
      does(seat, { type: "bets", round: state.round, bets, ready }),
    view: (seat = 0) => game.view(state, `p${seat}`),
  };
  return own;
}

describe("the number, or the 7", () => {
  test("first a number, then the bets, then that number or a 7", () => {
    const own = evening(2);
    expect(own.state).toMatchObject({ phase: "throw", thrower: 0, point: null });
    // 2, 3, 7, 11 and 12 have no box: the same one throws again.
    for (const sum of [7, 12, 3]) own.roll(sum);
    expect(own.state).toMatchObject({ phase: "throw", thrower: 0, point: null, passed: 0 });
    own.roll(6);
    expect(own.state).toMatchObject({ phase: "bet", point: 6 });
    own.bets(0, [
      [FIRST, 50],
      [boxField(8), 30],
      [ONCE, 20],
    ]);
    own.bets(1, [[SEVEN, 96]]);
    expect(own.state).toMatchObject({ phase: "throw", first: true });

    // An 8: the box pays and stays, and this throw is over.
    expect(own.roll(8)).toEqual({ gains: [36, 0], losses: [20, 0] });
    expect(own.state.bets[0]).toEqual([
      [FIRST, 50],
      [boxField(8), 30],
    ]);
    expect(own.roll(5)).toEqual({ gains: [0, 0], losses: [0, 0] });
    expect(own.roll(8).gains).toEqual([36, 0]);
    // The number: 50 becomes 110, and the box comes back.
    expect(own.roll(6)).toEqual({ gains: [140, 0], losses: [0, 96] });
    expect(own.state.money).toEqual([212, 0]);
    // The thrower keeps the dice, and it begins again.
    expect(own.state).toMatchObject({
      phase: "throw",
      thrower: 0,
      passed: 0,
      round: 2,
      point: null,
    });
    expect(own.state.bets).toEqual([[], []]);
    expect(own.state.before[0]).toEqual([
      [FIRST, 50],
      [boxField(8), 30],
      [ONCE, 20],
    ]);
  });

  test("a 7 gives the dice to the next one, and pays who was on it", () => {
    const own = evening(2);
    own.roll(9);
    own.bets(0, [[FIRST, 100]]);
    own.bets(1, [[SEVEN, 90]]);
    expect(own.roll(7)).toEqual({ gains: [0, 150], losses: [100, 0] });
    expect(own.state).toMatchObject({ thrower: 1, passed: 1, round: 2, money: [0, 150] });
  });

  test("nobody sees what the others bet before all are ready", () => {
    const own = evening(3);
    own.roll(4);
    own.bets(1, [[SEVEN, 100]]);
    expect(own.view(0).bets).toEqual([[], [], []]);
    expect(own.view(0).ready).toEqual([false, true, false]);
    expect(own.view(1).bets[1]).toEqual([[SEVEN, 100]]);
    expect(game.view(own.state, null).bets).toEqual([[], [], []]);
    own.bets(0, []);
    own.bets(2, [[FIRST, 10]]);
    expect(own.view(0).bets).toEqual([[], [[SEVEN, 100]], [[FIRST, 10]]]);
  });

  test("nobody can bet when the dice are on their way, and a view has no numbers before that", () => {
    const own = evening(2);
    own.roll(8);
    own.bets(0, [[FIRST, 10]]);
    own.bets(1, []);
    const before = own.view(1).roll as Roll;
    expect(before.n).toBe(own.state.thrown);
    own.throws();
    expect(() => own.bets(1, [[FIRST, 10]])).toThrow("No more bets");
    expect(own.view(1).roll?.n).toBe(before.n + 1);
    // Nothing tells what it did before it lies there.
    expect(own.view(1)).toMatchObject({ phase: "roll", gains: [0, 0], money: [0, 0] });
  });

  const bad: [string, unknown][] = [
    ["more than they have", [[FIRST, 110]]],
    [
      "more in all",
      [
        [FIRST, 60],
        [ONCE, 50],
      ],
    ],
    ["a field that is not there", [[9, 10]]],
    ["the box of the number", [[boxField(6), 10]]],
    ["half a chip", [[FIRST, 15]]],
    ["an amount on the 7 that no chips make", [[SEVEN, 10]]],
    ["less than nothing", [[FIRST, -10]]],
    [
      "the same field twice",
      [
        [FIRST, 10],
        [FIRST, 10],
      ],
    ],
    ["no list", "all"],
    ["no pairs", [3]],
  ];
  test.each(bad)("refuses %s", (_, bets) => {
    const own = evening(1);
    own.roll(6);
    expect(() => own.bets(0, bets as Stake[])).toThrow(GameError);
    expect(own.state.phase).toBe("bet");
  });

  test("over thousands of numbers everybody gets back what they put down", () => {
    const own = evening(1, { end: "never" }, 11);
    const { state } = own;
    const all: Stake[][] = [[[FIRST, 100]], [[ONCE, 100]], [[SEVEN, 60]], [[boxField(5), 100]]];
    const [put, got] = [all.map(() => 0), all.map(() => 0)];
    for (let k = 0; k < 24000; k++) {
      while (state.phase !== "bet") {
        if (state.phase === "throw") own.throws();
        else own.late();
      }
      const point = state.point as number;
      const which = k % all.length;
      const bets = (all[which] as Stake[]).map(
        ([f, m]): Stake => [f === boxField(point) ? FIRST : f, m],
      );
      const had = state.money[0] as number;
      own.bets(0, bets);
      const { round } = state;
      while (state.round === round) {
        if ((state.phase as State["phase"]) === "throw") own.throws();
        else own.late();
      }
      put[which] = (put[which] as number) + total(bets);
      got[which] = (got[which] as number) + (state.money[0] as number) - had;
    }
    for (const [k, much] of put.entries()) expect((got[k] as number) / much).toBeCloseTo(1, 1);
  });
});

describe("jump off", () => {
  const JUMP: Partial<Config> = { mode: "jump" };
  const choose = (own: ReturnType<typeof evening>, seat: number, choice: "stay" | "jump") =>
    own.does(seat, { type: "choose", n: own.state.thrown, choice });

  test("your money grows with every throw, and is yours when you jump", () => {
    const own = evening(2, JUMP);
    expect(own.state).toMatchObject({ phase: "throw", pots: [100, 100], on: [true, true] });
    expect(own.roll(12).gains).toEqual([75, 75]);
    expect(own.state.phase).toBe("choose");
    choose(own, 0, "jump");
    // The other one only sees that you chose.
    expect(own.view(1)).toMatchObject({ choices: [null, null], ready: [true, false] });
    choose(own, 1, "stay");
    expect(own.state).toMatchObject({ phase: "throw", on: [false, true], money: [175, 0] });
    expect(own.roll(4).gains).toEqual([0, 35]);
    choose(own, 1, "stay");
    expect(own.roll(7).losses).toEqual([0, 210]);
    expect(own.state).toMatchObject({ thrower: 1, passed: 1, round: 2, money: [175, 0] });
    expect(own.state.pots).toEqual([100, 100]);
  });

  test("when all are off the dice go on, without a 7", () => {
    const own = evening(2, JUMP);
    own.roll(6);
    choose(own, 0, "jump");
    choose(own, 1, "jump");
    expect(own.state).toMatchObject({ phase: "throw", thrower: 1, passed: 1, money: [105, 105] });
  });

  test("who is off can not choose any more, and nobody can choose while the dice fly", () => {
    const own = evening(2, JUMP);
    own.roll(5);
    choose(own, 0, "jump");
    choose(own, 1, "stay");
    expect(() => choose(own, 1, "jump")).toThrow("on their way");
    own.roll(5);
    expect(() => choose(own, 0, "stay")).toThrow("off already");
    // A tap for the throw before this one.
    expect(() =>
      own.does(1, { type: "choose", n: own.state.thrown - 1, choice: "jump" }),
    ).toThrow();
  });

  test("whatever you do, a dollar is worth a dollar", () => {
    for (const goal of [1.05, 1.5, 3]) {
      const own = evening(1, { ...JUMP, end: "never" }, 3);
      const { state } = own;
      const many = 20000;
      while (state.round <= many) {
        if (state.phase === "throw") own.throws();
        else if (state.phase === "choose") {
          choose(own, 0, (state.pots[0] as number) >= goal * 100 ? "jump" : "stay");
        } else own.late();
      }
      expect((state.money[0] as number) / (many * 100)).toBeGreaterThan(0.95);
      expect((state.money[0] as number) / (many * 100)).toBeLessThan(1.05);
    }
  });
});

describe("fill the board", () => {
  const BOARD: Partial<Config> = { mode: "board" };
  const turn = (own: ReturnType<typeof evening>, choice: "on" | "lock", seat = own.state.thrower) =>
    own.does(seat, { type: "turn", n: own.state.thrown, choice });

  test("a box that is lit goes out with a 7, and stays when it is locked", () => {
    const own = evening(2, BOARD);
    own.roll(6);
    expect(own.state).toMatchObject({ phase: "choose", lit: [6], kept: [] });
    turn(own, "on");
    // Nothing new: then there is nothing to choose.
    own.roll(6);
    own.roll(11);
    expect(own.state.phase).toBe("throw");
    own.roll(9);
    turn(own, "lock");
    expect(own.state).toMatchObject({ lit: [], kept: [6, 9], thrower: 1, turns: 1, money: [2, 0] });
    own.roll(5);
    turn(own, "on");
    own.roll(7);
    expect(own.state).toMatchObject({ lit: [], kept: [6, 9], thrower: 0, turns: 2, money: [2, 0] });
  });

  test("all six before the fifth turn is over is a full board", () => {
    const own = evening(1, { ...BOARD, boards: 1 });
    for (const [k, sum] of BOXES.entries()) {
      own.roll(sum);
      if (k < 5) turn(own, "on");
    }
    expect(own.state).toMatchObject({ phase: "over", full: 1, boards: 1, money: [6] });
  });

  test("after five turns it is over, and a new board begins", () => {
    const own = evening(3, BOARD);
    for (let k = 0; k < BOARD_TURNS; k++) own.roll(7);
    expect(own.state).toMatchObject({ boards: 1, full: 0, turns: 0, kept: [], round: 2 });
    expect(own.state.thrower).toBe(BOARD_TURNS % 3);
    for (let k = 0; k < BOARD_TURNS * 2; k++) own.roll(7);
    expect(own.state.phase).toBe("over");
  });

  test("only the thrower chooses, and the others shout", () => {
    const own = evening(3, BOARD);
    own.roll(8);
    expect(() => turn(own, "lock", 1)).toThrow("not up to you");
    own.does(1, { type: "shout", shout: "lock" });
    own.does(2, { type: "shout", shout: "on" });
    expect(own.view(0).shouts).toEqual([null, "lock", "on"]);
    expect(() => own.does(0, { type: "shout", shout: "on" })).toThrow("You have the dice");
    expect(() => own.does(1, { type: "shout", shout: "cheer" })).toThrow("Nobody hears");
  });

  test("a computer player does what most of you shout", () => {
    for (const shout of ["on", "lock"] as const) {
      const own = evening(1, { ...BOARD, fill: 4 });
      own.roll(7);
      expect(own.state.chairs[own.state.thrower]?.guest).not.toBeNull();
      own.roll(8);
      own.does(0, { type: "shout", shout });
      own.late();
      expect(own.state.kept).toEqual(shout === "lock" ? [8] : []);
      expect(own.state.lit).toEqual(shout === "lock" ? [] : [8]);
    }
  });
});

describe("the dice", () => {
  test("only go for who has them, and only once", () => {
    const own = evening(2);
    expect(() => own.throws(1)).toThrow("not yours");
    own.throws(0);
    expect(() => own.throws(0)).toThrow("not yours");
    own.late();
    own.late();
    // A throw that was for the last time.
    expect(() =>
      own.does(0, { type: "throw", n: own.state.thrown, thrown: THROWN, takes: 900 }),
    ).toThrow("not yours");
  });

  test("have to be a real throw", () => {
    const own = evening(1);
    const bad = (thrown: unknown, takes = 1000) =>
      expect(() => own.does(0, { type: "throw", n: 1, thrown: thrown as Thrown, takes })).toThrow(
        "That is not a throw",
      );
    bad({ ...THROWN, speed: 9000 });
    bad(null);
    bad(THROWN, 0);
    bad(THROWN, 60000);
    bad(THROWN, Number.NaN);
    expect(own.state.phase).toBe("throw");
  });

  test("every pair comes as often as another, whatever the throw is", () => {
    const own = evening(1, { mode: "board", end: "never" }, 21);
    const seen = new Map<string, number>();
    const many = 36 * 400;
    for (let k = 0; k < many; k++) {
      while (own.state.phase !== "throw") {
        if (own.state.phase === "choose") {
          own.does(0, { type: "turn", n: own.state.thrown, choice: "lock" });
        } else own.late();
      }
      own.throws();
      const pair = (own.state.roll as Roll).eyes.join();
      seen.set(pair, (seen.get(pair) ?? 0) + 1);
    }
    expect(seen.size).toBe(36);
    const chi = [...seen.values()].reduce((sum, n) => sum + (n - 400) ** 2 / 400, 0);
    // Once in a thousand times it is more than this.
    expect(chi).toBeLessThan(67);
  });

  test("are counted, so you can see that they are fair", () => {
    const own = evening(1, { mode: "board" });
    for (const sum of [7, 7, 2]) own.roll(sum);
    expect(own.state.sums).toEqual([0, 0, 1, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0]);
    expect(own.state.last).toEqual([2, 7, 7]);
  });

  test("the table's own throws take as long as they say", async () => {
    const file = new URL("../../../packages/tumble/src/engine.wasm", import.meta.url);
    const show = createDiceShow(await loadEngine(new Uint8Array(readFileSync(file))));
    for (const [aside, speed, seed, takes] of HANDS) {
      const { from } = anyHand(createRandom(1));
      expect(show.lasts({ from, aside, speed, seed }) * 1000).toBeCloseTo(takes, -1);
    }
  });
});

describe("the clock", () => {
  test("only runs when somebody waits for somebody else", () => {
    const own = evening(1);
    expect(own.state.deadline).toBeNull();
    own.roll(6);
    expect(own.state).toMatchObject({ phase: "bet", deadline: null });
    own.bets(0, [[FIRST, 10]], false);
    expect(own.state.deadline).toBeNull();
    const two = evening(2);
    expect(two.state.deadline).toBe(1000 + 20_000);
    two.roll(6);
    expect(two.state.deadline).toBeNull();
    two.bets(1, []);
    expect(two.state.deadline).toBe(two.ctx.now + 20_000);
    // Another chip does not begin the clock again.
    const { deadline } = two.state;
    two.ctx.now += 5000;
    two.bets(0, [[FIRST, 10]], false);
    expect(two.state.deadline).toBe(deadline);
    two.late();
    expect(two.state.phase).toBe("throw");
    expect(two.state.bets[0]).toEqual([[FIRST, 10]]);
  });

  test("the table throws for who does not, and after two times nobody waits for them", () => {
    const own = evening(2, { mode: "jump" });
    own.late();
    expect(own.state.phase).toBe("roll");
    expect(own.view(1).away).toEqual([false, false]);
    own.late();
    own.late();
    while (own.state.phase !== "throw" || own.state.thrower !== 0) {
      if (own.state.phase === "choose") {
        own.does(1, { type: "choose", n: own.state.thrown, choice: "stay" });
        if (own.state.phase === "choose") own.late();
      } else if (own.state.phase === "throw") own.throws();
      else own.late();
    }
    if (!own.view(1).away[0]) own.late();
    expect(own.view(1).away[0]).toBe(true);
    // Whoever does something is there again.
    while (own.state.phase !== "throw") own.late();
    if (own.state.thrower === 0) own.throws();
    else own.does(0, { type: "shout", shout: "cheer" });
    expect(own.view(1).away[0]).toBe(false);
  });

  test("a computer player shakes the dice for a moment, and throws", () => {
    const own = evening(1, { fill: 4, mode: "board" });
    own.roll(7);
    const { now } = own.ctx;
    expect(own.state.chairs[1]?.guest).not.toBeNull();
    const wait = (own.state.deadline as number) - now;
    expect(wait).toBeGreaterThanOrEqual(900);
    expect(wait).toBeLessThan(1900);
    own.late();
    expect(own.state).toMatchObject({ phase: "roll", roll: { seat: 1 } });
  });

  test("one shout for every throw", () => {
    const own = evening(2);
    own.does(1, { type: "shout", shout: "cheer" });
    own.does(1, { type: "shout", shout: "cheer" });
    expect(own.state.shouts).toEqual([null, "cheer"]);
    expect(() => own.does(1, { type: "shout", shout: "on" })).toThrow("Nobody hears");
    own.throws();
    expect(() => own.does(1, { type: "shout", shout: "cheer" })).toThrow("Nobody hears");
  });
});

describe("the end of an evening", () => {
  const sevens = (own: ReturnType<typeof evening>, many: number) => {
    for (let k = 0; k < many; k++) {
      own.roll(8);
      for (const [s, chair] of own.state.chairs.entries()) if (chair.player) own.bets(s, []);
      own.roll(7);
    }
  };
  test("comes after so many sevens", () => {
    const own = evening(2, { sevens: 5 });
    sevens(own, 4);
    expect(own.state.phase).toBe("throw");
    sevens(own, 1);
    expect(own.state).toMatchObject({ phase: "over", deadline: null });
    expect(() => own.throws(0)).toThrow("The evening is over");
  });

  test("or when everybody had the dice so often", () => {
    const own = evening(3, { end: "each", times: 2 });
    sevens(own, 5);
    expect(own.state.phase).toBe("throw");
    sevens(own, 1);
    expect(own.state.phase).toBe("over");
  });

  test("or when all of you want to stop", () => {
    const own = evening(2, { end: "never" });
    sevens(own, 40);
    expect(own.state.phase).toBe("throw");
    own.does(0, { type: "stop", stop: true });
    expect(own.state.phase).toBe("throw");
    own.does(0, { type: "stop", stop: false });
    own.does(1, { type: "stop", stop: true });
    expect(own.state.phase).toBe("throw");
    own.does(0, { type: "stop", stop: true });
    expect(own.state.phase).toBe("over");
    expect(() => evening(1).does(0, { type: "stop", stop: true })).toThrow("own end");
  });
});

test("settings from another page have to be real ones", () => {
  const check = game.validateConfig as (config: unknown) => Config;
  expect(check({ mode: "jump" })).toEqual({ ...DEFAULTS, mode: "jump" });
  for (const bad of [null, { mode: "poker" }, { sevens: 7 }, { fill: 21 }, { wait: 0 }]) {
    expect(() => check(bad)).toThrow(GameError);
  }
});

test("computer players fill the table, and never more than twenty", () => {
  expect(evening(1, { fill: 4 }).state.chairs).toHaveLength(4);
  expect(evening(6, { fill: 4 }).state.chairs).toHaveLength(6);
  const full = evening(3, { fill: 20 }).state.chairs;
  expect(full).toHaveLength(20);
  expect(new Set(full.flatMap((c) => (c.guest === null ? [] : [c.guest]))).size).toBe(17);
});

// ---------------------------------------------------------------- with real rooms

/** Does what this friend has to do now, if there is anything. */
async function play(table: T, seat: number): Promise<void> {
  const view = table.view(seat);
  const n = view.thrown + 1;
  if (view.phase === "throw" && view.thrower === seat) {
    await table.act(seat, { type: "throw", n, thrown: { ...THROWN, seed: n }, takes: 700 });
  } else if (view.phase === "bet" && !view.ready[seat]) {
    const bets: Stake[] = seat % 2 === 0 ? [[FIRST, 40]] : [[SEVEN, 60]];
    await table.act(seat, { type: "bets", round: view.round, bets, ready: true });
  } else if (view.phase === "choose" && view.config.mode === "jump") {
    if (!view.on[seat] || view.ready[seat]) return;
    const choice = (view.pots[seat] ?? 0) > 130 + seat * 40 ? "jump" : "stay";
    await table.act(seat, { type: "choose", n: view.thrown, choice });
  } else if (view.phase === "choose" && view.thrower === seat) {
    const choice = view.lit.length > 1 ? "lock" : "on";
    await table.act(seat, { type: "turn", n: view.thrown, choice });
  }
}
async function until(table: T, over: () => boolean, each = async () => {}) {
  for (let k = 0; k < 900 && !over(); k++) {
    for (const seat of [0, 1, 2]) if (!over()) await play(table, seat);
    if (!over()) await table.advance(3000);
    await each();
  }
  expect(over()).toBe(true);
}

describe("a room", () => {
  test.each(["number", "jump", "board"] as const)("plays %s to the end", async (mode) => {
    const table = await createTable(game, { players: 3 });
    const session = table.sessions[0];
    if (!session) throw new Error("no room");
    await table.run(session.configure({ ...DEFAULTS, mode, sevens: 5, boards: 1, fill: 4 }));
    await table.start();
    expect(table.view(0).chairs).toHaveLength(4);
    const over = () => session.getSnapshot().phase === "ended";
    await until(table, over);
    const { money, sums, thrown } = table.view(1);
    expect(sums.reduce((a, b) => a + b, 0)).toBe(thrown);
    expect(money.every((m) => m >= 0)).toBe(true);
    expect(table.view(0).money).toEqual(money);
  });

  test("goes on when the host goes away, with the same dice for everybody", async () => {
    const table = await createTable(game, { players: 3 });
    const session = table.sessions[0];
    if (!session) throw new Error("no room");
    await table.run(session.configure({ ...DEFAULTS, mode: "jump", sevens: 5, fill: 0 }));
    await table.start();
    let gone = 0;
    const phase = () => table.sessions.map((s) => s.getSnapshot().phase);
    await until(
      table,
      () => phase().every((p) => p === "ended"),
      async () => {
        if (++gone % 3 !== 0 || gone > 18) return;
        const host = table.hostIndex();
        expect(await table.killHost()).not.toBe(host);
        await table.reconnect(host);
        const views = [0, 1, 2].map((s) => table.view(s));
        expect(new Set(views.map((v) => JSON.stringify(v.roll))).size).toBe(1);
        expect(new Set(views.map((v) => JSON.stringify(v.money))).size).toBe(1);
      },
    );
    expect(gone).toBeGreaterThan(3);
  });

  test("comes back after the relay went away in the middle of a throw", async () => {
    const table = await createTable(game, { players: 2 });
    await table.start();
    await play(table, 0);
    const { roll } = table.view(1);
    expect(table.view(1).phase).toBe("roll");
    await table.restart();
    expect(table.view(1).roll).toEqual(roll);
    await table.advance(8000);
    expect(table.view(0).phase).not.toBe("roll");
  });
});

test("what a throw does is what the cloth says", () => {
  const own = evening(1, { end: "never" }, 8);
  const { state } = own;
  let throws = 0;
  while (throws < 300) {
    if (state.phase === "bet") {
      own.bets(0, [
        [FIRST, 30],
        [ONCE, 20],
        [boxField(state.point === 5 ? 9 : 5), 50],
      ]);
      continue;
    }
    if (state.phase !== "throw") {
      own.late();
      continue;
    }
    const { point, first } = state;
    const bets = structuredClone(state.bets[0] as Stake[]);
    own.throws();
    const [a, b] = (state.roll as Roll).eyes;
    own.late();
    throws++;
    if (point === null) {
      expect(state.gains).toEqual([0]);
      continue;
    }
    const gain = bets.reduce((sum, bet) => sum + landsOn(bet, { sum: a + b, point, first })[0], 0);
    expect(state.gains[0]).toBe(gain);
  }
  expect(growsBy(6)).toBeGreaterThan(1);
  expect(isBox(7)).toBe(false);
});

test("a view with twenty of you stays small", () => {
  const own = evening(20);
  own.roll(6);
  const all = [FIRST, SEVEN, ONCE, ...[4, 5, 8, 9, 10].map(boxField)];
  const bets = all.map((f): Stake => [f, f === SEVEN ? 12 : 10]);
  for (let s = 0; s < 20; s++) own.bets(s, bets);
  own.roll(8);
  expect(own.view().before[3]).toEqual(bets);
  // It goes to twenty pages with every throw.
  expect(JSON.stringify(own.view()).length).toBeLessThan(7000);
});

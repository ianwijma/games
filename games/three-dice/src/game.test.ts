/** An evening: the three ways to play, what stays secret, the clock, and a host that goes away. */
import { createRandom, GameError } from "@games/game";
import { createTable, type Table, useFastPackCodec } from "@games/game/testing";
import { describe, expect, test } from "vitest";
import { type Action, type Config, DEFAULTS, game, type State, standing, type View } from "./game";
import { AWAY, BIG, dieField, SMALL, sumOf, totalField } from "./odds";

// biome-ignore lint/correctness/useHookAtTopLevel: not a React hook, only named like one
useFastPackCodec();
const ALONE: Partial<Config> = { fill: 0 };

function evening(friends: number, chosen: Partial<Config> = {}, seed = 5) {
  const random = createRandom(seed);
  /** What the next dice are, or nothing: as they fall. */
  let next: number[] = [];
  const loaded = {
    ...random,
    get state() {
      return random.state;
    },
    int: (most: number) =>
      most === 6 && next.length > 0 ? (next.shift() as number) - 1 : random.int(most),
  };
  const players = Array.from({ length: friends }, (_, k) => `p${k}`);
  const ctx = { now: 1000, random: loaded };
  const state = game.setup({ ...ctx, players, config: { ...DEFAULTS, ...ALONE, ...chosen } });
  const does = (seat: number, action: Action) =>
    game.apply(state, action, { ...ctx, actor: `p${seat}` });
  const own = {
    ...{ state, ctx, does },
    late() {
      ctx.now = (state.deadline as number) + 1;
      game.onDeadline?.(state, ctx);
    },
    view: (seat = 0) => game.view(state, `p${seat}`),
    /** Whoever has the dome shakes these. */
    shake(dice: number[], leave = false) {
      next = [...dice];
      does(state.turn, { type: "shake", n: state.n, leave });
      expect(next).toEqual([]);
    },
    pick: (seat: number, field: number | null, ready = true) =>
      does(seat, { type: "pick", n: state.n, step: state.opened.length, field, ready }),
    /** Whose turn it is opens it, and everybody has seen it. */
    lift() {
      expect(state.phase).toBe("open");
      const seat = state.judge ?? state.turn;
      does(seat, { type: "hold", n: state.n, step: state.opened.length });
      does(seat, { type: "lift", n: state.n, step: state.opened.length });
      expect(state.phase).toBe("told");
      const { gains, verdict } = structuredClone(state);
      own.late();
      return { gains, verdict };
    },
    say: (many: number, shows = 0) => does(state.turn, { type: "say", n: state.n, many, shows }),
    judge: (believes: boolean) =>
      does(state.judge as number, { type: "judge", n: state.n, believes }),
    call: (seat: number, up: boolean | null) =>
      does(seat, { type: "call", n: state.n, step: state.opened.length, up }),
  };
  return own;
}

describe("open up", () => {
  test("money goes on the cloth, and may move after every die for what it is worth then", () => {
    const own = evening(2);
    expect(own.state).toMatchObject({ phase: "shake", turn: 0 });
    own.shake([6, 5, 4]);
    expect(own.state.phase).toBe("bet");
    own.pick(0, BIG);
    own.pick(1, totalField(15));
    expect(own.state).toMatchObject({ phase: "open", opens: 1 });
    own.lift();
    // A 6 is open: big is 5 of 6 now, so $100 on it is worth $167.
    expect(own.state.phase).toBe("bet");
    expect(own.state.piles[0]?.money).toBeCloseTo(166.67, 1);
    expect(own.state.piles[1]?.money).toBeCloseTo((100 * 4 * 6) / 10);
    own.pick(0, dieField(4));
    own.pick(1, null);
    own.lift();
    own.pick(0, AWAY);
    own.pick(1, null);
    const kept = own.state.piles[0]?.money as number;
    const { gains } = own.lift();
    expect(gains).toEqual([Math.round(kept), 2160]);
    expect(own.state.money).toEqual(gains);
    // The next one shakes, with new money.
    expect(own.state).toMatchObject({ phase: "shake", turn: 1, round: 2 });
    expect(own.state.piles[0]).toEqual({ on: null, money: 100 });
  });

  test("who has nothing on it any more is not asked, and who never bets keeps their money", () => {
    const own = evening(2);
    own.shake([1, 1, 2]);
    own.pick(0, totalField(18));
    own.pick(1, AWAY);
    own.lift();
    expect(own.state.piles[0]?.money).toBe(0);
    // Nobody can do anything: it goes on by itself.
    expect(own.state.phase).toBe("open");
    own.lift();
    expect(own.lift().gains).toEqual([0, 100]);
  });

  test("refuses what cannot come any more, and what is too late", () => {
    const own = evening(2);
    own.shake([6, 6, 6]);
    expect(() => own.does(1, { type: "pick", n: 0, step: 0, field: BIG, ready: true })).toThrow(
      GameError,
    );
    expect(() => own.pick(0, 99)).toThrow(GameError);
    own.pick(0, BIG);
    own.pick(1, BIG);
    expect(() => own.pick(0, SMALL)).toThrow("That moment is over");
    own.lift();
    expect(() => own.pick(0, totalField(3))).toThrow("That cannot come any more");
    expect(() => own.does(0, { type: "shake", n: own.state.n, leave: false })).toThrow(GameError);
  });

  test("ends after so many rounds", () => {
    const own = evening(1, { rounds: 5 });
    for (let k = 0; k < 5; k++) {
      own.shake([2, 3, 4]);
      own.pick(0, SMALL);
      for (const last of [false, false, true]) {
        own.lift();
        if (!last) own.pick(0, null);
      }
    }
    expect(own.state.phase).toBe("over");
    expect(own.state.money).toEqual([1000]);
    expect(own.state.sums[9]).toBe(5);
  });

  test("the friends shake every second time, beside the computer players", () => {
    const own = evening(2, { fill: 6, end: "never" });
    const turns: number[] = [];
    for (let k = 0; k < 6; k++) {
      turns.push(own.state.turn);
      const { round } = own.state;
      for (let n = 0; own.state.round === round && n < 40; n++) {
        const { phase, turn } = own.state;
        // A friend who does nothing is not waited for any more, so they do what they have to.
        if (phase === "bet") {
          for (const s of [0, 1]) if (!own.state.ready[s]) own.pick(s, null);
        } else if (phase === "shake" && turn < 2) own.shake([1, 2, 3]);
        else if (phase === "open" && turn < 2) own.lift();
        else own.late();
      }
    }
    expect(turns).toEqual([0, 2, 1, 3, 0, 4]);
  });
});

describe("liar", () => {
  const LIAR: Partial<Config> = { mode: "liar", hearts: 2 };
  test("a lie that is caught costs a heart", () => {
    const own = evening(3, LIAR);
    own.shake([4, 1, 3]);
    expect(own.view(0).mine).toEqual([4, 1, 3]);
    own.say(13, 0);
    expect(own.state).toMatchObject({ phase: "judge", judge: 1 });
    expect(own.view(2)).toMatchObject({ out: 4, said: { seat: 0, many: 13 } });
    own.does(2, { type: "smell", n: 1, lie: true });
    own.judge(false);
    own.lift();
    expect(own.lift().verdict).toEqual({ lie: true, loser: 0 });
    expect(own.state).toMatchObject({ hearts: [1, 2, 2], noses: [0, 0, 1] });
    // Who lost begins, and from the bottom.
    expect(own.state).toMatchObject({ phase: "shake", turn: 0, bar: 5, said: null, out: null });
  });

  test("doubting the truth costs one too, and what is too little is no lie", () => {
    const own = evening(2, LIAR);
    own.shake([6, 6, 1]);
    own.say(10, 1);
    own.judge(false);
    own.lift();
    expect(own.lift().verdict).toEqual({ lie: false, loser: 1 });
    expect(own.state.hearts).toEqual([2, 1]);
  });

  test("who believes it has to say more, and may leave the die that lies there", () => {
    const own = evening(3, LIAR);
    own.shake([6, 2, 2]);
    own.say(12, 0);
    own.judge(true);
    expect(own.state).toMatchObject({ phase: "shake", turn: 1, bar: 12 });
    expect(own.view(2).out).toBe(6);
    // Only two are shaken.
    own.shake([5, 4], true);
    expect(own.view(1).mine).toEqual([6, 5, 4]);
    expect(own.view(2)).toMatchObject({ out: 6, stays: true });
    expect(() => own.say(12)).toThrow("Say more than 12");
    own.say(15);
    own.judge(true);
    // Or all three, and then nothing lies there.
    own.shake([1, 1, 1]);
    expect(own.view(1).out).toBeNull();
    own.say(18, 0);
    expect(() => own.judge(true)).toThrow("Nobody can say more than 18");
    own.judge(false);
    own.lift();
    expect(own.lift().verdict).toEqual({ lie: true, loser: 2 });
  });

  test("the last one with a heart wins, and everybody gets a point for who was out before", () => {
    const own = evening(3, LIAR);
    const lies = () => {
      own.shake([1, 1, 1]);
      own.say(17);
      own.judge(false);
      own.lift();
      own.lift();
    };
    lies();
    lies();
    // The first one is out, and the next one begins.
    expect(own.state).toMatchObject({ hearts: [0, 2, 2], turn: 1 });
    lies();
    lies();
    expect(own.state).toMatchObject({ phase: "over", hearts: [0, 0, 2], money: [0, 1, 2] });
    expect(standing(own.state.money)).toEqual([2, 1, 0]);
  });

  test("is over when only computer players are left", () => {
    const own = evening(1, { ...LIAR, fill: 6 });
    let shakes = 0;
    for (let k = 0; k < 900 && own.state.phase !== "over"; k++) {
      const { phase, turn, judge } = own.state;
      if (phase === "shake" && turn === 0) {
        own.shake([1, 1, 1]);
        shakes++;
      } else if (phase === "look" && turn === 0) own.say(18);
      else if (phase === "judge" && judge === 0) own.judge(false);
      else if (own.state.deadline === null) own.lift();
      else own.late();
    }
    expect(own.state.phase).toBe("over");
    expect(own.state.hearts[0]).toBe(0);
    expect(shakes).toBeGreaterThan(0);
    expect(own.state.hearts.filter((h) => h > 0).length).toBeGreaterThan(1);
    // Everybody has another number of points.
    expect(new Set(own.state.money).size).toBe(6);
  });

  test("nobody lies to themselves: alone there is always somebody to play with", () => {
    expect(evening(1, LIAR).state.chairs).toHaveLength(2);
  });
});

describe("streak", () => {
  const STREAK: Partial<Config> = { mode: "streak", runs: 1 };
  test("the first shake is free, and then the sooner you dare the more it counts", () => {
    const own = evening(3, STREAK);
    own.shake([4, 4, 2]);
    expect(own.state).toMatchObject({ phase: "open", opens: 3 });
    own.lift();
    expect(own.state).toMatchObject({ phase: "shake", row: [10], turn: 1 });
    own.shake([6, 1, 5]);
    own.call(0, true);
    own.call(1, null);
    expect(own.view(2).calls[0]).toBeNull();
    own.call(2, null);
    own.lift();
    expect(own.view(2).calls[0]).toEqual({ up: true, at: 0 });
    own.call(1, true);
    own.call(2, null);
    own.lift();
    expect(() => own.call(2, null)).toThrow("Now you have to say it");
    own.call(2, false);
    // 12: higher than 10. One of them was wrong.
    expect(own.lift().gains).toEqual([3, 2, 0]);
    expect(own.state).toMatchObject({ still: [true, true, false], row: [10, 12], runs: [3, 2, 0] });
  });

  test("the same counts as right, and a run is over when all friends were wrong once", () => {
    const own = evening(1, STREAK);
    own.shake([1, 2, 3]);
    own.lift();
    own.shake([3, 2, 1]);
    own.call(0, false);
    for (let k = 0; k < 3; k++) own.lift();
    expect(own.state).toMatchObject({ row: [6, 6], runs: [3] });
    own.shake([6, 6, 6]);
    own.call(0, false);
    for (let k = 0; k < 3; k++) own.lift();
    expect(own.state).toMatchObject({ phase: "over", money: [3] });
  });
});

describe("nobody knows what lies there", () => {
  /** What everybody sees, when other dice lie under the dome. */
  const same = (own: ReturnType<typeof evening>, many: number, but: number[] = []) => {
    const { state } = own;
    const shown = (s: number) => JSON.stringify(own.view(s));
    const all = Array.from({ length: many }, (_, s) => s).filter((s) => !but.includes(s));
    const before = all.map(shown);
    const real = [...state.eyes];
    const open = new Set([...state.opened.keys()].map((k) => (state.out === 0 ? k + 1 : k)));
    state.eyes = real.map((n, k) => (open.has(k) || k === state.out ? n : 7 - n));
    expect(state.eyes).not.toEqual(real);
    expect(all.map(shown)).toEqual(before);
    state.eyes = real;
  };
  test("not in any view, before and between the dice", () => {
    const own = evening(3);
    own.shake([6, 2, 3]);
    same(own, 3);
    for (const s of [0, 1, 2]) own.pick(s, SMALL);
    same(own, 3);
    // Only who has hold of the dome gets the next one, and only that one.
    own.does(0, { type: "hold", n: 1, step: 0 });
    expect([0, 1, 2].map((s) => own.view(s).next)).toEqual([[6], null, null]);
    same(own, 3, [0]);
    own.lift();
    same(own, 3);
  });
  test("in liar only who looked has them", () => {
    const own = evening(3, { mode: "liar" });
    own.shake([6, 2, 3]);
    same(own, 3, [0]);
    own.say(9, 0);
    same(own, 3, [0]);
    expect(own.view(1)).toMatchObject({ out: 6, mine: null });
    own.judge(false);
    same(own, 3);
    own.lift();
    same(own, 3);
  });
  test("a view has no list of them, also not for who only looks on", () => {
    const own = evening(1);
    own.shake([1, 2, 3]);
    expect("eyes" in own.view()).toBe(false);
    expect("eyes" in game.view(own.state, null)).toBe(false);
    expect(game.view(own.state, null)).toMatchObject({ mine: null, next: null });
  });
  test("what others choose stays theirs until all are done", () => {
    const own = evening(2);
    own.shake([6, 2, 3]);
    own.pick(0, BIG);
    expect(own.view(1).picks).toEqual([null, null]);
    expect(own.view(0).picks).toEqual([BIG, null]);
    expect(own.view(1).ready).toEqual([true, false]);
  });
});

describe("the clock", () => {
  test("only runs when somebody waits for somebody else", () => {
    expect(evening(1).state.deadline).toBeNull();
    const own = evening(2);
    expect(own.state.deadline).not.toBeNull();
    own.shake([1, 2, 3]);
    expect(own.state.deadline).toBeNull();
    own.pick(1, SMALL);
    expect(own.state.deadline).not.toBeNull();
    // Who said nothing keeps their money.
    own.late();
    expect(own.state).toMatchObject({ phase: "open", missed: [1, 0] });
  });
  test("goes on without somebody who is not there, and waits again when they come back", () => {
    const own = evening(2, { end: "never" });
    for (let k = 0; k < 40 && own.state.missed[0] !== 2; k++) {
      if (own.state.phase === "bet" && !own.state.ready[1]) own.pick(1, SMALL);
      else if (own.state.deadline !== null) own.late();
      else own.lift();
    }
    expect(own.view().away).toEqual([true, false]);
    own.does(0, { type: "shout", n: own.state.n });
    expect(own.view().away).toEqual([false, false]);
  });
});

/** Friends who do anything that is allowed, beside computer players. Gives how it ended. */
function plays(mode: Config["mode"], friends: number, seed: number, chosen: Partial<Config> = {}) {
  const own = evening(friends, { mode, fill: 4, hearts: 2, runs: 1, rounds: 5, ...chosen }, seed);
  const luck = createRandom(seed + 77);
  const { state } = own;
  let steps = 0;
  while (state.phase !== "over") {
    if (steps++ > 5000) throw new Error(`It never ends: ${state.phase}`);
    const { phase, n, opened } = state;
    const step = opened.length;
    const seat = luck.int(friends);
    const tries: Partial<Record<State["phase"], Action>> = {
      shake: { type: "shake", n, leave: luck.int(2) === 0 && state.out !== null },
      bet: { type: "pick", n, step, field: luck.int(26) - 1, ready: true },
      look: { type: "say", n, many: 6 + luck.int(13), shows: luck.int(3) },
      judge: { type: "judge", n, believes: luck.int(2) === 0 },
      guess: { type: "call", n, step, up: [true, false, null][luck.int(3)] as boolean | null },
      open: { type: "lift", n, step },
    };
    try {
      own.does(seat, tries[phase] as Action);
    } catch (error) {
      if (!(error instanceof GameError || error instanceof TypeError)) throw error;
      if (state.deadline !== null && luck.int(4) === 0) own.late();
    }
    for (const n of [...state.money, ...state.piles.map((p) => p.money)]) {
      expect(Number.isFinite(n) && n >= 0).toBe(true);
    }
  }
  return state;
}
test.each(["open", "liar", "streak"] as const)("%s always comes to an end", (mode) => {
  for (let seed = 0; seed < 25; seed++) plays(mode, 1 + (seed % 4), seed);
});
test("the house keeps nothing, however you move your money", () => {
  let [rounds, won] = [0, 0];
  for (let seed = 0; seed < 160; seed++) {
    const { money } = plays("open", 2, seed * 13, { fill: 6, rounds: 10 });
    won += sumOf(money);
    rounds += money.length * 10;
  }
  // Nearly ten thousand times $100. One hit on a rare total moves it a bit.
  expect(won / rounds).toBeGreaterThan(88);
  expect(won / rounds).toBeLessThan(113);
});

describe("in a room", () => {
  type T = Table<Action, View, Config>;
  /** Somebody does the next thing, whatever that is. */
  async function next(table: T): Promise<void> {
    for (const s of [0, 1, 2]) {
      const view = table.view(s);
      const { phase, n, turn, judge, opened, ready, still, calls, waits } = view;
      const step = opened.length;
      if (phase === "shake" && turn === s) {
        return table.act(s, { type: "shake", n, leave: false });
      }
      if (phase === "bet" && !ready[s]) {
        return table.act(s, { type: "pick", n, step, field: step === 0 ? BIG : null, ready: true });
      }
      if (phase === "look" && turn === s) {
        const many = Math.max(view.bar + 1, sumOf(view.mine ?? []));
        return table.act(s, { type: "say", n, many, shows: 0 });
      }
      if (phase === "judge" && judge === s) {
        return table.act(s, { type: "judge", n, believes: false });
      }
      if (phase === "guess" && still[s] && !calls[s] && !waits[s]) {
        return table.act(s, { type: "call", n, step, up: true });
      }
      if (phase === "open" && (judge ?? turn) === s) {
        return table.act(s, { type: "lift", n, step });
      }
    }
    await table.advance(3500);
  }
  test.each(["open", "liar", "streak"] as const)(
    "%s survives every host that goes away",
    async (mode) => {
      const table = await createTable(game, { players: 3 });
      const config = { ...DEFAULTS, mode, fill: 0, rounds: 5, hearts: 2, runs: 1 } as const;
      await table.run(table.sessions[0]?.configure(config) as Promise<void>);
      await table.start();
      let gone = 0;
      for (let k = 0; k < 160 && table.view(0).phase !== "over"; k++) {
        await next(table);
        if (k % 7 !== 3 || gone >= 6 || table.view(0).phase === "over") continue;
        const host = table.hostIndex();
        expect(await table.killHost()).not.toBe(host);
        await table.reconnect(host);
        gone++;
        const all = [0, 1, 2].map((s) => table.view(s));
        expect(
          new Set(all.map((v) => JSON.stringify([v.phase, v.n, v.opened, v.money]))).size,
        ).toBe(1);
      }
      expect(gone).toBeGreaterThan(2);
      expect(table.view(0).phase).toBe("over");
    },
  );
  test("comes back after the relay went away, with the same dice under the dome", async () => {
    const table = await createTable(game, { players: 2 });
    await table.start();
    await next(table);
    const { n } = table.view(1);
    await table.restart();
    expect(table.view(1)).toMatchObject({ phase: "bet", n });
  });
});

test("only takes settings that there are", () => {
  const read = (config: unknown) => game.validateConfig?.(config as Config);
  expect(read({ mode: "liar" })).toMatchObject({ mode: "liar", hearts: 3 });
  expect(() => read({ mode: "poker" })).toThrow(GameError);
  expect(() => read({ hearts: 40 })).toThrow(GameError);
  expect(() => read(null)).toThrow(GameError);
});

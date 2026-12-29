/** An evening: money, names, computer players, the clock, and a host that goes away. */
import { createRandom, GameError } from "@games/game";
import { createTable, type Table, useFastPackCodec } from "@games/game/testing";
import { findSpin, POCKETS, RED, worth } from "@games/wheels";
import { describe, expect, test } from "vitest";
import { CREW, guestBets } from "./crew";
import {
  type Action,
  type Config,
  DEFAULTS,
  freeNumbers,
  game,
  LEAD,
  roomOf,
  type Stake,
  type State,
  standing,
  total,
  type View,
} from "./game";
import { costs, MODES } from "./money";

// biome-ignore lint/correctness/useHookAtTopLevel: not a React hook, only named like one
useFastPackCodec();
type T = Table<Action, View, Config>;
const ALONE: Partial<Config> = { fill: 0 };
/** All the money of one spin. */
const EACH = DEFAULTS.each;
const PRIZE = 2 * EACH;
const all = (field: number, much: number = EACH): Stake[] => [[field, much]];

function evening(friends: number, chosen: Partial<Config> = {}, seed = 5) {
  const random = createRandom(seed);
  const players = Array.from({ length: friends }, (_, k) => `p${k}`);
  const ctx = { now: 1000, random };
  const state = game.setup({ ...ctx, players, config: { ...DEFAULTS, ...ALONE, ...chosen } });
  const does = (seat: number, action: Action) =>
    game.apply(state, action, { ...ctx, actor: `p${seat}` });
  const late = () => {
    ctx.now = (state.deadline as number) + 1;
    game.onDeadline?.(state, ctx);
  };
  return {
    ...{ state, ctx, does, late },
    bets: (seat: number, bets: Stake[], ready = true) =>
      does(seat, { type: "bets", round: state.round, bets, ready }),
    /** Every friend is ready with these chips, and then the spin is seen by all. */
    spin(bets: (seat: number) => Stake[] = () => all(RED)) {
      const { round } = state;
      for (let s = 0; s < friends; s++) {
        does(s, { type: "bets", round, bets: bets(s), ready: true });
      }
      const roll = structuredClone(state.roll) as NonNullable<State["roll"]>;
      const { gains, prizes } = structuredClone(state);
      late();
      return { roll, gains, prizes };
    },
    view: (seat = 0) => game.view(state, `p${seat}`),
  };
}

describe("a spin", () => {
  test("begins when all are ready, and pays what is on the cloth", () => {
    const own = evening(2);
    const mine: Stake[] = [
      [RED, 65],
      [17, 35],
    ];
    own.bets(0, mine);
    expect(own.state).toMatchObject({ phase: "bet", roll: null });
    own.bets(1, all(0));
    expect(own.state.phase).toBe("spin");
    const { number } = own.state.roll as NonNullable<State["roll"]>;
    expect(own.state.gains).toEqual([
      65 * worth(RED, number) + 35 * worth(17, number),
      100 * worth(0, number),
    ]);
    // What you have is still what it was: the ball rolls.
    expect(own.state.money).toEqual([0, 0]);
    const { gains } = own.state;
    own.late();
    expect(own.state).toMatchObject({ phase: "bet", round: 2, money: gains, results: [number] });
    expect(own.state.bets).toEqual([[], []]);
    expect(own.state.before[0]).toEqual(mine);
  });

  test("nobody knows the number while somebody can still bet, and nobody bets after it", () => {
    const own = evening(2);
    own.bets(0, all(RED));
    expect(own.view(1)).toMatchObject({ roll: null, results: [], gains: [0, 0] });
    own.bets(1, all(5));
    expect(() => own.bets(1, all(6))).toThrow("No more bets");
    own.late();
    // A tap that was for the last spin does nothing in this one.
    const old: Action = { type: "bets", round: 1, bets: all(6), ready: true };
    expect(() => own.does(1, old)).toThrow("No more bets");
  });

  test("lasts long enough for the page to show it", () => {
    for (let seed = 1; seed < 25; seed++) {
      const { state, bets } = evening(1, {}, seed);
      bets(0, all(RED));
      const roll = state.roll as NonNullable<State["roll"]>;
      const { lies } = findSpin(roll.thrown, { ...roll, closed: 0 });
      expect(roll.at).toBe(1000 + LEAD);
      // From when the ball lies still there are some seconds to look at it.
      expect((state.deadline as number) - roll.at - lies * 1000).toBeGreaterThan(1500);
    }
  });

  test("every number comes as often as another", () => {
    const { state, spin } = evening(1, { spins: 15 }, 3);
    const seen = new Array(POCKETS).fill(0);
    const many = 3700;
    for (let k = 0; k < many; k++) {
      Object.assign(state, { round: 1, phase: "bet" });
      seen[spin().roll.number]++;
    }
    const chi = seen.reduce((sum, n) => sum + (n - 100) ** 2 / 100, 0);
    // Once in a thousand times it is more than this.
    expect(chi).toBeLessThan(68);
  });
});

describe("what somebody may put down", () => {
  const bad: [string, unknown][] = [
    ["more than they have", [[RED, EACH + 10]]],
    [
      "more in all",
      [
        [RED, 60],
        [1, 50],
      ],
    ],
    ["a field that is not there", [[49, 10]]],
    ["half a dollar", [[RED, 10.5]]],
    ["an amount that no chips make", [[RED, 12]]],
    ["less than nothing", [[RED, -30]]],
    [
      "the same field twice",
      [
        [RED, 10],
        [RED, 10],
      ],
    ],
    ["on everything at once", Array.from({ length: 21 }, (_, n) => [n, 5])],
    ["no list", "red"],
    ["something else in it", [null]],
  ];
  test.each(bad)("not %s", (_, bets) => {
    const own = evening(1);
    expect(() => own.bets(0, bets as Stake[])).toThrow(GameError);
    expect(own.state.phase).toBe("bet");
  });

  test("nothing at all, when you only want to watch this one", () => {
    const own = evening(1);
    own.bets(0, []);
    expect(own.state).toMatchObject({ phase: "spin", gains: [0] });
  });

  test("something else, until everybody is ready", () => {
    const own = evening(2);
    own.bets(0, all(RED));
    own.bets(0, all(3), false);
    own.bets(1, all(4));
    expect(own.state.phase).toBe("bet");
    own.bets(0, all(3));
    expect(own.state.bets).toEqual([all(3), all(4)]);
  });
});

describe("names", () => {
  test("the four with the least money get a pocket, and nobody else", () => {
    const own = evening(6);
    own.spin((s) => all(s + 1));
    Object.assign(own.state, { money: [500, 100, 400, 200, 300, 0] });
    own.spin(() => []);
    const { money, picks } = own.state;
    expect(picks.length).toBe(4);
    const least = standing(money).slice(2);
    for (const seat of picks) expect(least).toContain(seat);
    const lucky = money.indexOf(Math.max(...money));
    expect(() => own.does(lucky, { type: "name", number: 8 })).toThrow("not your turn");
    const seat = picks[0] as number;
    const number = freeNumbers(own.state.owners)[3] as number;
    own.does(seat, { type: "name", number });
    expect(own.state.owners[number]).toBe(seat);
    expect(own.state.picks).not.toContain(seat);
    expect(() => own.does(picks[1] as number, { type: "name", number })).toThrow("already");
    expect(() => own.does(picks[1] as number, { type: "name", number: 0 })).toThrow("already");
  });

  test("the ball in your pocket brings a prize, whatever you bet on", () => {
    for (let seed = 1; seed < 40; seed++) {
      const own = evening(2, {}, seed);
      own.state.owners = own.state.owners.map((_, n) => (n === 0 ? null : n % 2));
      const { roll, gains, prizes } = own.spin(() => []);
      if (roll.number === 0) expect(gains).toEqual([0, 0]);
      else {
        expect(gains[roll.number % 2]).toBe(PRIZE);
        expect(prizes).toEqual(gains);
        expect(gains[1 - (roll.number % 2)]).toBe(0);
      }
    }
  });

  test.each([1, 2, 3, 4, 7, 20])("with %i of you no pocket is given twice", (friends) => {
    const own = evening(friends);
    const each = friends === 2 ? 4 : Math.min(4, friends);
    for (let k = 1; k < DEFAULTS.spins; k++) {
      own.spin();
      expect(own.state.picks.length).toBe(each);
    }
    // Who does not choose gets any of them.
    expect(freeNumbers(own.state.owners).length).toBe(36 - (DEFAULTS.spins - 2) * each);
    own.spin();
    expect(freeNumbers(own.state.owners).length).toBe(36 - (DEFAULTS.spins - 1) * each);
  });

  test("not when the host wants none", () => {
    const own = evening(3, { names: false });
    own.spin();
    expect(own.state.picks).toEqual([]);
  });
});

describe("an evening", () => {
  test("ends after the last spin, and that one has three times the money", () => {
    const own = evening(1, { spins: 5, names: false });
    let sum = 0;
    for (let k = 0; k < 4; k++) {
      expect(() => own.bets(0, all(RED, 110))).toThrow("that much");
      sum += own.spin().gains[0] as number;
    }
    expect(own.state).toMatchObject({ round: 5, phase: "bet", money: [sum] });
    const { roll, gains } = own.spin(() => all(RED, 300));
    expect(gains).toEqual([300 * worth(RED, roll.number)]);
    expect(own.state).toMatchObject({ phase: "over", money: [sum + (gains[0] as number)] });
    expect(own.state.results.length).toBe(5);
    expect(() => own.bets(0, [])).toThrow("over");
  });

  test("computer players take the chairs that are left, and never bet too much", () => {
    const own = evening(3, { fill: 20 });
    expect(own.state.chairs.length).toBe(20);
    expect(new Set(own.state.chairs.map((c) => c.guest ?? `p${c.player}`)).size).toBe(20);
    for (const [seat, bets] of own.state.bets.entries()) {
      expect(total(bets)).toBe(seat < 3 ? 0 : EACH);
    }
    own.spin();
    // They put their names down at once. Only friends may still choose.
    for (const seat of own.state.picks) expect(seat).toBeLessThan(3);
    const random = createRandom(8);
    for (const guest of CREW) {
      for (const [much, least] of [
        [100, 10],
        [30, 10],
        [9, 10],
        [73_480, 10],
        [3000, 100],
      ] as const) {
        const bets = guestBets(guest, much, least, random);
        expect(total(bets)).toBe(Math.floor(much / least) * least);
        expect(new Set(bets.map(([f]) => f)).size).toBe(bets.length);
        for (const [, own] of bets) expect(own % least).toBe(0);
      }
    }
  });
});

describe("the three ways to play", () => {
  /** A whole evening in which everybody bets what `bets` says. Checks every spin that no dollar comes or goes by itself. */
  function plays(chosen: Partial<Config>, seed: number, bets: (room: number) => Stake[]) {
    const own = evening(2, { fill: 8, ...chosen }, seed);
    const { state } = own;
    while (state.phase !== "over") {
      const before = [...state.money];
      for (const s of [0, 1]) {
        const room = roomOf(state, s);
        own.does(s, { type: "bets", round: state.round, bets: bets(room), ready: true });
        if (state.phase !== "bet") break;
      }
      expect(state.phase).toBe("spin");
      const spent = state.bets.map(total);
      for (const [s, has] of state.money.entries()) {
        const out = costs(state.config, spent[s] ?? 0, state.round, state.config.spins);
        expect(has).toBe((before[s] as number) - out);
        expect(has).toBeGreaterThanOrEqual(0);
      }
      const { gains, money } = structuredClone(state);
      own.late();
      expect(state.money).toEqual(money.map((has, s) => has + (gains[s] as number)));
    }
    return state;
  }

  test.each(MODES)("%s: no dollar comes or goes by itself, in whole evenings", (mode) => {
    for (let seed = 1; seed <= 12; seed++) {
      plays({ mode }, seed, (room) => (room >= 20 ? all(RED, Math.floor(room / 20) * 10) : []));
      // And for somebody who puts down everything every time.
      plays({ mode, each: 250, purse: 2500 }, seed, (room) => (room > 0 ? all(17, room) : []));
    }
  });

  test("with your winnings added you may bet them, and the new money goes first", () => {
    const own = evening(1, { mode: "add", names: false });
    own.state.money = [400];
    expect(() => own.bets(0, all(RED, 510))).toThrow("that much");
    own.bets(0, all(RED, 250));
    expect(own.state.money).toEqual([250]);
  });

  test("with your own money you begin with a purse, and get nothing new", () => {
    const own = evening(2, { mode: "own", purse: 500, names: false });
    expect(own.state.money).toEqual([500, 500]);
    own.bets(0, all(RED, 500));
    own.bets(1, all(RED, 5));
    expect(own.state.money).toEqual([0, 495]);
  });

  test("nobody waits for who is broke, but alone they can still make it spin", () => {
    const own = evening(2, { mode: "own", names: false });
    own.state.money = [0, 300];
    own.bets(1, all(RED, 100));
    expect(own.state.phase).toBe("spin");
    own.late();
    own.state.money = [0, 0];
    own.bets(0, []);
    expect(own.state.phase).toBe("bet");
    own.bets(1, []);
    expect(own.state.phase).toBe("spin");
  });

  test("when all friends are broke the evening ends, unless a name can still bring money", () => {
    for (const names of [false, true]) {
      const own = evening(2, { mode: "own", names, fill: 4 });
      own.state.money = [0, 0, 700, 900];
      own.bets(0, []);
      own.bets(1, []);
      own.late();
      expect(own.state.phase).toBe(names ? "bet" : "over");
    }
  });
});

describe("the clock", () => {
  test("only runs when somebody waits, and then the wheel spins without the last one", () => {
    const own = evening(3);
    own.bets(0, all(RED), false);
    expect(own.state.deadline).toBeNull();
    own.bets(1, all(2));
    expect(own.state.deadline).toBe(1000 + DEFAULTS.wait * 1000);
    own.ctx.now += 5000;
    own.bets(2, all(3), false);
    // It does not begin again for every tap.
    expect(own.state.deadline).toBe(1000 + DEFAULTS.wait * 1000);
    own.late();
    // Chips that lie there count, also without "ready".
    expect(own.state).toMatchObject({ phase: "spin", bets: [all(RED), all(2), all(3)] });
  });

  test("nobody waits for who does nothing for two spins, until they do something", () => {
    const own = evening(2);
    for (let k = 0; k < 2; k++) {
      own.bets(0, all(RED));
      own.late();
      expect(own.state.phase).toBe("spin");
      own.late();
    }
    expect(own.view().away).toEqual([false, true]);
    own.bets(0, all(RED));
    expect(own.state.phase).toBe("spin");
    own.late();
    own.bets(1, all(4), false);
    expect(own.view().away).toEqual([false, false]);
    own.bets(0, all(RED));
    expect(own.state.phase).toBe("bet");
  });

  test("is not there when the host wants none", () => {
    const own = evening(2, { wait: 0 });
    own.bets(0, all(RED));
    expect(own.state.deadline).toBeNull();
  });
});

// --- With pages, a relay and a host ---

const bet = (round: number, bets: Stake[]): Action => ({ type: "bets", round, bets, ready: true });
const until = async (table: T) => {
  const { roll } = table.view(0) as View;
  await table.advance((roll?.at ?? 0) > 0 ? 24_000 : 0);
};

describe("at a real table", () => {
  test("everybody sees the same, to the end, also when the host goes away", async () => {
    const table: T = await createTable(game, { players: 3 });
    await table.run(
      (table.sessions[0] as T["sessions"][number]).configure({ ...DEFAULTS, spins: 5 }),
    );
    await table.start();
    for (let round = 1; round <= 5; round++) {
      for (const k of [0, 1, 2]) await table.act(k, bet(round, all(k + 1)));
      const rolls = [0, 1, 2].map((k) => (table.view(k) as View).roll);
      expect(rolls[0]).not.toBeNull();
      expect(rolls[1]).toEqual(rolls[0]);
      expect(rolls[2]).toEqual(rolls[0]);
      if (round === 2) {
        const host = table.hostIndex();
        expect(await table.killHost()).not.toBe(host);
        await table.reconnect(host);
        expect((table.view(host) as View).roll).toEqual(rolls[0]);
      }
      await until(table);
    }
    const end = table.view(1) as View;
    expect(end.phase).toBe("over");
    expect(end.results.length).toBe(5);
    expect(table.sessions[0]?.getSnapshot().phase).toBe("ended");
  });

  test("a view with twenty of you stays small", () => {
    const own = evening(20, {}, 4);
    for (let k = 0; k < 9; k++) {
      own.spin(() => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => [n + 20, 10]));
    }
    expect(JSON.stringify(own.view()).length).toBeLessThan(7000);
    // The most that it can ever be: everybody on twenty places, with a lot of money.
    const worst = own.view();
    const many = Array.from({ length: 20 }, (_, n): Stake => [n + 20, 123_450]);
    Object.assign(worst, { bets: worst.bets.map(() => many), before: worst.bets.map(() => many) });
    expect(JSON.stringify(worst).length).toBeLessThan(16_000);
  });
});

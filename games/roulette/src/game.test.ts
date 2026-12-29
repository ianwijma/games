/** An evening: chips, names, computer players, the clock, and a host that goes away. */
import { createRandom, GameError } from "@games/game";
import { createTable, type Table, useFastPackCodec } from "@games/game/testing";
import { findSpin, POCKETS, RED, worth } from "@games/wheels";
import { describe, expect, test } from "vitest";
import { CREW, guestBets } from "./crew";
import {
  type Action,
  CHIPS,
  type Config,
  DEFAULTS,
  freeNumbers,
  game,
  LAST,
  LEAD,
  PRIZE,
  type Stake,
  type State,
  standing,
  type View,
} from "./game";

// biome-ignore lint/correctness/useHookAtTopLevel: not a React hook, only named like one
useFastPackCodec();
type T = Table<Action, View, Config>;
const ALONE: Partial<Config> = { fill: 0 };
const all = (field: number): Stake[] => [[field, CHIPS]];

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
    own.bets(0, [
      [RED, 6],
      [17, 4],
    ]);
    expect(own.state).toMatchObject({ phase: "bet", roll: null });
    own.bets(1, all(0));
    expect(own.state.phase).toBe("spin");
    const { number } = own.state.roll as NonNullable<State["roll"]>;
    expect(own.state.gains).toEqual([
      6 * worth(RED, number) + 4 * worth(17, number),
      10 * worth(0, number),
    ]);
    // What you have is still what it was: the ball rolls.
    expect(own.state.points).toEqual([0, 0]);
    const { gains } = own.state;
    own.late();
    expect(own.state).toMatchObject({ phase: "bet", round: 2, points: gains, results: [number] });
    expect(own.state.bets).toEqual([[], []]);
    expect(own.state.before[0]).toEqual([
      [RED, 6],
      [17, 4],
    ]);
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
    ["more chips than there are", [[RED, CHIPS + 1]]],
    [
      "more in all",
      [
        [RED, 6],
        [1, 5],
      ],
    ],
    ["a field that is not there", [[49, 1]]],
    ["half a chip", [[RED, 0.5]]],
    ["less than nothing", [[RED, -3]]],
    [
      "the same field twice",
      [
        [RED, 1],
        [RED, 1],
      ],
    ],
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
  test("the four with the fewest points get a pocket, and nobody else", () => {
    const own = evening(6);
    own.spin((s) => all(s + 1));
    Object.assign(own.state, { points: [50, 10, 40, 20, 30, 0] });
    own.spin(() => []);
    const { points, picks } = own.state;
    expect(picks.length).toBe(4);
    const least = standing(points).slice(2);
    for (const seat of picks) expect(least).toContain(seat);
    const lucky = points.indexOf(Math.max(...points));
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
  test("ends after the last spin, and that one counts more", () => {
    const own = evening(1, { spins: 5, names: false });
    let sum = 0;
    for (let k = 0; k < 4; k++) sum += own.spin().gains[0] as number;
    expect(own.state).toMatchObject({ round: 5, phase: "bet", points: [sum] });
    const { roll, gains } = own.spin();
    expect(gains).toEqual([CHIPS * worth(RED, roll.number) * LAST]);
    expect(own.state).toMatchObject({ phase: "over", points: [sum + (gains[0] as number)] });
    expect(own.state.results.length).toBe(5);
    expect(() => own.bets(0, [])).toThrow("over");
  });

  test("computer players take the chairs that are left, and never bet too much", () => {
    const own = evening(3, { fill: 20 });
    expect(own.state.chairs.length).toBe(20);
    expect(new Set(own.state.chairs.map((c) => c.guest ?? `p${c.player}`)).size).toBe(20);
    for (const [seat, bets] of own.state.bets.entries()) {
      const sum = bets.reduce((a, [, chips]) => a + chips, 0);
      expect(sum).toBe(seat < 3 ? 0 : CHIPS);
    }
    own.spin();
    // They put their names down at once. Only friends may still choose.
    for (const seat of own.state.picks) expect(seat).toBeLessThan(3);
    const random = createRandom(8);
    for (const guest of CREW) {
      const bets = guestBets(guest, random);
      expect(bets.reduce((a, [, chips]) => a + chips, 0)).toBe(CHIPS);
      expect(new Set(bets.map(([f]) => f)).size).toBe(bets.length);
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
      own.spin(() => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => [n + 20, 1]));
    }
    expect(JSON.stringify(own.view()).length).toBeLessThan(6500);
  });
});

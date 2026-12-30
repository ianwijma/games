/** An evening of races: the three ways to play, how it is won, the clock, secrets, and a host that goes away. */
import { createRandom, GameError } from "@games/game";
import { createTable, type Table, useFastPackCodec } from "@games/game/testing";
import { chancesNow, everybody, MOST_TURNS, replay } from "@games/race";
import { describe, expect, test } from "vitest";
import { ENDS, MODES, prizesIn, targetOf } from "./config";
import { CREW } from "./crew";
import {
  type Action,
  type Config,
  DEFAULTS,
  game,
  LEAD,
  ON,
  type State,
  scriptOf,
  standing,
  TICK_MS,
  tricksFor,
  type View,
  wonBy,
  worthOf,
  woundOf,
} from "./game";

// biome-ignore lint/correctness/useHookAtTopLevel: not a React hook, only named like one
useFastPackCodec();
type T = Table<Action, View, Config>;
const ALONE: Partial<Config> = { fill: 0 };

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
  const own = {
    ...{ state, ctx, does, late },
    pick: (seat: number, who: number, turns = 0, ready = true) =>
      does(seat, { type: "pick", round: state.round, who, turns, ready }),
    /** Everybody is ready with this one, and the gate opens. */
    go(who: (seat: number) => number = () => 0, turns = 12) {
      for (let s = 0; s < friends; s++) own.pick(s, who(s), turns);
      expect(state.phase).toBe("race");
    },
    /** The tick that is on the screen now. */
    tick: () => Math.floor((ctx.now - (state.at as number)) / TICK_MS),
    /** Lets it run until this tick is on the screen. */
    until(tick: number) {
      const to = (state.at as number) + tick * TICK_MS;
      while (state.phase === "race" && (state.deadline as number) <= to) late();
      ctx.now = Math.max(ctx.now, to);
    },
    home() {
      while (state.phase === "race") late();
      expect(state.phase).toBe("home");
    },
    next() {
      for (let s = 0; s < friends; s++) does(s, { type: "next", round: state.round });
    },
    view: (seat = 0) => game.view(state, `p${seat}`),
    race: () => replay(scriptOf(state)),
  };
  return own;
}

describe("a race", () => {
  test("begins when all have chosen, and ends by itself", () => {
    const own = evening(2);
    own.pick(0, 3);
    expect(own.state).toMatchObject({ phase: "bet", luck: [], at: null });
    own.pick(1, 1);
    expect(own.state).toMatchObject({ phase: "race", at: 1000 + LEAD });
    own.home();
    const { places, tickets, gains, money } = own.state;
    expect(places.slice().sort()).toEqual([...everybody]);
    expect(gains).toEqual(
      tickets.map((t) => (t?.who === places[0] ? Math.round(t?.pays ?? 0) : 0)),
    );
    expect(money).toEqual(gains);
  });

  test("is drawn while they run, and never much further than what is on the screen", () => {
    const { state, go, late, ctx } = evening(1);
    go();
    while (!state.done) {
      const shown = (ctx.now - (state.at as number)) / TICK_MS;
      expect(state.luck.length - Math.max(0, shown)).toBeLessThanOrEqual(6);
      late();
      // And always so much that a page that is a bit late can go on.
      expect(state.luck.length - (ctx.now - (state.at as number)) / TICK_MS).toBeGreaterThan(3);
    }
  });

  test("is over for everybody only after they have seen it", () => {
    for (let seed = 1; seed < 12; seed++) {
      const own = evening(1, {}, seed);
      own.go();
      own.home();
      const first = own.race().first as { at: number };
      const seen = (own.ctx.now - (own.state.at as number)) / TICK_MS - first.at;
      expect(seen).toBeGreaterThan(ON);
      expect(seen).toBeLessThan(12);
    }
  });

  test("gives every crook its last places, and a cross for who was caught", () => {
    const own = evening(1);
    for (let k = 0; k < 7; k++) {
      own.go();
      own.home();
      const { past, places, caught } = own.state;
      for (const who of everybody) {
        const place = caught.includes(who) ? 0 : places.indexOf(who) + 1;
        expect(past[who]?.[past[who].length - 1]).toBe(place);
        expect(past[who]?.length).toBe(Math.min(5, k + 1));
      }
      own.next();
    }
  });

  test("goes on when everybody is ready for the next one, or by itself", () => {
    const own = evening(2);
    own.go();
    own.home();
    own.does(0, { type: "next", round: 1 });
    expect(own.state).toMatchObject({ phase: "home", round: 1 });
    own.does(1, { type: "next", round: 1 });
    expect(own.state).toMatchObject({ phase: "bet", round: 2, luck: [], tickets: [null, null] });
    own.go();
    own.home();
    own.late();
    expect(own.state).toMatchObject({ phase: "bet", round: 3 });
  });
});

describe("jumping over", () => {
  test("goes for exactly what the bet is worth at that tick", () => {
    const own = evening(1);
    own.go(() => 1);
    own.until(20);
    const at = own.tick() + 1;
    const chances = chancesNow(replay(scriptOf(own.state), at));
    const before = structuredClone(own.state.tickets[0]) as NonNullable<State["tickets"][number]>;
    const to = [0, 2, 3, 4, 5].find((who) => (chances[who] ?? 0) > 0.02) as number;
    own.does(0, { type: "jump", round: 1, at, who: to });
    const after = own.state.tickets[0] as typeof before;
    expect(after).toMatchObject({ who: to, at, jumps: 1 });
    expect(worthOf(after, chances)).toBeCloseTo(worthOf(before, chances), 8);
    // And into your pocket: then it does not change any more.
    own.until(24);
    own.does(0, { type: "jump", round: 1, at: own.tick() + 1, who: null });
    const { pays } = own.state.tickets[0] as typeof before;
    own.home();
    expect(own.state.gains[0]).toBe(Math.round(pays));
  });

  test("cannot be done in the past, in the future, or for somebody without a chance", () => {
    const own = evening(1);
    own.go(() => 1);
    own.until(30);
    const now = own.tick();
    for (const at of [now - 9, now + 5, -1, 3.5]) {
      own.does(0, { type: "jump", round: 1, at, who: 2 });
      expect(own.state.tickets[0]).toMatchObject({ who: 1, jumps: 0 });
    }
    expect(() => own.does(0, { type: "jump", round: 1, at: now, who: 9 })).toThrow(GameError);
    own.does(0, { type: "trick", round: 1, at: now, who: 2 });
    own.does(0, { type: "turn", round: 1, at: now, turns: 2 });
    expect(own.state.deeds).toEqual([]);
    own.home();
    own.does(0, { type: "jump", round: 1, at: now, who: own.state.places[0] as number });
    expect(own.state.tickets[0]).toMatchObject({ who: 1 });
  });

  test("brings nobody more or less, however they jump", () => {
    // Everybody jumps to whoever has the best chance, every eight ticks. Together that has to stay what they put in.
    let [sum, squares] = [0, 0];
    const many = 160;
    for (let seed = 0; seed < many; seed++) {
      const own = evening(1, { long: "short" }, seed * 7 + 1);
      own.go(() => seed % 6);
      for (const tick of [8, 16, 24, 32]) {
        own.until(tick);
        if (own.state.phase !== "race") break;
        const at = own.tick() + 1;
        const chances = chancesNow(replay(scriptOf(own.state), at));
        const who = chances.indexOf(Math.max(...chances));
        own.does(0, { type: "jump", round: 1, at, who });
      }
      own.home();
      const got = own.state.gains[0] as number;
      sum += got;
      squares += got * got;
    }
    const mean = sum / many;
    const error = Math.sqrt((squares / many - mean * mean) / many);
    expect(Math.abs(mean - DEFAULTS.each)).toBeLessThan(3.5 * error);
  });
});

describe("the key", () => {
  const KEY: Partial<Config> = { mode: "key" };

  test("gives the crooks without a friend to computer players", () => {
    const own = evening(2, KEY);
    expect(own.state.chairs).toHaveLength(6);
    own.go((s) => s + 2);
    const lanes = own.state.tickets.map((t) => t?.who);
    expect(lanes.slice(0, 2)).toEqual([2, 3]);
    expect(lanes.slice().sort()).toEqual([...everybody]);
    expect(woundOf(own.state)).toEqual([null, null, 12, 12, null, null]);
  });

  test("lets friends share a crook, and they all turn the same key", () => {
    const own = evening(8, KEY);
    expect(own.state.chairs).toHaveLength(8);
    own.go((s) => s % 6, 6);
    expect(woundOf(own.state)).toEqual([12, 12, 6, 6, 6, 6]);
    own.until(10);
    const at = own.tick() + 1;
    own.does(0, { type: "turn", round: 1, at, turns: 2 });
    own.does(6, { type: "turn", round: 1, at, turns: 3 });
    expect(own.state.deeds).toEqual([[at, 0, 2, 5]]);
    expect(own.state.turned).toEqual([2, 0, 0, 0, 0, 0, 3, 0]);
    const race = own.race();
    // It stands still while they turn.
    expect(race.ticks[at + 1]?.[0]?.cell).toBe(race.ticks[at]?.[0]?.cell);
  });

  test("breaks when it is too tight, and then it leaves late", () => {
    const own = evening(1, KEY);
    own.go(() => 0, 40);
    const { ticks } = own.race();
    expect(ticks[0]?.[0]?.down).toBeGreaterThan(4);
    expect(ticks[4]?.[0]?.cell).toBe(0);
  });

  test("pays the first three, and nothing to who was caught", () => {
    for (let seed = 1; seed < 9; seed++) {
      const own = evening(3, KEY, seed);
      own.go((s) => s, 13);
      own.home();
      const { places, caught, gains, tickets, config } = own.state;
      for (const [s, ticket] of tickets.entries()) {
        const who = ticket?.who as number;
        const prize = prizesIn(config, 1)[places.indexOf(who)] ?? 0;
        expect(gains[s]).toBe(caught.includes(who) ? 0 : Math.round(prize));
      }
    }
  });

  test("refuses hands that are too fast, and you keep your crook for the next race", () => {
    const own = evening(1, KEY);
    own.go(() => 4);
    own.until(10);
    const at = own.tick();
    const fast: Action = { type: "turn", round: 1, at, turns: MOST_TURNS + 1 };
    expect(() => own.does(0, fast)).toThrow(GameError);
    own.home();
    own.next();
    expect(own.state.tickets[0]).toMatchObject({ who: 4 });
  });
});

describe("dirty tricks", () => {
  const TRICKS: Partial<Config> = { mode: "tricks" };

  test("nobody sees who the others chose before the race is over", () => {
    const own = evening(3, { ...TRICKS, fill: 8 });
    own.pick(0, 2);
    own.pick(1, 4);
    const seen = own.view(1);
    expect(seen.tickets[1]).toMatchObject({ who: 4 });
    expect(seen.tickets.filter((t) => t !== null)).toHaveLength(1);
    expect(seen.chose).toEqual([true, true, false, true, true, true, true, true]);
    own.pick(2, 4);
    own.until(5);
    expect(own.view(0).tickets.filter((t) => t !== null)).toHaveLength(1);
    // Somebody who only watches sees nobody's.
    expect(game.view(own.state, null).tickets.every((t) => t === null)).toBe(true);
    own.home();
    expect(own.view(0).tickets.every((t) => t !== null)).toBe(true);
  });

  test("a banana for another one, an extra turn for yours, and no more than you have", () => {
    const own = evening(1, TRICKS);
    own.go(() => 2);
    expect(own.state.tricks).toEqual([tricksFor(1)]);
    own.until(8);
    const at = own.tick() + 1;
    own.does(0, { type: "trick", round: 1, at, who: 4 });
    own.does(0, { type: "trick", round: 1, at, who: 2 });
    expect(own.state.deeds).toEqual([
      [at, 4, 0, 0],
      [at, 2, 1, 0],
    ]);
    // There is one in front of that one already.
    own.does(0, { type: "trick", round: 1, at, who: 4 });
    expect(own.state.tricks).toEqual([1]);
    own.does(0, { type: "trick", round: 1, at, who: 5 });
    own.does(0, { type: "trick", round: 1, at, who: 1 });
    expect(own.state.tricks).toEqual([0]);
    expect(own.state.deeds).toHaveLength(3);
    const race = own.race();
    expect(race.thrown.map((t) => t.length)).toEqual([0, 0, 0, 0, 1, 1]);
  });

  test("computer players throw too, and never more than they have", () => {
    let thrown = 0;
    for (let seed = 1; seed < 9; seed++) {
      const own = evening(1, { ...TRICKS, fill: 8 }, seed);
      own.go();
      own.home();
      thrown += own.state.deeds.length;
      expect(own.state.tricks.every((left) => left >= 0)).toBe(true);
      expect(own.state.deeds.every(([, , , seat]) => seat > 0)).toBe(true);
    }
    expect(thrown).toBeGreaterThan(8);
  });

  test("there are fewer of them with many of you", () => {
    expect([1, 6, 7, 10, 11, 20].map(tricksFor)).toEqual([3, 3, 2, 2, 1, 1]);
  });
});

describe("how it is won", () => {
  /** Plays until it is over, and says how many races that took. */
  const play = (own: ReturnType<typeof evening>, most = 80) => {
    while (own.state.phase !== "over" && own.state.round < most) {
      own.go((s) => (own.state.round + s) % 6);
      own.home();
      own.next();
    }
    return own.state.round;
  };

  test("by who has the most after the last race, and that one has three times the money", () => {
    const own = evening(2, { races: 5 });
    expect(play(own)).toBe(5);
    expect(own.state.phase).toBe("over");
    expect(wonBy(own.state)).toBe("most");
    expect(game.isOver?.(own.state)).toBe(true);
    expect(() => own.pick(0, 1)).toThrow("The evening is over");
    const pays = own.state.tickets[0]?.pays as number;
    // At a chance of 1 it would bring 300.
    expect(pays).toBeGreaterThan(300);
  });

  test("by who has so much first", () => {
    const own = evening(3, { ends: "goal", goal: 1000 });
    play(own);
    expect(own.state.phase).toBe("over");
    expect(Math.max(...own.state.money)).toBeGreaterThanOrEqual(1000);
    expect(wonBy({ ...own.state, phase: "home", money: [999, 0, 0] })).toBeNull();
  });

  test("together, or the cop wins", () => {
    const seen = new Set<string | null>();
    for (let seed = 1; seed < 14; seed++) {
      const own = evening(2, { ends: "together", races: 5, long: "short" }, seed);
      const { config } = own.state;
      play(own);
      const all = own.state.money.reduce((a, b) => a + b, 0);
      const won = wonBy(own.state);
      expect(won).toBe(all >= targetOf(config, 2) ? "made" : "lost");
      seen.add(won);
    }
    expect([...seen].sort()).toEqual(["lost", "made"]);
  });

  test("never, when it goes on for as long as you like", () => {
    const own = evening(1, { ends: "never", long: "short" });
    expect(play(own, 18)).toBe(18);
    expect(own.state.phase).toBe("bet");
  });

  test("the best is first in the list, and who sits in front when it is the same", () => {
    expect(standing([5, 9, 9, 0])).toEqual([1, 2, 0, 3]);
  });
});

describe("the clock", () => {
  test("only runs when somebody waits, and then they run without the last one", () => {
    const own = evening(3, { wait: 10 });
    expect(own.state.deadline).toBeNull();
    own.pick(0, 1);
    expect(own.state.deadline).toBe(11000);
    own.pick(0, 1, 0, false);
    expect(own.state.deadline).toBeNull();
    own.pick(0, 1);
    own.pick(1, 2);
    own.late();
    expect(own.state.phase).toBe("race");
    // Whoever did not choose has one all the same: the money was for this race only.
    expect(own.state.tickets[2]?.who).not.toBeNull();
    expect(own.state.missed).toEqual([0, 0, 1]);
  });

  test("nobody waits for who does nothing for two races, until they do something", () => {
    const own = evening(2);
    for (let k = 0; k < 2; k++) {
      own.pick(0, 1);
      own.late();
      own.home();
      own.late();
    }
    expect(own.view().away).toEqual([false, true]);
    own.pick(0, 1);
    expect(own.state.phase).toBe("race");
    own.home();
    own.does(1, { type: "next", round: own.state.round });
    expect(own.view().away).toEqual([false, false]);
  });

  test("a tap for another race does nothing, and something else is refused", () => {
    const own = evening(1);
    own.does(0, { type: "pick", round: 2, who: 1, turns: 0, ready: true });
    expect(own.state).toMatchObject({ phase: "bet", tickets: [null] });
    for (const who of [-1, 6, 1.5, "1", null]) {
      const bad = { type: "pick", round: 1, who, turns: 0, ready: true } as Action;
      expect(() => own.does(0, bad)).toThrow(GameError);
    }
    expect(() => own.does(0, { type: "cheat", round: 1 } as never)).toThrow(GameError);
    expect(() => own.does(5, { type: "next", round: 1 })).toThrow("You are not in this race");
  });
});

describe("settings", () => {
  test("only take what can be chosen", () => {
    expect(game.validateConfig?.({})).toEqual(DEFAULTS);
    expect(game.validateConfig?.({ mode: "key", extra: 1 })).toEqual({ ...DEFAULTS, mode: "key" });
    for (const bad of [null, 5, { mode: "x" }, { races: 7 }, { each: "100" }]) {
      expect(() => game.validateConfig?.(bad)).toThrow(GameError);
    }
  });

  test("everybody in the crew has a name of their own", () => {
    expect(new Set(CREW.map((g) => g.name)).size).toBe(CREW.length);
    expect(CREW.length).toBe(19);
  });
});

describe("in a room", () => {
  const start = async (friends: number, chosen: Partial<Config>): Promise<T> => {
    const table: T = await createTable(game, { players: friends });
    const config = { ...DEFAULTS, ...chosen };
    await table.run((table.sessions[0] as T["sessions"][number]).configure(config));
    await table.start();
    return table;
  };
  const chooses = async (table: T, friends: number) => {
    const { round } = table.view(0);
    for (let s = 0; s < friends; s++) {
      await table.act(s, { type: "pick", round, who: (s + round) % 6, turns: 11, ready: true });
    }
  };

  test.each(MODES)(
    "everybody has the same race, also when the host goes away: %s",
    async (mode) => {
      const table = await start(3, { mode, races: 5, long: "short", fill: 4 });
      const lost = [2, 9, 17];
      let step = 0;
      while (table.sessions.some((s) => s.getSnapshot().phase === "playing")) {
        const { phase, round, deadline } = table.view(0);
        if (phase === "bet") await chooses(table, 3);
        if (lost.includes(step++)) {
          const host = table.hostIndex();
          await table.killHost();
          await table.reconnect(host);
        }
        if (phase === "home") {
          for (let s = 0; s < 3; s++) await table.act(s, { type: "next", round }).catch(() => {});
        } else await table.advance(Math.max(100, (deadline ?? 0) - table.clock.now() + 1));
        const [a, b] = [table.view(0), table.view(1)];
        expect(b.luck).toEqual(a.luck);
        expect(b.money).toEqual(a.money);
        expect(step).toBeLessThan(600);
      }
      const end = table.view(2);
      expect(end).toMatchObject({ phase: "over", round: 5 });
      expect(end.money).toEqual(table.view(0).money);
    },
  );

  test("the relay can go down in a race, and it goes on", async () => {
    const table = await start(2, { races: 5, long: "short" });
    await chooses(table, 2);
    await table.advance(LEAD + 5000);
    const { luck } = table.view(0);
    await table.restart();
    for (let k = 0; k < 60 && table.view(0).phase === "race"; k++) await table.advance(800);
    expect(table.view(0).phase).toBe("home");
    expect(table.view(0).luck.slice(0, luck.length)).toEqual(luck);
  });

  test("a view with twenty of you stays small, also at the end of a race with keys", () => {
    for (const mode of MODES) {
      const own = evening(20, { mode, long: "long" });
      own.go((s) => s % 6, 3);
      for (let tick = 6; own.state.phase === "race" && !own.state.done; tick += 3) {
        own.until(tick);
        for (let s = 0; s < 20 && own.state.phase === "race"; s += 3) {
          const at = own.tick() + 1;
          own.does(s, { type: "turn", round: 1, at, turns: 1 });
          own.does(s, { type: "trick", round: 1, at, who: (s + 1) % 6 });
        }
      }
      own.home();
      expect(JSON.stringify(own.view()).length).toBeLessThan(7000);
    }
  });

  test("all four endings start", async () => {
    for (const ends of ENDS) {
      const table = await start(1, { ends });
      expect(table.view(0)).toMatchObject({ phase: "bet", round: 1, config: { ends } });
    }
  });
});

/** The day: quota, phases and their commands, day length, samples and kept reports (spec 1B). */
import { createRandom } from "@games/game";
import { describe, expect, it } from "vitest";
import {
  endDay as closeDay,
  dayTicks,
  foldMinute,
  quotaOf,
  reportOf,
  TICKS_PER_MINUTE,
} from "./day";
import { game } from "./game";
import { pitCentre } from "./gen";
import { normaliseConfig, parseAction } from "./parse";
import { spawnOf } from "./sync";
import { createRig, type Rig } from "./testing";
import { MONEY_MAX, TUNING } from "./tuning";
import type { Action, Config, DaySamples, Difficulty, Phase } from "./types";
import { locate, tileAt } from "./world";

const C = pitCentre(128);
const SHORT: Config = { dayMinutes: 10 };

function must<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw new Error("missing");
  return v;
}

const goneCtx = (rig: Rig) => ({
  tick: 1,
  random: createRandom(1),
  seats: rig.ids,
  emit: () => {},
  owner: rig.owner,
  keep: () => {},
  world: rig.world,
});

const lengthOf = (rig: Rig): number => dayTicks(rig.state.settings.dayMinutes);

/** Plays a day to its end (the phase changes on the last tick). */
const endDay = (rig: Rig, controls: Parameters<Rig["run"]>[1] = []) => {
  rig.run(lengthOf(rig) - rig.state.dayTick, controls);
};

describe("quota (d90, d102, d148)", () => {
  const table: Record<Difficulty, number[]> = {
    easy: [10000, 11000, 12100, 13310, 14641, 16105, 17716, 19487, 21436, 23579],
    normal: [10000, 12000, 14400, 17280, 20736, 24883, 29860, 35832, 42998, 51598],
    hard: [10000, 13000, 16900, 21970, 28561, 37129, 48268, 62749, 81573, 106045],
  };
  for (const difficulty of ["easy", "normal", "hard"] as const) {
    it(`days 1 to 10 on ${difficulty}, whole numbers rounded half up`, () => {
      expect(Array.from({ length: 10 }, (_, i) => quotaOf(i + 1, difficulty))).toEqual(
        table[difficulty],
      );
    });
  }

  it("stops at MONEY_MAX", () => {
    expect(quotaOf(2000, "hard")).toBe(MONEY_MAX);
    expect(quotaOf(200, "normal")).toBeLessThanOrEqual(MONEY_MAX);
  });

  it("setup uses the difficulty of the config", () => {
    expect(createRig(1, { config: { difficulty: "hard" } }).state.quota).toBe(10000);
    expect(createRig(1).state.day).toBe(1);
  });
});

describe("day clock and phases", () => {
  it("counts only while the phase is day, and ends the day on the last tick", () => {
    const rig = createRig(1, { config: SHORT });
    rig.run(100);
    expect(rig.state.dayTick).toBe(100);
    rig.state.phase = "shift";
    rig.run(100);
    expect(rig.state.dayTick).toBe(100);
    rig.state.phase = "day";
    rig.run(lengthOf(rig) - 101);
    expect(rig.state.phase).toBe("day");
    rig.run(1);
    expect(rig.state.phase).toBe("over");
    expect(rig.state.dayTick).toBe(lengthOf(rig));
  });

  it("with earned >= quota the day ends in a shift, otherwise in over (d4)", () => {
    const hit = createRig(1, { config: SHORT });
    hit.state.earned = hit.state.quota;
    endDay(hit);
    expect(hit.state.phase).toBe("shift");
    const miss = createRig(1, { config: SHORT });
    miss.state.earned = miss.state.quota - 1;
    endDay(miss);
    expect(miss.state.phase).toBe("over");
    const e = miss.events.filter((x) => x.t === "day");
    expect(e.at(-1)).toMatchObject({ t: "day", phase: "over", day: 1, started: false });
  });

  it("ignores controls and moves nothing outside the day", () => {
    const rig = createRig(1, { config: SHORT });
    endDay(rig);
    const x = must(rig.state.players.p0).x;
    rig.run(30, [{ x: 1, y: 0 }]);
    expect(must(rig.state.players.p0).x).toBe(x);
  });

  const accepted: Record<Phase, Record<string, Action>> = {
    day: {
      work: { type: "work", x: 0, y: 0 },
      craft: { type: "craft", recipe: "plank", n: 1 },
      cancelCraft: { type: "cancelCraft" },
      move: { type: "move", from: 0, to: 1 },
      place: { type: "place", slot: 0, item: "belt", x: C - 6, y: C + 4, rot: 0 },
      remove: { type: "remove", x: C - 6, y: C + 4 },
      sell: { type: "sell", slot: 0 },
      setDayLength: { type: "setDayLength", minutes: 20 },
    },
    shift: {
      continueDay: { type: "continueDay" },
      setDayLength: { type: "setDayLength", minutes: 20 },
    },
    over: { finish: { type: "finish" } },
  };
  const every: Action[] = [
    ...Object.values(accepted.day),
    { type: "continueDay" },
    { type: "finish" },
  ];

  for (const phase of ["day", "shift", "over"] as const) {
    it(`phase ${phase}: takes exactly its commands (the rest is "The day is over.")`, () => {
      for (const action of every) {
        const rig = createRig(2, { config: SHORT });
        rig.state.phase = phase;
        rig.place(0, C - 4.5, C + 4.5);
        const takes = Object.values(accepted[phase]).some((a) => a.type === action.type);
        let error = "";
        try {
          rig.act(0, action); // seat 0 is the owner
        } catch (e) {
          error = (e as Error).message;
        }
        if (takes) expect(error, `${phase} ${action.type}`).not.toBe("The day is over.");
        else expect(error, `${phase} ${action.type}`).toBe("The day is over.");
      }
    });
  }

  it("a guest sending an owner command is refused: Only the owner can do that.", () => {
    for (const [phase, action] of [
      ["day", { type: "setDayLength", minutes: 20 }],
      ["shift", { type: "continueDay" }],
      ["shift", { type: "setDayLength", minutes: 20 }],
      ["over", { type: "finish" }],
    ] as const) {
      const rig = createRig(2, { config: SHORT });
      rig.state.phase = phase;
      expect(() => rig.act(1, action)).toThrow("Only the owner can do that.");
      expect(() => rig.act(0, action)).not.toThrow();
    }
  });

  it("the owner is whoever the host last heard of", () => {
    const rig = createRig(2, { config: SHORT });
    rig.state.phase = "shift";
    rig.owner = rig.ids[1] ?? null;
    expect(() => rig.act(0, { type: "continueDay" })).toThrow("Only the owner can do that.");
    expect(() => rig.act(1, { type: "continueDay" })).not.toThrow();
    rig.owner = null;
    rig.state.phase = "shift";
    expect(() => rig.act(1, { type: "continueDay" })).toThrow("Only the owner can do that.");
  });

  it("result stays null at day end, also in over; finish and the owner leaving end the round", () => {
    const rig = createRig(2, { config: SHORT });
    endDay(rig);
    expect(rig.state.phase).toBe("over");
    expect(game.result(rig.head)).toBeNull();
    // A guest leaving does not end it; the owner leaving does.
    game.playerGone(rig.head, rig.scratch, must(rig.ids[1]), goneCtx(rig));
    expect(game.result(rig.head)).toBeNull();
    game.playerGone(rig.head, rig.scratch, must(rig.ids[0]), goneCtx(rig));
    expect(game.result(rig.head)).toEqual({ winner: null, placements: rig.ids });

    const b = createRig(2, { config: SHORT });
    endDay(b);
    b.act(0, { type: "finish" });
    expect(game.result(b.head)).toEqual({ winner: null, placements: b.ids });
  });

  it("the owner leaving in a successful shift does not end the round", () => {
    const rig = createRig(2, { config: SHORT });
    rig.state.earned = rig.state.quota;
    endDay(rig);
    expect(rig.state.phase).toBe("shift");
    game.playerGone(rig.head, rig.scratch, must(rig.ids[0]), goneCtx(rig));
    expect(game.result(rig.head)).toBeNull();
  });

  it("continueDay: day + 1, earned 0, the new quota, new prices, samples reset, phase day", () => {
    const rig = createRig(2, { config: { dayMinutes: 10, difficulty: "easy" } });
    rig.state.money = 5000;
    rig.state.earned = 10000;
    endDay(rig);
    expect(rig.state.phase).toBe("shift");
    rig.act(0, { type: "continueDay" });
    const s = rig.state;
    expect(s).toMatchObject({
      day: 2,
      dayTick: 0,
      earned: 0,
      quota: 11000,
      phase: "day",
      money: 5000,
    });
    expect(s.samples).toMatchObject({ minute: 0, startMoney: 5000, money: [], players: {} });
    expect(s.prices["iron-plate"]).toBe(400);
    expect(rig.events.filter((e) => e.t === "day").at(-1)).toMatchObject({
      day: 2,
      phase: "day",
      quota: 11000,
      money: 5000,
      started: true,
    });
    // A second Continue in phase day is refused.
    expect(() => rig.act(0, { type: "continueDay" })).toThrow("The day is over.");
  });

  it("day length change applies only from the next day", () => {
    const rig = createRig(1, { config: SHORT });
    rig.act(0, { type: "setDayLength", minutes: 20 });
    expect(rig.state.settings.dayMinutes).toBe(10);
    expect(rig.state.nextDayMinutes).toBe(20);
    expect(() => rig.act(0, { type: "setDayLength", minutes: 25 })).toThrow(
      "That is not a day length.",
    );
    rig.state.earned = rig.state.quota;
    endDay(rig);
    expect(rig.state.phase).toBe("shift");
    rig.act(0, { type: "setDayLength", minutes: 45 }); // also in the shift
    rig.act(0, { type: "continueDay" });
    expect(rig.state.settings.dayMinutes).toBe(45);
    expect(rig.state.nextDayMinutes).toBe(45);
    rig.run(10 * TICKS_PER_MINUTE);
    expect(rig.state.phase).toBe("day"); // the day is 45 minutes now
  });

  it("parses every new action and rejects bad shapes", () => {
    expect(parseAction({ type: "place", slot: 2, item: "mine", x: 5, y: 6, rot: 3 })).toEqual({
      type: "place",
      slot: 2,
      item: "mine",
      x: 5,
      y: 6,
      rot: 3,
    });
    const at = { slot: 2, x: 5, y: 6, rot: 0 };
    expect(() => parseAction({ type: "place", ...at, item: "belt", rot: 4 })).toThrow();
    expect(() => parseAction({ type: "place", ...at, item: "belt", slot: -1 })).toThrow();
    expect(() => parseAction({ type: "place", ...at })).toThrow("not something you can build");
    expect(() => parseAction({ type: "place", ...at, item: "plank" })).toThrow();
    expect(parseAction({ type: "remove", x: 1, y: 2 })).toEqual({ type: "remove", x: 1, y: 2 });
    expect(parseAction({ type: "sell", slot: 0 })).toEqual({ type: "sell", slot: 0 });
    expect(parseAction({ type: "continueDay" })).toEqual({ type: "continueDay" });
    expect(parseAction({ type: "finish" })).toEqual({ type: "finish" });
    expect(parseAction({ type: "setDayLength", minutes: 30 })).toEqual({
      type: "setDayLength",
      minutes: 30,
    });
    expect(() => parseAction({ type: "setDayLength", minutes: "30" })).toThrow();
  });
});

describe("samples (d135)", () => {
  it("one money point per minute, starting from startMoney, the last minute included", () => {
    const rig = createRig(1, { config: SHORT });
    rig.state.money = 700;
    rig.state.samples.startMoney = 700;
    for (let m = 1; m <= 10; m++) {
      rig.state.money = 700 + m * 100;
      toMinuteFor(rig, m);
      expect(rig.state.samples.money).toHaveLength(m);
    }
    expect(rig.state.samples.minute).toBe(10);
    expect(rig.state.samples.money.at(-1)).toBe(1700);
    expect(rig.state.phase).toBe("over"); // the last partial minute was folded before the phase changed
    expect(rig.events.some((e) => (e.t as string) === "samples")).toBe(false); // no samples event (2C)
  });

  it("each action kind counts once and nothing else counts", () => {
    const rig = createRig(1, { config: SHORT });
    const act = () => must(rig.state.samples.cur.p0).act;
    // A hand craft: 2 planks are 1 action, counted when it is done; cancelled counts nothing.
    rig.give(0, "wood", 2);
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    expect(act()).toBe(0);
    rig.run(20);
    expect(act()).toBe(1);
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    rig.act(0, { type: "cancelCraft" });
    rig.run(40);
    expect(act()).toBe(1);
    // Items moved, sold: nothing.
    rig.place(0, C - 4.5, C + 4.5);
    rig.act(0, { type: "move", from: 0, to: 3 });
    rig.act(0, { type: "sell", slot: 3 });
    expect(act()).toBe(1);
    // A building placed and removed: 1 each; a line of 5 belts is 5.
    rig.give(0, "belt", 6);
    for (let i = 0; i < 5; i++)
      rig.act(0, { type: "place", slot: 0, item: "belt", x: C - 8 + i, y: C + 4, rot: 0 });
    expect(act()).toBe(6);
    rig.act(0, { type: "remove", x: C - 8, y: C + 4 });
    expect(act()).toBe(7);
    // Hand mining: one ore.
    const ore = must(rig.find((t) => t.ore !== null));
    rig.place(0, ore.x + 0.5, ore.y + 1.5);
    rig.act(0, { type: "work", x: ore.x, y: ore.y });
    rig.run(TUNING.handMineSeconds * 30);
    expect(act()).toBe(8);
    // A tree: one.
    const tree = must(rig.find((t) => t.tree));
    rig.place(0, tree.x + 0.5, tree.y + 1.5);
    rig.act(0, { type: "work", x: tree.x, y: tree.y });
    rig.run(40);
    expect(act()).toBe(9);
  });

  it("walking 10 tiles adds 10; the part of a tile under a whole one carries over", () => {
    const rig = createRig(1, { config: SHORT });
    const x0 = spawnOf(128, 0).x;
    rig.run(34, [{ x: -1, y: 0 }]); // 34 ticks at 8.9 tiles a second: a little over 10 tiles
    expect(x0 - must(rig.state.players.p0).x).toBeGreaterThan(9.9);
    toMinuteFor(rig, 1);
    expect(must(rig.state.samples.players.p0).walk).toEqual([10]);
    expect(must(rig.state.samples.cur.p0).walk).toBeLessThan(100);
  });

  it("0.6 tile in two minutes in a row adds 0 then 1", () => {
    const rig = createRig(1, { config: SHORT });
    rig.state.samples.cur.p0 = { act: 0, walk: 60 };
    toMinuteFor(rig, 1);
    expect(must(rig.state.samples.players.p0).walk).toEqual([0]);
    expect(must(rig.state.samples.cur.p0).walk).toBe(60);
    rig.state.samples.cur.p0 = { act: 0, walk: must(rig.state.samples.cur.p0).walk + 60 };
    toMinuteFor(rig, 2);
    expect(must(rig.state.samples.players.p0).walk).toEqual([0, 1]);
    expect(must(rig.state.samples.cur.p0).walk).toBe(20);
  });

  it("a player who drops and reconnects keeps their row and gets zeros for the minutes away", () => {
    const rig = createRig(2, { config: SHORT });
    rig.state.samples.cur.p0 = { act: 4, walk: 0 };
    toMinuteFor(rig, 1);
    rig.connected[0] = false;
    toMinuteFor(rig, 2);
    toMinuteFor(rig, 3);
    expect(must(rig.state.samples.players.p0).act).toEqual([4]); // the row stopped there
    expect(must(rig.state.samples.players.p1).act).toEqual([0, 0, 0]);
    rig.connected[0] = true;
    rig.state.samples.cur.p0 = { act: 7, walk: 0 };
    toMinuteFor(rig, 4);
    expect(must(rig.state.samples.players.p0)).toEqual({
      from: 0,
      act: [4, 0, 0, 7],
      walk: [0, 0, 0, 0],
    });
  });

  it("a counter stops at 9,999 actions a minute", () => {
    const rig = createRig(1, { config: SHORT });
    rig.state.samples.cur.p0 = { act: TUNING.actPerMinuteMax - 1, walk: 0 };
    rig.give(0, "wood", 4);
    for (let i = 0; i < 3; i++) rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    rig.run(60);
    expect(must(rig.state.samples.cur.p0).act).toBe(TUNING.actPerMinuteMax);
  });

  it("a 60-minute day with 20 players encodes to under 22 KB", () => {
    const s: DaySamples = {
      minute: 0,
      startMoney: MONEY_MAX,
      money: [],
      players: {},
      cur: {},
    };
    const ids = Array.from({ length: 20 }, (_, i) => `p${String(i).padStart(10, "0")}`);
    for (const id of ids) s.cur[id] = { act: 9999, walk: 53499 };
    for (let m = 0; m < 60; m++) {
      foldMinute(
        s,
        MONEY_MAX,
        ids.map((p) => ({ p, act: 9999, walk: 534 })),
      );
    }
    expect(JSON.stringify(s).length).toBeLessThan(22_000);
  });
});

/** Runs to the end of minute `m` (1-based) of the rig's day. */
function toMinuteFor(rig: Rig, m: number): void {
  rig.run(m * TICKS_PER_MINUTE - rig.state.dayTick);
}

describe("world seed and lobby settings (d160, d130)", () => {
  it("takes seeds up to 4,294,967,295, remembers a typed one and drops bad values", () => {
    expect(normaliseConfig({ seed: 4_294_967_295, seedTyped: true })).toEqual({
      seed: 4_294_967_295,
      seedTyped: true,
    });
    expect(normaliseConfig({ seed: 12, seedTyped: "yes" })).toEqual({ seed: 12 });
    expect(normaliseConfig({ difficulty: "hard", dayMinutes: 45 })).toEqual({
      difficulty: "hard",
      dayMinutes: 45,
    });
    expect(normaliseConfig({ difficulty: "brutal", dayMinutes: 25 })).toEqual({});
  });

  it("setup with the same config gives the same world, another seed another one", () => {
    const make = (seed: number) => createRig(2, { seed }).state;
    expect(JSON.stringify(make(5))).toBe(JSON.stringify(make(5)));
    expect(make(5).seed).not.toBe(make(6).seed);
    const s = createRig(1, { config: { difficulty: "easy", dayMinutes: 60 } }).state;
    expect(s.settings).toMatchObject({ difficulty: "easy", dayMinutes: 60 });
    expect(s.nextDayMinutes).toBe(60);
    expect(s.quota).toBe(10000);
  });
});

describe("day reports (2C: built at the day's end, kept in the world)", () => {
  it("setup writes every seat's name into names", () => {
    const rig = createRig(3);
    expect(rig.state.names).toEqual({ p0: "p0", p1: "p1", p2: "p2" });
  });

  it("day end builds the report into the world and raises reportId; continueDay deletes none", () => {
    const rig = createRig(2, { config: SHORT });
    rig.state.earned = rig.state.quota;
    rig.state.money = 12345;
    rig.state.samples.cur.p0 = { act: 2, walk: 100 };
    expect(rig.head).toMatchObject({ reportId: 0, reportFirst: 1 });
    endDay(rig);
    expect(rig.head).toMatchObject({ reportId: 1, reportFirst: 1 });
    expect(Object.keys(rig.world.reports)).toEqual(["1"]);
    const before = structuredClone(rig.state.samples);
    const kept = { key: "day:1", value: JSON.parse(rig.world.reports["1"] as string) };
    rig.act(0, { type: "continueDay" });
    expect(Object.keys(rig.world.reports)).toEqual(["1"]);
    expect(kept.key).toBe("day:1");
    expect(kept.value).toEqual({
      id: 1,
      day: 1,
      startMoney: 0,
      quota: 10000,
      money: before.money,
      rows: Object.keys(before.players).map((p) => ({
        p,
        name: p,
        from: must(before.players[p]).from,
        act: must(before.players[p]).act,
        walk: must(before.players[p]).walk,
      })),
    });
    expect(Object.keys(kept.value as object).sort()).toEqual(
      ["day", "id", "money", "quota", "rows", "startMoney"].sort(),
    );
    expect(rig.state.samples.minute).toBe(0);
    expect(JSON.stringify(rig.head)).not.toContain("rows"); // the head holds no report
  });

  it("a run of 40 days keeps 40 whole reports, each equal to its day's samples", {
    timeout: 30_000,
  }, () => {
    const rig = createRig(2, { config: SHORT });
    const seen: ReturnType<typeof reportOf>[] = [];
    for (let day = 1; day <= 40; day++) {
      rig.state.earned = rig.state.quota;
      rig.state.money += 100 * day;
      rig.state.samples.cur.p0 = { act: day, walk: 0 };
      // Only the last minute of each day is played (40 whole days are 480,000 rules ticks, 5 s on a
      // busy machine); the full day's samples are checked in the tests above.
      rig.state.dayTick = lengthOf(rig) - TICKS_PER_MINUTE;
      endDay(rig);
      seen.push(reportOf(rig.head, rig.world));
      expect(rig.state.samples.minute).toBe(1); // one day in the samples, never more
      rig.act(0, { type: "continueDay" });
    }
    expect(Object.keys(rig.world.reports)).toEqual(
      Array.from({ length: 40 }, (_, i) => String(i + 1)),
    );
    expect(rig.head).toMatchObject({ reportId: 40, reportFirst: 1 });
    for (const [i, s] of seen.entries()) {
      expect(JSON.parse(rig.world.reports[String(i + 1)] as string)).toEqual(s);
    }
    expect(must(seen[39]).quota).toBe(quotaOf(40, "normal"));
  });

  it("the last day of a failed run has its report too, and there is no continue", () => {
    const rig = createRig(1, { config: SHORT });
    endDay(rig);
    expect(rig.state.phase).toBe("over");
    expect(() => rig.act(0, { type: "continueDay" })).toThrow("The day is over.");
    expect(rig.head).toMatchObject({ reportId: 1, reportFirst: 1 });
    expect(Object.keys(rig.world.reports)).toEqual(["1"]);
    expect(rig.state.samples.minute).toBe(10);
  });

  it("the worst report, 20 players for 60 minutes at the widest names and counters, is at most 17,000 bytes", () => {
    const rig = createRig(1, { config: { dayMinutes: 60 } });
    // Ids of 9 characters; names of 32 control characters, each escaped to 6 bytes (194 in all).
    const ids = Array.from({ length: 20 }, (_, i) => `p${String(i).padStart(8, "0")}`);
    for (const id of ids) rig.head.names[id] = "\u0001".repeat(32);
    const wide = 10 ** 15; // 16 digits
    rig.head.day = wide;
    rig.head.quota = wide;
    rig.head.reportId = wide - 1;
    rig.world.samples.startMoney = wide;
    for (let m = 0; m < 60; m++) {
      foldMinute(
        rig.world.samples,
        wide,
        ids.map((p) => ({ p, act: 9999, walk: 999 })),
      );
    }
    closeDay(rig.head, rig.world);
    const text = rig.world.reports[String(wide)] as string;
    const bytes = new TextEncoder().encode(text).length;
    expect(bytes).toBeGreaterThan(16_800);
    expect(bytes).toBeLessThanOrEqual(17_000);
  });
});

describe("place and remove", () => {
  /** Seat 0 stands at a free tile near the pit with belts in slot 0. */
  const ready = (): Rig => {
    const rig = createRig(2, { config: SHORT });
    rig.place(0, C - 4.5, C + 4.5);
    rig.give(0, "belt", 3);
    return rig;
  };
  const place = (rig: Rig, x: number, y: number, slot = 0, rot: 0 | 1 | 2 | 3 = 0) =>
    rig.act(0, { type: "place", slot, item: "belt", x, y, rot });

  it("refuses a slot that no longer holds the building it was sent for", () => {
    const rig = ready();
    rig.give(0, "mine", 1);
    // Slot 0 holds belts; the action says it expects a mine there.
    expect(() =>
      rig.act(0, { type: "place", slot: 0, item: "mine", x: C - 6, y: C + 4, rot: 0 }),
    ).toThrow("That slot changed.");
    expect(must(rig.state.players.p0).inv[0]).toEqual({ item: "belt", n: 3 });
    expect(rig.beltAt(C - 6, C + 4)).toBeUndefined();
  });

  it("places a belt: the item leaves the slot and the building is written and announced", () => {
    const rig = ready();
    const events = place(rig, C - 6, C + 4);
    expect(must(rig.state.players.p0).inv[0]).toEqual({ item: "belt", n: 2 });
    const { key, index } = locate(C - 6, C + 4);
    expect(rig.state.chunks[key]?.b?.[index]).toEqual({
      id: 1,
      kind: "belt",
      x: C - 6,
      y: C + 4,
      rot: 0,
      by: "p0",
    });
    expect(rig.beltAt(C - 6, C + 4)).toEqual({ q: [] });
    expect(events).toEqual([]); // the building reaches a seat only in its area (2C)
    expect(rig.state.nextId).toBe(2);
  });

  it("takes the item from any slot that holds it", () => {
    const rig = ready();
    rig.act(0, { type: "move", from: 0, to: 7 });
    place(rig, C - 6, C + 4, 7);
    expect(must(rig.state.players.p0).inv[7]).toEqual({ item: "belt", n: 2 });
    expect(() => place(rig, C - 7, C + 4, 0)).toThrow("Nothing in that slot.");
    rig.give(0, "plank", 1);
    expect(() => place(rig, C - 7, C + 4, 0)).toThrow("That is not something you can build.");
  });

  it("refuses too far, outside the map, the pit, a building, water, a tree, a mine without ore", () => {
    const rig = ready();
    expect(() => place(rig, C - 4 - 8, C + 4)).toThrow("Too far away.");
    rig.place(0, 0.5, 0.5);
    expect(() => place(rig, -1, 0)).toThrow(); // off the map: not a tile for the parser, a refusal here
    rig.place(0, C - 4.5, C + 4.5);
    expect(() => place(rig, C - 1, C)).toThrow("You cannot build there.");
    place(rig, C - 6, C + 4);
    // A belt onto a belt of the same way is accepted and changes nothing (d219); onto any other building it is refused.
    expect(() => place(rig, C - 6, C + 4)).not.toThrow();
    expect(must(rig.state.players.p0).inv[0]).toEqual({ item: "belt", n: 2 });
    const tree = must(rig.find((t) => t.tree));
    rig.place(0, tree.x + 0.5, tree.y + 1.5);
    expect(() => place(rig, tree.x, tree.y)).toThrow("You cannot build there.");
    const water = must(rig.find((t) => t.ground !== 0));
    rig.place(0, water.x + 0.5, water.y + 0.5);
    expect(() => place(rig, water.x, water.y)).toThrow("You cannot build there.");
    // A mine in the clear start area covers no ore.
    rig.give(0, "mine", 1);
    rig.place(0, C - 4.5, C + 4.5);
    expect(() =>
      rig.act(0, { type: "place", slot: 1, item: "mine", x: C - 8, y: C + 6, rot: 0 }),
    ).toThrow("A mine must cover some ore.");
    // Nothing changed.
    expect(must(rig.state.players.p0).inv[0]).toEqual({ item: "belt", n: 2 });
  });

  it("a mine on ore: placed, writes its taken entries and keeps the player out of its tiles", () => {
    const rig = createRig(1, { config: SHORT });
    const spot = must(rig.mineSpot());
    rig.give(0, "mine", 1);
    rig.place(0, spot.x + 0.5, spot.y + 0.5); // standing on it
    expect(() =>
      rig.act(0, { type: "place", slot: 0, item: "mine", x: spot.x, y: spot.y, rot: 1 }),
    ).toThrow("Someone is standing there.");
    rig.place(0, spot.x - 1.5, spot.y + 0.5);
    const events = rig.act(0, {
      type: "place",
      slot: 0,
      item: "mine",
      x: spot.x,
      y: spot.y,
      rot: 1,
    });
    const { key, index } = locate(spot.x, spot.y);
    expect(rig.state.chunks[key]?.mine?.[index]).toEqual({
      held: null,
      t: 0,
      ore: "iron-ore", // the kind under most of its tiles
    });
    expect(events).toEqual([]);
    // Every covered ore tile has a taken entry (so the mine's mining never grows the state).
    for (const [dx, dy] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ] as const) {
      if (tileAt(rig.state, spot.x + dx, spot.y + dy).ore === null) continue;
      const at = locate(spot.x + dx, spot.y + dy);
      expect(rig.state.chunks[at.key]?.taken?.[at.index]).toBeDefined();
    }
  });

  it("a player cannot walk through a mine but can through a belt", () => {
    const rig = createRig(1);
    rig.put("mine", C - 8, C + 4, 0);
    rig.put("belt", C - 6, C + 4, 0);
    rig.place(0, C - 10 + 0.5, C + 4.5);
    rig.run(120, [{ x: 1, y: 0 }]);
    expect(must(rig.state.players.p0).x).toBeLessThanOrEqual(C - 8 - TUNING.playerHalf);
  });

  it("removes a building: the item and the belt's contents come back; anyone can remove", () => {
    const rig = ready();
    place(rig, C - 6, C + 4);
    rig.fill(C - 6, C + 4, [
      ["iron-ore", 2],
      ["coal", 1],
    ]);
    rig.place(1, C - 5.5, C + 4.5);
    rig.act(1, { type: "remove", x: C - 6, y: C + 4 });
    const inv = must(rig.state.players.p1).inv;
    expect(inv.filter(Boolean)).toEqual([
      { item: "belt", n: 1 },
      { item: "iron-ore", n: 2 },
      { item: "coal", n: 1 },
    ]);
    expect(rig.beltAt(C - 6, C + 4)).toBeUndefined();
    expect(rig.state.chunks).toEqual({});
    expect(rig.events).toEqual([]);
    expect(rig.state.samples.cur.p1?.act).toBe(1);
    expect(() => rig.act(1, { type: "remove", x: C - 6, y: C + 4 })).toThrow(
      "There is nothing to remove there.",
    );
  });

  it("removing a mine takes its tiles from any of them", () => {
    const rig = createRig(1);
    rig.put("mine", C + 4, C + 4, 0);
    rig.place(0, C + 3.5, C + 6.5);
    rig.act(0, { type: "remove", x: C + 5, y: C + 5 });
    expect(rig.state.chunks).toEqual({});
    expect(must(rig.state.players.p0).inv[0]).toEqual({ item: "mine", n: 1 });
  });

  it("is refused when the building item does not fit, or when its contents do not fit too", () => {
    const rig = ready();
    place(rig, C - 6, C + 4);
    const p = must(rig.state.players.p0);
    for (let i = 0; i < p.inv.length; i++) p.inv[i] = { item: "stone", n: 20 };
    expect(() => rig.act(0, { type: "remove", x: C - 6, y: C + 4 })).toThrow(
      "Your inventory has no room for that.",
    );
    expect(rig.beltAt(C - 6, C + 4)).toBeDefined();
    p.inv[14] = null; // room for the belt only
    rig.fill(C - 6, C + 4, [["coal", 3]]);
    expect(() => rig.act(0, { type: "remove", x: C - 6, y: C + 4 })).toThrow("Make room first.");
    expect(rig.beltAt(C - 6, C + 4)?.q).toHaveLength(3); // nothing changed
    expect(p.inv[14]).toBeNull();
    p.inv[13] = null; // room for the belt and its coal
    rig.act(0, { type: "remove", x: C - 6, y: C + 4 });
    expect(p.inv[13]).toEqual({ item: "belt", n: 1 });
    expect(p.inv[14]).toEqual({ item: "coal", n: 3 });
    expect(rig.beltAt(C - 6, C + 4)).toBeUndefined();
  });

  it("refuses a removal from too far away", () => {
    const rig = ready();
    place(rig, C - 6, C + 4);
    rig.place(0, C + 8.5, C + 8.5);
    expect(() => rig.act(0, { type: "remove", x: C - 6, y: C + 4 })).toThrow("Too far away.");
  });
});

/** Bots: the seats they fill, the start rule, betting and the rush (the rules plumbing, not the brain). */
import { GameError, MAX_REJECTS } from "@games/game";
import { MAX_SAVE_BYTES, MAX_SEATS } from "@games/realtime";
import { realtimeCommitMessage, realtimeWireBytes } from "@games/realtime/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { game } from "./game";
import { stepBots } from "./rules/bot/brain";
import { isBotId } from "./rules/bot/names";
import { PERSONALITIES } from "./rules/bot/types";
import { maxHpOfSeat } from "./rules/config";
import { parseAction } from "./rules/parse";
import { BET_S, backersOf, RUSH_LID, RUSH_MAX_S } from "./rules/round";
import { applyEventTo } from "./rules/sync";
import { type Config, type Event, KIND, type Player, TICK_RATE } from "./rules/types";
import { lidAt } from "./rules/zone";
import { createRig, type Rig } from "./testing";

vi.mock("./rules/bot/brain", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./rules/bot/brain")>();
  return { ...actual, stepBots: vi.fn(actual.stepBots) };
});

function botRig(humans: number, config: Partial<Config> = {}): Rig {
  return createRig(humans, { map: "board", config: { bots: true, ...config } });
}

/** Knocks everyone in `seats` out at the next tick. */
function kill(r: Rig, seats: number[]): void {
  for (const s of seats) (r.state.players[s] as { hp: number }).hp = 0;
}

/** A brain that only holds `BotMem.c`: these tests are about the plumbing, not the bots' play. */
const holdOnly: typeof stepBots = (state) => ({
  controls: (state.bots ?? []).map((m) => ({
    x: m.c[0],
    y: m.c[1],
    aim: m.c[2],
    fire: m.c[3] === 1,
  })),
  actions: [],
});

/** Runs the tests of a block with `holdOnly` as the brain. */
function withIdleBrain(): void {
  let real: typeof stepBots | undefined;
  beforeEach(() => {
    real = vi.mocked(stepBots).getMockImplementation();
    vi.mocked(stepBots).mockImplementation(holdOnly);
  });
  afterEach(() => {
    if (real) vi.mocked(stepBots).mockImplementation(real);
  });
}

const range = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => from + i);
const kinds = (events: Event[]) => events.map((e) => e.t);

describe("bot seats", () => {
  it("refuses to start with one person and no bots", () => {
    expect(() => createRig(1)).toThrow(GameError);
    expect(() => createRig(1)).toThrow("At least 2 players");
    expect(() => createRig(2)).not.toThrow();
  });

  it("fills a room of one person with 19 bots after the human seat", () => {
    const r = botRig(1);
    expect(r.state.ids).toHaveLength(20);
    expect(r.state.players).toHaveLength(20);
    expect(r.state.bots).toHaveLength(19);
    expect(r.state.ids[0]).toBe("p0");
    expect(new Set(r.state.ids).size).toBe(20);
    expect(r.state.ids.slice(1).every(isBotId)).toBe(true);
    expect(game.minPlayers).toBe(1);
  });

  it("deals every personality, evenly", () => {
    const r = botRig(1);
    const count = new Array(PERSONALITIES.length).fill(0);
    for (const b of r.state.bots ?? []) count[b.k]++;
    expect(Math.min(...count)).toBeGreaterThanOrEqual(3);
    expect(Math.max(...count)).toBeLessThanOrEqual(4);
  });

  it("fills only the empty seats", () => {
    const r = botRig(5);
    expect(r.state.ids).toHaveLength(20);
    expect(r.state.bots).toHaveLength(15);
    expect(r.state.ids.slice(0, 5)).toEqual(["p0", "p1", "p2", "p3", "p4"]);
  });

  it("a round without bots has none and is unchanged by the setting being off", () => {
    const a = createRig(3, { seed: 7 });
    const b = createRig(3, { seed: 7, config: { bots: false } });
    expect(a.state.bots).toBeUndefined();
    expect(b.state).toEqual(a.state);
  });

  it("tutorial: people get 300 health, bots the room's health", () => {
    const r = botRig(1, { tutorial: true, health: 150 });
    expect(r.state.players[0]?.hp).toBe(300);
    expect(r.state.players[1]?.hp).toBe(150);
    expect(maxHpOfSeat(r.state, 0)).toBe(300);
    expect(maxHpOfSeat(r.state, 7)).toBe(150);
  });

  it("a bot action the rules refuse does not throw out of tick", () => {
    const r = botRig(1);
    vi.mocked(stepBots).mockImplementationOnce((state) => ({
      controls: (state.bots ?? []).map(() => ({ x: 0, y: 0, aim: 0, fire: false })),
      actions: [
        [1, { type: "reload" }],
        [2, { type: "pickUp", loot: 999, slot: 0 }],
        [3, { type: "use" }],
      ],
    }));
    expect(() => r.step()).not.toThrow();
  });

  it("a bot action that throws something else than a GameError is dropped too", () => {
    const r = botRig(1);
    vi.mocked(stepBots).mockImplementationOnce((state) => ({
      controls: (state.bots ?? []).map(() => ({ x: 0, y: 0, aim: 0, fire: false })),
      actions: [
        // Not an action at all: the rules fail with a TypeError, not a GameError.
        [1, null as never],
        [2, { type: "reload" }],
      ],
    }));
    expect(() => r.step()).not.toThrow();
  });

  it("a bet seat is bounded by the number of seats", () => {
    expect(parseAction({ type: "bet", seat: MAX_SEATS - 1 })).toEqual({
      type: "bet",
      seat: MAX_SEATS - 1,
    });
    expect(() => parseAction({ type: "bet", seat: MAX_SEATS })).toThrow(GameError);
  });

  it("bot held controls move the bot like a person's", () => {
    const r = botRig(1);
    const bot = r.state.players[1];
    const m = r.state.bots?.[0];
    if (!bot || !m) throw new Error("no bot");
    r.place(1, 100, 100);
    m.c = [1, 0, 0, 0];
    for (let i = 0; i < 10; i++) vi.mocked(stepBots).mockImplementationOnce(holdOnly);
    r.run(10);
    expect(bot.x).toBeGreaterThan(100);
  });

  it("a knocked-out person who is the only one in never leaves a bot unguided", () => {
    const r = botRig(1);
    kill(r, [0]);
    expect(() => r.run(3)).not.toThrow();
  });
});

describe("betting", () => {
  withIdleBrain();

  /** One person (seat 0) and bots `alive` still in; the rest fall with the person. */
  function lastPerson(alive: number[], config: Partial<Config> = {}, humans = 1): Rig {
    const r = botRig(humans, config);
    const bots = range(humans, 20).filter((s) => !alive.includes(s));
    kill(r, [...range(0, humans), ...bots]);
    return r;
  }

  it("opens when the last person falls with two bots or more left", () => {
    const r = lastPerson([1, 2, 3]);
    const events = r.step();
    expect(events).toContainEqual({ t: "bet", until: r.tick + BET_S * TICK_RATE });
    expect(r.state.bet).toEqual({ until: r.tick + BET_S * TICK_RATE, rush: 0, picks: [-1] });
    expect(r.state.over).toBe(false);
  });

  it("does not open with one bot left: the normal winner logic crowns it", () => {
    const r = lastPerson([4]);
    const events = r.step();
    expect(r.state.bet).toBeUndefined();
    expect(events).toContainEqual({ t: "win", seat: 4 });
  });

  it("does not open while another person plays", () => {
    const r = botRig(2);
    kill(r, [0, ...range(5, 20)]);
    r.step();
    expect(r.state.bet).toBeUndefined();
    expect(r.state.over).toBe(false);
  });

  it("validates a bet", () => {
    const early = botRig(2);
    kill(early, [0]);
    early.step();
    expect(() => early.act(0, { type: "bet", seat: 5 })).toThrow("No bets open");
    const r = lastPerson([1, 2]);
    r.step();
    expect(() => r.act(0, { type: "bet", seat: 9 })).toThrow("Pick a bot");
    expect(() => r.act(0, { type: "bet", seat: 0 })).toThrow("Pick a bot");
    expect(r.act(0, { type: "bet", seat: 1 })).toEqual([{ t: "pick", seat: 0, on: 1 }]);
    // Changing the pick is allowed while open.
    expect(r.act(0, { type: "bet", seat: 2 })).toEqual([{ t: "pick", seat: 0, on: 2 }]);
    expect(r.state.bet?.picks).toEqual([2]);
  });

  it("only a knocked-out person can bet", () => {
    const r = botRig(2);
    expect(() => r.act(0, { type: "bet", seat: 5 })).toThrow("Only for people who are out");
  });

  it("closes early when every person who can vote has picked", () => {
    const r = lastPerson([2, 3, 4], {}, 2);
    r.step();
    expect(r.state.bet?.rush).toBe(0);
    r.act(0, { type: "bet", seat: 2 });
    expect(kinds(r.step())).not.toContain("rush");
    r.act(1, { type: "bet", seat: 3 });
    const events = r.step();
    expect(events).toContainEqual({ t: "rush", tick: r.tick });
    expect(r.state.bet?.rush).toBe(r.tick);
    expect(() => r.act(0, { type: "bet", seat: 2 })).toThrow("No bets open");
  });

  it("closes when the time is up", () => {
    const r = lastPerson([1, 2, 3]);
    r.step();
    const until = r.state.bet?.until as number;
    r.run(until - r.tick - 1);
    expect(r.state.bet?.rush).toBe(0);
    r.step();
    expect(r.state.bet?.rush).toBe(until);
  });

  it("resets a pick when the backed bot falls, and the bets stay open", () => {
    const r = lastPerson([1, 2, 3]);
    r.step();
    r.act(0, { type: "bet", seat: 1 });
    kill(r, [1]);
    const events = r.step();
    expect(events).toContainEqual({ t: "pick", seat: 0, on: -1 });
    expect(r.state.bet?.picks).toEqual([-1]);
    expect(r.state.bet?.rush).toBe(0);
    expect(r.act(0, { type: "bet", seat: 2 })).toHaveLength(1);
  });

  it("the rush speeds the lid up without a jump", () => {
    const r = lastPerson([1, 2, 3]);
    r.step();
    r.act(0, { type: "bet", seat: 1 });
    const before = { ...r.state.lid };
    // Pretend the lid is well under way, so there is a phase to measure.
    const start = r.tick + 1;
    const clockAt = (lid: typeof before, tick: number) =>
      ((tick - lid.at) / lid.k) * (lid.pace ?? 1);
    r.state.lid.at = start - 200 * TICK_RATE;
    const lidBefore = { ...r.state.lid };
    r.step();
    expect(r.state.bet?.rush).toBe(start);
    const after = r.state.lid;
    expect(after.k).toBeCloseTo(lidBefore.k / RUSH_LID);
    expect(clockAt(after, start)).toBeCloseTo(clockAt(lidBefore, start));
    expect(lidAt(after.r, start, 1, after.k, after.at)).toEqual(
      lidAt(lidBefore.r, start, 1, lidBefore.k, lidBefore.at),
    );
    const later = start + 10 * TICK_RATE;
    expect(clockAt(after, later) - clockAt(after, start)).toBeCloseTo(
      (RUSH_LID * 10 * TICK_RATE) / after.k / RUSH_LID,
    );
    // Same clock as the old schedule would reach RUSH_LID times later.
    expect(clockAt(after, later) - clockAt(after, start)).toBeCloseTo(
      clockAt(lidBefore, start + 10 * TICK_RATE * RUSH_LID) - clockAt(lidBefore, start),
    );
  });

  it("a guest's copy follows the rush from its events", () => {
    const host = lastPerson([1, 2, 3]);
    const guest = botRig(1);
    guest.state.lid = JSON.parse(JSON.stringify(host.state.lid));
    const events = [...host.step()];
    events.push(...host.act(0, { type: "bet", seat: 1 }));
    host.state.lid.at = host.tick - 100;
    guest.state.lid.at = host.tick - 100;
    events.push(...host.step());
    // Everyone voted: the rush starts the next tick (the only voter has picked).
    for (const e of events) applyEventTo(guest.state, e);
    expect(guest.state.bet).toEqual(host.state.bet);
    expect(guest.state.lid).toEqual(host.state.lid);
  });

  it("cuts the round off after the rush: best health wins, then damage, then seat", () => {
    const r = lastPerson([1, 2, 3], { lid: "off" });
    const [b1, b2, b3] = [1, 2, 3].map((s) => r.state.players[s] as Player) as [
      Player,
      Player,
      Player,
    ];
    b1.hp = 50;
    b2.hp = 80;
    b3.hp = 80;
    b3.dealt = 10;
    r.step();
    r.act(0, { type: "bet", seat: 3 });
    r.step();
    const rush = r.state.bet?.rush as number;
    expect(rush).toBeGreaterThan(0);
    r.run(RUSH_MAX_S * TICK_RATE - 2);
    expect(r.state.over).toBe(false);
    const events = r.run(2);
    expect(r.state.over).toBe(true);
    expect(events).toContainEqual({ t: "win", seat: 3 });
    expect([b3.place, b2.place, b1.place]).toEqual([1, 2, 3]);
    expect(backersOf(r.state)).toEqual([0]);
  });

  it("backersOf is empty for a person who backed another bot", () => {
    const r = lastPerson([1, 2], { lid: "off" });
    const [b1, b2] = [1, 2].map((s) => r.state.players[s] as Player) as [Player, Player];
    b1.hp = 90;
    b2.hp = 10;
    r.step();
    r.act(0, { type: "bet", seat: 2 });
    r.run(RUSH_MAX_S * TICK_RATE + 2);
    expect(r.state.over).toBe(true);
    expect(b1.place).toBe(1);
    expect(backersOf(r.state)).toEqual([]);
  });

  it("a person who leaves as the last one playing cannot vote, the one who fell can", () => {
    const r = botRig(2);
    // Person 0 falls in play, then person 1 leaves while still playing.
    kill(r, [0, ...range(4, 20)]);
    r.step();
    expect(r.state.bet).toBeUndefined();
    r.gone(1);
    r.step();
    expect(r.state.bet?.picks).toEqual([-1, -2]);
    expect(() => r.act(0, { type: "bet", seat: 2 })).not.toThrow();
  });

  it("a person who left while out cannot vote", () => {
    const r = botRig(2);
    kill(r, [0]);
    r.step();
    r.gone(0);
    kill(r, [1, ...range(5, 20)]);
    const events = r.step();
    expect(events).toContainEqual({ t: "bet", until: r.tick + BET_S * TICK_RATE });
    expect(r.state.bet?.picks).toEqual([-2, -1]);
    expect(() => r.act(0, { type: "bet", seat: 2 })).toThrow("You left");
    r.act(1, { type: "bet", seat: 2 });
    expect(r.step()).toContainEqual({ t: "rush", tick: r.tick });
  });

  it("a leave during open bets marks the seat and closes the bets when the rest have picked", () => {
    const r = lastPerson([2, 3, 4], {}, 2);
    r.step();
    r.act(0, { type: "bet", seat: 2 });
    expect(r.state.bet?.rush).toBe(0);
    const told = r.gone(1);
    expect(r.state.bet?.picks).toEqual([2, -2]);
    expect(told).toContainEqual({ t: "pick", seat: 1, on: -2 });
    expect(r.step()).toContainEqual({ t: "rush", tick: r.tick });
  });

  it("a guest's copy learns that a person left during the bets", () => {
    const host = lastPerson([2, 3, 4], {}, 2);
    const guest = botRig(2);
    const events = [...host.step()];
    events.push(...host.act(0, { type: "bet", seat: 2 }));
    events.push(...host.gone(1));
    for (const e of events) applyEventTo(guest.state, e);
    expect(guest.state.bet?.picks).toEqual([2, -2]);
    expect(guest.state.gone).toEqual([1]);
    expect(guest.state.bet).toEqual(host.state.bet);
  });

  it("a guest whose copy knows a leaver opens the bets with -2 for them", () => {
    const guest = botRig(2);
    guest.state.gone = [0];
    applyEventTo(guest.state, { t: "bet", until: 99 });
    expect(guest.state.bet?.picks).toEqual([-2, -1]);
  });

  it("a round without bots never gets a `gone` list", () => {
    const r = createRig(3, { map: "board" });
    r.gone(2);
    r.run(2);
    expect(r.state.gone).toBeUndefined();
    expect(r.state.bots).toBeUndefined();
  });

  it("with nobody to vote the round ends at once, best bot first", () => {
    const r = botRig(1);
    kill(r, range(4, 20));
    for (const [s, hp] of [
      [1, 40],
      [2, 90],
      [3, 90],
    ] as const) {
      (r.state.players[s] as { hp: number }).hp = hp;
    }
    (r.state.players[3] as { dealt: number }).dealt = 5;
    r.gone(0);
    const events = r.step();
    expect(r.state.over).toBe(true);
    expect(r.state.bet).toBeUndefined();
    expect(events).toContainEqual({ t: "win", seat: 3 });
    expect(r.state.players.slice(1, 4).map((p) => p.place)).toEqual([3, 2, 1]);
  });

  it("the whole thing is plain JSON", () => {
    const r = lastPerson([1, 2, 3]);
    r.step();
    r.act(0, { type: "bet", seat: 1 });
    expect(JSON.parse(JSON.stringify(r.state))).toEqual(r.state);
  });
});

describe("saves with bots", () => {
  it("1 person and 19 bots at their biggest save under 32,000 bytes", async () => {
    const r = createRig(1, {
      map: "board",
      keepLoot: true,
      config: { bots: true, loot: "plenty" },
    });
    const s = r.state;
    for (const p of s.players) {
      Object.assign(p, {
        x: 123.456,
        y: 234.567,
        aim: -2.512,
        hp: 99.9667,
        armour: 3,
        guns: [
          [4, 4],
          [3, 24],
        ],
        slot: 1,
        melee: KIND.rulebook,
        bag: true,
        heals: 6,
        ammo: 150,
        reloadAt: 10_799,
        healAt: 10_799,
        nextFire: 10_799,
        nextMelee: 10_799,
        dealt: 1234.5678,
        gliding: false,
      });
    }
    // Every optional field present, every number at its longest (what the brain stores).
    for (const b of s.bots ?? []) {
      Object.assign(b, {
        rng: 4_294_967_295,
        c: [-0.71, 0.71, -2.51, 1],
        m: 10,
        g: [123.4, 234.5, 10_799],
        h: 300,
        p: [123, 234],
        t: [19, 123.4, 234.5, 10_799, 10_799],
        n: [-2.51, 10_799, 1],
        x: [1234, 1234, 1234, 1234],
      });
    }
    const memBytes = JSON.stringify(s.bots?.[0]).length;
    console.log(`bot memory at its biggest: ${memBytes} bytes`);
    for (let i = 0; i < 200; i++)
      s.bullets.push([123.456, 234.567, -2.5123, 10_000 + i, 4, i % 20]);
    // The plenty setting's cards, topped up to the 400-card cap with the longest entries.
    s.loot.length = 0;
    for (let i = 0; i < 400; i++) s.loot.push([10_000 + i, i % 5, 123.456, 234.567, 24]);
    s.bet = { until: 10_999, rush: 10_800, picks: [19] };
    s.gone = [0];
    const save = {
      f: 1,
      round: 123_456,
      tick: 10_799,
      rng: 4_294_967_295,
      seats: s.ids,
      game: s,
      batch: 99_999,
      acts: Object.fromEntries(
        s.ids.map((id) => [id, { n: 99_999, ok: false, error: "Too far away" }]),
      ),
    };
    const size = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).length;
    const bytes = size(save);
    console.log(`1 person + 19 bots: save ${bytes} bytes`);
    expect(bytes).toBeLessThan(32_000);

    // Bullets in flight: `RULES.maxBullets` (200) is a cap nobody reaches. A gun keeps at most
    // shots/s x range/speed bullets alive (smg: 11 x 10/35 = 3.2; shotgun 1.1 x 8 pellets x 7/30 =
    // 2.1), so 20 seats firing non-stop hold about 65. The commit is measured with 80. (With the
    // full 200 it would be 34.3 KB: over the limit.)
    s.bullets.length = 80;
    // The whole commit: the session envelope too. The lobby holds 19 more people waiting for the
    // next round (the bots are not in the session's roster), with 96-byte names, and every seat has
    // the longest refusal kept.
    s.ids[0] = "p0123456789";
    const players = Array.from({ length: MAX_SEATS }, (_, i) => ({
      id: i === 0 ? "p0123456789" : `p${String(i).padStart(10, "0")}`,
      name: `${"漢".repeat(31)}${i % 2 === 0 ? "字" : "語"}`,
    }));
    const options = {
      players,
      config: { map: "board", bots: true, loot: "plenty" },
      epoch: 99_999,
      seq: 9_999_999,
      rejects: MAX_REJECTS,
      rejectText: "Not possible right now",
    };
    const message = realtimeCommitMessage(game, save as never, options);
    const commit = size(message);
    // The limit is on the frame as it goes on the wire: packed (deflate, base64).
    const wire = await realtimeWireBytes(game, save as never, options);
    console.log(`1 person + 19 bots + 19 waiting: commit ${commit} bytes raw, ${wire} on the wire`);
    expect(wire).toBeLessThan(commit);
    expect(wire).toBeLessThan(MAX_SAVE_BYTES - 1_500);
  });
});

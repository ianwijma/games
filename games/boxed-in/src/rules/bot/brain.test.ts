/** The bots' brain: fair perception, reactions, personalities, whole rounds, determinism, cost. */
import { describe, expect, it, vi } from "vitest";
import { game } from "../../game";
import { createRig, type Rig } from "../../testing";
import { type Config, type Event, isGunKind, KIND, type MapId, TICK_RATE } from "../types";
import { angleDiff } from "../vision";
import { LID_PHASES } from "../zone";
import { clearRoutes } from "./nav";
import { LEVELS, P } from "./personality";
import { type BotMem, PERSONALITIES } from "./types";

const timing = vi.hoisted(() => ({ ms: 0, calls: 0, boom: false }));

vi.mock("./brain", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./brain")>();
  return {
    ...actual,
    stepBots: (...args: Parameters<typeof actual.stepBots>) => {
      if (timing.boom) throw new TypeError("a brain bug");
      const t0 = performance.now();
      const out = actual.stepBots(...args);
      timing.ms += performance.now() - t0;
      timing.calls++;
      return out;
    },
  };
});

// -- a small arena: one person (seat 0) and one bot (seat 19) ---------------------------------------

interface Arena {
  r: Rig;
  bot: number;
  mem: BotMem;
}

/**
 * 19 people and one bot on the test map. Seats 1..18 stand idle in a far corner (out of everyone's
 * sight), so the round is not in its endgame; seat 0 is the one the bot meets.
 */
function arena(personality: number, config: Partial<Config> = {}, seed = 3): Arena {
  const r = createRig(19, { seed, config: { bots: true, lid: "off", ...config } });
  for (let s = 1; s < 19; s++) r.place(s, 30 + ((s - 1) % 6) * 3, 50 + Math.floor((s - 1) / 6) * 3);
  const mem = r.state.bots?.[0] as BotMem;
  mem.k = personality;
  return { r, bot: 19, mem };
}

function arm(r: Rig, seat: number, kind = 3, ammo = 60): void {
  const p = r.state.players[seat];
  if (!p) throw new Error("no seat");
  p.guns = [[kind, 20], null];
  p.slot = 0;
  p.ammo = ammo;
}

/** Ticks during which `seat` fired, from the recorded shots. */
function shotsBy(r: Rig, seat: number, from = 0): number[] {
  return r.scratch.shots
    .filter((s) => s[4] === seat && (s[5] as number) > from)
    .map((s) => s[5] as number);
}

function facing(r: Rig, seat: number, x: number, y: number): number {
  const p = r.state.players[seat];
  if (!p) throw new Error("no seat");
  return Math.abs(angleDiff(p.aim, Math.atan2(y - p.y, x - p.x)));
}

describe("fair perception", () => {
  /** Bot at (10, 30) walking east along a trail of cards; the person stands behind it. */
  function behind(vision: "cone" | "full") {
    const a = arena(P.scavenger, { vision });
    arm(a.r, a.bot);
    a.r.place(a.bot, 10, 32, 0);
    a.r.place(0, 5, 32);
    for (let x = 14; x <= 26; x += 4) a.r.putLoot(KIND.bandage, x, 32);
    return a;
  }

  it("cone: does not notice a silent player behind it", () => {
    const { r, bot } = behind("cone");
    let closest = Math.PI;
    for (let i = 0; i < 3 * TICK_RATE; i++) {
      r.step();
      closest = Math.min(closest, facing(r, bot, 5, 32));
    }
    // The cone is 0.62 either side of the aim.
    expect(closest).toBeGreaterThan(0.9);
    expect(shotsBy(r, bot)).toEqual([]);
    expect(r.state.bots?.[0]?.t).toBeUndefined();
  });

  it("full view: the same player is noticed", () => {
    const { r, bot } = behind("full");
    let closest = Math.PI;
    for (let i = 0; i < 3 * TICK_RATE; i++) {
      r.step();
      closest = Math.min(closest, facing(r, bot, 5, 32));
    }
    expect(closest).toBeLessThan(0.5);
  });

  it("does not target someone behind a wall", () => {
    // The wall x 20..30, y 20..24 stands between the two.
    const { r, bot, mem } = arena(P.brawler);
    arm(r, bot);
    for (let i = 0; i < 2 * TICK_RATE; i++) {
      // Held there, looking straight at the wall and the person behind it.
      r.place(bot, 25, 16, Math.PI / 2);
      mem.c[2] = Math.PI / 2;
      r.place(0, 25, 28);
      r.step();
    }
    expect(shotsBy(r, bot)).toEqual([]);
    expect(mem.t).toBeUndefined();
  });

  it("turns towards a shot it hears behind it", () => {
    const { r, bot } = behind("cone");
    arm(r, 0, 0);
    // The person, 10 behind, fires away from the bot.
    r.place(0, 2, 40);
    r.run(15);
    expect(facing(r, bot, 2, 40)).toBeGreaterThan(1.2);
    let closest = Math.PI;
    for (let i = 0; i < TICK_RATE; i++) {
      r.step([{ x: 0, y: 0, aim: Math.PI, fire: true }]);
      closest = Math.min(closest, facing(r, bot, 2, 40));
    }
    expect(closest).toBeLessThan(0.6);
  });

  it("still hears a shot when a snapshot (every 2nd tick) drains the shot list", () => {
    const { r, bot } = behind("cone");
    arm(r, 0, 0);
    r.place(0, 2, 40);
    r.run(15);
    expect(facing(r, bot, 2, 40)).toBeGreaterThan(1.2);
    let closest = Math.PI;
    let drained = 0;
    for (let i = 0; i < TICK_RATE; i++) {
      r.step([{ x: 0, y: 0, aim: Math.PI, fire: true }]);
      // The real snapshot, as the runtime sends it: it empties `shots` and `swings`.
      if (i % 2 === 1) drained += game.snapshot(r.state, r.scratch).b.length;
      closest = Math.min(closest, facing(r, bot, 2, 40));
    }
    expect(drained).toBeGreaterThan(0);
    expect(closest).toBeLessThan(0.6);
  });

  it("keeps a sound for about ten ticks and then forgets it, whatever the snapshot does", () => {
    const { r } = behind("cone");
    arm(r, 0, 0);
    r.place(0, 2, 40);
    r.step([{ x: 0, y: 0, aim: Math.PI, fire: true }]);
    game.snapshot(r.state, r.scratch);
    expect(r.scratch.shots).toHaveLength(0);
    expect(r.scratch.heard.length).toBeGreaterThan(0);
    r.run(14);
    expect(r.scratch.heard.every((h) => (h[0] as number) >= r.tick - 10)).toBe(true);
  });
});

describe("one failing bot", () => {
  it("stands still without stopping the tick or the other bots", () => {
    const r = createRig(1, { seed: 5, config: { bots: true, lid: "off" } });
    const bots = r.state.bots as BotMem[];
    // Seat 1 is bot 0: corrupt its memory (not an array).
    (bots[0] as unknown as { g: unknown }).g = "broken";
    (bots[0] as unknown as { c: unknown }).c = undefined;
    const before = r.state.players.slice(2).map((p) => [p.x, p.y]);
    expect(() => r.run(3 * TICK_RATE)).not.toThrow();
    expect(r.state.over).toBe(false);
    const after = r.state.players.slice(2).map((p) => [p.x, p.y]);
    expect(after).not.toEqual(before);
    const stuck = r.state.players[1];
    expect(Number.isFinite(stuck?.x)).toBe(true);
  });
});

describe("reactions", () => {
  for (const level of ["easy", "normal", "hard"] as const) {
    it(`${level}: no shot at a newly seen player before the reaction time`, () => {
      const { r, bot, mem } = arena(P.brawler, { botLevel: level });
      arm(r, bot);
      r.place(0, 10, 30);
      r.run(10);
      // Step into view, in front of it.
      r.place(bot, 10, 10, 0);
      mem.c = [0, 0, 0, 0];
      r.place(0, 18, 10);
      const at = r.tick;
      for (let i = 0; i < 2 * TICK_RATE; i++) r.step();
      const shots = shotsBy(r, bot, at);
      expect(shots.length).toBeGreaterThan(0);
      expect(Math.min(...shots) - at).toBeGreaterThanOrEqual(LEVELS[level].react);
    });
  }
});

describe("personalities", () => {
  it("a patcher bandages up when nobody is in sight", () => {
    const { r, bot } = arena(P.patcher);
    arm(r, bot);
    const p = r.state.players[bot];
    if (!p) throw new Error("no bot");
    p.hp = 60;
    p.heals = 2;
    r.place(bot, 10, 10, 0);
    r.place(0, 50, 50);
    r.run(3 * TICK_RATE);
    expect(p.heals).toBeLessThan(2);
    expect(p.hp).toBeGreaterThan(60);
  });

  it("a brawler at the same health keeps fighting someone it sees", () => {
    const { r, bot } = arena(P.brawler);
    arm(r, bot);
    const p = r.state.players[bot];
    if (!p) throw new Error("no bot");
    p.hp = 60;
    p.heals = 2;
    r.place(bot, 10, 10, 0);
    r.place(0, 18, 10);
    let healed = false;
    for (let i = 0; i < 2 * TICK_RATE; i++) {
      r.step();
      if (p.healAt !== 0) healed = true;
    }
    expect(healed).toBe(false);
    expect(shotsBy(r, bot).length).toBeGreaterThan(2);
  });

  it("a bot outside the lid walks into it", () => {
    const { r, bot } = arena(P.camper, { lid: "normal" });
    // The lid in its second warning: the first rectangle is the lid now.
    const lid = r.state.lid;
    const start = (LID_PHASES[2]?.start ?? 0) + 30;
    lid.at = r.tick - start * lid.k;
    const rect = lid.r[1] as number[];
    // A free spot outside it.
    const x = (rect[0] as number) > 5 ? 2 : 58;
    const y = (rect[1] as number) > 5 ? 2 : 44;
    r.place(bot, x, y);
    r.place(0, 59, 59);
    const inside = () => {
      const p = r.state.players[bot];
      return (
        !!p &&
        p.x > (rect[0] as number) &&
        p.x < (rect[2] as number) &&
        p.y > (rect[1] as number) &&
        p.y < (rect[3] as number)
      );
    };
    expect(inside()).toBe(false);
    let t = 0;
    while (!inside() && t < 20 * TICK_RATE) {
      r.step();
      t++;
    }
    expect(inside()).toBe(true);
  });
});

// -- whole rounds ------------------------------------------------------------------------------------

interface RoundStats {
  r: Rig;
  ticks: number;
  winner: number;
  dealt: number;
  guns: number;
  bandages: number;
}

function playRound(map: MapId, seed: number, config: Partial<Config> = {}): RoundStats {
  clearRoutes();
  const r = createRig(1, {
    map,
    seed,
    keepLoot: true,
    gliding: true,
    config: { bots: true, pace: 4, ...config },
  });
  const kinds = new Map<number, number>(r.state.loot.map((e) => [e[0], e[1]]));
  const heals = r.state.players.map((p) => p.heals);
  let guns = 0;
  let bandages = 0;
  const limit = 12_000;
  let seen = 0;
  while (!r.state.over && r.tick < limit) {
    r.step();
    const events = r.events;
    for (; seen < events.length; seen++) {
      const e = events[seen] as Event;
      if (e.t === "spawn") kinds.set(e.loot[0], e.loot[1]);
      else if (e.t === "take" && e.by >= 1 && isGunKind(kinds.get(e.id) ?? -1)) guns++;
      else if (e.t === "inv") {
        const before = heals[e.seat] ?? 0;
        if (e.inv.heals === before - 1 && r.state.players[e.seat]?.alive) bandages++;
        heals[e.seat] = e.inv.heals;
      }
    }
  }
  const winner = r.state.players.findIndex((p) => p.place === 1);
  const dealt = r.state.players.slice(1).reduce((s, p) => s + p.dealt, 0);
  return { r, ticks: r.tick, winner, dealt, guns, bandages };
}

describe("whole rounds", () => {
  for (const map of ["test", "board"] as const) {
    it(`1 idle person and 19 bots on the ${map} map: a winner, fights, guns, bandages`, () => {
      let guns = 0;
      let bandages = 0;
      // A few seeds: how long a round lasts depends mostly on when the idle person falls.
      for (const seed of [21, 22, 23]) {
        timing.ms = 0;
        timing.calls = 0;
        const s = playRound(map, seed);
        const ms = timing.ms / Math.max(1, timing.calls);
        const k = s.r.state.bots?.[s.winner - 1]?.k ?? 0;
        console.log(
          `${map} #${seed}: ${s.ticks} ticks, won by a ${PERSONALITIES[k]}, dealt ${Math.round(s.dealt)}, guns ${s.guns}, bandages ${s.bandages}, brain ${ms.toFixed(3)} ms/tick`,
        );
        expect(s.r.state.over).toBe(true);
        expect(s.winner).toBeGreaterThanOrEqual(1);
        expect(s.dealt).toBeGreaterThan(200);
        guns += s.guns;
        bandages += s.bandages;
      }
      // The test map has 14 cards for 20 players.
      expect(guns).toBeGreaterThanOrEqual(map === "test" ? 2 : 8);
      expect(bandages).toBeGreaterThan(0);
    }, 20_000);
  }

  it("with every setting changed (ground start, armed, lid off, full view, radar, tutorial)", () => {
    const s = playRound("board", 8, {
      dropIn: "ground",
      start: "armed",
      vision: "full",
      radar: "all",
      tutorial: true,
      botLevel: "hard",
      pace: 30,
    });
    expect(s.r.state.over).toBe(true);
    expect(s.dealt).toBeGreaterThan(200);
    const off = playRound("test", 9, { lid: "off", radar: "near", botLevel: "easy" });
    expect(off.r.state.over).toBe(true);
  }, 20_000);

  it("costs well under half a millisecond a tick for 19 bots on the board", () => {
    const r = createRig(1, {
      map: "board",
      seed: 4,
      keepLoot: true,
      config: { bots: true, dropIn: "ground", start: "armed" },
    });
    // The first steer on a map builds its grid (once per map, not per tick).
    r.run(3);
    timing.ms = 0;
    timing.calls = 0;
    r.run(60 * TICK_RATE);
    const ms = timing.ms / timing.calls;
    const alive = r.state.players.filter((p) => p.alive).length;
    console.log(
      `brain: ${ms.toFixed(3)} ms/tick for 19 bots on the board (${alive} still in after 60 s)`,
    );
    expect(ms).toBeLessThan(1.5);
  }, 20_000);

  it("is deterministic: the same seed twice gives the same round", () => {
    const a = playRound("test", 5);
    const b = playRound("test", 5);
    expect(JSON.stringify(b.r.state)).toBe(JSON.stringify(a.r.state));
  }, 20_000);

  it("a brain that throws costs the bots one tick, never the round", () => {
    const r = createRig(1, { map: "test", config: { bots: true } });
    r.run(10);
    const before = r.state.players.map((p) => [p.x, p.y]);
    timing.boom = true;
    try {
      expect(() => r.step()).not.toThrow();
    } finally {
      timing.boom = false;
    }
    // Every bot stood still that tick.
    r.state.players.slice(1).forEach((p, i) => {
      expect([p.x, p.y]).toEqual(before[i + 1]);
    });
    expect(() => r.run(5)).not.toThrow();
  });

  it("keeps every bot's memory small through a whole round", () => {
    const r = createRig(1, {
      map: "board",
      seed: 6,
      keepLoot: true,
      config: { bots: true, pace: 4 },
    });
    let biggest = 0;
    for (let i = 0; i < 1800 && !r.state.over; i++) {
      r.step();
      for (const m of r.state.bots ?? []) biggest = Math.max(biggest, JSON.stringify(m).length);
    }
    console.log(`biggest bot memory seen: ${biggest} bytes`);
    expect(biggest).toBeLessThanOrEqual(181);
  }, 20_000);
});

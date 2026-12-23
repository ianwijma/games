/**
 * Cheats travel in saves, a release takes them out: a world saved with free building, instant
 * crafts, walking through walls, a time rate or bots, loaded by a build without test tools, runs
 * with all of them normal; a build with test tools keeps them as saved. Money and items stay.
 * Straight on the simulation (the worker's code), so the seat ids of the world are the rig's.
 */
import { inProcessSimulation, type RoundState, TICK_MS } from "@games/realtime";
import { describe, expect, it } from "vitest";
import { characterCount } from "./characters";
import { GENERATOR_VERSION } from "./gen";
import { countItem } from "./inventory";
import { M } from "./messages";
import { boxFree } from "./move";
import { saves, toSave } from "./saves";
import { leaveACharacter } from "./saves.fixtures";
import { admitReason } from "./seats";
import { createRig, type Rig, trackedGame } from "./testing";
import { tools } from "./tools/host";
import { TUNING } from "./tuning";
import type { Head } from "./types";
import { isBlocked } from "./world";
import { invOf } from "./worldstate";

const CTX = { gameVersion: 16, generatorVersion: GENERATOR_VERSION };
const DEVICE = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const SEED = 7;

/** A clock that only moves when the test says so; timers fire in time order. */
function fakeClock() {
  let current = 5_000;
  let next = 1;
  const timers = new Map<number, { at: number; fn: () => void }>();
  return {
    now: () => current,
    setTimer(fn: () => void, ms: number): unknown {
      const id = next++;
      timers.set(id, { at: current + ms, fn });
      return id;
    },
    clearTimer(handle: unknown) {
      timers.delete(handle as number);
    },
    advance(ms: number) {
      const end = current + ms;
      for (;;) {
        let due: [number, { at: number; fn: () => void }] | null = null;
        for (const entry of timers)
          if (entry[1].at <= end && (!due || entry[1].at < due[1].at)) due = entry;
        if (!due) break;
        timers.delete(due[0]);
        current = Math.max(current, due[1].at);
        due[1].fn();
      }
      current = end;
    },
  };
}

/** The first seat of a rig. */
const seatOf = (rig: Rig): string => rig.head.seats[0] as string;

/** A bot as the tools make it, with items in its hands. */
function addBot(rig: Rig, id = "bot-1"): void {
  const p = rig.head.players[seatOf(rig)];
  rig.head.bots = {
    ...rig.head.bots,
    [id]: {
      x: p?.x ?? 0,
      y: p?.y ?? 0,
      face: 0,
      controls: { x: 0, y: 0 },
      job: null,
      target: null,
      wander: null,
      think: 0,
    },
  };
  invOf(rig.world, id)[0] = { item: "gear", n: 7 };
}

/** Each effect: sets it in a rig, and reads whether a loaded head has it. */
const EFFECTS: Record<string, { set: (rig: Rig) => void; on: (head: Head) => boolean }> = {
  free: {
    set: (rig) => {
      const p = rig.head.players[seatOf(rig)];
      if (p) p.free = true;
    },
    on: (head) => Object.values(head.players).some((p) => p.free === true),
  },
  instant: {
    set: (rig) => {
      const p = rig.head.players[seatOf(rig)];
      if (p) p.instant = true;
    },
    on: (head) => Object.values(head.players).some((p) => p.instant === true),
  },
  ghost: {
    set: (rig) => {
      const p = rig.head.players[seatOf(rig)];
      if (p) p.ghost = true;
    },
    on: (head) => Object.values(head.players).some((p) => p.ghost === true),
  },
  rate: {
    set: (rig) => {
      rig.head.rate = 5;
    },
    on: (head) => head.rate === 5,
  },
  bots: {
    set: (rig) => addBot(rig),
    on: (head) => Object.keys(head.bots ?? {}).length === 1,
  },
};

/**
 * `rig`'s world loaded as a run start (`own`) by a worker with or without tool code. Returns the
 * round as the worker holds it after a few seconds, and the world it runs on.
 */
function loadInto(rig: Rig, withTools: boolean) {
  const tracked = trackedGame();
  const clock = fakeClock();
  const port = inProcessSimulation(tracked.game, { clock, ...(withTools && { tools }) });
  const out: { t: string; state?: RoundState<Head> }[] = [];
  port.listen((m) => {
    out.push(m as { t: string; state?: RoundState<Head> });
    if (m.t === "save") port.post({ t: "confirmed", tick: (m.state as RoundState<Head>).tick });
  });
  // What the page hands the worker: the save as `fromSave` checked it (head and world data).
  const loaded = saves.fromSave(JSON.parse(JSON.stringify(toSave(rig.head, rig.world))), CTX);
  const round: RoundState<Head> = {
    f: 1,
    round: 1,
    tick: rig.tick,
    rng: 1,
    seats: [...rig.head.seats],
    worldEpoch: 1,
    game: structuredClone(loaded.head),
    batch: 0,
    acts: {},
  };
  port.post({
    t: "load",
    sim: 1,
    state: round,
    offset: 0,
    own: true,
    config: { seed: SEED },
    world: { seed: SEED, save: loaded.world as never },
  });
  const state = () => {
    port.post({ t: "full" });
    const full = out.filter((m) => m.t === "full").at(-1) as
      | { state: RoundState<Head> }
      | undefined;
    if (!full) throw new Error(`no full state, got ${JSON.stringify(out).slice(0, 400)}`);
    return full.state;
  };
  const run = (ms: number) => clock.advance(ms);
  return { state, head: () => state().game, world: tracked.world, run };
}

describe("a loaded world and the test tools", () => {
  for (const [name, effect] of Object.entries(EFFECTS)) {
    it(`${name}: a build with tools keeps it, a release resets it`, () => {
      const rig = createRig(2, { seed: SEED });
      effect.set(rig);
      expect(effect.on(rig.head)).toBe(true);

      const withTools = loadInto(rig, true);
      expect(effect.on(withTools.head())).toBe(true);
      withTools.run(TICK_MS * 30);
      expect(effect.on(withTools.head())).toBe(true);

      const release = loadInto(rig, false);
      expect(effect.on(release.head())).toBe(false);
      // It runs on: a few more seconds go by.
      release.run(TICK_MS * 30);
      expect(effect.on(release.head())).toBe(false);
    });
  }

  it("speed (walking x2 or x3) is reset like the other cheats", () => {
    const rig = createRig(2, { seed: SEED });
    const p = rig.head.players[seatOf(rig)];
    if (p) p.speed = 3;
    const speeds = (head: Head) => Object.values(head.players).map((q) => q.speed);
    expect(speeds(loadInto(rig, true).head())).toContain(3);
    expect(speeds(loadInto(rig, false).head()).every((s) => s === undefined)).toBe(true);
  });

  it("money and items stay in a release", () => {
    const rig = createRig(2, { seed: SEED });
    rig.give(0, "gear", 9);
    rig.head.rate = 3;
    const release = loadInto(rig, false);
    const head = release.head();
    expect(head.rate).toBeUndefined();
    expect(head.money).toBe(rig.head.money);
    const total = Object.keys(head.players).reduce(
      (n, id) => n + countItem(invOf(release.world(), id), "gear"),
      0,
    );
    expect(total).toBe(9);
  });

  it("a ghost inside a wall steps out when a release loads it", () => {
    const rig = createRig(2, { seed: SEED });
    const side = rig.head.settings.side;
    let wall: { x: number; y: number } | null = null;
    for (let y = 0; y < side && !wall; y++) {
      for (let x = 0; x < side && !wall; x++) if (isBlocked(rig.world, x, y)) wall = { x, y };
    }
    if (!wall) throw new Error("no wall in the world");
    const p = rig.head.players[seatOf(rig)];
    if (!p) throw new Error("no player");
    p.ghost = true;
    p.x = wall.x + 0.5;
    p.y = wall.y + 0.5;
    const release = loadInto(rig, false);
    for (const q of Object.values(release.head().players)) {
      expect(q.ghost).toBeUndefined();
      expect(boxFree(release.world(), q.x, q.y)).toBe(true);
    }
  });

  it("a bot's leftovers do not break a release world: it runs, saves and loads again", () => {
    const rig = createRig(2, { seed: SEED });
    addBot(rig, "bot-1");
    addBot(rig, "bot-2");
    const release = loadInto(rig, false);
    expect(release.head().bots).toBeUndefined();
    // Its items are gone with it: no inventory of a bot is left in the world.
    const world = release.world();
    expect(Object.keys(world.inv).filter((id) => id.startsWith("bot-"))).toEqual([]);
    release.run(TICK_MS * 60);
    // It saves, and the save loads again (an inventory of a missing owner would be refused).
    const data = JSON.parse(JSON.stringify(toSave(release.head(), world)));
    const loaded = saves.fromSave(data, CTX);
    expect(loaded.head.bots).toBeUndefined();
    // And loads into a release again, with the seats and their items as they were.
    expect(loaded.head.seats).toEqual(rig.head.seats);
  });

  it("a world at the character cap with a bot still refuses the 65th character", () => {
    const rig = createRig(2, { seed: SEED });
    for (let i = 0; characterCount(rig.head) < TUNING.maxCharacters; i++) {
      leaveACharacter(rig, `p${i + 2}`, `Guest ${i}`, DEVICE);
    }
    addBot(rig);
    const release = loadInto(rig, false);
    const head = release.head();
    expect(head.bots).toBeUndefined();
    expect(characterCount(head)).toBe(TUNING.maxCharacters);
    expect(admitReason(head, { id: "late", name: "Late" })).toBe(M.noRoomForCharacter);
  });
});

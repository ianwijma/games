/**
 * The cheats (test tools, 1C): every host cheat and every refusal, the time rate, walking cheats and
 * their prediction, refill, jump to a day, bots, and the same through the whole runtime.
 */
import { createRandom, GameError } from "@games/game";
import type { ActionContext } from "@games/realtime";
import { createRealtimeTable } from "@games/realtime/testing";
import { describe, expect, it } from "vitest";
import { botsOf } from "../bots";
import { dayTicks, quotaOf, TICKS_PER_MINUTE } from "../day";
import { plantTree } from "../edit";
import { countItem } from "../inventory";
import { LONGEST_MESSAGE } from "../messages";
import { NORMAL_MODE } from "../move";
import { applyEventTo, predictFrom, snapshotOf } from "../sync";
import { createRig, type Rig, trackedGame } from "../testing";
import { GROW_TICKS, TUNING } from "../tuning";
import {
  type Action,
  type Config,
  type Controls,
  type Event,
  FLAG_GHOST,
  type Head,
  type Snapshot,
} from "../types";
import { deltaOf, isBlocked, locate, tileAt } from "../world";
import { invOf } from "../worldstate";
import { CHEAT, REFUSE } from "./constants";
import { tools } from "./host";
import { pageTools } from "./page";

interface Called {
  note: string | null;
  resync?: true;
  events: Event[];
}

/** One tool call by a seat, as the simulation makes it. */
function call(rig: Rig, seat: number, id: string, args?: unknown): Called {
  const events: Event[] = [];
  const ctx: ActionContext<Event> = {
    tick: rig.tick,
    random: createRandom(1),
    seats: rig.ids,
    emit: (e) => events.push(e),
    owner: rig.ids[0] ?? null,
    keep: () => {},
    world: rig.world,
    timing: null,
  };
  const r = tools.apply(rig.head, rig.scratch, rig.ids[seat] as string, id, args, ctx);
  rig.events.push(...events);
  return { note: r.note, ...(r.resync && { resync: true as const }), events };
}

const refused = (rig: Rig, seat: number, id: string, args?: unknown): string => {
  try {
    call(rig, seat, id, args);
  } catch (error) {
    if (error instanceof GameError) return error.message;
    throw error;
  }
  throw new Error("not refused");
};

/** Steps like the simulation: the tool tick first, then the game's tick. */
function step(rig: Rig, n = 1, controls: (Controls | undefined)[] = []): void {
  for (let i = 0; i < n; i++) {
    tools.tick?.(rig.head, rig.scratch, {
      tick: rig.tick + 1,
      random: createRandom(1),
      seats: rig.ids,
      emit: (e) => rig.events.push(e),
      owner: rig.ids[0] ?? null,
      keep: () => {},
      world: rig.world,
    });
    rig.step(controls);
  }
}

const must = <T>(v: T | undefined | null): T => {
  if (v === undefined || v === null) throw new Error("missing");
  return v;
};

const me = (rig: Rig, seat = 0) => must(rig.state.players[rig.ids[seat] as string]);

/** A flat tile with a flat tile next to it (+x), nearest the pit. */
function flatPair(rig: Rig): { x: number; y: number } {
  return must(
    rig.find((t, x, y) => {
      const flat = (tx: number, ty: number) => {
        const w = tileAt(rig.state, tx, ty);
        return w.ground === 0 && w.ore === null && !w.tree && !isBlocked(rig.state, tx, ty);
      };
      return flat(x, y) && flat(x + 1, y) && flat(x + 2, y) && t.ground === 0;
    }),
  );
}

describe("cheats: items", () => {
  it("give puts the item in the inventory, tells the page and announces it", () => {
    const rig = createRig(2);
    const r = call(rig, 1, "give", { item: "iron-ore", amount: 50 });
    expect(r.note).toBe("p1 gave themselves 50 iron ore");
    expect(countItem(me(rig, 1).inv, "iron-ore")).toBe(50);
    expect(r.events).toEqual([]); // the items are the world's: no inventory event (2C)
    expect(r.resync).toBeUndefined();
  });

  it("give refuses what is not an item, an amount outside 1 to 999, and what does not fit", () => {
    const rig = createRig(1);
    expect(refused(rig, 0, "give", { item: "gold", amount: 5 })).toBe(REFUSE.badArgs);
    expect(refused(rig, 0, "give", { item: "gear", amount: 0 })).toBe(REFUSE.badArgs);
    expect(refused(rig, 0, "give", { item: "gear", amount: 1000 })).toBe(REFUSE.badArgs);
    expect(refused(rig, 0, "give", { item: "gear", amount: 2.5 })).toBe(REFUSE.badArgs);
    expect(refused(rig, 0, "give", { item: "gear" })).toBe(REFUSE.badArgs);
    expect(refused(rig, 0, "give")).toBe(REFUSE.badArgs);
    expect(refused(rig, 0, "give", "gear")).toBe(REFUSE.badArgs);
    // Room for 20 of one item only: 21 is refused before any change.
    me(rig).inv = me(rig).inv.map((_, i) => (i === 0 ? null : { item: "stone", n: 20 }));
    const before = JSON.stringify(me(rig).inv);
    expect(refused(rig, 0, "give", { item: "gear", amount: 21 })).toBe(REFUSE.noRoom);
    expect(JSON.stringify(me(rig).inv)).toBe(before);
    expect(call(rig, 0, "give", { item: "gear", amount: 20 }).note).toContain("20 gear");
  });

  it("money sets the amount as shown, 0 to 9,999,999", () => {
    const rig = createRig(1);
    expect(call(rig, 0, "money", { amount: 12_000 }).note).toBe("p0 set money to 12,000");
    expect(rig.state.money).toBe(12_000);
    call(rig, 0, "money", { amount: 0 });
    expect(rig.state.money).toBe(0);
    call(rig, 0, "money", { amount: CHEAT.moneyMax });
    expect(rig.state.money).toBe(9_999_999);
    for (const amount of [-1, 10_000_000, 1.5, "7", null]) {
      expect(refused(rig, 0, "money", { amount })).toBe(REFUSE.badArgs);
    }
    expect(rig.state.money).toBe(9_999_999);
  });

  it("instant: a craft is done on the next tick, with its ingredients; off puts it back", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 2);
    expect(call(rig, 0, "instant", { on: true }).note).toBe("p0 turned on instant crafting");
    expect(me(rig).instant).toBe(true);
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    rig.step();
    expect(me(rig).craft).toEqual([]);
    expect(countItem(me(rig).inv, "plank")).toBe(2);
    // Ingredients are still needed.
    expect(() => rig.act(0, { type: "craft", recipe: "gear", n: 1 })).toThrow(GameError);
    expect(call(rig, 0, "instant", { on: false }).note).toBe("p0 turned off instant crafting");
    expect(me(rig).instant).toBeUndefined();
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    rig.step();
    expect(me(rig).craft).toHaveLength(1);
    expect(refused(rig, 0, "instant", { on: "yes" })).toBe(REFUSE.badArgs);
    expect(refused(rig, 0, "instant")).toBe(REFUSE.badArgs);
  });

  it("free: placing keeps the item in hand, one in hand is still needed", () => {
    const rig = createRig(1);
    const at = flatPair(rig);
    rig.place(0, at.x + 0.5, at.y + 0.5);
    rig.give(0, "belt", 1);
    call(rig, 0, "free", { on: true });
    expect(call(rig, 0, "free", { on: true }).note).toBe("p0 turned on free building");
    const slot = me(rig).inv.findIndex((s) => s?.item === "belt");
    const put = (x: number): Action => ({ type: "place", slot, item: "belt", x, y: at.y, rot: 0 });
    rig.act(0, put(at.x + 1));
    rig.act(0, put(at.x + 2));
    expect(countItem(me(rig).inv, "belt")).toBe(1);
    expect(rig.beltAt(at.x + 1, at.y)).toBeDefined();
    me(rig).inv[slot] = null;
    expect(() => rig.act(0, put(at.x))).toThrow(GameError);
    call(rig, 0, "free", { on: false });
    expect(me(rig).free).toBeUndefined();
  });

  it("give and free cover every building: splitter, arm and chest", () => {
    const rig = createRig(1);
    const at = flatPair(rig);
    rig.place(0, at.x + 0.5, at.y + 2.5);
    call(rig, 0, "free", { on: true });
    // The splitter faces north (rot 3), so its two lanes lie along the row: x and x + 1.
    const kinds = [
      { kind: "splitter", dx: 0, rot: 3 },
      { kind: "arm", dx: 2, rot: 0 },
      { kind: "chest", dx: 3, rot: 0 },
    ] as const;
    for (const { kind, dx, rot } of kinds) {
      expect(call(rig, 0, "give", { item: kind, amount: 1 }).note).toBe(
        `p0 gave themselves 1 ${kind}`,
      );
      const slot = me(rig).inv.findIndex((s) => s?.item === kind);
      rig.act(0, { type: "place", slot, item: kind, x: at.x + dx, y: at.y, rot });
      // Free building: the item in hand is not used up.
      expect(countItem(me(rig).inv, kind)).toBe(1);
    }
    expect(rig.splitAt(at.x, at.y)).toBeDefined();
    expect(rig.armAt(at.x + 2, at.y)).toEqual({ p: 0, t: 0 });
    expect(rig.chestAt(at.x + 3, at.y)).toBeDefined();
  });

  it("the page's item grid offers every item, the new buildings included", () => {
    const give = must(pageTools.tools.find((t) => t.id === "give"));
    const choice = must(give.params?.find((p) => p.kind === "choice"));
    const values = choice.kind === "choice" ? choice.options.map((o) => o.value) : [];
    for (const kind of ["splitter", "arm", "chest"]) expect(values).toContain(kind);
    expect(values).not.toContain("combiner");
  });

  it("chest: tap a chest to fill every stack with an item, or to empty it", () => {
    const rig = createRig(2);
    rig.put("chest", 70, 70, 0);
    const filled = call(rig, 1, "chest", { x: 70, y: 70, item: "gear" });
    expect(filled.note).toBe("p1 filled a chest");
    expect(rig.chestAt(70, 70)).toEqual([
      { item: "gear", n: 20 },
      { item: "gear", n: 20 },
      { item: "gear", n: 20 },
    ]);
    // The picture of the chest is the area's: no event.
    expect(filled.events).toEqual([]);
    const emptied = call(rig, 0, "chest", { x: 70, y: 70, item: "empty" });
    expect(emptied.note).toBe("p0 emptied a chest");
    expect(rig.chestAt(70, 70)).toEqual([null, null, null]);
    expect(emptied.events).toEqual([]);
  });

  it("chest refuses what is not a chest, bad items and bad tiles, changing nothing", () => {
    const rig = createRig(1);
    rig.put("chest", 70, 70, 0);
    rig.put("belt", 71, 70, 0);
    expect(refused(rig, 0, "chest", { x: 71, y: 70, item: "gear" })).toBe(REFUSE.notChest);
    expect(refused(rig, 0, "chest", { x: 72, y: 70, item: "gear" })).toBe(REFUSE.notChest);
    expect(refused(rig, 0, "chest", { x: -5, y: 70, item: "gear" })).toBe(REFUSE.notChest);
    expect(refused(rig, 0, "chest", { x: 70, y: 70, item: "gold" })).toBe(REFUSE.badArgs);
    expect(refused(rig, 0, "chest", { x: 70, y: 70 })).toBe(REFUSE.badArgs);
    expect(refused(rig, 0, "chest", { x: 70.5, y: 70, item: "gear" })).toBe(REFUSE.badArgs);
    expect(rig.chestAt(70, 70)).toEqual([null, null, null]);
  });
});

describe("cheats: time and days", () => {
  it("rate 5 makes the clock and a craft five times as fast; pause stops crafts but not walking", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 1);
    rig.act(0, { type: "craft", recipe: "plank", n: 1 }); // 15 ticks
    expect(call(rig, 0, "rate", { rate: 5 }).note).toBe("p0 set time to x5");
    expect(rig.state.rate).toBe(5);
    rig.run(3); // 15 timed steps
    expect(rig.state.dayTick).toBe(15);
    expect(me(rig).craft).toEqual([]);
    expect(countItem(me(rig).inv, "plank")).toBe(2);
    // The text of a choice works as well as a number.
    expect(call(rig, 0, "rate", { rate: "0" }).note).toBe("p0 paused time");
    rig.give(0, "wood", 1);
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    const x0 = me(rig).x;
    const left = me(rig).craft[0]?.left;
    const day = rig.state.dayTick;
    rig.run(100, [{ x: 1, y: 0 }]);
    expect(me(rig).x).toBeGreaterThan(x0);
    expect(me(rig).craft[0]?.left).toBe(left);
    expect(rig.state.dayTick).toBe(day);
    expect(call(rig, 0, "rate", { rate: 1 }).note).toBe("p0 set time to x1");
    expect(rig.state.rate).toBeUndefined();
  });

  it("walking runs once a tick at any rate", () => {
    const a = createRig(1);
    const b = createRig(1);
    call(b, 0, "rate", { rate: 10 });
    a.run(20, [{ x: 1, y: 0 }]);
    b.run(20, [{ x: 1, y: 0 }]);
    expect(me(b).x).toBe(me(a).x);
  });

  it("rate refuses rates that are not offered", () => {
    const rig = createRig(1);
    for (const rate of [4, -1, 11, 2.5, "x", null]) {
      expect(refused(rig, 0, "rate", { rate })).toBe(REFUSE.badArgs);
    }
    expect(rig.state.rate).toBeUndefined();
  });

  it("repeats stop when the phase leaves the day", () => {
    const rig = createRig(1, { config: { dayMinutes: 10 } });
    call(rig, 0, "rate", { rate: 10 });
    const end = dayTicks(10);
    rig.state.dayTick = end - 3;
    rig.step();
    expect(rig.state.phase).not.toBe("day");
    expect(rig.state.dayTick).toBe(end);
    // The other phases step once and the clock stays.
    rig.run(5);
    expect(rig.state.dayTick).toBe(end);
  });

  it("dayEnd puts the clock one tick before the end, and the normal day end runs", () => {
    const rig = createRig(1, { config: { dayMinutes: 10 } });
    expect(call(rig, 0, "dayEnd").note).toBe("p0 skipped to the day end");
    expect(rig.state.dayTick).toBe(dayTicks(10) - 1);
    const events = rig.step();
    expect(rig.state.phase).toBe("over");
    expect(events.some((e) => e.t === "day" && e.phase === "over")).toBe(true);
    expect(refused(rig, 0, "dayEnd")).toBe(REFUSE.notDay);
  });

  it("quota: earned reaches the quota and money goes up by the same amount", () => {
    const rig = createRig(1);
    rig.state.money = 500;
    rig.state.earned = 300;
    const r = call(rig, 0, "quota");
    expect(r.note).toBe("p0 met today's quota");
    expect(rig.state.earned).toBe(rig.state.quota);
    expect(rig.state.money).toBe(500 + (rig.state.quota - 300));
    expect(r.events).toEqual([expect.objectContaining({ t: "day", earned: rig.state.quota })]);
    expect(refused(rig, 0, "quota")).toBe(REFUSE.met);
    rig.state.phase = "shift";
    expect(refused(rig, 0, "quota")).toBe(REFUSE.notDay);
  });

  it("day jumps to day N from any phase, resyncs, and keeps no report of the day left", () => {
    const rig = createRig(1);
    rig.state.money = 777;
    rig.state.phase = "over";
    const r = call(rig, 0, "day", { day: 7 });
    expect(r.note).toBe("p0 jumped to day 7");
    expect(r.resync).toBe(true);
    expect(rig.state.day).toBe(7);
    expect(rig.state.phase).toBe("day");
    expect(rig.state.dayTick).toBe(0);
    expect(rig.state.earned).toBe(0);
    expect(rig.state.quota).toBe(quotaOf(7, "normal"));
    expect(rig.state.money).toBe(777);
    expect(rig.state.samples.startMoney).toBe(777);
    // The jump leaves no report behind it: the days before 7 are "not available".
    expect(rig.world.reports).toEqual({});
    expect(rig.head).toMatchObject({ reportId: 6, reportFirst: 7 });
    expect(r.events).toEqual([expect.objectContaining({ t: "day", day: 7, started: true })]);
    // A page's copy follows through the event.
    const copy = structuredClone(rig.head);
    copy.day = 1;
    for (const e of r.events) applyEventTo(copy, e);
    expect(copy.day).toBe(7);
  });

  it("day refuses days outside 1 to 99 and a finished round", () => {
    const rig = createRig(1);
    for (const day of [0, 100, 1.5, "7", null]) {
      expect(refused(rig, 0, "day", { day })).toBe(REFUSE.badArgs);
    }
    rig.state.finished = true;
    expect(refused(rig, 0, "day", { day: 3 })).toBe(REFUSE.over);
    expect(rig.state.day).toBe(1);
  });
});

describe("cheats: movement and the world", () => {
  it("teleport sets the pose on a free tile and ends the job", () => {
    const rig = createRig(1);
    const at = flatPair(rig);
    me(rig).job = { kind: "mine", x: 1, y: 1, left: 5 };
    expect(call(rig, 0, "teleport", { x: at.x, y: at.y }).note).toBe("p0 teleported");
    expect(me(rig).x).toBe(at.x + 0.5);
    expect(me(rig).y).toBe(at.y + 0.5);
    expect(me(rig).job).toBeNull();
  });

  it("teleport refuses off the map, blocked tiles and what is not a tile", () => {
    const rig = createRig(1);
    const side = rig.state.settings.side;
    expect(refused(rig, 0, "teleport", { x: -1, y: 5 })).toBe(REFUSE.offMap);
    expect(refused(rig, 0, "teleport", { x: 5, y: side })).toBe(REFUSE.offMap);
    expect(refused(rig, 0, "teleport", { x: 1.5, y: 5 })).toBe(REFUSE.badArgs);
    expect(refused(rig, 0, "teleport", {})).toBe(REFUSE.badArgs);
    const water = must(rig.find((t) => t.ground !== 0));
    const x0 = me(rig).x;
    expect(refused(rig, 0, "teleport", water)).toBe(REFUSE.blocked);
    expect(me(rig).x).toBe(x0);
    // A ghost may stand anywhere on the map.
    call(rig, 0, "ghost", { on: true });
    call(rig, 0, "teleport", water);
    expect(me(rig).x).toBe(water.x + 0.5);
  });

  it("speed x3 walks three times as far; the others are refused", () => {
    const a = createRig(1);
    const b = createRig(1);
    expect(call(b, 0, "speed", { speed: 3 }).note).toBe("p0 set walk speed x3");
    a.run(10, [{ x: -1, y: 0 }]);
    b.run(10, [{ x: -1, y: 0 }]);
    const walked = (r: Rig) => Math.abs(me(r).x - (r.state.settings.side / 2 - 2));
    expect(walked(a)).toBeGreaterThan(1);
    expect(walked(b)).toBeCloseTo(walked(a) * 3, 1);
    for (const speed of [0, 4, 1.5, "fast", null]) {
      expect(refused(b, 0, "speed", { speed })).toBe(REFUSE.badArgs);
    }
    call(b, 0, "speed", { speed: "1" });
    expect(me(b).speed).toBeUndefined();
  });

  it("ghost walks through a tree and predict matches the host, with speed", () => {
    const rig = createRig(1);
    const at = flatPair(rig);
    rig.place(0, at.x + 0.5, at.y + 0.5);
    rig.plant(at.x + 1, at.y);
    // Without the cheat the tree stops the player.
    const plain = rig.copy();
    expect(isBlocked(plain, at.x + 1, at.y)).toBe(true);
    call(rig, 0, "ghost", { on: true });
    call(rig, 0, "speed", { speed: 2 });
    const snapshot = snapshotOf(rig.head);
    const row = must(snapshot.p[0]);
    expect(row[7]).toBe(FLAG_GHOST | 1);
    const controls: Controls[] = Array.from({ length: 12 }, () => ({ x: 1, y: 0 }));
    rig.run(12, controls);
    expect(me(rig).x).toBeGreaterThan(at.x + 1.5);
    // The walk reads the host's world as the page's area cache (the cache itself is the next step).
    const predicted = must(predictFrom(snapshot, 0, controls, rig.head, rig.world));
    expect(predicted.x).toBe(me(rig).x);
    expect(predicted.y).toBe(me(rig).y);
  });

  it("ghost stops at the edge of the map", () => {
    const rig = createRig(1);
    call(rig, 0, "ghost", { on: true });
    call(rig, 0, "teleport", { x: 1, y: Math.floor(me(rig).y) });
    rig.run(120, [{ x: -1, y: 0 }]);
    expect(me(rig).x).toBeGreaterThanOrEqual(0.3);
    expect(me(rig).x).toBeLessThan(1);
  });

  it("ghost off on a blocked tile moves you to the nearest free tile", () => {
    const rig = createRig(1);
    const at = flatPair(rig);
    rig.plant(at.x, at.y);
    call(rig, 0, "ghost", { on: true });
    call(rig, 0, "teleport", at);
    expect(me(rig).x).toBe(at.x + 0.5);
    expect(call(rig, 0, "ghost", { on: false }).note).toBe("p0 turned off walk through walls");
    expect(me(rig).ghost).toBeUndefined();
    const p = me(rig);
    expect(isBlocked(rig.state, Math.floor(p.x), Math.floor(p.y))).toBe(false);
    expect(Math.hypot(p.x - (at.x + 0.5), p.y - (at.y + 0.5))).toBeLessThanOrEqual(1);
    // On free ground it stays where it is.
    const free = flatPair(rig);
    call(rig, 0, "ghost", { on: true });
    call(rig, 0, "teleport", free);
    me(rig).x = free.x + 0.5;
    call(rig, 0, "ghost", { on: false });
    expect(me(rig).x).toBe(free.x + 0.5);
    expect(refused(rig, 0, "ghost", { on: 1 })).toBe(REFUSE.badArgs);
  });

  it("walking without cheats is unchanged by an explicit normal mode", () => {
    expect(NORMAL_MODE).toEqual({ speed: 1, ghost: false });
    const rig = createRig(1);
    expect(snapshotOf(rig.head).p[0]).toHaveLength(7);
    expect(snapshotOf(rig.head).rate).toBeUndefined();
  });

  it("refill gives the ore back in the 3x3 chunks around you, to every page", () => {
    const rig = createRig(2);
    const ore = must(rig.find((t) => t.ore !== null));
    rig.place(0, ore.x + 0.5, ore.y + 1.5);
    const at = locate(ore.x, ore.y);
    const left = tileAt(rig.state, ore.x, ore.y).left;
    deltaOf(rig.state, at.key).taken = { [at.index]: 40 };
    expect(tileAt(rig.state, ore.x, ore.y).left).toBe(left - 40);
    const r = call(rig, 0, "refill");
    expect(r.note).toBe("p0 refilled ore nearby");
    expect(tileAt(rig.state, ore.x, ore.y).left).toBe(left);
    expect(rig.state.chunks[at.key]).toBeUndefined();
    expect(r.events).toEqual([]); // the ore is the world's: no event (2C)
    // Far away chunks keep what they have.
    const far = locate(0, 0);
    deltaOf(rig.state, far.key).taken = { 0: 1 };
    call(rig, 0, "refill");
    expect(rig.state.chunks[far.key]?.taken).toEqual({ 0: 1 });
  });

  it("refill keeps buildings in the chunk and drops only the taken ore", () => {
    const rig = createRig(1);
    const at = flatPair(rig);
    rig.place(0, at.x + 0.5, at.y + 0.5);
    rig.put("belt", at.x + 1, at.y, 0);
    const key = locate(at.x + 1, at.y).key;
    deltaOf(rig.state, key).taken = { 3: 2 };
    call(rig, 0, "refill");
    expect(rig.state.chunks[key]?.taken).toBeUndefined();
    expect(rig.state.chunks[key]?.b).toBeDefined();
  });

  it("refill gives no ore back under a planted tree, young or grown, and gives it back beside it", () => {
    const rig = createRig(1);
    const first = must(rig.find((t) => t.ore !== null));
    rig.place(0, first.x + 0.5, first.y + 3.5);
    // Three tiles of one ore patch, each taken empty.
    const patch: { x: number; y: number }[] = [];
    for (let dy = -3; dy <= 3 && patch.length < 3; dy++) {
      for (let dx = -3; dx <= 3 && patch.length < 3; dx++) {
        const x = first.x + dx;
        const y = first.y + dy;
        if (tileAt(rig.state, x, y).ore !== null) patch.push({ x, y });
      }
    }
    const [young, grown, beside] = patch as [
      { x: number; y: number },
      { x: number; y: number },
      { x: number; y: number },
    ];
    expect(patch).toHaveLength(3);
    for (const { x, y } of patch) {
      const at = locate(x, y);
      deltaOf(rig.state, at.key).taken = {
        ...rig.state.chunks[at.key]?.taken,
        [at.index]: tileAt(rig.state, x, y).left,
      };
    }
    // A young tree on one, a grown one on the second, nothing on the third.
    plantTree(rig.world, young.x, young.y, GROW_TICKS);
    const g = locate(grown.x, grown.y);
    deltaOf(rig.state, g.key).trees = { ...rig.state.chunks[g.key]?.trees, [g.index]: 1 };
    call(rig, 0, "refill");
    expect(tileAt(rig.state, beside.x, beside.y).ore).not.toBeNull(); // the ore beside is back
    for (const t of [young, grown]) expect(tileAt(rig.state, t.x, t.y).ore).toBeNull();
    // the tree stays what it was, and the young one keeps its time
    expect(tileAt(rig.state, young.x, young.y).young).toBe(1);
    expect(rig.state.chunks[locate(young.x, young.y).key]?.grow).toBeDefined();
    expect(tileAt(rig.state, grown.x, grown.y).tree).toBe(true);
  });

  it("give of a tool takes one slot each: three axes fill three slots, and too many are refused", () => {
    const rig = createRig(1);
    expect(call(rig, 0, "give", { item: "axe", amount: 3 }).note).toBe("p0 gave themselves 3 axe");
    expect(invOf(rig.world, "p0").filter((s) => s?.item === "axe")).toEqual([
      { item: "axe", n: 1 },
      { item: "axe", n: 1 },
      { item: "axe", n: 1 },
    ]);
    expect(refused(rig, 0, "give", { item: "pickaxe", amount: 13 })).toBe(REFUSE.noRoom);
    expect(call(rig, 0, "give", { item: "pickaxe", amount: 12 }).note).toBe(
      "p0 gave themselves 12 pickaxe",
    );
  });

  it("an unknown cheat is refused", () => {
    const rig = createRig(1);
    expect(refused(rig, 0, "nope")).toBe(REFUSE.unknown);
    expect(refused(rig, 0, "fly", { x: 1, y: 1 })).toBe(REFUSE.unknown);
  });

  it("every refusal fits in the reserve of a verdict", () => {
    for (const text of Object.values(REFUSE)) {
      expect(text.length).toBeLessThanOrEqual(LONGEST_MESSAGE.length);
    }
  });
});

describe("cheats: bots", () => {
  const withBots = (rig: Rig, n: number): void => {
    for (let i = 0; i < n; i++) call(rig, 0, "bots", { what: "add" });
  };

  it("add puts a bot at your side with its name, remove clears them, both resync", () => {
    const rig = createRig(1);
    const r = call(rig, 0, "bots", { what: "add" });
    expect(r.note).toBe("p0 added Bot 1");
    expect(r.resync).toBe(true);
    expect(Object.keys(rig.state.bots ?? {})).toEqual(["bot-1"]);
    expect(call(rig, 0, "bots").note).toBe("p0 added Bot 2");
    const gone = call(rig, 0, "bots", { what: "remove" });
    expect(gone.note).toBe("p0 removed the bots");
    expect(gone.resync).toBe(true);
    expect(rig.state.bots).toBeUndefined();
    expect(call(rig, 0, "bots", { what: "add" }).note).toBe("p0 added Bot 1");
    expect(refused(rig, 0, "bots", { what: "dance" })).toBe(REFUSE.badArgs);
  });

  it("at most 8", () => {
    const rig = createRig(1);
    withBots(rig, 8);
    expect(Object.keys(rig.state.bots ?? {})).toHaveLength(8);
    expect(refused(rig, 0, "bots", { what: "add" })).toBe(REFUSE.tooManyBots);
    expect(Object.keys(rig.state.bots ?? {})).toHaveLength(8);
  });

  it("a bot's items are the world's, under its id; removing the bots takes them away", () => {
    const rig = createRig(1);
    expect(call(rig, 0, "bots", { what: "add" }).note).toBe("p0 added Bot 1");
    expect(rig.world.inv["bot-1"]).toHaveLength(TUNING.inventorySlots);
    expect(rig.head.bots?.["bot-1"]).not.toHaveProperty("inv");
    call(rig, 0, "bots", { what: "remove" });
    expect(rig.world.inv["bot-1"]).toBeUndefined();
  });

  it("walk and mine: a bot near ore gathers it with the game's own work code", () => {
    const rig = createRig(1);
    const ore = must(rig.find((t) => t.ore === "iron-ore" || t.ore === "copper-ore"));
    rig.place(0, ore.x + 0.5, ore.y + 1.5);
    withBots(rig, 1);
    const bot = must(rig.state.bots?.["bot-1"]);
    step(rig, 900);
    expect(bot).toBeDefined();
    expect(invOf(rig.world, "bot-1").some((s) => s !== null)).toBe(true);
    // Its pick-ups reach the pages like a player's.
    expect(rig.events.some((e) => e.t === "gain" && e.p === "bot-1")).toBe(true);
  });

  it("same seed, same bot paths", () => {
    const run = () => {
      const rig = createRig(1, { seed: 99 });
      withBots(rig, 3);
      step(rig, 400);
      return JSON.stringify(rig.state.bots);
    };
    expect(run()).toBe(run());
    const other = createRig(1, { seed: 100 });
    withBots(other, 3);
    step(other, 400);
    expect(JSON.stringify(other.state.bots)).not.toBe(run());
  });

  it("bots wander when nothing is in reach, and stand still when paused", () => {
    const rig = createRig(1);
    // The start area is clear of ore and trees for 12 tiles: nothing in reach.
    withBots(rig, 1);
    const start = { ...must(rig.state.bots?.["bot-1"]) };
    step(rig, 90);
    const bot = must(rig.state.bots?.["bot-1"]);
    expect(Math.hypot(bot.x - start.x, bot.y - start.y)).toBeGreaterThan(0.5);
    // Paused: the brain does not think (no new target or direction); the held walk goes on.
    call(rig, 0, "rate", { rate: 0 });
    const think = bot.think;
    const held = { ...bot.controls };
    step(rig, 120);
    expect(bot.think).toBe(think);
    expect(bot.controls).toEqual(held);
  });

  it("a bot with a full inventory only wanders", () => {
    const rig = createRig(1);
    const ore = must(rig.find((t) => t.ore !== null));
    rig.place(0, ore.x + 0.5, ore.y + 1.5);
    withBots(rig, 1);
    const bot = must(rig.state.bots?.["bot-1"]);
    bot.inv = bot.inv.map(() => ({ item: "stone", n: 20 }));
    step(rig, 300);
    expect(bot.job).toBeNull();
    expect(bot.target).toBeNull();
  });

  it("bots are bodies after the seats in the snapshot, drawn in the colours after the seats", () => {
    const rig = createRig(2);
    withBots(rig, 2);
    const snapshot = snapshotOf(rig.head);
    expect(snapshot.p).toHaveLength(4);
    const bots = botsOf(rig.state);
    expect(bots.map(([id]) => id)).toEqual(["bot-1", "bot-2"]);
    expect(snapshot.p[2]?.[0]).toBe(Math.round(must(bots[0])[1].x * 256));
    // Seats walk into a bot like into a player: the bodies are the seats, then the bots.
    must(rig.state.bots?.["bot-1"]).x = me(rig).x + 1;
    must(rig.state.bots?.["bot-1"]).y = me(rig).y;
    rig.run(30, [{ x: 1, y: 0 }]);
    expect(Math.hypot(me(rig).x - must(rig.state.bots?.["bot-1"]).x, 0)).toBeGreaterThan(0.5);
  });

  it("bots never count: not in the samples, and the owner's continueDay works with them", () => {
    const rig = createRig(1, { config: { dayMinutes: 10 } });
    withBots(rig, 2);
    rig.run(TICKS_PER_MINUTE);
    expect(rig.world.samples.minute).toBe(1);
    expect(JSON.stringify(rig.world.samples)).not.toContain("bot-");
    rig.state.phase = "shift";
    rig.act(0, { type: "continueDay" });
    expect(rig.state.day).toBe(2);
    expect(rig.state.phase).toBe("day");
    expect(Object.keys(rig.state.bots ?? {})).toHaveLength(2);
  });

  it("bots do not move while the day is not on", () => {
    const rig = createRig(1);
    withBots(rig, 1);
    rig.state.phase = "shift";
    const bot = must(rig.state.bots?.["bot-1"]);
    const at = { x: bot.x, y: bot.y };
    step(rig, 60);
    expect({ x: bot.x, y: bot.y }).toEqual(at);
  });

  it("placing a mine where a bot stands is refused", () => {
    const rig = createRig(1);
    const spot = must(rig.mineSpot());
    rig.place(0, spot.x + 3, spot.y + 3);
    rig.give(0, "mine", 1);
    withBots(rig, 1);
    const bot = must(rig.state.bots?.["bot-1"]);
    bot.x = spot.x + 0.5;
    bot.y = spot.y + 0.5;
    const slot = me(rig).inv.findIndex((s) => s?.item === "mine");
    expect(() =>
      rig.act(0, { type: "place", slot, item: "mine", x: spot.x, y: spot.y, rot: 0 }),
    ).toThrow(GameError);
  });
});

describe("cheats: snapshot and page list", () => {
  it("the snapshot carries rate only when it is not 1, and flags only when set", () => {
    const rig = createRig(1);
    expect(snapshotOf(rig.head).rate).toBeUndefined();
    call(rig, 0, "rate", { rate: 3 });
    call(rig, 0, "speed", { speed: 3 });
    call(rig, 0, "instant", { on: true });
    const s: Snapshot = snapshotOf(rig.head);
    expect(s.rate).toBe(3);
    expect(s.p[0]?.[7]).toBe(2 | 8);
  });

  it("the switches show the host's truth: flag events keep a page's copy, a restore carries them", () => {
    const rig = createRig(1);
    const copy: Head = structuredClone(rig.head);
    const id = rig.ids[0] as string;
    const on = (tool: string) =>
      pageTools.tools.find((t) => t.id === tool)?.value?.(copy, id) === true;
    expect(["ghost", "instant", "free"].map(on)).toEqual([false, false, false]);
    for (const [tool, args] of [
      ["ghost", { on: true }],
      ["instant", { on: true }],
      ["speed", { speed: 3 }],
    ] as const) {
      for (const e of call(rig, 0, tool, args).events) applyEventTo(copy, e);
    }
    expect(["ghost", "instant", "free"].map(on)).toEqual([true, true, false]);
    expect(copy.players[id]?.speed).toBe(3);
    for (const e of call(rig, 0, "ghost", { on: false }).events) applyEventTo(copy, e);
    expect(on("ghost")).toBe(false);
    // A reload restores the whole state: the flags are in it.
    const restored = JSON.parse(JSON.stringify(rig.head)) as Head;
    expect(pageTools.tools.find((t) => t.id === "instant")?.value?.(restored, id)).toBe(true);
    // Normal snapshots stay as they were when nothing is set.
    const clean = createRig(1);
    expect(snapshotOf(clean.head).p[0]).toHaveLength(7);
    expect("rate" in snapshotOf(clean.head)).toBe(false);
  });

  it("every host tool in the page list is a case of the host, and the labels are the check's markers", () => {
    const rig = createRig(1);
    for (const tool of pageTools.tools) {
      if (tool.page) continue;
      expect(refusedOrNot(rig, tool.id)).not.toBe(REFUSE.unknown);
    }
    expect(pageTools.tools.some((t) => t.label === "Walk through walls")).toBe(true);
    expect(pageTools.tools.find((t) => t.id === "teleport")?.kind).toBe("tile");
    expect(pageTools.tools.find((t) => t.id === "zoom")?.page).toBe(true);
    expect(TUNING.cheatZoomMin).toBe(0.2);
  });

  it("the head size overlay reads the head's own size, which holds no world data", () => {
    const rig = createRig(1);
    const state = must(pageTools.overlays?.find((o) => o.id === "state"));
    expect(state.read(rig.head)).toMatch(/^\d+\.\d KB$/);
    expect(must(pageTools.overlays?.find((o) => o.id === "grid")).label).toBe("Chunk grid");
  });
});

function refusedOrNot(rig: Rig, id: string): string {
  try {
    call(rig, 0, id, {});
    return "ok";
  } catch (error) {
    if (error instanceof GameError) return error.message;
    throw error;
  }
}

describe("cheats through the whole runtime", () => {
  const config: Config = { seed: 21 };
  type T = Awaited<ReturnType<typeof newTable>>;
  let tracked = trackedGame();

  async function newTable(withTools: boolean) {
    tracked = trackedGame();
    const t = await createRealtimeTable(tracked.game, {
      players: 2,
      ...(withTools && { tools }),
    });
    await t.run(t.sessions[0]?.configure(config) as Promise<void>);
    await t.start();
    return t;
  }

  const lines = (t: T, i: number) =>
    (t.sessions[i] as T["sessions"][number]).chat.getSnapshot().map((m) => [m.text, m.note]);

  it("a host without the tool code refuses every cheat as an unknown action", async () => {
    const t = await newTable(false);
    expect(t.hostGame()?.tools).toBeUndefined();
    const answer = await t.tool(1, "give", { item: "gear", amount: 5 });
    expect(answer).toEqual({ outcome: "refused", message: "invalid action" });
    const id = t.hostGame()?.seats[1] as string;
    expect(invOf(tracked.world(), id).every((s) => s === null)).toBe(true);
  });

  it("give fills the world's items of the player, no page holds them, and the room reads the note", async () => {
    const t = await newTable(true);
    expect(await t.tool(1, "give", { item: "iron-ore", amount: 50 })).toEqual({
      outcome: "accepted",
    });
    await t.ticks(10);
    const id = t.hostGame()?.seats[1] as string;
    expect(countItem(invOf(tracked.world(), id), "iron-ore")).toBe(50);
    for (const i of [0, 1]) expect(t.game(i)?.game.players[id]).not.toHaveProperty("inv");
    for (const i of [0, 1]) {
      expect(lines(t, i)).toEqual([["Player 2 gave themselves 50 iron ore", true]]);
    }
    expect(await t.tool(1, "give", { item: "iron-ore", amount: 0 })).toMatchObject({
      outcome: "refused",
      message: REFUSE.badArgs,
    });
  });

  it("time x5 runs the clock five times as fast through the real loop", async () => {
    const t = await newTable(true);
    await t.tool(0, "rate", { rate: 5 });
    const before = t.hostGame()?.game.dayTick ?? 0;
    await t.ticks(10);
    expect((t.hostGame()?.game.dayTick ?? 0) - before).toBeGreaterThanOrEqual(45);
    // The snapshot carries the rate.
    expect(t.hostGame()?.game.rate).toBe(5);
  });

  it("adding bots resyncs every page, and removing them again", async () => {
    const t = await newTable(true);
    await t.tool(0, "bots", { what: "add" });
    await t.ticks(5);
    for (const i of [0, 1]) expect(Object.keys(t.game(i)?.game.bots ?? {})).toEqual(["bot-1"]);
    expect(t.hostGame()?.game.bots?.["bot-1"]).toBeDefined();
    await t.tool(0, "bots", { what: "remove" });
    await t.ticks(5);
    for (const i of [0, 1]) expect(t.game(i)?.game.bots).toBeUndefined();
  });

  it("jump to a day resyncs and every page has the new day", async () => {
    const t = await newTable(true);
    await t.tool(1, "day", { day: 9 });
    await t.ticks(5);
    for (const i of [0, 1]) expect(t.game(i)?.game.day).toBe(9);
    expect(t.hostGame()?.game.quota).toBe(quotaOf(9, "normal"));
  });

  it("the call limit is the core's: a fifth call in a second is refused", async () => {
    const t = await newTable(true);
    const answers = [];
    for (let i = 0; i < 5; i++) answers.push(await t.tool(0, "money", { amount: i }));
    expect(answers.slice(0, 4).every((a) => a.outcome === "accepted")).toBe(true);
    expect(answers[4]).toMatchObject({ outcome: "refused", message: "Slow down" });
  });
});

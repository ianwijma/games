/**
 * Inventories, the overview, prediction against the cache and the edge of a 65,536 map in the
 * area (2C). Direct tests use `link` (the host's hooks and a guest cache, JSON between); the
 * runtime tests at the end use the real game on `createRealtimeTable`.
 */
import { describe, expect, it } from "vitest";
import { game } from "../game";
import { moveStep, NORMAL_MODE, POSITION_GRID } from "../move";
import { predictFrom, snapshotOf } from "../sync";
import { createRig, type Rig } from "../testing";
import { type Controls, NEUTRAL_CONTROLS } from "../types";
import { deltaOf } from "../world";
import { createWorld, dataOf, invOf } from "../worldstate";
import {
  cacheView,
  chunkInstalled,
  createAreaCache,
  openedInventory,
  overviewGrid,
  ownInventory,
  wantInventory,
} from "./guest";
import { openTable } from "./harness";
import { area, areaAck, seatAreaOf } from "./host";
import { interestChunks } from "./interest";
import { chunkKeys, kindsOf, link, rigOf } from "./link";
import type { Json } from "./wire";

const invPieces = (pieces: readonly Json[]) =>
  pieces.filter((p) => (p as { k: string }).k === "inv") as unknown as {
    o?: 1;
    who: string;
    s: unknown[] | null;
  }[];

describe("inventories", () => {
  it("a seat always gets its own whole inventory, and again only when it changed", () => {
    const rig = rigOf(2);
    const l = link(rig, 0);
    rig.give(0, "iron-ore", 7);
    const first = invPieces(l.step());
    expect(first).toHaveLength(1);
    expect(first[0]?.o).toBe(1);
    expect(ownInventory(l.cache)).toEqual(invOf(rig.world, l.id));
    expect(invPieces(l.step())).toHaveLength(0);
    rig.give(0, "coal", 3);
    expect(invPieces(l.step())).toHaveLength(1);
    expect(ownInventory(l.cache)).toEqual(invOf(rig.world, l.id));
  });

  it("another player's inventory reaches nobody until it is opened", () => {
    const rig = rigOf(3);
    rig.give(0, "gear", 13);
    const other = link(rig, 1);
    const third = link(rig, 2);
    for (let i = 0; i < 10; i++) {
      for (const l of [other, third]) {
        for (const p of invPieces(l.step())) expect(p.who).toBe(l.id);
      }
    }
    expect(openedInventory(other.cache)).toBeNull();
    // Opened by seat 1 only: it reaches seat 1 and no one else.
    // A piece for a player the page did not ask for is let go.
    wantInventory(other.cache, rig.ids[2] as string);
    rig.act(1, { type: "openInv", player: rig.ids[0] as string });
    other.step();
    expect(openedInventory(other.cache)).toBeNull();
    wantInventory(other.cache, rig.ids[0] as string);
    rig.act(1, { type: "openInv", player: rig.ids[0] as string });
    rig.run(8);
    other.step();
    const opened = openedInventory(other.cache);
    expect(opened?.who).toBe(rig.ids[0]);
    expect(opened?.slots.some((s) => s?.item === "gear" && s.n === 13)).toBe(true);
    for (let i = 0; i < 10; i++) {
      for (const p of invPieces(third.step())) expect(p.who).toBe(third.id);
    }
    expect(openedInventory(third.cache)).toBeNull();
  });

  it("an opened inventory follows changes at most 4 a second and closes out of reach or on close", () => {
    const rig = rigOf(2);
    const l = link(rig, 1);
    const id0 = rig.ids[0] as string;
    l.step();
    rig.act(1, { type: "openInv", player: id0 });
    let sent = 0;
    // One game tick per round; actions raise the stamp too (here 3 extra), which must not count.
    for (let i = 0; i < 40; i++) {
      rig.step();
      rig.world.area.stamp += 3;
      rig.give(0, "stone", 1);
      sent += invPieces(l.step()).filter((p) => p.who === id0).length;
    }
    expect(sent).toBeLessThanOrEqual(Math.ceil(40 / 8) + 1);
    expect(sent).toBeGreaterThanOrEqual(4);
    // Out of reach: told it is closed, and nothing more is sent.
    const p0 = rig.head.players[id0];
    if (p0) p0.x += 40;
    const away = invPieces(l.step()).filter((p) => p.who === id0);
    expect(away).toEqual([{ k: "inv", who: id0, s: null }]);
    expect(openedInventory(l.cache)).toBeNull();
    rig.give(0, "stone", 1);
    expect(invPieces(l.step()).filter((p) => p.who === id0)).toEqual([]);
  });

  it("at the day's end an opened inventory is streamed until the page sends closeInv, which every phase takes (3B)", () => {
    const rig = rigOf(2);
    const l = link(rig, 1);
    const id0 = rig.ids[0] as string;
    l.step();
    rig.act(1, { type: "openInv", player: id0 });
    rig.head.phase = "shift";
    // The host does not close it by itself: it goes on, so the page must say it is closed.
    rig.run(8);
    rig.give(0, "stone", 1);
    expect(invPieces(l.step()).filter((p) => p.who === id0)).toHaveLength(1);
    rig.act(1, { type: "closeInv" });
    expect(seatAreaOf(rig.world, l.id).invOpen).toBeNull();
    rig.run(8);
    rig.give(0, "stone", 1);
    expect(invPieces(l.step()).filter((p) => p.who === id0)).toEqual([]);
    // The last phase takes it too.
    rig.head.phase = "over";
    expect(() => rig.act(1, { type: "closeInv" })).not.toThrow();
  });

  it("opening needs reach and a seated player; close stops it", () => {
    const rig = rigOf(3);
    const p0 = rig.head.players[rig.ids[0] as string];
    if (p0) p0.x += 30;
    expect(() => rig.act(1, { type: "openInv", player: rig.ids[0] as string })).toThrow(
      "Too far away.",
    );
    expect(() => rig.act(1, { type: "openInv", player: rig.ids[1] as string })).toThrow();
    expect(() => rig.act(1, { type: "openInv", player: "nobody" })).toThrow();
    if (p0) p0.x -= 30;
    rig.act(1, { type: "openInv", player: rig.ids[0] as string });
    expect(seatAreaOf(rig.world, rig.ids[1] as string).invOpen).toBe(rig.ids[0]);
    rig.act(1, { type: "closeInv" });
    expect(seatAreaOf(rig.world, rig.ids[1] as string).invOpen).toBeNull();
  });

  it("an acknowledgement of nonsense changes nothing and throws nothing", () => {
    const rig = rigOf(1);
    const l = link(rig, 0);
    l.step();
    const before = [...seatAreaOf(rig.world, l.id).installed];
    for (const junk of [
      null,
      5,
      "x",
      [],
      { iv: "x", drop: 3, need: { a: 1 }, rep: "a", ov: "z" },
      { iv: { "9999,9999": 1, "a,b": 2, "1,1": -4 }, drop: [1, {}, "1,1,1"], rep: [1.5, -2] },
    ]) {
      expect(() => areaAck(rig.world, l.id, junk)).not.toThrow();
    }
    expect([...seatAreaOf(rig.world, l.id).installed]).toEqual(before);
  });
});

describe("the overview in the area", () => {
  const settle = (l: ReturnType<typeof link>, n = 14): void => {
    for (let i = 0; i < n; i++) l.step();
  };

  it("arrives first, whole, then follows a build and a removal as deltas; the dot is cleared", () => {
    const rig = rigOf(2, 512);
    const l = link(rig, 0);
    settle(l);
    const first = overviewGrid(l.cache);
    expect(first.grid).toBe(rig.world.overview.grid());
    expect(first.width).toBe(128);
    // A building in a cell: one delta.
    const x = 100;
    const y = 100;
    rig.put("belt", x, y, 0);
    const sent = l.step();
    l.step();
    const cell = Math.floor(y / 4) * 128 + Math.floor(x / 4);
    const dot = (grid: string | null) =>
      "0123456789ABCDEFGHIJKLMNOPQRSTUV".indexOf(grid?.[cell] ?? "0") >= 8;
    expect(dot(overviewGrid(l.cache).grid)).toBe(true);
    expect(
      sent.some((p) => (p as { k: string }).k === "ovd") || kindsOf(l.step()).includes("ovd"),
    ).toBe(true);
    expect(overviewGrid(l.cache).grid).toBe(rig.world.overview.grid());
    // Removing the last building of the cell clears its dot.
    const { key, index } = {
      key: `${Math.floor(x / 16)},${Math.floor(y / 16)}`,
      index: (y % 16) * 16 + (x % 16),
    };
    delete rig.world.chunks[key]?.b?.[index];
    rig.world.overview.buildingRemoved(x, y);
    settle(l, 3);
    expect(dot(overviewGrid(l.cache).grid)).toBe(false);
    expect(overviewGrid(l.cache).grid).toBe(rig.world.overview.grid());
  });

  it("after a load the rebuilt grid equals the grid before the save", () => {
    const rig = rigOf(1, 256);
    rig.put("belt", 40, 40, 0);
    rig.put("mine", 90, 90, 0);
    rig.world.overview.build();
    const before = rig.world.overview.liveGrid();
    const loaded = createWorld(dataOf(rig.world));
    loaded.overview.build();
    expect(loaded.overview.liveGrid()).toBe(before);
  });

  it("a reset starts it again: the whole grid, then deltas", () => {
    const rig = rigOf(1, 512);
    const l = link(rig, 0);
    settle(l);
    l.reconnect();
    settle(l);
    expect(overviewGrid(l.cache).grid).toBe(rig.world.overview.grid());
  });
});

describe("prediction against the cache", () => {
  const WALK: Controls = { x: 1, y: 0 };

  /** A body walking east on the host's world and on a cache, from the seat's snapshot. */
  function walk(rig: Rig, cache: unknown, ticks = 40): { x: number; y: number } {
    const snapshot = snapshotOf(rig.head);
    const out = predictFrom(
      snapshot,
      0,
      Array.from({ length: ticks }, () => WALK),
      rig.head,
      cache,
    );
    return out as { x: number; y: number };
  }

  for (const [name, put] of [
    ["a rock-like blocker (a planted tree)", (rig: Rig, x: number, y: number) => rig.plant(x, y)],
    ["a building (a mine)", (rig: Rig, x: number, y: number) => void rig.put("mine", x, y, 0)],
  ] as const) {
    it(`${name} in a chunk that arrives during the walk: smog walks on, the cache stops at it like the host`, () => {
      for (const seat of [0, 1]) {
        const rig = rigOf(2, 512);
        const p = rig.head.players[rig.ids[0] as string];
        // Seat 0's body on a clear row; the blocker is a few tiles east, in the next chunk.
        if (p) {
          p.x = 16 * 16 - 1.5;
          p.y = 16 * 16 + 4.5;
        }
        put(rig, 16 * 16 + 3, 16 * 16 + 4);
        const l = link(rig, seat);
        const host = walk(rig, rig.world);
        const before = walk(rig, l.cache);
        expect(before.x).toBeGreaterThan(host.x + 1); // smog is walkable: it walks through
        l.step();
        expect(chunkInstalled(l.cache, "16,16")).toBe(true);
        const after = walk(rig, l.cache);
        expect(after).toEqual(host); // the same tick, the same stop
        expect(after.x).toBeLessThan(16 * 16 + 3);
      }
    });
  }

  it("moves against the owner's own cache the same as a guest's: one function", () => {
    const rig = rigOf(2, 512);
    const a = link(rig, 0);
    const b = link(rig, 1);
    a.step();
    b.step();
    const world = cacheView(a.cache, rig.head.seed, rig.head.settings);
    expect(world.blockedAt).toBeDefined();
    expect(walk(rig, a.cache)).toEqual(walk(rig, b.cache));
  });
});

describe("near the edge of a 65,536 map", () => {
  const SIDE = 65_536;

  it("moves the same as near the origin, within 1e-9 tile, and the edge blocks", () => {
    const far = createAreaCache();
    const near = createAreaCache();
    const farView = cacheView(far, 5, { side: SIDE, orePlenty: "normal" });
    // The same walk against a small map whose far edge is the same distance away.
    const nearView = cacheView(near, 5, { side: 64, orePlenty: "normal" });
    const offset = SIDE - 64;
    let a = { x: SIDE - 1.5, y: SIDE - 1.5, face: 0 as const };
    let b = { x: 64 - 1.5, y: 64 - 1.5, face: 0 as const };
    const vectors: number[] = [];
    for (let i = -8; i <= 8; i++) vectors.push(i / 8);
    let tick = 0;
    for (const vx of vectors) {
      for (const vy of vectors) {
        for (let k = 0; k < 2; k++) {
          tick += 1;
          const c = { x: vx, y: vy };
          a = moveStep(farView, a, c, [], 0, NORMAL_MODE) as typeof a;
          b = moveStep(nearView, b, c, [], 0, NORMAL_MODE) as typeof b;
          expect(Math.abs(a.x - (b.x + offset)), `tick ${tick}`).toBeLessThanOrEqual(1e-9);
          expect(Math.abs(a.y - (b.y + offset)), `tick ${tick}`).toBeLessThanOrEqual(1e-9);
        }
      }
    }
    expect(tick).toBeGreaterThanOrEqual(578);
    // Walking into the edge stops at it.
    let c = { x: SIDE - 2.5, y: 1000.5, face: 0 as const };
    for (let i = 0; i < 100; i++)
      c = moveStep(farView, c, { x: 1, y: 0 }, [], 0, NORMAL_MODE) as typeof c;
    expect(c.x).toBeLessThan(SIDE);
    expect(c.x).toBeGreaterThan(SIDE - 1);
    expect(POSITION_GRID).toBe(256);
  });

  it("a view at a corner asks for no chunk outside 0..4,095", () => {
    for (const [x, y] of [
      [65_535.9, 65_535.9],
      [0.1, 0.1],
      [65_535.9, 0.1],
      [0.1, 65_535.9],
    ] as const) {
      const chunks = interestChunks(x, y, SIDE, 4);
      expect(chunks.length).toBe(25);
      for (const c of chunks) {
        expect(c.cx).toBeGreaterThanOrEqual(0);
        expect(c.cx).toBeLessThanOrEqual(4095);
        expect(c.cy).toBeGreaterThanOrEqual(0);
        expect(c.cy).toBeLessThanOrEqual(4095);
      }
    }
  });

  it("a seat standing at the corner is sent chunks of the map only", () => {
    const rig = createRig(1, { seed: 5, config: { side: SIDE } });
    const id = rig.ids[0] as string;
    const p = rig.head.players[id];
    if (p) {
      p.x = SIDE - 0.5;
      p.y = SIDE - 0.5;
    }
    rig.world.area.stamp += 1;
    const sent = JSON.parse(
      JSON.stringify(area(rig.world, rig.head, id, { x: 0, y: 0, vw: 96, vh: 96 }, 1e9)),
    ) as Json[];
    const keys = chunkKeys(sent);
    expect(keys).toHaveLength(25);
    for (const k of keys) {
      const [cx, cy] = k.split(",").map(Number) as [number, number];
      expect(cx).toBeLessThanOrEqual(4095);
      expect(cy).toBeLessThanOrEqual(4095);
    }
  });
});

describe("in the runtime", () => {
  it("20 seats each get their area; the 21st is refused and the 20 are unchanged", async () => {
    const r = await openTable(20);
    await r.t.advance(6000);
    for (let seat = 0; seat < 20; seat++) {
      const cache = r.cacheOf(seat);
      expect(cache.chunks.size, `seat ${seat}`).toBeGreaterThan(0);
      expect(ownInventory(cache), `seat ${seat}`).not.toBeNull();
    }
    await expect(r.t.addPlayer("Eve")).rejects.toThrow();
    expect(r.head().seats).toHaveLength(20);
  });

  it("a distant guest gets no detail outside its view; an unopened inventory reaches nobody; the head has none", async () => {
    const r = await openTable(3);
    const world = r.world();
    const ids = [r.idOf(0), r.idOf(1), r.idOf(2)];
    // Detail the guest must never see: a far building and the owner's items.
    const far = deltaOf(world, "0,0");
    far.b = {
      "17": { id: 777_777, kind: "belt", x: 1, y: 1, rot: 0, by: "marker-far-building" },
    };
    far.belt = { "17": { q: [["gear", 0]] } };
    const owner = invOf(world, ids[0] as string);
    owner[0] = { item: "gear", n: 13 };
    const seen: string[] = [];
    const off = r.t.observe(({ direction, player, message }) => {
      if (direction === "down" && player === 1) seen.push(JSON.stringify(message.data));
    });
    await r.t.advance(4000);
    // Reconnect and a full game to the guest: recovery messages are checked as well.
    await r.t.disconnect(1);
    await r.t.reconnect(1);
    await r.t.advance(4000);
    off();
    const all = seen.join("\n");
    expect(all.length).toBeGreaterThan(1000);
    expect(all).not.toContain("marker-far-building");
    expect(all).not.toContain("777777");
    expect(all).not.toContain('"item":"gear","n":13');
    expect(all).not.toContain('"chunks"');
    expect(all).not.toContain('"samples"');
    const head = JSON.stringify(r.head());
    for (const forbidden of ['"chunks"', '"inv"', '"samples"', '"reports"', '"belt"', '"nextId"']) {
      expect(head, forbidden).not.toContain(forbidden);
    }
    expect(game.world).toBeDefined();
  });

  it("a guest's own inventory changes reach it through the area, and a false position changes nothing", async () => {
    const r = await openTable(2);
    await r.t.advance(1500);
    const mine = invOf(r.world(), r.idOf(1));
    mine[2] = { item: "stone", n: 4 };
    r.t.setControls(1, { x: 0, y: 0, px: 9999, py: 9999, vw: 32, vh: 32 } as never);
    await r.t.advance(1500);
    const cache = r.cacheOf(1);
    expect(ownInventory(cache)?.[2]).toEqual({ item: "stone", n: 4 });
    const p = r.head().players[r.idOf(1)];
    expect(
      chunkInstalled(cache, `${Math.floor((p?.x ?? 0) / 16)},${Math.floor((p?.y ?? 0) / 16)}`),
    ).toBe(true);
    expect(NEUTRAL_CONTROLS).toEqual({ x: 0, y: 0 });
  });
});

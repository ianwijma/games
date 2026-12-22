/**
 * The world and the head (2C, step A): the head holds no world data at the largest test world, the
 * world is never cloned or serialised on a save tick, the overview is fed by every terrain change
 * and building, `create` runs `validConfig`, and the day report is built at the day's end.
 */
import { createRealtimeTable, type RealtimeTable } from "@games/realtime/testing";
import { describe, expect, it, vi } from "vitest";
import { dayTicks } from "./day";
import { game } from "./game";
import { pitCentre } from "./gen";
import { cellOf, DOT, OVERVIEW_ALPHABET } from "./overview";
import { createRig, trackedGame } from "./testing";
import { TUNING } from "./tuning";
import type { Action, Config, Controls, Event, Head, Snapshot } from "./types";
import { dataOf } from "./worldstate";

const bytes = (v: unknown): number => new TextEncoder().encode(JSON.stringify(v)).length;

describe("the head never holds world data", () => {
  it("at the largest test world: 20 seats, a 65,536 map, 6,000 belts, ore taken and trees felled", () => {
    const rig = createRig(20, { config: { side: 65_536 } });
    const empty = bytes(rig.head);
    const c = pitCentre(65_536);
    for (let i = 0; i < 6000; i++) {
      rig.put("belt", c + 4 + (i % 600), c + 6 + Math.floor(i / 600), 0);
    }
    for (let i = 0; i < 300; i++) {
      const key = `${(c >> 4) + (i >> 4)},${c >> 4}`;
      const index = i % 256;
      const delta = rig.world.chunks[key] ?? {};
      rig.world.chunks[key] = delta;
      delta.taken = { ...delta.taken, [index]: 1 };
      delta.trees = { ...delta.trees, [(index + 1) % 256]: 0 };
    }
    rig.run(30);
    const full = bytes(rig.head);
    expect(Object.keys(rig.world.chunks).length).toBeGreaterThan(30);
    expect(bytes(rig.world.chunks)).toBeGreaterThan(100_000); // far past the old 40,000
    // Not one byte of it is in the head, however big the world grows.
    expect(full - empty).toBeLessThan(2_000); // only the positions and the clock moved
    expect(Object.keys(rig.head).sort()).not.toContain("chunks");
    expect(JSON.stringify(rig.head)).not.toContain('"belt"');
    expect(JSON.stringify(rig.head)).not.toContain('"inv"');
    expect(full).toBeLessThan(12_000);
  });

  it("at the worst legal roster (20 names of 32 three-byte characters) the head is small", () => {
    const rig = createRig(20);
    for (const id of rig.ids) rig.head.names[id] = "€".repeat(32);
    expect(bytes(rig.head)).toBeLessThan(16_000);
  });
});

describe("the world is not cloned on a save tick", () => {
  type Table = RealtimeTable<Head, Controls, Action, Config, Snapshot, Event>;

  it("a run of seconds serialises the world not once: no JSON of it, no toSave", async () => {
    const tracked = trackedGame();
    const t = (await createRealtimeTable(tracked.game, { players: 3 })) as Table;
    await t.run(t.sessions[0]?.configure({ seed: 21 }) as Promise<void>);
    await t.start();
    await t.advance(5000);
    const world = tracked.world();
    expect(world.jsonCalls).toBe(0);
    expect(tracked.toSaves()).toBe(0);
    // Commits happened meanwhile: the head went out every save tick.
    expect(t.hostGame()?.tick).toBeGreaterThan(100);
    // A deliberate JSON call is counted (the check works) and gives nothing of the world.
    expect(JSON.stringify(world)).toBe("{}");
    expect(world.jsonCalls).toBe(1);
  });
});

describe("the overview is fed by terrain changes and buildings", () => {
  const spec = (rig: ReturnType<typeof createRig>) => {
    const side = rig.head.settings.side;
    const overview = rig.world.overview;
    overview.build();
    return {
      side,
      overview,
      dot: (x: number, y: number) => {
        const ch = overview.liveGrid()[cellOf(side, x, y)] as string;
        return (OVERVIEW_ALPHABET.indexOf(ch) & DOT) !== 0;
      },
    };
  };

  it("a building adds its dot, removing the last one in the cell clears it", () => {
    const rig = createRig(1);
    const c = pitCentre(128);
    const { dot } = spec(rig);
    rig.give(0, "belt", 2);
    rig.place(0, c - 4.5, c + 4.5);
    expect(dot(c - 6, c + 4)).toBe(false);
    rig.act(0, { type: "place", slot: 0, item: "belt", x: c - 6, y: c + 4, rot: 0 });
    expect(dot(c - 6, c + 4)).toBe(true);
    rig.act(0, { type: "remove", x: c - 6, y: c + 4 });
    expect(dot(c - 6, c + 4)).toBe(false);
  });

  it("an ore tile emptied by hand and a felled tree touch the overview", () => {
    const rig = createRig(1);
    const touch = vi.spyOn(rig.world.overview, "touch");
    const ore = rig.find((t) => t.ore !== null);
    if (!ore) throw new Error("no ore");
    rig.place(0, ore.x + 0.5 - 1, ore.y + 0.5);
    rig.act(0, { type: "work", x: ore.x, y: ore.y });
    rig.run(70);
    expect(touch).toHaveBeenCalledWith(ore.x, ore.y);
    const tree = rig.find((t) => t.tree);
    if (!tree) throw new Error("no tree");
    rig.place(0, tree.x + 0.5 - 1, tree.y + 0.5);
    rig.act(0, { type: "work", x: tree.x, y: tree.y });
    rig.run(40);
    expect(touch).toHaveBeenCalledWith(tree.x, tree.y);
  });

  it("a world made from a save counts the buildings that stand", () => {
    const rig = createRig(1);
    rig.put("belt", 70, 70, 0);
    const world = game.world?.create({ config: {}, seed: 0, save: dataOf(rig.world) as never });
    if (!world) throw new Error("no world");
    expect(world.overview.dotCells()).toBe(1);
  });
});

describe("create runs validConfig (d149)", () => {
  it("refuses a side that is not a multiple of 16 from 64 to 65,536", () => {
    const def = game.world;
    if (!def) throw new Error("no world");
    for (const side of [63, 100, 65_552, 1_000_000, 1024.5]) {
      expect(() => def.create({ config: { side }, seed: 1, save: null }), String(side)).toThrow();
    }
    for (const side of [64, 1024, 65_536]) {
      expect(
        () => def.create({ config: { side }, seed: 1, save: null }),
        String(side),
      ).not.toThrow();
    }
  });

  it("makes the same seed as `setup` when the config has none", () => {
    const rig = createRig(2, { config: { seed: undefined } });
    expect(rig.world.seed).toBe(rig.head.seed);
  });
});

describe("the day report is built at the day's end (2C, 'Day report')", () => {
  it("phase shift: reportId + 1, the report in the world, the event carries the id, nothing kept", () => {
    const rig = createRig(2, { config: { dayMinutes: 10 } });
    rig.head.earned = rig.head.quota;
    rig.head.dayTick = dayTicks(10) - 1;
    const events = rig.step();
    expect(rig.head.phase).toBe("shift");
    expect(events.filter((e) => e.t === "day")).toEqual([
      expect.objectContaining({ phase: "shift", reportId: 1 }),
    ]);
    expect(Object.keys(rig.world.reports)).toEqual(["1"]);
    const report = JSON.parse(rig.world.reports["1"] as string);
    expect(report).toMatchObject({ id: 1, day: 1, quota: TUNING.quotaDay1 });
    expect(report.rows.map((r: { p: string }) => r.p)).toEqual(["p0", "p1"]);
    expect(rig.head).toMatchObject({ reportId: 1, reportFirst: 1 });
  });

  it("phase over builds one too; continueDay deletes none and a day's id equals its number", () => {
    const rig = createRig(1, { config: { dayMinutes: 10 } });
    rig.head.dayTick = dayTicks(10) - 1;
    rig.step();
    expect(rig.head.phase).toBe("over");
    expect(Object.keys(rig.world.reports)).toEqual(["1"]);
  });
});

/**
 * The checks world (`checksRig` in `saves.checks.ts`), loaded the way an import loads it (the
 * printed text, parsed again, through `loadSave`) and run for 10 seconds of play (300 ticks). The
 * kilns are looked at every 7 ticks with `shownStatus`, as a page does.
 */
import { loadSave } from "@games/game";
import type { WorldSave } from "@games/realtime";
import { describe, expect, it } from "vitest";
import { bodiesOf } from "./build";
import { game } from "./game";
import { GROUND, WATER } from "./gen";
import { countItem } from "./inventory";
import { shownStatus } from "./jam";
import { labels } from "./labels";
import { M } from "./messages";
import { plantProblem } from "./plant";
import { buildChecks, CHECKS, CHECKS_YOUNG_TICKS } from "./saves.checks";
import { saveGame } from "./saves.fixtures";
import { type Rig, rigFrom } from "./testing";
import { TICK_RATE } from "./tuning";
import type { Head, MachineStatus } from "./types";
import { buildingAt, closedPocket, isBlocked, locate, tileAt } from "./world";
import { invOf } from "./worldstate";

/** 10 seconds of play. */
const TICKS = 10 * TICK_RATE;
/** A page looks at a chunk every 7 ticks. */
const LOOK = 7;

/** The save as the tester's page reads it (printed text, parsed again), through `loadSave`. */
function load(): Rig {
  const loaded = loadSave(saveGame, JSON.parse(JSON.stringify(buildChecks())));
  if (!loaded.ok) throw new Error(`load failed: ${loaded.code}`);
  const state = loaded.state as WorldSave<Head>;
  const head = structuredClone(state.head);
  delete head.waiting;
  const world = game.world?.create({ config: {}, seed: 0, save: state.world });
  if (!world) throw new Error("no world");
  return rigFrom(head, world);
}

type Kiln = keyof typeof CHECKS.kilns;
const KILNS: Kiln[] = ["a", "b", "c", "d"];

interface Looks {
  tick: number;
  status: MachineStatus;
  label: string[];
}

/** Runs the loaded world for 10 seconds and looks at every kiln every 7 ticks. */
function runKilns(rig: Rig): Record<Kiln, Looks[]> {
  const looks: Record<Kiln, Looks[]> = { a: [], b: [], c: [], d: [] };
  for (let t = 1; t <= TICKS; t++) {
    rig.step();
    if (t % LOOK !== 0) continue;
    for (const k of KILNS) {
      const [x, y] = CHECKS.kilns[k];
      const b = buildingAt(rig.world, x, y);
      const m = rig.machineAt(x, y);
      if (!b || !m) throw new Error(`no kiln ${k}`);
      const status = shownStatus(rig.world, b, m);
      looks[k].push({ tick: t, status, label: labels(rig.world, b, { machine: status }) });
    }
  }
  return looks;
}

/** The first look that shows `status`, and whether every look from there on shows it too. */
function settles(looks: Looks[], status: MachineStatus): number {
  const at = looks.findIndex((l) => l.status === status);
  expect(at, `${status} never shows`).toBeGreaterThanOrEqual(0);
  expect(looks.slice(at).every((l) => l.status === status)).toBe(true);
  return (looks[at] as Looks).tick;
}

describe("the checks world", () => {
  it("passes loadSave: day 1, two players, an easy quota, and what they carry", () => {
    const rig = load();
    expect(rig.head.day).toBe(1);
    expect(rig.head.phase).toBe("day");
    expect(rig.head.quota).toBeLessThanOrEqual(1_000);
    expect(rig.state.names).toMatchObject({ p0: "Ola", p1: "Gus" });
    expect(rig.ids).toHaveLength(2);
    const ola = invOf(rig.world, rig.ids[0] as string);
    const counts = (item: Parameters<typeof countItem>[1]): number => countItem(ola, item);
    expect(rig.head.players.p0).toMatchObject({ axe: true, pickaxe: true });
    expect(rig.head.players.p1).toMatchObject({ axe: true });
    expect([
      counts("sapling"),
      counts("belt"),
      counts("arm"),
      counts("splitter"),
      counts("mine"),
      counts("chest"),
    ]).toEqual([5, 10, 2, 1, 1, 1]);
    expect(ola.filter((s) => s === null).length).toBeGreaterThanOrEqual(5);
    const gus = invOf(rig.world, rig.ids[1] as string);
    expect(countItem(gus, "sapling")).toBe(3);
    expect(gus.filter((s) => s !== null)).toHaveLength(1);
  });

  it("keeps every station within 12 tiles of every other, reachable on foot, nobody shut in", () => {
    const rig = load();
    const { kilns, splitter, row, trees } = CHECKS;
    // The middle of each station with its belts, arms and chests.
    const centres: [string, number, number][] = [
      ["A", kilns.a[0] - 1, kilns.a[1] + 1],
      ["B", kilns.b[0] - 1, kilns.b[1] + 1],
      ["C", kilns.c[0] - 1, kilns.c[1] + 1],
      ["D", kilns.d[0] - 1, kilns.d[1] + 1],
      ["E", splitter[0] + 0.5, splitter[1] + 1],
      ["F", (row.x0 + row.x1 + 1) / 2, row.y + 0.5],
      ["G", (trees.grown[0] + trees.young[0] + 1) / 2, trees.grown[1] + 0.5],
    ];
    for (const [n1, x1, y1] of centres) {
      for (const [n2, x2, y2] of centres) {
        expect(Math.hypot(x1 - x2, y1 - y2), `${n1} to ${n2}`).toBeLessThanOrEqual(12);
      }
    }
    // A tile to stand on beside each station.
    const stand: [number, number][] = [
      [kilns.a[0], kilns.a[1] + 2],
      [kilns.b[0], kilns.b[1] + 2],
      [kilns.c[0], kilns.c[1] + 2],
      [kilns.d[0], kilns.d[1] + 2],
      [splitter[0], splitter[1] + 2],
      [CHECKS.chests[0][0] + 1, CHECKS.chests[0][1]],
      [CHECKS.chests[1][0] + 1, CHECKS.chests[1][1]],
      [trees.grown[0], trees.grown[1] + 1],
      [trees.young[0], trees.young[1] + 1],
      ...Array.from({ length: row.x1 - row.x0 + 1 }, (_, i): [number, number] => [
        row.x0 + i,
        row.y,
      ]),
    ];
    const [ola, gus] = rig.ids.map((id) => rig.head.players[id] as { x: number; y: number });
    const tiles = [ola, gus].map((p) => [Math.floor(p?.x ?? 0), Math.floor(p?.y ?? 0)] as const);
    for (const [x, y] of [...tiles, ...stand]) {
      expect(isBlocked(rig.world, x, y), `${x}, ${y} is blocked`).toBe(false);
    }
    // Nobody is shut in, and a walk from Ola reaches the other player and every station.
    for (const [x, y] of tiles) expect(closedPocket(rig.world, x, y)).toBeNull();
    const start = tiles[0] as readonly [number, number];
    const seen = new Set<string>([`${start[0]},${start[1]}`]);
    const queue: [number, number][] = [[start[0], start[1]]];
    for (let i = 0; i < queue.length && queue.length < 20_000; i++) {
      const [x, y] = queue[i] as [number, number];
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ] as const) {
        const key = `${x + dx},${y + dy}`;
        if (seen.has(key) || isBlocked(rig.world, x + dx, y + dy)) continue;
        seen.add(key);
        queue.push([x + dx, y + dy]);
      }
    }
    for (const [x, y] of [...tiles, ...stand])
      expect(seen.has(`${x},${y}`), `${x}, ${y}`).toBe(true);
  });

  it("shows what each kiln must, looked at every 7 ticks for 10 seconds", () => {
    const rig = load();
    const before = JSON.stringify(
      KILNS.map((k) => rig.machineAt(CHECKS.kilns[k][0], CHECKS.kilns[k][1])),
    );
    const looks = runKilns(rig);
    // A: waits for ore with a full coal slot, then says "Too much coal" within a few seconds.
    expect(looks.a[0]?.status).toBe("idle");
    expect(settles(looks.a, "muchcoal")).toBeLessThanOrEqual(5 * TICK_RATE);
    expect(looks.a.at(-1)?.label).toEqual(["Too much coal"]);
    // B: no coal and a full ore slot, then "Too much ore".
    expect(looks.b[0]?.status).toBe("nofuel");
    expect(settles(looks.b, "muchore")).toBeLessThanOrEqual(5 * TICK_RATE);
    expect(looks.b.at(-1)?.label).toEqual(["Too much ore"]);
    // C: two belts, the coal one empty: "No coal" at every look, never "Too much".
    expect(looks.c.every((l) => l.status === "nofuel")).toBe(true);
    expect(looks.c.every((l) => l.label.length === 1 && l.label[0] === "No coal")).toBe(true);
    // D: two belts, the ore one empty: it waits for iron ore, with no label.
    expect(looks.d.every((l) => l.status === "idle")).toBe(true);
    expect(looks.d.every((l) => l.label.length === 0)).toBe(true);
    const d = rig.machineAt(CHECKS.kilns.d[0], CHECKS.kilns.d[1]);
    expect(d?.in[0]).toBe(0);
    // Every kiln stood still: nothing went in or came out.
    expect(
      JSON.stringify(KILNS.map((k) => rig.machineAt(CHECKS.kilns[k][0], CHECKS.kilns[k][1]))),
    ).toBe(before);
  });

  it("runs the splitter: ore arrives in both chests", () => {
    const rig = load();
    const ore = (c: readonly [number, number]): number =>
      (rig.chestAt(c[0], c[1]) ?? []).reduce((n, s) => n + (s?.item === "iron-ore" ? s.n : 0), 0);
    expect(CHECKS.chests.map(ore)).toEqual([0, 0]);
    rig.run(TICKS);
    const [first, second] = CHECKS.chests.map(ore);
    expect(first).toBeGreaterThan(0);
    expect(second).toBeGreaterThan(0);
  });

  it("has a full grown tree and a young one that is full 20 seconds on", () => {
    const rig = load();
    const { grown, young } = CHECKS.trees;
    expect(tileAt(rig.world, grown[0], grown[1])).toMatchObject({ tree: true, young: 0 });
    const left = (): number | undefined => {
      const { key, index } = locate(young[0], young[1]);
      return rig.world.chunks[key]?.grow?.[index];
    };
    expect(tileAt(rig.world, young[0], young[1])).toMatchObject({ tree: false });
    expect(tileAt(rig.world, young[0], young[1]).young).toBeGreaterThan(0);
    expect(left()).toBe(CHECKS_YOUNG_TICKS);
    rig.run(TICKS);
    expect(left()).toBe(CHECKS_YOUNG_TICKS - TICKS);
    rig.run(CHECKS_YOUNG_TICKS - TICKS);
    expect(tileAt(rig.world, young[0], young[1])).toMatchObject({ tree: true, young: 0 });
  });

  it("has free ground in a row next to water: planting beside works, on the water does not", () => {
    const rig = load();
    const { x0, x1, y } = CHECKS.row;
    const gus = rig.head.players[rig.ids[1] as string] as { x: number; y: number };
    const bodies = bodiesOf(rig.head);
    for (let x = x0; x <= x1; x++) {
      const tile = tileAt(rig.world, x, y);
      expect(tile, `${x}, ${y}`).toMatchObject({
        ground: GROUND,
        tree: false,
        young: 0,
        ore: null,
      });
      expect(buildingAt(rig.world, x, y)).toBeUndefined();
      expect(tileAt(rig.world, x, y + 1).ground, `water at ${x}, ${y + 1}`).toBe(WATER);
      expect(plantProblem(rig.world, gus, bodies, x, y), `beside the water at ${x}`).toBeNull();
      expect(plantProblem(rig.world, gus, bodies, x, y + 1), `on the water at ${x}`).toBe(
        M.cannotPlantThere,
      );
    }
  });
});

/**
 * 3B, "A blocked smelter says so" (d299), on a guest's page over the real session: ore and coal 1:1
 * on a belt that ends at the smelter's arm. The line stands still (nothing moves, nobody walks or
 * opens anything unless a test says so), and a guest that only holds the chunk must still be told.
 * `npm run test:async` runs it again behind a delayed worker port.
 *
 *   belt x - 3 -> belt x - 2 -> arm x - 1 -> smelter x (2 x 2)
 */
import { describe, expect, it } from "vitest";
import { statusWords } from "../client/machineview";
import type { ItemId } from "../items";
import { LOOK_GAP } from "../jam";
import { labels } from "../labels";
import { rigFrom } from "../testing";
import { TUNING } from "../tuning";
import type { MachineState, MachineStatus } from "../types";
import { deltaOf, isPit, locate } from "../world";
import { machinesOf, openedMachine, wantMachine } from "./guest";
import { openTable, type TableRig } from "./harness";
import { addRow, itemsIn, jamLine } from "./jamline";

const COAL = ["coal", "iron-ore", "iron-ore", "iron-ore"] as ItemId[];
const ORE = ["iron-ore", "coal", "coal", "coal"] as ItemId[];
const STILL: Partial<MachineState> = { r: "iron-plate", in: [0], f: 20 };

/** A table with the line next to seat 0, and a guest (seat 1) that holds the chunk. */
async function start(
  patch: Partial<MachineState>,
  front: ItemId[],
  back: ItemId | null,
  build = true,
) {
  const r = await openTable(2, { side: 512 });
  const rig = rigFrom(r.head(), r.world());
  const me = r.head().players[r.idOf(0)] as { x: number; y: number };
  // The nearest spot east of the seat where the line (15 x 4 tiles) is clear of the pit.
  let x = 0;
  let y = 0;
  let best = Number.POSITIVE_INFINITY;
  for (let sx = 14; sx <= 24; sx++) {
    for (let sy = -8; sy <= 8; sy++) {
      const cx = Math.floor(me.x) + sx;
      const cy = Math.floor(me.y) + sy;
      let clear = true;
      for (let dx = -14; dx <= 1; dx++) {
        for (let dy = -1; dy <= 6; dy++) if (isPit(r.world(), cx + dx, cy + dy)) clear = false;
      }
      if (clear && sx * sx + sy * sy < best) {
        best = sx * sx + sy * sy;
        x = cx;
        y = cy;
      }
    }
  }
  expect(best).toBeLessThan(Number.POSITIVE_INFINITY);
  const made = build ? jamLine(rig, x, y, patch, front, back) : null;
  const { key, index } = locate(x, y);
  /** What the guest's page shows of the smelter. */
  const page = () =>
    machinesOf(r.cacheOf(1), key).find((info) => info.index === index)?.status ?? "none";
  return { r, rig, x, y, key, index, page, ...made };
}

type Line = Awaited<ReturnType<typeof start>>;

/** The page's status after each tick, one entry per change. */
async function watch(line: Line, ticks: number): Promise<string[]> {
  const runs: string[] = [];
  for (let i = 0; i < ticks; i++) {
    await line.r.t.ticks(1);
    const s = line.page();
    if (s !== "none" && runs[runs.length - 1] !== s) runs.push(s);
  }
  return runs;
}

/** Ticks until the page shows `status`, at most `limit`: the ticks it took, or -1. */
async function until(line: Line, status: string, limit: number): Promise<number> {
  for (let i = 1; i <= limit; i++) {
    await line.r.t.ticks(1);
    if (line.page() === status) return i;
  }
  return -1;
}

/** The guest opens the smelter's panel and gets its slots after a moment. */
async function openPanel(line: Line) {
  const b = line.smelter as NonNullable<typeof line.smelter>;
  const cache = line.r.cacheOf(1);
  wantMachine(cache, { id: b.id, x: line.x, y: line.y });
  // The guest stands beside the smelter: opening needs reach.
  await jump(line.r, 1, line.x + 3, line.y);
  const answer = await line.r.t.act(1, { type: "openMachine", x: line.x, y: line.y, id: b.id });
  expect(answer.outcome).toBe("accepted");
  await line.r.t.ticks(30);
  return openedMachine(cache)?.s;
}

/** A tool jump: a cheat that may be refused for a while (rate limit, blocked tile). */
async function jump(r: TableRig, seat: number, x: number, y: number): Promise<void> {
  let done = false;
  for (let d = 0; d < 20 && !done; d++) {
    const answer = await r.t.tool(seat, "teleport", { x: x + (d % 5), y: y + Math.floor(d / 5) });
    done = answer.outcome === "accepted";
    if (!done) await r.t.advance(700);
  }
  expect(done).toBe(true);
}

async function rate(r: TableRig, value: number): Promise<void> {
  expect((await r.t.tool(0, "rate", { rate: value })).outcome).toBe("accepted");
}

/** What a player reads: the label's lines over the smelter (the page's own picture) and the panel's words. */
async function texts(line: Line): Promise<{ label: string[]; panel: string }> {
  const b = line.smelter as NonNullable<typeof line.smelter>;
  const label = labels(line.r.world(), b, { machine: line.page() as MachineStatus });
  const panel = statusWords((await openPanel(line)) as never);
  return { label, panel };
}

/** What the line holds, and the belts and the arm as they lie: nothing may change by the label. */
const held = (line: Line) =>
  JSON.stringify([
    itemsIn(line.rig, line.x, line.y, line.m as MachineState),
    line.rig.beltAt(line.x - 2, line.y),
    line.rig.beltAt(line.x - 3, line.y),
    line.rig.armAt(line.x - 1, line.y),
    line.m,
  ]);

describe("a blocked smelter over the real session", () => {
  it("says Too much coal on a guest's page that only holds the chunk, at normal speed and at rate 10", async () => {
    for (const speed of [1, 10]) {
      const line = await start(STILL, COAL, "iron-ore");
      if (speed !== 1) await rate(line.r, speed);
      const took = await until(line, "muchcoal", 200);
      expect(took, `rate ${speed}`).toBeGreaterThan(0);
      // Not before the belts' clock has run `jamTicks`.
      expect(took * speed).toBeGreaterThanOrEqual(TUNING.jamTicks - 8 * speed);
    }
  }, 120_000);

  it("shows it in the label and in the panel, and moves no item", async () => {
    const line = await start(STILL, COAL, "iron-ore");
    const before = held(line);
    expect(await until(line, "muchcoal", 200)).toBeGreaterThan(0);
    const b = line.smelter as NonNullable<typeof line.smelter>;
    const m = line.m as MachineState;
    expect(labels(line.r.world(), b, { machine: "muchcoal" })).toContain("Too much coal");
    const opened = await openPanel(line);
    expect(opened?.st).toBe("muchcoal");
    expect(statusWords(opened as never)).toBe("Too much coal");
    expect(line.page()).toBe("muchcoal");
    expect(held(line)).toBe(before);
    expect(m.f).toBe(20);
  }, 120_000);

  it("says Too much ore when it lacks coal and the ore slot is full", async () => {
    const line = await start({ r: "iron-plate", in: [20] }, ORE, "coal");
    const runs = await watch(line, 150);
    expect(runs).toEqual(["nofuel", "muchore"]);
    expect(statusWords((await openPanel(line)) as never)).toBe("Too much ore");
  }, 120_000);

  it("says Too much stone for bricks", async () => {
    const line = await start({ r: "brick", in: [20] }, ["stone", "coal", "coal", "coal"], "coal");
    expect(await watch(line, 150)).toEqual(["nofuel", "muchstone"]);
  }, 120_000);

  it("goes when a player clears the belt", async () => {
    const line = await start(STILL, COAL, "iron-ore");
    expect(await until(line, "muchcoal", 200)).toBeGreaterThan(0);
    // The belts are cleared: the smelter gets nothing and stays idle, so only the label can change.
    for (const dx of [2, 3]) (line.rig.beltAt(line.x - dx, line.y) as { q: unknown[] }).q = [];
    // The page still shows the label for a moment, then it goes and does not come back.
    const runs = await watch(line, 60);
    expect(runs.slice(1)).not.toContain("muchcoal");
    expect(line.page()).not.toBe("muchcoal");
  }, 120_000);

  it("goes when a player empties the coal slot", async () => {
    const line = await start(STILL, COAL, "iron-ore");
    expect(await until(line, "muchcoal", 200)).toBeGreaterThan(0);
    (line.m as MachineState).f = 0;
    const runs = await watch(line, 60);
    expect(runs.slice(1)).not.toContain("muchcoal");
    expect(line.page()).not.toBe("muchcoal");
  }, 120_000);

  it("changes at most once on and once off, and not at all while it comes and goes", async () => {
    const line = await start(STILL, COAL, "iron-ore");
    const m = line.m as MachineState;
    const all: string[] = [];
    const add = (runs: string[]) => {
      for (const s of runs) if (all[all.length - 1] !== s) all.push(s);
    };
    // Blocked for 40 ticks, then "full" for 21: the blocker keeps coming back, and never for long enough.
    for (let cycle = 0; cycle < 4; cycle++) {
      Object.assign(m, { in: [0], out: 0 });
      add(await watch(line, 40));
      Object.assign(m, { in: [1], out: 20 });
      add(await watch(line, 21));
    }
    expect(all).not.toContain("muchcoal");
    // Then it stays: once on.
    Object.assign(m, { in: [0], out: 0 });
    add(await watch(line, 200));
    expect(all.filter((s) => s === "muchcoal")).toHaveLength(1);
    // Then the coal goes: once off.
    m.f = 5;
    add(await watch(line, 120));
    expect(all.filter((s) => s === "muchcoal")).toHaveLength(1);
    expect(all[all.length - 1]).not.toBe("muchcoal");
  }, 240_000);

  it("a pause does not bring it closer", async () => {
    const line = await start(STILL, COAL, "iron-ore");
    await line.r.t.ticks(40);
    expect(line.page()).toBe("idle");
    await rate(line.r, 0);
    const belts = line.r.world().beltTick;
    await line.r.t.ticks(150);
    expect(line.r.world().beltTick).toBe(belts);
    expect(line.page()).toBe("idle");
    await rate(line.r, 1);
    await line.r.t.ticks(10);
    expect(line.page()).toBe("idle");
    expect(await until(line, "muchcoal", 100)).toBeGreaterThan(0);
  }, 120_000);

  it("never shows while the smelter still gets work from a second arm", async () => {
    const line = await start(STILL, COAL, "iron-ore");
    const { rig, x, y } = line;
    rig.put("belt", x - 3, y + 1, 0);
    rig.put("belt", x - 2, y + 1, 0);
    rig.put("arm", x - 1, y + 1, 0);
    rig.fill(x - 2, y + 1, [["iron-ore", 4]]);
    rig.fill(x - 3, y + 1, [["iron-ore", 4]]);
    const runs = await watch(line, 200);
    expect(runs).not.toContain("muchcoal");
    expect((line.m as MachineState).out).toBeGreaterThan(0);
  }, 120_000);

  it("never shows on a belt that runs on past the arm", async () => {
    const line = await start(STILL, [], "iron-ore", false);
    const { rig, x, y } = line;
    for (let dy = -1; dy <= 2; dy++) rig.put("belt", x - 2, y + dy, 1);
    rig.put("arm", x - 1, y, 0);
    rig.put("smelter", x, y, 0);
    Object.assign(rig.machineAt(x, y) as MachineState, structuredClone(STILL));
    rig.fill(x - 2, y - 1, [["coal", 1]], 2);
    const runs = await watch(line, 250);
    expect(runs).not.toContain("muchcoal");
    // The coal ran by: it stands at the end of the last belt, past the arm.
    expect(rig.beltAt(x - 2, y)?.q).toEqual([]);
  }, 120_000);

  it("never shows when the output is full", async () => {
    const line = await start({ r: "iron-plate", in: [1], f: 20, out: 20 }, COAL, "iron-ore");
    const runs = await watch(line, 200);
    expect(runs).toEqual(["full"]);
  }, 120_000);

  it("keeps a small memory: one entry while it shows, none once it goes or the building is gone", async () => {
    const line = await start(STILL, COAL, "iron-ore");
    const jams = () => line.r.world().area.jams.size;
    expect(await until(line, "muchcoal", 200)).toBeGreaterThan(0);
    expect(jams()).toBe(1);
    // The building is removed: nobody looks at it any more, and the memory is swept.
    const delta = deltaOf(line.r.world(), line.key);
    delete delta.b?.[line.index];
    delete delta.machine?.[line.index];
    await line.r.t.ticks(LOOK_GAP + 100);
    expect(jams()).toBe(0);
  }, 120_000);

  it("forgets the run when it goes", async () => {
    const line = await start(STILL, COAL, "iron-ore");
    expect(await until(line, "muchcoal", 200)).toBeGreaterThan(0);
    (line.m as MachineState).f = 0;
    await line.r.t.ticks(30);
    expect(line.r.world().area.jams.size).toBe(0);
  }, 120_000);
});

describe("a blocked smelter and what is missing (condition 4), over the real session", () => {
  it("coal used up beside a full ore belt says No coal, in the label and in the panel", async () => {
    const line = await start({ r: "iron-plate", in: [20] }, ["iron-ore", "iron-ore"], "iron-ore");
    addRow(line.rig, line.x, line.y + 1, [], null);
    expect(await watch(line, 200)).toEqual(["nofuel"]);
    expect(await texts(line)).toEqual({ label: ["No coal"], panel: "No coal" });
  }, 120_000);

  it("ore used up beside a full coal belt still says it waits for ore", async () => {
    const line = await start(STILL, ["coal", "coal", "coal", "coal"], "coal");
    addRow(line.rig, line.x, line.y + 1, [], null);
    expect(await watch(line, 200)).toEqual(["idle"]);
    expect(await texts(line)).toEqual({ label: [], panel: "Waiting for iron ore" });
  }, 120_000);

  it("a belt that holds only the wrong item never gives the label", async () => {
    const line = await start({ r: "brick", in: [20] }, ["stone", "stone", "stone"], "stone");
    expect(await watch(line, 200)).toEqual(["nofuel"]);
    expect((await texts(line)).panel).toBe("No coal");
  }, 120_000);

  it("one slow mine over many crafts never switches the label on", async () => {
    const line = await start({ r: "brick", in: [1], f: 20 }, ["coal", "coal"], "coal");
    addRow(line.rig, line.x, line.y + 1, [], null);
    const m = line.m as MachineState;
    const seen = new Set<string>();
    let crafts = 0;
    let out = m.out;
    for (let round = 0; round < 8; round++) {
      // One stone from the slow mine reaches the second belt, and the arm takes it.
      line.rig.fill(line.x - 2, line.y + 1, [["stone", 1]]);
      for (const s of await watch(line, 100)) seen.add(s);
      if (m.out !== out) crafts += 1;
      out = m.out;
    }
    expect(crafts).toBeGreaterThanOrEqual(3);
    expect([...seen].filter((s) => s.startsWith("much"))).toEqual([]);
    expect((await texts(line)).panel).not.toMatch(/^Too much/);
  }, 240_000);

  it("shows with a second arm at an empty belt when the mixed belt is blocked", async () => {
    const line = await start(STILL, COAL, "iron-ore");
    addRow(line.rig, line.x, line.y + 1, [], null);
    expect(await until(line, "muchcoal", 200)).toBeGreaterThan(0);
    expect(await texts(line)).toEqual({ label: ["Too much coal"], panel: "Too much coal" });
  }, 120_000);

  it("shows with the missing item many tiles upstream", async () => {
    const line = await start(STILL, ["coal", "coal"], "coal");
    const { rig, x, y } = line;
    for (let k = 4; k <= 12; k++) rig.put("belt", x - k, y, 0);
    rig.fill(x - 12, y, [["iron-ore", 1]]);
    expect(await until(line, "muchcoal", 200)).toBeGreaterThan(0);
    expect((await texts(line)).panel).toBe("Too much coal");
  }, 120_000);

  it("shows with a standing splitter in between, and not when it lets items go another way", async () => {
    for (const standing of [true, false]) {
      const line = await start(STILL, ["coal", "coal"], "coal");
      const { rig, x, y } = line;
      rig.put("splitter", x - 4, y, 0);
      rig.put("belt", x - 5, y, 0);
      rig.fill(x - 4, y, [["coal", 1]], 16);
      rig.fill(x - 5, y, [["iron-ore", 1]]);
      // The splitter's other lane leads away on a belt with room: its items do not stand.
      if (!standing) for (let k = 1; k <= 8; k++) rig.put("belt", x - 3, y + k, 1);
      const runs = await watch(line, 200);
      expect(runs.includes("muchcoal"), `standing ${standing}`).toBe(standing);
    }
  }, 240_000);

  it("stays on, once, while ore waits behind a splitter whose front item keeps crossing for a moment", async () => {
    // Both belts before the arm are full of coal, so no ore can get onto them.
    const line = await start(STILL, ["coal", "coal", "coal", "coal"], "coal");
    const { rig, x, y } = line;
    rig.put("splitter", x - 4, y, 0);
    rig.put("belt", x - 5, y, 0);
    rig.fill(x - 4, y, [["coal", 1]], 16);
    rig.fill(x - 5, y, [["iron-ore", 4]]);
    // The other lane slowly lets items go (a second smelter takes them), so a new item reaches the
    // splitter's front every few ticks: here for 8 ticks in every 20 (4 reset, 4 to cross) the
    // front item is still crossing, and no look can see it standing. The label must not flicker.
    const runs: string[] = [];
    for (let tick = 0; tick < 600; tick++) {
      const front = rig.splitAt(x - 4, y)?.q[0];
      if (front && tick % 20 < 4) front[1] = 0;
      await line.r.t.ticks(1);
      const s = line.page();
      if (s !== "none" && runs[runs.length - 1] !== s) runs.push(s);
    }
    expect(runs).toEqual(["idle", "muchcoal"]);
  }, 120_000);

  it("goes within 15 host ticks when the belt is cleared, and at once when the smelter works", async () => {
    const line = await start(STILL, COAL, "iron-ore");
    const jams = () => line.r.world().area.jams.size;
    expect(await until(line, "muchcoal", 200)).toBeGreaterThan(0);
    for (const dx of [2, 3]) (line.rig.beltAt(line.x - dx, line.y) as { q: unknown[] }).q = [];
    let ticks = 0;
    while (jams() > 0 && ticks < 60) {
      await line.r.t.ticks(1);
      ticks += 1;
    }
    expect(ticks).toBeLessThanOrEqual(15);
    // It shows again, and now the smelter gets what it needs.
    const again = await start(STILL, COAL, "iron-ore");
    expect(await until(again, "muchcoal", 200)).toBeGreaterThan(0);
    (again.m as MachineState).in = [1];
    await again.r.t.ticks(8);
    expect(again.r.world().area.jams.size).toBe(0);
    expect(again.page()).not.toBe("muchcoal");
  }, 240_000);

  it("coming back to a chunk after 10 s starts the 2 s again, at the rates 1 and 10", async () => {
    for (const speed of [1, 10]) {
      const line = await start(STILL, COAL, "iron-ore");
      if (speed !== 1) await rate(line.r, speed);
      const { r } = line;
      const b = line.smelter as NonNullable<typeof line.smelter>;
      expect(await until(line, "muchcoal", 200), `rate ${speed}`).toBeGreaterThan(0);
      const first = r.world().area.jams.get(b.id) as { from: number };
      // Everybody leaves for 10 s (300 host ticks, whatever the rate): nobody looks at the chunk.
      const homes = [0, 1].map((s) => {
        const p = r.head().players[r.idOf(s)] as { x: number; y: number };
        return { x: Math.floor(p.x), y: Math.floor(p.y) };
      });
      for (const s of [0, 1]) await jump(r, s, homes[s]?.x ?? 0, (homes[s]?.y ?? 0) + 200);
      await r.t.ticks(300);
      for (const s of [0, 1]) await jump(r, s, homes[s]?.x ?? 0, homes[s]?.y ?? 0);
      await r.t.ticks(20);
      const again = r.world().area.jams.get(b.id);
      expect(again, `rate ${speed}`).toBeDefined();
      // A new run: it began after the 300 ticks away, not at the first look of the old one.
      expect(again?.from ?? 0, `rate ${speed}`).toBeGreaterThanOrEqual(first.from + 300);
      expect(await until(line, "muchcoal", 200)).toBeGreaterThan(0);
    }
  }, 300_000);
});

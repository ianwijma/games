/**
 * "A solo player can reach day 2 by hand-building a mine and a belt to the pit" (spec 1B, "Done
 * when"), under the default tuning. Every step is a real action; the player is put beside each
 * target (walking costs the ticks it would take).
 */
import { describe, expect, it } from "vitest";
import { dayTicks } from "./day";
import { pitCentre } from "./gen";
import { countItem } from "./inventory";
import type { ItemId } from "./items";
import { DIRS } from "./move";
import { createRig, type Rig } from "./testing";
import { TICK_RATE, TUNING } from "./tuning";
import type { Rot } from "./types";
import { isBlocked, isPit } from "./world";

const C = pitCentre(128);

function must<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw new Error("missing");
  return v;
}

/** The player's position as a tile centre, paying the walking time. */
function goTo(rig: Rig, x: number, y: number): void {
  const p = must(rig.state.players.p0);
  const walk = Math.hypot(p.x - x, p.y - y) / (TUNING.walkTilesPerSec / TICK_RATE);
  rig.run(Math.ceil(walk));
  rig.place(0, x, y);
}

const have = (rig: Rig, item: ItemId): number => countItem(must(rig.state.players.p0).inv, item);

/** Runs until `done`, one tick at a time, for at most `limit` ticks. */
function until(rig: Rig, done: () => boolean, limit: number): void {
  for (let i = 0; i < limit && !done(); i++) rig.step();
  if (!done()) throw new Error("waited too long");
}

/** Throws the saplings away in the pit (d156): they only take room. */
function dropSaplings(rig: Rig): void {
  const p = must(rig.state.players.p0);
  p.inv.forEach((s, slot) => {
    if (s?.item !== "sapling") return;
    goTo(rig, C - 3.5, C + 0.5);
    rig.act(0, { type: "sell", slot });
  });
}

/** Mines `n` of an ore by hand: walk next to the nearest tile that has it, work, wait. */
function gather(rig: Rig, ore: ItemId, n: number): void {
  const target = have(rig, ore) + n;
  while (have(rig, ore) < target) {
    const t = must(rig.find((tile) => tile.ore === ore));
    goTo(rig, t.x + 0.5, t.y + 1.5);
    rig.act(0, { type: "work", x: t.x, y: t.y });
    until(rig, () => must(rig.state.players.p0).job === null || have(rig, ore) >= target, 3000);
    must(rig.state.players.p0).job = null;
  }
}

function chop(rig: Rig, wood: number): void {
  while (have(rig, "wood") < wood) {
    const t = must(rig.find((tile) => tile.tree));
    goTo(rig, t.x + 0.5, t.y + 1.5);
    rig.act(0, { type: "work", x: t.x, y: t.y });
    until(rig, () => must(rig.state.players.p0).job === null, 200);
  }
  dropSaplings(rig);
}

/** Queues `n` crafts (10 at a time) and waits for them. */
function make(rig: Rig, recipe: string, n: number, item: ItemId, perCraft: number): void {
  const target = have(rig, item) + n * perCraft;
  for (let left = n; left > 0; left -= 10) {
    rig.act(0, { type: "craft", recipe, n: Math.min(10, left) });
  }
  until(rig, () => have(rig, item) >= target, 20000);
}

interface Plan {
  spot: { x: number; y: number };
  rot: Rot;
  /** The belt tiles from the mine's output tile to the pit, with their turns. */
  path: { x: number; y: number; rot: Rot }[];
}

/** The mine spot and the shortest walk of belts from its output tile to the pit's edge. */
function plan(rig: Rig): Plan {
  const spot = must(rig.mineSpot("iron-ore"));
  let best: Plan | null = null;
  const covered = (x: number, y: number) =>
    x >= spot.x && x <= spot.x + 1 && y >= spot.y && y <= spot.y + 1;
  for (const rot of [0, 1, 2, 3] as Rot[]) {
    const out = [
      { x: spot.x + 2, y: spot.y },
      { x: spot.x + 1, y: spot.y + 2 },
      { x: spot.x - 1, y: spot.y + 1 },
      { x: spot.x, y: spot.y - 1 },
    ][rot] as { x: number; y: number };
    const free = (x: number, y: number) =>
      !isBlocked(rig.state, x, y) && !covered(x, y) && !isPit(rig.state, x, y);
    if (!free(out.x, out.y)) continue;
    const key = (x: number, y: number) => `${x},${y}`;
    const from = new Map<string, { x: number; y: number } | null>([[key(out.x, out.y), null]]);
    const queue = [out];
    let end: { x: number; y: number } | null = null;
    for (let i = 0; i < queue.length && !end; i++) {
      const at = must(queue[i]);
      if (DIRS.some(([dx, dy]) => isPit(rig.state, at.x + dx, at.y + dy))) {
        end = at;
        break;
      }
      for (const [dx, dy] of DIRS) {
        const next = { x: at.x + dx, y: at.y + dy };
        if (from.has(key(next.x, next.y)) || !free(next.x, next.y)) continue;
        from.set(key(next.x, next.y), at);
        queue.push(next);
      }
    }
    if (!end) continue;
    const tiles: { x: number; y: number }[] = [];
    let walk: { x: number; y: number } | null = end;
    while (walk) {
      tiles.unshift(walk);
      walk = from.get(key(walk.x, walk.y)) ?? null;
    }
    const path = tiles.map((t, i) => {
      const next = tiles[i + 1];
      // Towards the next belt; the last one points into the pit.
      const r = DIRS.findIndex(([dx, dy]) =>
        next ? t.x + dx === next.x && t.y + dy === next.y : isPit(rig.state, t.x + dx, t.y + dy),
      );
      return { ...t, rot: r as Rot };
    });
    if (!best || path.length < best.path.length) best = { spot, rot, path };
  }
  return must(best);
}

describe("a solo player reaches day 2 by hand", () => {
  it("chops, mines, crafts, builds a mine and a belt to the pit, hits the quota and continues", () => {
    const rig = createRig(1);
    const { spot, rot, path } = plan(rig);
    const belts = path.length;
    expect(belts).toBeGreaterThan(5);
    const planks = 5 + belts;
    const gears = 5 + belts;

    chop(rig, Math.ceil(planks / 2));
    make(rig, "plank", Math.ceil(planks / 2), "plank", 2);
    for (let made = 0; made < gears; made += 10) {
      const batch = Math.min(10, gears - made);
      gather(rig, "iron-ore", batch);
      gather(rig, "coal", batch);
      make(rig, "iron-plate", batch, "iron-plate", 1);
      make(rig, "gear", batch, "gear", 1);
    }
    make(rig, "mine", 1, "mine", 1);
    make(rig, "belt", belts, "belt", 1);

    // The mine first, then the belts from its output tile to the pit.
    const out = [
      { x: spot.x + 2, y: spot.y },
      { x: spot.x + 1, y: spot.y + 2 },
      { x: spot.x - 1, y: spot.y + 1 },
      { x: spot.x, y: spot.y - 1 },
    ][rot] as { x: number; y: number };
    goTo(rig, out.x + 0.5, out.y + 0.5);
    const slotOf = (item: ItemId) =>
      must(rig.state.players.p0).inv.findIndex((s) => s?.item === item);
    rig.act(0, { type: "place", slot: slotOf("mine"), item: "mine", x: spot.x, y: spot.y, rot });
    for (const t of path) {
      goTo(rig, t.x + 0.5, t.y + 0.5);
      rig.act(0, {
        type: "place",
        slot: slotOf("belt"),
        item: "belt",
        x: t.x,
        y: t.y,
        rot: t.rot,
      });
    }
    const builtAt = rig.state.dayTick;
    expect(builtAt).toBeLessThan(dayTicks(30) / 2); // well inside the first day

    // Walk to the pit's edge and wait for the day to end with the quota hit.
    goTo(rig, C - 3.5, C + 0.5);
    until(rig, () => rig.state.phase !== "day", dayTicks(30));
    expect(rig.state.phase).toBe("shift");
    expect(rig.state.earned).toBeGreaterThanOrEqual(rig.state.quota);
    rig.act(0, { type: "continueDay" });
    expect(rig.state).toMatchObject({ day: 2, phase: "day", quota: 12000 });
    expect(Object.keys(rig.world.reports)).toEqual(["1"]);
    expect(rig.head).toMatchObject({ reportId: 1, reportFirst: 1 });
    // A whole day played tick by tick: about 4 s on a CI runner, so 5 s was too tight.
  }, 30_000);
});

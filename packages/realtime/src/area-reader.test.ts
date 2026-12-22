/**
 * `RealtimeSession.area` (the board's view of the area cache, 2C): the same object `predict` gets,
 * a version that moves when items install and when a round makes a new cache, and nothing for a
 * game without `world`.
 */
import { describe, expect, it } from "vitest";
import { createRealtimeTable } from "./testing";
import { defineRealtimeGame } from "./types";
import { createWorldGame, startWorldTable, type TCache, type WorldFixture } from "./world.fixture";

const cacheOf = (fx: WorldFixture, i: number): TCache => {
  const cache = fx.predictCache.get(i);
  if (!cache) throw new Error(`seat ${i} has no cache`);
  return cache;
};

describe("session.area", () => {
  it("is the cache predict is given, and its version moves with every install", async () => {
    const fx = createWorldGame();
    const t = await startWorldTable(fx, 3);
    const guest = t.sessions[1];
    const area = guest?.area;
    expect(area).toBeDefined();
    let calls = 0;
    const off = area?.subscribe(() => {
      calls++;
    });
    const v0 = area?.version() ?? 0;
    await t.advance(4_000);
    guest?.attach().frame();
    expect(area?.get()).toBe(cacheOf(fx, 1));
    expect(cacheOf(fx, 1).items.has("c0")).toBe(true);
    expect(area?.version()).toBeGreaterThan(v0);
    expect(calls).toBeGreaterThan(0);
    // Unsubscribed: no more calls, the version still moves.
    off?.();
    const seen = calls;
    const v1 = area?.version() ?? 0;
    await t.advance(4_000);
    expect(calls).toBe(seen);
    expect(area?.version()).toBeGreaterThanOrEqual(v1);
  });

  it("the owner's own seat takes its pieces straight into its cache and signals too", async () => {
    const fx = createWorldGame();
    const t = await startWorldTable(fx, 3);
    const owner = t.sessions[0];
    const v0 = owner?.area?.version() ?? 0;
    await t.advance(4_000);
    owner?.attach().frame();
    expect(owner?.area?.get()).toBe(cacheOf(fx, 0));
    expect(cacheOf(fx, 0).items.has("c0")).toBe(true);
    expect(owner?.area?.version()).toBeGreaterThan(v0);
  });

  it("is undefined for a game without a world", async () => {
    const base = createWorldGame().game;
    const plain = defineRealtimeGame({
      ...base,
      id: "plain-test",
      owner: undefined,
      world: undefined,
    } as never);
    const t = await createRealtimeTable(plain, { seed: 5, players: 2 });
    expect(t.sessions[0]?.area).toBeUndefined();
  });
});

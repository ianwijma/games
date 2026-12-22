/**
 * Regression tests for the findings of slice 2C's design pass (docs/mine-or-die/specs/2c-stream-scale.md),
 * each first written as a reproduction (`repro R3-xx`).
 */
import { describe, expect, it } from "vitest";
import { MAX_AHEAD_TICKS } from "./types";
import { createWorldGame, startWorldTable } from "./world.fixture";

describe("2C regressions: retained worker", () => {
  it("repro R3-B4a: owner at the ahead limit drops and returns, a `world` run keeps its ticks (no rollback)", async () => {
    const fx = createWorldGame({ items: 1, itemBytes: 6_000 });
    const t = await startWorldTable(fx, 3);
    await t.ticks(30);
    const release = t.holdConfirmations(); // the relay stores, the owner never hears
    const checkpoint = t.hostGame()?.tick as number;
    await t.advance(1500);
    const reached = t.hostGame()?.tick as number;
    // The simulation paused at the ahead limit, not at the checkpoint.
    expect(reached).toBeGreaterThan(checkpoint);
    expect(reached - checkpoint).toBeLessThanOrEqual(MAX_AHEAD_TICKS + 7);

    await t.disconnect(0);
    await t.reconnect(0);
    // The same worker and world: the head never goes back.
    expect(fx.worlds).toHaveLength(1);
    expect(t.hostGame()?.tick as number).toBeGreaterThanOrEqual(reached);
    await release();
  });
});

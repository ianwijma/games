/**
 * Regression tests for the findings of slice 2C's design pass (docs/mine-or-die/specs/2c-stream-scale.md),
 * each first written as a reproduction (`repro R3-xx`).
 */
import { describe, expect, it, vi } from "vitest";
import { createRealtimeTable } from "./testing";
import { MAX_AHEAD_TICKS } from "./types";
import { createWorldGame, startWorldTable, type WorldTable } from "./world.fixture";

describe("2C regressions: a delayed worker port", () => {
  it("repro full-inflight: the owner's link drops before the worker's first full game; after the resume a reconnecting guest and a late joiner get a full game", async () => {
    const fx = createWorldGame({ items: 1, itemBytes: 6_000 }, { lateJoin: true });
    const t = (await createRealtimeTable(fx.game, {
      seed: 5,
      players: 3,
      workerDelayMs: 150,
    })) as WorldTable;
    const owner = t.sessions[0];
    await t.run(Promise.all(t.sessions.map((s) => s.setReady(true))));
    await t.run(owner?.start() as Promise<void>);
    // The worker has been loaded but its first full game is still on its way to the page.
    expect(t.game(0)).toBeNull();
    await t.disconnect(0);
    await t.reconnect(0);
    await t.advance(3_000);
    expect(t.game(0)).not.toBeNull();
    expect(t.game(1)).not.toBeNull();

    const fulls: number[] = [];
    const off = t.observe(({ direction, player, message }) => {
      if (direction === "down" && (message.data as { k?: string } | null)?.k === "f") {
        fulls.push(player);
      }
    });
    // A guest drops and comes back: a full game follows within a few seconds.
    await t.disconnect(1);
    await t.advance(500);
    await t.reconnect(1);
    await t.advance(3_000);
    expect(fulls).toContain(1);

    // A late joiner is given a full game too.
    const late = await t.addPlayer("Late");
    await t.advance(300);
    expect(owner?.letIn(t.sessions[late]?.getSnapshot().me as string)).toBe(true);
    await t.advance(3_000);
    expect(fulls).toContain(late);
    expect(t.game(late)).not.toBeNull();
    off();
  });
});

describe("2C regressions: the head and the area plan", () => {
  /** The area pieces each guest was sent, and the owner's view flag. */
  const watchPieces = (t: WorldTable) => {
    const got = new Set<number>();
    const off = t.observe(({ direction, player, message }) => {
      if (direction === "down" && (message.data as { k?: string } | null)?.k === "ar")
        got.add(player);
    });
    return { got, off };
  };

  it("repro head-packed: a head over 64,000 bytes raw that packs small does not stop the stream", async () => {
    const fx = createWorldGame({
      items: 2,
      itemBytes: 12_000,
      pieceBytes: 6_000,
      headFlat: 70_000,
    });
    const t = await startWorldTable(fx, 3);
    const seen = watchPieces(t);
    await t.advance(5_000);
    expect(seen.got.has(1)).toBe(true);
    expect(seen.got.has(2)).toBe(true);
    expect(t.sessions[0]?.getSnapshot().view?.areaStopped).toBeUndefined();
    seen.off();
  });

  it("repro head-stopped: a head that leaves no room for a piece (until its packed size is known) is told to the owner (areaStopped) and logged once, then streaming starts", async () => {
    const errors: string[] = [];
    const spy = vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
      errors.push(args.map(String).join(" "));
    });
    try {
      // 57,000 raw bytes of head (half of it does not pack): no 8,192-byte piece fits beside it
      // until the first commit has shown how small it packs.
      const fx = createWorldGame({
        items: 2,
        itemBytes: 12_000,
        pieceBytes: 6_000,
        headPad: 30_000,
        headFlat: 27_000,
      });
      const t = (await createRealtimeTable(fx.game, { seed: 5, players: 3 })) as WorldTable;
      let flagged = false;
      t.sessions[0]?.subscribe(() => {
        if (t.sessions[0]?.getSnapshot().view?.areaStopped) flagged = true;
      });
      const seen = watchPieces(t);
      await t.start();
      await t.advance(5_000);
      expect(flagged).toBe(true);
      expect(errors.filter((e) => e.includes("area stream")).length).toBe(1);
      // Then the commits go with pieces: the flag is gone and the guests got their area.
      expect(t.sessions[0]?.getSnapshot().view?.areaStopped).toBeUndefined();
      expect(seen.got.has(1)).toBe(true);
      expect(t.sessions[1]?.getSnapshot().view?.areaStopped).toBeUndefined();
      seen.off();
    } finally {
      spy.mockRestore();
    }
  });
});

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

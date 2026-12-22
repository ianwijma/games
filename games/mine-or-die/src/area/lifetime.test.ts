/**
 * 2C "World lifetime" with the real game and the D5-like world (running belts, players holding ore)
 * at a real table, and the guest cache's eviction news in the runtime. Each lifetime test keeps the
 * same worker and world object and compares the world against a reference run that never dropped.
 */
import { MAX_AHEAD_TICKS, type RealtimeCapture } from "@games/realtime";
import { describe, expect, it } from "vitest";
import type { Head } from "../types";
import { chunkInstalled, overviewGrid, ownInventory } from "./guest";
import { openTable, type TableRig } from "./harness";
import { interestChunks } from "./interest";
import { centreOfSeat, digest, digestOf, factory, runTo, unnamed, until } from "./scene";
import { trace } from "./trace";

/** A started table with the D5-like world set up before the first tick. */
async function d5(seats = 3, options: Parameters<typeof openTable>[3] = {}): Promise<TableRig> {
  const r = await openTable(seats, {}, 21, options);
  factory(r);
  return r;
}

/** Records the host's tick every step: it must never go down. */
function watchTicks(r: TableRig) {
  const seen: number[] = [];
  return {
    poll: async (ms: number) => {
      for (let spent = 0; spent < ms; spent += 10) {
        await r.t.advance(10);
        const tick = r.t.hostGame()?.tick;
        if (tick !== undefined) seen.push(tick);
      }
    },
    monotonic: () => seen.every((tick, i) => i === 0 || tick >= (seen[i - 1] as number)),
  };
}

/** What the world holds at tick `tick` when nothing ever dropped. */
async function reference(tick: number): Promise<string> {
  const ref = await d5();
  await runTo(ref, tick);
  return digest(ref);
}

describe("world lifetime with the D5-like world", () => {
  it("drop at the ahead limit: same worker and world, no belt item or held ore lost against a reference run, the head's tick never lowers, every seat gets its area again", async () => {
    const r = await d5();
    const { t } = r;
    await t.advance(1_000);
    const ticks = watchTicks(r);
    const tr = trace(r);
    const worker = r.world();
    const epoch0 = r.round().worldEpoch as number;
    expect(digest(r)).toContain("iron-ore"); // belts are running, ore is held
    const release = t.holdConfirmations();
    const confirmedAt = r.round().tick;
    await ticks.poll(1_500);
    const reached = r.round().tick;
    expect(reached - confirmedAt).toBeGreaterThanOrEqual(MAX_AHEAD_TICKS - 6);
    expect(reached - confirmedAt).toBeLessThanOrEqual(MAX_AHEAD_TICKS + 7);
    const seats = [...r.head().seats];
    const heldDigest = digestOf(r.world(), seats);
    await t.disconnect(0);
    await ticks.poll(200);
    expect(digestOf(r.world(), seats)).toBe(heldDigest); // held: nothing ran
    await t.reconnect(0);
    await release();
    await ticks.poll(3_000);
    expect(r.world()).toBe(worker);
    expect(r.round().tick).toBeGreaterThan(reached);
    expect(ticks.monotonic()).toBe(true);
    expect(r.round().worldEpoch).toBe(epoch0 + 1);
    // The capture was committed under the new epoch, with the owner ready.
    const capture = tr.commits.find((c) => c.epoch === epoch0 + 1);
    expect(capture?.owner).toBe("ready");
    expect(capture?.bare).toBeLessThanOrEqual(48_000);
    // Every guest got its area again, in the new epoch.
    for (const seat of [1, 2]) {
      const again = tr.received.filter((x) => x.player === seat && x.ar.we === epoch0 + 1);
      expect(again.length, `seat ${seat}`).toBeGreaterThan(0);
    }
    // No belt item and no held ore lost: the world equals a run that never dropped, at this tick.
    const now = r.round().tick;
    const mine = digest(r);
    expect(mine).toBe(await reference(now));
    tr.off();
  }, 120_000);

  it("a page reload loads the newest save: the old worker is gone, nothing is lost against the reference at the save's tick", async () => {
    let envelope: unknown = null;
    const r = await d5(3, {
      sessionOptions: (i) =>
        i === 0
          ? { restore: { load: () => Promise.resolve({ status: "save", envelope } as never) } }
          : {},
    });
    const { t } = r;
    await t.advance(1_200);
    const before = r.world();
    const cap = (await t.run(
      t.sessions[0]?.capture({ pause: false, kind: "linkLost" }) as Promise<RealtimeCapture<Head>>,
    )) as RealtimeCapture<Head>;
    envelope = cap.toEnvelope({ worldId: "w", name: "W", createdAt: 1, savedAt: 2, revision: 1 });
    const saved = (envelope as { data: { world: unknown } }).data.world;
    // The capture's world is what a run that never dropped holds at that tick.
    const ref = await d5();
    await runTo(ref, cap.tick);
    expect(unnamed(r.head().seats, JSON.stringify(saved))).toBe(digest(ref));
    await t.reload(0);
    await t.advance(2_000);
    expect(r.world()).not.toBe(before); // a world built from the save
    expect(r.round().tick).toBeGreaterThanOrEqual(cap.tick);
  }, 120_000);
});

describe("the owner's own cache over a delayed worker", () => {
  /** The link drops `at` ms after the start, while the worker's answer for the owner is on its way. */
  const ownStreamAfterDrop = async (at: number) => {
    const r = await openTable(2, {}, 21, { workerDelayMs: 40 });
    const { t } = r;
    await t.advance(at);
    await t.disconnect(0);
    await t.advance(300);
    await t.reconnect(0);
    await t.advance(6_000);
    const cache = r.cacheOf(0);
    const me = r.head().players[r.idOf(0)];
    const view = interestChunks(me?.x ?? 0, me?.y ?? 0, r.head().settings.side, 2);
    expect(view.filter((c) => chunkInstalled(cache, c.key)).length).toBe(view.length);
    expect(overviewGrid(cache).grid).not.toBeNull();
    expect(ownInventory(cache)).not.toBeNull();
  };

  it("repro owner-own-stream: the link drops while the owner's own items are on their way from the worker; after the resume its view, overview and inventory arrive", async () => {
    await ownStreamAfterDrop(400);
  }, 120_000);

  it("repro owner-own-stream (other moment): the same, a little later", async () => {
    await ownStreamAfterDrop(450);
  }, 120_000);
});

describe("the guest cache in the runtime", () => {
  it("eviction news reaches the owner: a chunk the guest dropped past 200 comes back in full", async () => {
    const r = await openTable(2, { side: 2048 });
    const { t } = r;
    await t.advance(2_000);
    const tr = trace(r);
    const home = centreOfSeat(r, 1);
    const homeKey = `${home.cx},${home.cy}`;
    expect(chunkInstalled(r.cacheOf(1), homeKey)).toBe(true);
    // A ghost can stand anywhere; nine jumps of 5 chunks: 9 x 25 chunks, none shared.
    expect((await t.tool(1, "ghost", { on: true })).outcome).toBe("accepted");
    await t.advance(700);
    for (let i = 1; i <= 9; i++) {
      // East along home's row, 5 chunks at a time: home is the farthest from the end.
      const x = (home.cx + i * 5) * 16 + 8;
      const y = home.cy * 16 + 8;
      let done = false;
      let last = "";
      for (let d = 0; d < 36 && !done; d++) {
        const answer = await t.tool(1, "teleport", { x: x + (d % 6), y: y + Math.floor(d / 6) });
        done = answer.outcome === "accepted";
        last = JSON.stringify(answer);
        if (!done) await t.advance(700); // the cheat is rate limited
      }
      expect(done, `jump ${i}: ${last}`).toBe(true);
      // Wait for the whole view of the new place (25 chunks), as a player standing there would.
      await until(
        r,
        () => {
          const p = r.head().players[r.idOf(1)];
          return interestChunks(p?.x ?? 0, p?.y ?? 0, 2048, 2).every((c) =>
            chunkInstalled(r.cacheOf(1), c.key),
          );
        },
        20_000,
      );
    }
    const cache = r.cacheOf(1);
    expect(cache.chunks.size).toBeLessThanOrEqual(200);
    expect(chunkInstalled(cache, homeKey)).toBe(false);
    // The owner heard of the drop (an ack named it).
    const drops = tr.acks.flatMap((a) => (a.ack as { g?: { drop?: string[] } }).g?.drop ?? []);
    expect(drops).toContain(homeKey);
    // Back home: the chunk comes again, in full (no diff base).
    const from = t.clock.now();
    expect(
      (await t.tool(1, "teleport", { x: home.cx * 16 + 8, y: home.cy * 16 + 8 })).outcome,
    ).toBe("accepted");
    await until(r, () => chunkInstalled(r.cacheOf(1), homeKey), 20_000);
    const again = tr
      .pieces(r.idOf(1))
      .filter((p) => p.kind === "ch" && p.key === homeKey && p.at > from);
    expect(again.length).toBeGreaterThan(0);
    expect(again.every((p) => (p.d as { from?: number }).from === undefined)).toBe(true);
    expect(chunkInstalled(r.cacheOf(1), homeKey)).toBe(true);
    tr.off();
  }, 120_000);
});

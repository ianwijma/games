/**
 * 2C "World lifetime" (`createRealtimeTable` with the test world): a `world` run outlives the owner's
 * term. Each test is one interleaving of the spec's list; each keeps the same worker and world
 * object, loses no belt item or held item against what a run without a drop makes (the fixture's
 * world is a function of the tick), and never lowers the head's tick.
 */
import { GameError } from "@games/game";
import { unpackNow } from "@games/game/testing";
import { utf8Length } from "@games/net";
import type { ClientMessage } from "@games/protocol";
import { encode } from "@games/protocol";
import { describe, expect, it, vi } from "vitest";
import type { RealtimeCapture } from "./client";
import { createRealtimeTable, delayedWorkerByDefault } from "./testing";
import { MAX_AHEAD_TICKS, type RoundState, WORLD_MAKE_TIMEOUT_MS } from "./types";
import {
  createWorldGame,
  type Head,
  startWorldTable,
  type WorldFixture,
  type WorldTable,
} from "./world.fixture";

const idOf = (t: WorldTable, i: number) => t.sessions[i]?.getSnapshot().me as string;
const kindOf = (data: unknown) => (data as { k?: string } | null)?.k;
const headTick = (t: WorldTable) => t.hostGame()?.tick as number;
const epochOf = (t: WorldTable) => t.hostGame()?.worldEpoch as number;

/** Records the host's tick every step: it must never go down. */
function watchTicks(t: WorldTable) {
  const seen: number[] = [];
  let timer = true;
  const poll = async (ms: number) => {
    for (let spent = 0; spent < ms && timer; spent += 10) {
      await t.advance(10);
      const tick = t.hostGame()?.tick;
      if (tick !== undefined) seen.push(tick);
    }
  };
  return {
    poll,
    stop: () => {
      timer = false;
    },
    monotonic: () => seen.every((tick, i) => i === 0 || tick >= (seen[i - 1] as number)),
    seen,
  };
}

/** The world is a function of the head's tick: nothing was lost, nothing was made twice. */
function expectNoItemLost(fx: WorldFixture, t: WorldTable, seats = [0, 1, 2]) {
  const tick = headTick(t);
  const world = fx.world();
  expect(world.belt).toBe(tick);
  expect(world.ticks).toBe(tick);
  for (const i of seats) {
    expect(world.held.get(idOf(t, i)) ?? 0, `seat ${i}`).toBe(Math.floor(tick / 5));
  }
}

/** Every commit the owner's page puts on its socket, with the mark and the seq. */
function commitsOf(t: WorldTable) {
  const list: { seq: number; owner?: string; tick: number; epoch: number; out: number }[] = [];
  const pieces: { to: string; we: number; s: number; seq: number }[] = [];
  const off = t.rewriteUp(0, (m: ClientMessage) => {
    if (m.t === "commit") {
      const game = (unpackNow(m.state) as { game?: RoundState<Head> | null } | null)?.game;
      for (const entry of m.out ?? []) {
        const d = unpackNow(entry.d) as { k?: string; we: number; s: number } | null;
        if (d?.k === "ar") pieces.push({ to: entry.to as string, we: d.we, s: d.s, seq: m.seq });
      }
      list.push({
        seq: m.seq,
        ...(m.owner !== undefined && { owner: m.owner }),
        tick: game?.tick ?? -1,
        epoch: game?.worldEpoch ?? -1,
        out: m.out?.length ?? 0,
      });
    }
    return undefined;
  });
  return { list, pieces, off };
}

/** What guests see: snapshots and area pieces, by time. */
function guestsSee(t: WorldTable) {
  const snaps: { at: number; player: number; tick: number }[] = [];
  const pieces: { at: number; player: number; we: number; s: number }[] = [];
  const fulls: { at: number; player: number; restore: boolean }[] = [];
  const off = t.observe(({ direction, player, message }) => {
    if (direction !== "down" || player === 0) return;
    const at = t.clock.now();
    const d = message.data as Record<string, unknown> | null;
    if (kindOf(d) === "s") snaps.push({ at, player, tick: (d as { t: number }).t });
    if (kindOf(d) === "ar") {
      pieces.push({ at, player, we: (d as { we: number }).we, s: (d as { s: number }).s });
    }
    if (kindOf(d) === "f") fulls.push({ at, player, restore: (d as { x?: number }).x === 1 });
  });
  return { snaps, pieces, fulls, off };
}

const fixture = () => createWorldGame({ items: 2, itemBytes: 12_000, pieceBytes: 6_000 });

describe("world lifetime: a term change keeps the run", () => {
  it("drop at the ahead limit: the capture is committed under a new worldEpoch, its confirmation resumes the worker, every seat gets its area again", async () => {
    const fx = fixture();
    const t = await startWorldTable(fx, 3);
    await t.advance(1_000);
    const guests = guestsSee(t);
    const commits = commitsOf(t);
    const ticks = watchTicks(t);
    const worker = fx.world();
    const epoch0 = epochOf(t);
    const release = t.holdConfirmations();
    const confirmedAt = headTick(t);
    await ticks.poll(1_500);
    const reached = headTick(t);
    // Paused at the ahead limit, not at the checkpoint (the relay stored what the owner never heard of).
    expect(reached - confirmedAt).toBeGreaterThanOrEqual(MAX_AHEAD_TICKS - 6);
    expect(reached - confirmedAt).toBeLessThanOrEqual(MAX_AHEAD_TICKS + 7);

    const snapsBefore = guests.snaps.length;
    await t.disconnect(0);
    await ticks.poll(200);
    // Held: no tick runs and no guest hears the old run.
    expect(fx.world().ticks).toBe(reached);
    const snapsDuring = guests.snaps.length;
    await t.reconnect(0);
    await release();
    await ticks.poll(3_000);

    expect(fx.worlds).toHaveLength(1);
    expect(fx.world()).toBe(worker);
    expect(headTick(t)).toBeGreaterThan(reached);
    expect(ticks.monotonic()).toBe(true);
    expectNoItemLost(fx, t);
    expect(epochOf(t)).toBe(epoch0 + 1);
    // No output of the old run reached a guest after the hold: only newer ticks follow.
    const after = guests.snaps.slice(snapsDuring);
    expect(snapsDuring).toBeGreaterThanOrEqual(snapsBefore);
    expect(after.every((s) => s.tick >= reached)).toBe(true);
    // The capture was committed under the new epoch with the owner's mark.
    const capture = commits.list.find((c) => c.epoch === epoch0 + 1);
    expect(capture).toBeDefined();
    expect(capture?.tick).toBe(reached);
    expect(capture?.owner).toBe("ready");
    expect(capture?.out).toBe(0);
    expect(t.ownerState()?.deadline ?? null).toBeNull();
    // Every guest gets its full game and its area again under the new epoch, in a new stream.
    for (const g of [1, 2]) {
      expect(guests.fulls.some((f) => f.player === g && f.restore)).toBe(true);
      const mine = commits.pieces.filter((p) => p.to === idOf(t, g));
      expect(mine.some((p) => p.we === epoch0)).toBe(true);
      expect(mine.some((p) => p.we === epoch0 + 1)).toBe(true);
      // A new stream: the number only grew.
      const first = mine.find((p) => p.we === epoch0 + 1) as { s: number };
      expect(first.s).toBeGreaterThan((mine.find((p) => p.we === epoch0) as { s: number }).s);
    }
    guests.off();
    commits.off();
  });

  it("with the page hidden the capture carries `away`, and the owner wait clears at the first commit after the page is visible", async () => {
    const fx = fixture();
    const t = await startWorldTable(fx, 3);
    await t.advance(500);
    const commits = commitsOf(t);
    await t.disconnect(0);
    await t.setVisible(0, false);
    await t.reconnect(0);
    await t.advance(500);
    const capture = commits.list.find((c) => c.epoch === 2);
    expect(capture?.owner).toBe("away");
    expect(t.ownerState()?.deadline).not.toBeNull();
    await t.setVisible(0, true);
    await t.advance(1_000);
    expect(t.ownerState()?.deadline ?? null).toBeNull();
    expect(commits.list.some((c) => c.owner === "ready")).toBe(true);
    expect(fx.worlds).toHaveLength(1);
    commits.off();
  });

  it("a hidden owner page keeps the run: same worker and world, no tick while hidden, no rollback, owner away then ready", async () => {
    const fx = fixture();
    const t = await startWorldTable(fx, 3);
    await t.advance(1_000);
    const commits = commitsOf(t);
    const ticks = watchTicks(t);
    const worker = fx.world();
    const before = headTick(t);
    expect(before).toBeGreaterThan(0);
    await t.setVisible(0, false);
    await ticks.poll(200);
    // Away: the head is committed marked `away` and the owner's wait counts down.
    expect(t.ownerState()?.deadline).not.toBeNull();
    expect(commits.list.some((c) => c.owner === "away")).toBe(true);
    const frozen = fx.world().ticks;
    await ticks.poll(2_000);
    expect(fx.world().ticks).toBe(frozen);
    expect(fx.world()).toBe(worker);

    await t.setVisible(0, true);
    await ticks.poll(1_500);
    // Back: the same worker and world go on, the owner is ready and the wait is over.
    expect(fx.worlds).toHaveLength(1);
    expect(fx.world()).toBe(worker);
    expect(fx.world().ticks).toBeGreaterThan(frozen);
    expect(t.ownerState()?.deadline ?? null).toBeNull();
    expect(commits.list.some((c) => c.owner === "ready")).toBe(true);
    expect(ticks.monotonic()).toBe(true);
    expect(headTick(t)).toBeGreaterThan(before);
    // The hidden time was not caught up: far fewer ticks than the wall time between.
    expect(fx.world().ticks - frozen).toBeLessThan(60);
    expectNoItemLost(fx, t);
    commits.off();
  });

  it("watchdog twice: the owner page frozen past two watchdog removals, then woken: two rebinds, the older `captured` is dropped, one resume", async () => {
    const fx = fixture();
    const t = await startWorldTable(fx, 3);
    await t.advance(800);
    const ticks = watchTicks(t);
    const commits = commitsOf(t);
    const epoch0 = epochOf(t);
    t.freeze(0);
    await t.advance(12_000); // the relay's watchdog removes the owner more than once
    await t.wake(0);
    await ticks.poll(2_000);
    expect(fx.worlds).toHaveLength(1);
    expect(ticks.monotonic()).toBe(true);
    expectNoItemLost(fx, t);
    expect(epochOf(t)).toBeGreaterThan(epoch0);
    // Each capture bumped the epoch once; the run went on from the newest only. With a synchronous
    // worker port each rebind is answered before the next starts (two captures); with a delayed one
    // the second can come before the first is answered, and the first answer is dropped.
    const captures = commits.list.filter((c) => c.owner === "ready" && c.epoch > epoch0);
    const epochs = captures.map((c) => c.epoch);
    expect(epochs.length).toBeGreaterThanOrEqual(1);
    expect(epochs).toEqual(epochs.map((_, i) => epoch0 + 1 + i));
    expect(epochOf(t)).toBe(epoch0 + epochs.length);
    commits.off();
  });

  it("two rebinds before the worker answers: the older `captured` is dropped, one capture is committed (worldEpoch + 2) and one resume follows", async () => {
    const fx = fixture();
    const t = await startWorldTable(fx, 3);
    await t.advance(800);
    const commits = commitsOf(t);
    const ticks = watchTicks(t);
    const epoch0 = epochOf(t);
    const held = fx.world().ticks;
    await t.disconnect(0);
    t.freezeSimulation(0); // the worker answers nothing yet
    await t.reconnect(0);
    await t.disconnect(0);
    await t.reconnect(0);
    await t.wakeSimulation(0);
    await ticks.poll(2_000);
    const captures = commits.list.filter((c) => c.owner === "ready" && c.epoch > epoch0);
    expect(captures.map((c) => c.epoch)).toEqual([epoch0 + 2]);
    expect(captures[0]?.tick).toBeGreaterThanOrEqual(held);
    expect(fx.worlds).toHaveLength(1);
    expect(ticks.monotonic()).toBe(true);
    expectNoItemLost(fx, t);
    commits.off();
  });

  it("lost confirmation: the capture's `committed` is lost and the link drops; the next capture has worldEpoch + 2 and resumes", async () => {
    const fx = fixture();
    const t = await startWorldTable(fx, 3);
    await t.advance(800);
    const ticks = watchTicks(t);
    const epoch0 = epochOf(t);
    await t.disconnect(0);
    const lose = t.block(0, "down", (m) => m.channel === "commit" || m.to === idOf(t, 0));
    // The owner is back, its capture is stored by the relay but the answer never arrives.
    await t.reconnect(0);
    await t.advance(300);
    lose();
    await t.disconnect(0);
    await t.reconnect(0);
    await ticks.poll(2_000);
    expect(fx.worlds).toHaveLength(1);
    expect(ticks.monotonic()).toBe(true);
    expectNoItemLost(fx, t);
    expect(epochOf(t)).toBeGreaterThanOrEqual(epoch0 + 2);
  });

  it("a duplicate `committed` does nothing", async () => {
    const fx = fixture();
    const t = await startWorldTable(fx, 3);
    await t.advance(800);
    const undo = t.duplicateConfirmations();
    const commits = commitsOf(t);
    const ticks = watchTicks(t);
    const epoch0 = epochOf(t);
    await t.disconnect(0);
    await t.reconnect(0);
    await ticks.poll(1_500);
    undo();
    expect(epochOf(t)).toBe(epoch0 + 1);
    expect(commits.list.filter((c) => c.owner === "ready" && c.epoch > epoch0)).toHaveLength(1);
    expect(ticks.monotonic()).toBe(true);
    expectNoItemLost(fx, t);
    commits.off();
  });

  it("a stale 2B `resume` does not end the hold: the held worker stays still until its capture is confirmed", async () => {
    const fx = fixture();
    const t = await startWorldTable(fx, 3);
    await t.advance(800);
    const ticks = watchTicks(t);
    const release = t.holdConfirmations();
    await t.disconnect(0);
    const held = fx.world().ticks;
    t.sessions[0]?.resumeCapture();
    await t.advance(300);
    expect(fx.world().ticks).toBe(held); // held
    await t.reconnect(0); // confirming: the capture's answer is held back
    t.sessions[0]?.resumeCapture();
    await t.advance(300);
    expect(fx.world().ticks).toBe(held);
    await release();
    await ticks.poll(500);
    expect(fx.world().ticks).toBeGreaterThan(held);
    expect(ticks.monotonic()).toBe(true);
    expectNoItemLost(fx, t);
  });
});

/** A commit of the owner that carries the head of `epoch`: lost, or sent with a stale relay epoch. */
function refuseCapture(t: WorldTable, epoch: number, how: "lose" | "stale") {
  let done = false;
  return t.rewriteUp(0, (m: ClientMessage) => {
    if (done || m.t !== "commit") return undefined;
    const game = (unpackNow(m.state) as { game?: RoundState<Head> | null } | null)?.game;
    if (game?.worldEpoch !== epoch) return undefined;
    done = true;
    return how === "lose" ? null : { ...m, epoch: m.epoch - 1 };
  });
}

describe("world lifetime: a capture dropped for size", () => {
  it("fails the run, and a later `committed` never makes the dropped head the confirmed one", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const fx = fixture();
    const t = await startWorldTable(fx, 3);
    await t.advance(800);
    const small = (t.savedGame() as RoundState<Head>).tick;
    const epoch0 = t.savedGame()?.worldEpoch;
    // The worker's head grows past the 48,000 limit (it does not compress), then the rebind.
    fx.world().growHead = 60_000;
    await t.advance(100); // the worker ticks on, its saves are dropped for size
    await t.disconnect(0);
    await t.reconnect(0); // the capture at the held tick carries the big head
    await t.advance(1_000);
    expect(t.sessions[0]?.getSnapshot().view?.loadFailed).toBe(true);
    // The relay never stored the capture.
    expect(t.savedGame()?.game.pad.length).toBeLessThan(60_000);
    expect(t.savedGame()?.tick).toBeGreaterThanOrEqual(small);
    // Later commits of the page (its heartbeat) are confirmed by the relay: the head it stores is
    // still the last one it was sent, never the dropped capture.
    await t.advance(5_000);
    expect(t.sessions[0]?.getSnapshot().view?.loadFailed).toBe(true);
    expect(t.savedGame()?.game.pad.length).toBeLessThan(60_000);
    expect(t.savedGame()?.worldEpoch).toBe(epoch0);
    spy.mockRestore();
  });
});

describe("world lifetime: a capture the relay refuses", () => {
  it("refused on an open socket (an `error` that names its seq): a new rebind under worldEpoch + 1 again, then the resume", async () => {
    const fx = fixture();
    const t = await startWorldTable(fx, 3);
    await t.advance(800);
    const commits = commitsOf(t);
    const ticks = watchTicks(t);
    const epoch0 = epochOf(t);
    const undo = refuseCapture(t, epoch0 + 1, "stale");
    await t.disconnect(0);
    await t.reconnect(0);
    await ticks.poll(2_000);
    undo();
    const captures = commits.list.filter((c) => c.owner === "ready" && c.epoch > epoch0);
    expect(captures.map((c) => c.epoch)).toEqual([epoch0 + 1, epoch0 + 2]);
    expect(epochOf(t)).toBe(epoch0 + 2);
    expect(fx.worlds).toHaveLength(1);
    expect(ticks.monotonic()).toBe(true);
    expectNoItemLost(fx, t);
    // The `ready` mark went out again with the retry: the owner's wait is over.
    expect(t.ownerState()?.deadline ?? null).toBeNull();
    expect(t.ownerState()?.loading).toBe(false);
    commits.off();
  });

  // The premise is a commit that follows the lost capture: with a synchronous worker port the
  // takeover's head commit does, with a delayed one it comes before it. A real socket never loses
  // a message and stays open, so the case is only the synchronous order's.
  it("refused with an `error` that has no seq, a later commit is confirmed: that seq proves it and resumes (W4)", async (ctx) => {
    if (delayedWorkerByDefault) ctx.skip();
    const fx = fixture();
    const t = await startWorldTable(fx, 3);
    await t.advance(800);
    const commits = commitsOf(t);
    const ticks = watchTicks(t);
    const epoch0 = epochOf(t);
    const undo = refuseCapture(t, epoch0 + 1, "lose"); // never reaches the relay: no error at all
    await t.disconnect(0);
    await t.reconnect(0);
    await ticks.poll(2_000);
    undo();
    // No second rebind: the later commit's `committed` was enough.
    expect(epochOf(t)).toBe(epoch0 + 1);
    expect(ticks.monotonic()).toBe(true);
    expect(fx.world().ticks).toBeGreaterThan(
      commits.list.find((c) => c.epoch === epoch0 + 1)?.tick ?? 0,
    );
    expectNoItemLost(fx, t);
    commits.off();
  });

  it("the `ready` mark is sent again after a refused capture and counts on its own `committed`", async (ctx) => {
    if (delayedWorkerByDefault) ctx.skip();
    const fx = fixture();
    const t = await startWorldTable(fx, 3);
    await t.advance(800);
    const commits = commitsOf(t);
    const epoch0 = epochOf(t);
    const undo = refuseCapture(t, epoch0 + 1, "lose");
    await t.disconnect(0);
    await t.reconnect(0);
    await t.advance(2_000);
    undo();
    const marks = commits.list.filter((c) => c.owner === "ready" && c.seq > 0);
    // The lost one and the one that carried it again.
    expect(marks.length).toBeGreaterThanOrEqual(2);
    expect(t.ownerState()?.deadline ?? null).toBeNull();
    expect(t.ownerState()?.loading).toBe(false);
    commits.off();
  });
});

/** Every commit with a head of `epoch` or later is refused (a stale relay epoch), `limit` times. */
function refuseCaptures(t: WorldTable, epoch: number, limit: number) {
  const heads = new Set<number>();
  const off = t.rewriteUp(0, (m: ClientMessage) => {
    if (m.t !== "commit" || heads.size >= limit) return undefined;
    const game = (unpackNow(m.state) as { game?: RoundState<Head> | null } | null)?.game;
    if ((game?.worldEpoch ?? 0) < epoch) return undefined;
    heads.add(game?.worldEpoch as number);
    return { ...m, epoch: m.epoch - 1 };
  });
  /** The captures refused: one per world epoch (a re-sent mark of the same head is not another). */
  return { off, count: () => heads.size };
}

describe("world lifetime: refusals and the seating", () => {
  it("a refused capture with a missing lateJoin seat: playerGone runs once, seatGen never goes back", async () => {
    const fx = createWorldGame({ items: 1, itemBytes: 6_000 }, { lateJoin: true });
    const t = await startWorldTable(fx, 3);
    await t.advance(800);
    const gen = t.hostGame()?.seatGen as number;
    const epoch0 = epochOf(t);
    await t.disconnect(0);
    await t.advance(100);
    await t.run(t.sessions[2]?.leaveConfirmed() as Promise<void>);
    const gone0 = fx.gone.length;
    const undo = refuseCapture(t, epoch0 + 1, "stale");
    await t.reconnect(0);
    const gens: number[] = [];
    for (let spent = 0; spent < 2_000; spent += 10) {
      await t.advance(10);
      gens.push(t.hostGame()?.seatGen as number);
    }
    undo();
    expect(epochOf(t)).toBe(epoch0 + 2); // refused once, rebound once
    expect(fx.gone.slice(gone0).filter((id) => id === idOf(t, 2))).toHaveLength(1);
    expect(gens.every((g, i) => i === 0 || g >= (gens[i - 1] as number))).toBe(true);
    expect(t.hostGame()?.seatGen).toBe(gen + 1);
    expect(t.hostGame()?.seats).not.toContain(idOf(t, 2));
    expect(t.savedGame()?.seatGen).toBe(gen + 1);
  });

  it("a relay that refuses every capture: five more rebinds in the term, then the run fails and Retry loads the save", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const fx = fixture();
    let envelope: unknown = null;
    const t = await startWorldTable(fx, 3, {
      sessionOptions: (i) =>
        i === 0
          ? { restore: { load: () => Promise.resolve({ status: "save", envelope } as never) } }
          : {},
    });
    await t.advance(800);
    const cap = (await t.run(
      t.sessions[0]?.capture({ pause: false, kind: "linkLost" }) as Promise<RealtimeCapture<Head>>,
    )) as RealtimeCapture<Head>;
    envelope = cap.toEnvelope({ worldId: "w", name: "W", createdAt: 1, savedAt: 2, revision: 1 });
    const epoch0 = epochOf(t);
    const refuse = refuseCaptures(t, epoch0 + 1, 7);
    await t.disconnect(0);
    await t.reconnect(0);
    await t.advance(1_000); // inside the relay's 3 s watchdog
    refuse.off();
    // The first capture and five more, no sixth rebind: the run failed.
    expect(refuse.count()).toBe(6);
    expect(t.sessions[0]?.getSnapshot().view?.loadFailed).toBe(true);
    expect(fx.worlds).toHaveLength(1);
    const dead = fx.world().ticks;
    t.sessions[0]?.retryLoad();
    await t.advance(2_000);
    expect(t.sessions[0]?.getSnapshot().view?.loadFailed).toBeUndefined();
    expect(fx.worlds).toHaveLength(2); // built from the save
    expect(fx.worlds[0]?.ticks).toBe(dead); // the old worker ended
    expect(fx.world().ticks).toBeGreaterThan(cap.tick);
    spy.mockRestore();
  });

  it("Retry after a failed rebind gives the owner a new area cache (the new worker's version counters restart)", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const fx = fixture();
    let envelope: unknown = null;
    const t = await startWorldTable(fx, 3, {
      sessionOptions: (i) =>
        i === 0
          ? { restore: { load: () => Promise.resolve({ status: "save", envelope } as never) } }
          : {},
    });
    await t.advance(800);
    const cap = (await t.run(
      t.sessions[0]?.capture({ pause: false, kind: "linkLost" }) as Promise<RealtimeCapture<Head>>,
    )) as RealtimeCapture<Head>;
    envelope = cap.toEnvelope({ worldId: "w", name: "W", createdAt: 1, savedAt: 2, revision: 1 });
    const refuse = refuseCaptures(t, epochOf(t) + 1, 7);
    await t.disconnect(0);
    await t.reconnect(0);
    await t.advance(1_000);
    refuse.off();
    expect(t.sessions[0]?.getSnapshot().view?.loadFailed).toBe(true);
    const area = t.sessions[0]?.area;
    const before = area?.get();
    const version = area?.version() as number;
    expect(before).toBeDefined();
    let bumps = 0;
    const off = area?.subscribe(() => bumps++);
    t.sessions[0]?.retryLoad();
    await t.advance(2_000);
    off?.();
    expect(t.sessions[0]?.getSnapshot().view?.loadFailed).toBeUndefined();
    expect(area?.get()).toBeDefined();
    expect(area?.get()).not.toBe(before); // a new cache: old versions cannot shadow the new worker's
    expect(area?.version() as number).toBeGreaterThan(version);
    expect(bumps).toBeGreaterThan(0);
    spy.mockRestore();
  });

  it("a departure at the rebind that ends the round: `over` is not dropped", async () => {
    const fx = createWorldGame({ items: 1, itemBytes: 6_000 }, { lateJoin: true });
    const t = await startWorldTable(fx, 3);
    await t.advance(800);
    await t.disconnect(0);
    await t.advance(100);
    await t.run(t.sessions[2]?.leaveConfirmed() as Promise<void>);
    fx.ending.when = true; // the rules end the round when the rebind checks them
    await t.reconnect(0);
    await t.advance(1_500);
    expect(t.sessions[1]?.getSnapshot().phase).toBe("ended");
  });

  it("the takeover and capture commits are charged to the upload bucket after a resume", async () => {
    const fx = fixture();
    const t = await startWorldTable(fx, 3, {
      sessionOptions: (i) => (i === 0 ? { stats: true } : {}),
    });
    await t.advance(800);
    let sent = 0;
    const gaps: number[] = [];
    const off = t.rewriteUp(0, (m: ClientMessage) => {
      if (m.t === "commit") {
        const charged = t.sessions[0]?.stats()?.area?.charged as number;
        gaps.push(charged - sent);
      }
      sent += utf8Length(encode(m));
      return undefined;
    });
    await t.advance(300);
    await t.disconnect(0);
    await t.reconnect(0);
    await t.advance(2_000);
    off();
    expect(epochOf(t)).toBeGreaterThan(1);
    // A charge made at a commit covers what was sent before it: once the capture is resumed, the
    // gap between charged and sent is what it was before the drop (the takeover and the capture
    // commit are in `charged`).
    expect(gaps.length).toBeGreaterThan(3);
    expect(gaps[gaps.length - 1]).toBe(gaps[0]);
  });
});

describe("world lifetime: seats and guests", () => {
  it("a seat that leaves while the owner is offline departs at the rebind (out of `seats`, seatGen + 1)", async () => {
    const fx = createWorldGame({ items: 1, itemBytes: 6_000 }, { lateJoin: true });
    const t = await startWorldTable(fx, 3);
    await t.advance(800);
    const gen = t.hostGame()?.seatGen as number;
    await t.disconnect(0);
    await t.advance(100);
    await t.run(t.sessions[2]?.leaveConfirmed() as Promise<void>);
    await t.reconnect(0);
    await t.advance(1_500);
    expect(fx.worlds).toHaveLength(1);
    expect(t.hostGame()?.seats).not.toContain(idOf(t, 2));
    expect(t.hostGame()?.seatGen).toBe(gen + 1);
    expect(t.savedGame()?.seats).not.toContain(idOf(t, 2));
    expectNoItemLost(fx, t, [0, 1]);
  });

  it("a seat that leaves while the owner confirms is departed at the held tick and is in the next save", async () => {
    const fx = createWorldGame({ items: 1, itemBytes: 6_000 }, { lateJoin: true });
    const t = await startWorldTable(fx, 3);
    await t.advance(800);
    const gen = t.hostGame()?.seatGen as number;
    const release = t.holdConfirmations();
    await t.disconnect(0);
    await t.reconnect(0); // confirming
    await t.advance(100);
    const heldTick = headTick(t);
    await t.run(t.sessions[2]?.leaveConfirmed() as Promise<void>);
    await t.advance(20); // the departure is a message to the worker
    expect(headTick(t)).toBe(heldTick); // applied at the held tick, no tick ran
    expect(t.hostGame()?.seats).not.toContain(idOf(t, 2));
    await release();
    await t.advance(1_000);
    expect(t.savedGame()?.seats).not.toContain(idOf(t, 2));
    expect(t.savedGame()?.seatGen).toBe(gen + 1);
    expect(fx.worlds).toHaveLength(1);
  });

  it("a guest that reconnects while the owner confirms gets its full game after the resume, with a new area stream", async () => {
    const fx = fixture();
    const t = await startWorldTable(fx, 3);
    await t.advance(1_500);
    const guests = guestsSee(t);
    const release = t.holdConfirmations();
    await t.disconnect(0);
    await t.reconnect(0); // confirming: the capture's answer is held
    await t.advance(200);
    await t.disconnect(1);
    await t.reconnect(1);
    await t.advance(300);
    const before = guests.fulls.filter((f) => f.player === 1).length;
    await release();
    await t.advance(1_500);
    expect(guests.fulls.filter((f) => f.player === 1).length).toBeGreaterThan(before);
    expect(guests.pieces.some((p) => p.player === 1 && p.we === epochOf(t))).toBe(true);
    expectNoItemLost(fx, t);
    guests.off();
  });

  it("a relay restart to a same-round, older checkpoint: the world wins and nothing is rolled back", async () => {
    const fx = fixture();
    const t = await startWorldTable(fx, 3);
    await t.advance(500);
    const old = t.snapshot();
    await t.advance(1_500);
    const reached = headTick(t);
    const ticks = watchTicks(t);
    await t.restart({ snapshot: old });
    await ticks.poll(1_500);
    expect(fx.worlds).toHaveLength(1);
    expect(headTick(t)).toBeGreaterThanOrEqual(reached);
    expect(ticks.monotonic()).toBe(true);
    expectNoItemLost(fx, t);
  });

  it("a relay restart to a checkpoint of another round: the run ends (nothing is rebound)", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const fx = fixture();
    const t = await startWorldTable(fx, 3);
    await t.advance(500);
    const first = t.snapshot();
    await t.backToLobby();
    await t.start(); // round 2
    await t.advance(800);
    expect(fx.worlds).toHaveLength(2);
    // The relay comes back from the file of round 1 (taken before its end).
    await t.restart({ snapshot: first });
    await t.advance(1_500);
    // The round-2 run was not rebound onto round 1's head; no third world, no run for it.
    expect(fx.worlds).toHaveLength(2);
    expect(t.sessions[0]?.getSnapshot().view?.loadFailed).toBe(true); // what loads next is 2B's
    spy.mockRestore();
  });

  it("a page reload loads the newest save instead: the worker of the old page is gone", async () => {
    const fx = fixture();
    let envelope: unknown = null;
    const t = await startWorldTable(fx, 3, {
      sessionOptions: (i) =>
        i === 0
          ? { restore: { load: () => Promise.resolve({ status: "save", envelope } as never) } }
          : {},
    });
    await t.advance(1_000);
    const cap = (await t.run(
      t.sessions[0]?.capture({ pause: false, kind: "linkLost" }) as Promise<RealtimeCapture<Head>>,
    )) as RealtimeCapture<Head>;
    envelope = cap.toEnvelope({ worldId: "w", name: "W", createdAt: 1, savedAt: 2, revision: 1 });
    await t.reload(0);
    await t.advance(2_000);
    expect(fx.worlds).toHaveLength(2); // a world built from the save, not the held one
    expect(fx.world().loaded).toMatchObject({ belt: expect.any(Number) });
  });
});

describe("world lifetime: disk captures (2B) and the fence", () => {
  const savedWith = (captures: RealtimeCapture<Head>[]) => ({
    sessionOptions: (i: number) =>
      i === 0 ? { onCapture: (c: RealtimeCapture<Head>) => void captures.push(c) } : {},
  });
  const meta = { worldId: "w", name: "W", createdAt: 1, savedAt: 2, revision: 1 };

  it("a disk capture while held saves the held tick: the head and the world from one boundary", async () => {
    const fx = fixture();
    const t = await startWorldTable(fx, 3);
    await t.advance(800);
    await t.disconnect(0);
    const held = fx.world().ticks;
    const cap = (await t.run(
      t.sessions[0]?.capture({ pause: false, kind: "linkLost" }) as Promise<RealtimeCapture<Head>>,
    )) as RealtimeCapture<Head>;
    expect(cap.tick).toBe(held);
    const data = cap.toEnvelope(meta).data as { head: { ticks: number }; belt: number };
    expect(data.head.ticks).toBe(held);
    expect(data.belt).toBe(held);
    await t.advance(500);
    expect(fx.world().ticks).toBe(held);
  });

  it("a disk capture is its own answer: a rebind that changes the run id before it is answered does not drop it", async () => {
    const fx = fixture();
    const t = await startWorldTable(fx, 3);
    await t.advance(800);
    await t.disconnect(0);
    t.freezeSimulation(0);
    const asked = t.sessions[0]?.capture({
      pause: false,
      kind: "linkLost",
    }) as Promise<RealtimeCapture<Head> | null>;
    await t.reconnect(0); // the rebind is queued behind the capture; the run id moves on
    await t.wakeSimulation(0);
    const cap = await t.run(asked);
    expect(cap).not.toBeNull();
    await t.advance(1_000);
    expect(fx.worlds).toHaveLength(1);
    expectNoItemLost(fx, t);
  });

  it("run binding: a disk capture of a held worker carries the stamp of the moment it was asked", async () => {
    const fx = fixture();
    let binding = { worldId: "w-1", runId: 1 };
    const t = await startWorldTable(fx, 3, {
      sessionOptions: (i: number) => (i === 0 ? { stampCapture: () => binding } : {}),
    });
    await t.advance(800);
    await t.disconnect(0);
    t.freezeSimulation(0);
    const asked = t.sessions[0]?.capture({
      pause: false,
      kind: "linkLost",
    }) as Promise<RealtimeCapture<Head> | null>;
    binding = { worldId: "w-1", runId: 2 }; // a rebind starts the next run before the answer
    await t.reconnect(0);
    await t.wakeSimulation(0);
    const cap = await t.run(asked);
    expect(cap?.stamp).toEqual({ worldId: "w-1", runId: 1 });
  });

  it("run binding: the link-loss capture of a world page is stamped at the loss", async () => {
    const fx = fixture();
    const saved: RealtimeCapture<Head>[] = [];
    let binding = { worldId: "w-1", runId: 1 };
    const t = await startWorldTable(fx, 3, {
      sessionOptions: (i: number) =>
        i === 0
          ? {
              onCapture: (c: RealtimeCapture<Head>) => void saved.push(c),
              stampCapture: () => binding,
            }
          : {},
    });
    await t.advance(800);
    t.freezeSimulation(0);
    await t.disconnect(0);
    binding = { worldId: "w-2", runId: 2 }; // another run binds before the worker answers
    await t.wakeSimulation(0);
    await t.advance(500);
    // The first capture of the new world (kind "background", stamped at the start) is not the loss.
    const loss = saved.filter((c) => c.kind !== "background");
    expect(loss).toHaveLength(1);
    expect(loss[0]?.kind).toBe("linkLost");
    expect(loss[0]?.stamp).toEqual({ worldId: "w-1", runId: 1 });
  });

  it("the world's first save and its link-loss save are no teardown: the worker lives on", async () => {
    const fx = fixture();
    const saved: RealtimeCapture<Head>[] = [];
    const t = await startWorldTable(fx, 3, savedWith(saved));
    await t.advance(800);
    await t.disconnect(0);
    await t.advance(500);
    expect(saved.map((c) => c.kind)).toEqual(["background", "linkLost"]);
    expect(saved.map((c) => c.teardown)).toEqual([undefined, undefined]);
    // The page goes: its run really ends, and that capture says so.
    await t.reconnect(0);
    await t.advance(500);
    t.sessions[0]?.destroy();
    await t.advance(500);
    // (Its link closes first: the link-loss save of that tick is the one handed over.)
    expect(saved.slice(2).map((c) => c.teardown)).toEqual([true]);
  });

  it("a final Leave while held drains the capture before the worker ends", async () => {
    const fx = fixture();
    const saved: RealtimeCapture<Head>[] = [];
    const t = await startWorldTable(fx, 3, savedWith(saved));
    await t.advance(800);
    await t.disconnect(0);
    const held = fx.world().ticks;
    const asked = t.sessions[0]?.capture({
      pause: true,
      kind: "leave",
    }) as Promise<RealtimeCapture<Head> | null>;
    t.sessions[0]?.destroy(); // the page is gone: its run ends with the capture answered first
    const cap = await t.run(asked);
    expect(cap?.tick).toBe(held);
    expect(saved.filter((c) => c.kind !== "background").every((c) => c.tick === held)).toBe(true);
  });

  it("a final Leave while confirming drains the capture before the worker ends", async () => {
    const fx = fixture();
    const saved: RealtimeCapture<Head>[] = [];
    const t = await startWorldTable(fx, 3, savedWith(saved));
    await t.advance(800);
    const release = t.holdConfirmations();
    await t.disconnect(0);
    await t.reconnect(0); // confirming
    const held = fx.world().ticks;
    const asked = t.sessions[0]?.capture({
      pause: true,
      kind: "leave",
    }) as Promise<RealtimeCapture<Head> | null>;
    t.sessions[0]?.destroy();
    const cap = await t.run(asked);
    expect(cap?.tick).toBe(held);
    await release();
    expect(saved.filter((c) => c.kind !== "background").every((c) => c.tick === held)).toBe(true);
  });

  it("a finalization fence keeps the worker paused through the resume", async () => {
    const fx = fixture();
    const t = await startWorldTable(fx, 3);
    await t.advance(800);
    const epoch0 = epochOf(t);
    const cap = (await t.run(
      t.sessions[0]?.capture({ pause: true, kind: "leave" }) as Promise<RealtimeCapture<Head>>,
    )) as RealtimeCapture<Head>;
    const fence = (t.sessions[0] as NonNullable<(typeof t.sessions)[0]>).fence();
    await t.disconnect(0);
    await t.reconnect(0);
    await t.advance(1_500);
    // The rebind, the capture and its confirmation all happened under the fence ...
    expect(t.savedGame()?.worldEpoch).toBe(epoch0 + 1);
    expect(t.ownerState()?.deadline ?? null).toBeNull();
    // ... and the worker never ticked.
    expect(fx.world().ticks).toBe(cap.tick);
    fence.cancel();
    await t.advance(500);
    expect(fx.world().ticks).toBeGreaterThan(cap.tick);
    expectNoItemLost(fx, t);
  });

  it("a fence cancelled while the link is down (Stay here): the world goes on once the link is back", async () => {
    const fx = fixture();
    const t = await startWorldTable(fx, 3);
    await t.advance(800);
    const cap = (await t.run(
      t.sessions[0]?.capture({ pause: true, kind: "release" }) as Promise<RealtimeCapture<Head>>,
    )) as RealtimeCapture<Head>;
    const fence = (t.sessions[0] as NonNullable<(typeof t.sessions)[0]>).fence();
    await t.disconnect(0);
    fence.cancel();
    await t.advance(300);
    await t.reconnect(0);
    await t.advance(1_500);
    expect(fx.world().ticks, "not frozen after the reconnect").toBeGreaterThan(cap.tick);
    expectNoItemLost(fx, t);
  });

  it("a pausing capture that times out while the page holds the run: the worker stays paused when it answers late", async () => {
    const fx = fixture();
    const t = await startWorldTable(fx, 3, {
      sessionOptions: (i: number) => (i === 0 ? { captureHeld: () => true } : {}),
    });
    await t.advance(800);
    t.freezeSimulation(0);
    const asked = t.sessions[0]?.capture({
      pause: true,
      kind: "background",
    }) as Promise<RealtimeCapture<Head> | null>;
    await t.advance(1_200);
    expect(await t.run(asked)).toBeNull();
    await t.wakeSimulation(0); // the late capture pauses it; no resume follows while held
    const held = fx.world().ticks;
    await t.advance(1_000);
    expect(fx.world().ticks, "stopped while the page holds it").toBe(held);
  });

  it("the page's holds own the capture pause: no resume while `captureHeld` says so, one when it ends", async () => {
    const fx = fixture();
    let holding = true;
    const t = await startWorldTable(fx, 3, {
      sessionOptions: (i: number) => (i === 0 ? { captureHeld: () => holding } : {}),
    });
    await t.advance(800);
    const cap = (await t.run(
      t.sessions[0]?.capture({ pause: true, kind: "release" }) as Promise<RealtimeCapture<Head>>,
    )) as RealtimeCapture<Head>;
    const fence = (t.sessions[0] as NonNullable<(typeof t.sessions)[0]>).fence();
    await t.disconnect(0);
    fence.cancel();
    await t.reconnect(0);
    await t.advance(1_500);
    expect(fx.world().ticks, "the page still holds it (a sheet, a hidden page)").toBe(cap.tick);
    holding = false;
    t.sessions[0]?.resumeCapture();
    await t.advance(500);
    expect(fx.world().ticks).toBeGreaterThan(cap.tick);
    expectNoItemLost(fx, t);
  });
});

describe("world lifetime: a world that takes long to make", () => {
  /** A round whose worker hears nothing yet: it makes a big map, as on a phone. */
  const startBusy = async (fx: WorldFixture, players: number) => {
    const t = (await createRealtimeTable(fx.game, { players, seed: 5 })) as WorldTable;
    t.freezeSimulation(0);
    await t.run(Promise.all(t.sessions.map((s) => s.setReady(true))));
    // `t.start` would wait until everybody has the game.
    await t.run((t.sessions[0] as (typeof t.sessions)[number]).start());
    return t;
  };

  it("a worker busy for 20 s at Start: the owner stays host, and the round runs when the world is there", async () => {
    const fx = fixture();
    const t = await startBusy(fx, 3);
    const epoch = t.epoch();
    for (let s = 0; s < 20; s++) {
      await t.advance(1_000);
      expect(t.hostIndex(), `after ${s + 1} s`).toBe(0);
      expect(t.sessions[0]?.getSnapshot().view?.loadFailed).toBeUndefined();
    }
    expect(t.epoch(), "the relay never took the owner away").toBe(epoch);
    await t.wakeSimulation(0);
    await t.advance(1_000);
    expect(fx.world().ticks).toBeGreaterThan(10);
    for (const i of [0, 1, 2]) expect(t.game(i), `player ${i}`).not.toBeNull();
  });

  it("the owner's link drops while the worker is busy: the 2 s of a rebind count from when the world is there", async () => {
    const fx = fixture();
    const t = await startBusy(fx, 2);
    await t.advance(1_000);
    await t.disconnect(0);
    await t.advance(500);
    await t.reconnect(0);
    await t.advance(8_000);
    expect(t.sessions[0]?.getSnapshot().view?.loadFailed).toBeUndefined();
    await t.wakeSimulation(0);
    await t.advance(1_500);
    expect(t.hostIndex()).toBe(0);
    expect(fx.world().ticks).toBeGreaterThan(10);
    expect(t.game(1)).not.toBeNull();
  });

  it("a worker that never gets it done: Retry and Leave show after two minutes", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const fx = fixture();
    const t = await startBusy(fx, 2);
    await t.advance(WORLD_MAKE_TIMEOUT_MS - 5_000);
    expect(t.sessions[0]?.getSnapshot().view?.loadFailed).toBeUndefined();
    let failed = 0;
    for (let ms = 0; ms < 10_000 && failed === 0; ms += 100) {
      await t.advance(100);
      if (t.sessions[0]?.getSnapshot().view?.loadFailed) failed = ms;
    }
    expect(failed).toBeGreaterThan(0);
    spy.mockRestore();
  });
});

describe("world lifetime: a world that cannot be made", () => {
  const WHY = "This world is not on this device.";
  /** A round of a game that cannot make its world. The worker says so when it is woken. */
  const startBroken = async () => {
    const fx = fixture();
    const world = fx.game.world as NonNullable<typeof fx.game.world>;
    const create = () => {
      throw new GameError(WHY);
    };
    const broken = { ...fx.game, world: { ...world, create } } as typeof fx.game;
    const t = (await createRealtimeTable(broken, { players: 2, seed: 5 })) as WorldTable;
    t.freezeSimulation(0);
    await t.run(Promise.all(t.sessions.map((s) => s.setReady(true))));
    await t.run((t.sessions[0] as (typeof t.sessions)[number]).start());
    await t.advance(1_000);
    return t;
  };
  const view = (t: WorldTable) => t.sessions[0]?.getSnapshot().view;

  it("the owner reads why at once", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const t = await startBroken();
    expect(view(t)?.loadFailed).toBeUndefined();
    await t.wakeSimulation(0);
    await t.advance(100);
    expect(view(t)).toMatchObject({ loadFailed: true, loadMessage: WHY });
    spy.mockRestore();
  });

  it("also when the run was bound again while the worker was busy, and not after 2 s without a reason", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const t = await startBroken();
    await t.disconnect(0);
    await t.advance(500);
    await t.reconnect(0);
    await t.advance(500);
    expect(view(t)?.loadFailed).toBeUndefined();
    await t.wakeSimulation(0);
    await t.advance(100);
    expect(view(t)).toMatchObject({ loadFailed: true, loadMessage: WHY });
    // It stays: nothing starts again without the owner's Retry tap.
    await t.advance(5_000);
    expect(view(t)).toMatchObject({ loadFailed: true, loadMessage: WHY });
    expect(t.hostIndex()).toBe(0);
    spy.mockRestore();
  });

  it("also when it failed while the link was down", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const t = await startBroken();
    await t.disconnect(0);
    await t.wakeSimulation(0);
    await t.advance(500);
    await t.reconnect(0);
    await t.advance(1_000);
    expect(view(t)).toMatchObject({ loadFailed: true, loadMessage: WHY });
    spy.mockRestore();
  });
});

describe("world lifetime: a rebind the worker never answers", () => {
  it("fails the run 2,000 ms after the rebind: Retry and Leave show, the worker ends", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const fx = fixture();
    const t = await startWorldTable(fx, 3);
    await t.advance(800);
    await t.disconnect(0);
    t.freezeSimulation(0);
    await t.reconnect(0);
    await t.advance(1_800);
    expect(t.sessions[0]?.getSnapshot().view?.loadFailed).toBeUndefined();
    await t.advance(400);
    expect(t.sessions[0]?.getSnapshot().view?.loadFailed).toBe(true);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it("background copies asked meanwhile do not hold it off: the load sheet still comes 2 s after the rebind", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const fx = fixture();
    const t = await startWorldTable(fx, 3);
    await t.advance(800);
    await t.disconnect(0);
    t.freezeSimulation(0); // the worker died without a word
    await t.reconnect(0);
    // The page keeps asking for recovery copies (each may wait 15 s for a slow worker).
    for (let i = 0; i < 6; i++) {
      void t.sessions[0]?.capture({
        pause: false,
        kind: "background",
        recovery: true,
        timeoutMs: 15_000,
      });
      await t.advance(400);
    }
    expect(t.sessions[0]?.getSnapshot().view?.loadFailed, "2.4 s after the rebind").toBe(true);
    spy.mockRestore();
  });

  it("is counted from when every pending disk capture has answered", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const fx = fixture();
    const t = await startWorldTable(fx, 3);
    await t.advance(800);
    await t.disconnect(0);
    t.freezeSimulation(0);
    await t.reconnect(0);
    await t.advance(500);
    // A disk capture the frozen worker cannot answer: it times out after CAPTURE_TIMEOUT_MS (1,000).
    const pending = t.sessions[0]?.capture({
      pause: false,
      kind: "linkLost",
    }) as Promise<RealtimeCapture<Head> | null>;
    await t.advance(2_400); // 2,900 ms after the rebind: still not failed (the timer waits for the capture)
    expect(t.sessions[0]?.getSnapshot().view?.loadFailed).toBeUndefined();
    await t.advance(800);
    expect(await pending).toBeNull();
    expect(t.sessions[0]?.getSnapshot().view?.loadFailed).toBe(true);
    spy.mockRestore();
  });
});

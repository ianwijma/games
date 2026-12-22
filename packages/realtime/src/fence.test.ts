/**
 * The finalization fence (2B R3-M6): a shell that holds the owner's worker frozen for a local
 * write (the Leave's capture) keeps the room's watchdog fed, starts no run, and survives term
 * changes, until an explicit step ends it. The "2B design repro" in fixedowner.test.ts shows what
 * happens without it. Each test is one interleaving of the spec's list.
 */
import { afterEach, describe, expect, it } from "vitest";
import type { RealtimeCapture } from "./client";
import {
  failRejoin,
  makeTable,
  type Page,
  recordCommits,
  refuseSeats,
  type SaveState,
  type SaveTable,
  WAIT_MS,
} from "./savegame.fixture";

afterEach(() => {
  refuseSeats.clear();
  failRejoin.on = false;
});

const snap = (t: SaveTable, i: number) => t.sessions[i]?.getSnapshot();
const host = (t: SaveTable) => t.hostGame() as NonNullable<ReturnType<SaveTable["hostGame"]>>;

/** A running round whose owner has taken the Leave's capture: the worker is paused at `cap.tick`. */
async function leaving(slowMs = 0) {
  const captures: RealtimeCapture[] = [];
  const page: Page = { current: { onCapture: (c) => captures.push(c) } };
  const t = await makeTable(page);
  if (slowMs > 0) {
    t.delay(0, "up", slowMs);
    t.delay(0, "down", slowMs);
  }
  await t.start();
  await t.ticks(40);
  const cap = (await t.run(
    t.sessions[0]?.capture() as Promise<RealtimeCapture<SaveState> | null>,
  )) as RealtimeCapture<SaveState>;
  const fence = (t.sessions[0] as NonNullable<(typeof t.sessions)[0]>).fence();
  const commits = recordCommits(t);
  return { t, cap, fence, captures, commits };
}

describe("finalization fence: a write that outlasts the watchdog", () => {
  it("a write held for 10 s during Leave: no extra tick, no watchdog removal, one leave", async () => {
    const { t, cap, fence, captures, commits } = await leaving();
    const epoch = t.epoch();
    await t.advance(10_000); // the fake store's write
    expect(t.epoch()).toBe(epoch);
    expect(host(t).tick).toBe(cap.tick);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: false });
    // The fence's own commits: about one every 2 s, unmarked, the checkpoint as it was.
    expect(commits.list.length).toBeGreaterThanOrEqual(4);
    expect(commits.list.length).toBeLessThanOrEqual(6);
    expect(commits.list.every((c) => c.owner === undefined)).toBe(true);
    expect(commits.list.every((c) => (c.tick as number) <= cap.tick)).toBe(true);

    await t.run(t.sessions[0]?.leaveConfirmed() as Promise<void>); // step 4: the leave, once
    fence.release();
    expect(snap(t, 1)?.closed).toMatchObject({ why: "owner-left" });
    expect(t.snapshot().rooms).toHaveLength(0);
    expect(captures).toHaveLength(0); // the capture of the closing session is the Leave's own tick
  });

  it("a slow link (1.2 s each way): a write held for 20 s, no watchdog removal, the epoch is unchanged", async () => {
    const { t, cap, fence } = await leaving(1_200);
    const epoch = t.epoch();
    await t.advance(20_000);
    expect(t.epoch()).toBe(epoch);
    expect(t.hostIndex()).toBe(0);
    expect(host(t).tick).toBe(cap.tick);
    expect(snap(t, 0)?.closed).toBeNull();
    fence.release();
  });

  it("the same with an owner reconnect during the write: the run does not restart", async () => {
    const { t, cap, fence, captures, commits } = await leaving();
    await t.advance(3_000);
    await t.disconnect(0);
    await t.advance(1_000);
    await t.reconnect(0);
    const epoch = t.epoch();
    expect(t.hostIndex()).toBe(0);
    await t.advance(10_000); // far past the watchdog, in a new term
    expect(t.hostGame()).toBeNull(); // no run started from the checkpoint
    expect(t.epoch()).toBe(epoch); // and the owner was not removed again
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: true });
    expect(captures).toHaveLength(0); // the link loss was at the captured tick
    expect(commits.list.every((c) => c.owner === undefined)).toBe(true);
    for (const i of [1, 2]) expect(snap(t, i)?.view?.inputEnabled).toBe(false);

    await t.run(t.sessions[0]?.leaveConfirmed() as Promise<void>);
    fence.release();
    expect(snap(t, 1)?.closed).toMatchObject({ why: "owner-left" });
    expect(cap.tick).toBeGreaterThan(0);
  });

  it("hidden while fenced: the run stays stopped, the commits are away, visible again starts nothing", async () => {
    const { t, fence, commits } = await leaving();
    await t.setVisible(0, false);
    expect(t.hostGame()).toBeNull();
    expect(commits.marks("away")).toHaveLength(1);
    expect(t.ownerState()?.deadline).not.toBeNull();
    await t.advance(3_000);
    const epoch = t.epoch();
    await t.setVisible(0, true);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: true });
    await t.advance(8_000);
    expect(t.hostGame()).toBeNull();
    expect(t.epoch()).toBe(epoch);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: true });

    fence.cancel(); // no worker left: the run restarts from what the relay confirmed
    await t.advance(600);
    expect(t.hostGame()).not.toBeNull();
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: false });
    expect(commits.marks("ready")).toHaveLength(1);
  });
});

describe("finalization fence: the caller's save error", () => {
  it("an error that shows commits away, the countdown bounds the hold; clearing it sends ownerBack", async () => {
    const { t, cap, fence, commits } = await leaving();
    fence.setError(true);
    await t.settle();
    expect(commits.marks("away")).toHaveLength(1);
    expect(t.ownerState()?.deadline).toBe(t.clock.now() + WAIT_MS);
    await t.advance(5_000);
    expect(host(t).tick).toBe(cap.tick);
    expect(t.ownerState()?.deadline).not.toBeNull();
    expect(commits.list.every((c) => c.owner === "away" || c.owner === undefined)).toBe(true);
    // Every fence commit while the error shows is away: the relay keeps counting down.
    expect(
      commits.list.filter((c) => c.at > 1_000_000 && c.owner === "away").length,
    ).toBeGreaterThanOrEqual(2);

    fence.setError(false);
    await t.settle();
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: true });
    fence.cancel();
    await t.advance(600);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: false });
    expect(host(t).tick).toBeGreaterThan(cap.tick); // from the paused worker's round
    expect(host(t).game.draws.slice(0, cap.tick)).toEqual(cap.state.draws);
  });

  it("an error that is never cleared: the room closes at the owner wait", async () => {
    const { t, fence } = await leaving();
    fence.setError(true);
    await t.advance(WAIT_MS + 1_000);
    expect(t.snapshot().rooms).toHaveLength(0);
    expect(snap(t, 1)?.closed).toMatchObject({ why: "owner-gone" });
  });

  it("Leave without saving after an error: leaveConfirmed closes the room even while the countdown runs", async () => {
    const { t, fence } = await leaving();
    fence.setError(true);
    await t.advance(3_000);
    await t.run(t.sessions[0]?.leaveConfirmed() as Promise<void>);
    fence.release();
    expect(snap(t, 1)?.closed).toMatchObject({ why: "owner-left" });
  });
});

describe("finalization fence: cancel restarts the run", () => {
  it("cancel while the worker is still there: it goes on from its paused round", async () => {
    const { t, cap, fence } = await leaving();
    await t.advance(2_500);
    fence.cancel();
    await t.advance(600);
    expect(host(t).tick).toBeGreaterThan(cap.tick);
    expect(host(t).game.draws.slice(0, cap.tick)).toEqual(cap.state.draws);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: false });
    for (const i of [1, 2]) expect(snap(t, i)?.view?.inputEnabled).toBe(true);
  });

  it("cancel after a term change: the run restarts from what the relay confirmed, marked ready", async () => {
    const { t, cap, fence, commits } = await leaving();
    await t.disconnect(0);
    await t.reconnect(0);
    await t.advance(2_000);
    expect(t.hostGame()).toBeNull();
    fence.cancel();
    await t.advance(600);
    expect(t.hostGame()).not.toBeNull();
    expect(host(t).tick).toBeLessThanOrEqual(cap.tick + 25);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: false });
    expect(commits.marks("ready")).toHaveLength(1);
  });

  it("release does not restart anything", async () => {
    const { t, cap, fence } = await leaving();
    await t.advance(1_000);
    fence.release();
    expect(host(t).tick).toBe(cap.tick); // the worker stays paused: the caller leaves or moves on
  });

  it("two fences are counted: the first to end does not lift the hold", async () => {
    const { t, cap, fence, commits } = await leaving();
    const second = (t.sessions[0] as NonNullable<(typeof t.sessions)[0]>).fence();
    await t.advance(1_000);
    fence.cancel(); // not the last: nothing restarts
    expect(host(t).tick).toBe(cap.tick);
    const before = commits.list.length;
    await t.advance(5_000);
    expect(commits.list.length).toBeGreaterThan(before + 1); // the keepalive goes on
    expect(host(t).tick).toBe(cap.tick);
    second.cancel();
    await t.advance(600);
    expect(host(t).tick).toBeGreaterThan(cap.tick);
  });

  it("ending a fence twice does nothing the second time", async () => {
    const { t, cap, fence } = await leaving();
    fence.cancel();
    await t.advance(300);
    const tick = host(t).tick;
    expect(tick).toBeGreaterThan(cap.tick);
    fence.cancel();
    fence.release();
    await t.advance(300);
    expect(host(t).tick).toBeGreaterThan(tick);
  });
});

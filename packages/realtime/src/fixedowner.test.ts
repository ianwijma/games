/**
 * `owner: "fixed"` in a real-time room (2A, d116, d117, d150): the owner's device is always the
 * host. If it drops or hides, guests freeze and count down to the relay's deadline; its return
 * is Loading until a commit marked `ready`. Each test is named by its interleaving.
 */
import { GameError } from "@games/game";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createRealtimeTable, type RealtimeTable, type Traffic } from "./testing";
import { defineRealtimeGame } from "./types";

interface S {
  ticks: number;
  done: boolean;
  /** The owner's wait setting, seconds. */
  waitS: number;
  approve: boolean;
}
type A = { type: "finish" } | { type: "setWait"; v: number } | { type: "setApprove"; v: boolean };
type Ctl = { dx: number };
type Cfg = Record<string, never>;
type Snap = { t: number };

const WAIT_MS = 20_000;
/** Makes the next `createScratch` throw: a world that fails to load. A text: as a GameError. */
let failLoad: boolean | string = false;
/** How many worlds were loaded (or tried) since the test began. */
let loads = 0;

const game = defineRealtimeGame<S, Ctl, A, Cfg, Snap, string>({
  id: "fixed-owner-test",
  version: 1,
  minPlayers: 2,
  maxPlayers: 4,
  defaultConfig: {},
  owner: "fixed",
  ownerWaitMs: (_config, state) => (state ? state.waitS * 1000 : WAIT_MS),
  approveJoiners: (_config, state) => state?.approve === true,
  neutralControls: { dx: 0 },
  parseControls: (raw) => (typeof (raw as Ctl)?.dx === "number" ? (raw as Ctl) : null),
  parseAction(raw) {
    const a = raw as A;
    if (!["finish", "setWait", "setApprove"].includes(a?.type)) throw new GameError("bad action");
    return a;
  },
  setup: () => ({ ticks: 0, done: false, waitS: WAIT_MS / 1000, approve: false }),
  createScratch() {
    loads++;
    if (typeof failLoad === "string") throw new GameError(failLoad);
    if (failLoad) throw new Error("the world did not load");
    return null;
  },
  tick(state) {
    state.ticks++;
  },
  action(state, _scratch, _actor, action) {
    if (action.type === "finish") state.done = true;
    else if (action.type === "setWait") state.waitS = action.v;
    else state.approve = action.v;
  },
  playerGone() {},
  result: (state) => (state.done ? { winner: null, placements: [] } : null),
  snapshot: (state) => ({ t: state.ticks }),
  applyEvent() {},
  predict: () => ({ x: 0, y: 0 }),
});

type Table = RealtimeTable<S, Ctl, A, Cfg, Snap, string>;
const make = (players = 3) => createRealtimeTable(game, { players, seed: 3 });
const snap = (t: Table, i: number) => t.sessions[i]?.getSnapshot();
const inputOn = (t: Table, i: number) => snap(t, i)?.view?.inputEnabled === true;

/** Records every commit the owner (player 0) sends: its seq and mark. */
function recordCommits(t: Table) {
  const list: { seq: number; owner?: "away" | "ready"; at: number }[] = [];
  const off = t.observe(
    ({ direction, player, message }: { direction: string; player: number; message: Traffic }) => {
      if (direction === "up" && player === 0 && message.channel === "commit") {
        list.push({
          seq: message.seq as number,
          ...(message.owner && { owner: message.owner }),
          at: t.clock.now(),
        });
      }
    },
  );
  return { list, off, marks: (mark: "away" | "ready") => list.filter((c) => c.owner === mark) };
}

afterEach(() => {
  failLoad = false;
  loads = 0;
});

describe("owner: fixed, real-time: the owner drops", () => {
  it("kill the owner: guests freeze, nobody else hosts, back within the wait the same game goes on", async () => {
    const t = await make();
    await t.start();
    await t.ticks(30);
    expect(t.hostIndex()).toBe(0);
    expect(t.ownerState()).toMatchObject({ waitMs: WAIT_MS, deadline: null, loading: false });
    expect(inputOn(t, 1)).toBe(true);

    await t.disconnect(0);
    await t.ticks(10);
    expect(t.hostIndex()).toBe(-1);
    const deadline = t.ownerState()?.deadline as number;
    expect(deadline).toBeGreaterThan(t.clock.now());
    for (const i of [1, 2]) {
      expect(snap(t, i)?.fixedOwner).toMatchObject({ deadline, loading: false });
      expect(inputOn(t, i)).toBe(false);
      expect(snap(t, i)?.view?.overlay).toBeNull(); // the owner slip replaces "waiting"
    }
    const saved = t.savedGame()?.tick as number;

    // The wait goes on; no guest is elected, however long it takes.
    await t.advance(10_000);
    expect(t.hostIndex()).toBe(-1);
    expect(snap(t, 1)?.isHost).toBe(false);
    expect(t.ownerState()?.deadline).toBe(deadline);

    // Back in time: the same game goes on from the relay's last save (at most 0.5 s replayed).
    await t.reconnect(0);
    await t.advance(50); // the worker's load is a message away
    expect(t.hostIndex()).toBe(0);
    expect(t.hostGame()?.tick as number).toBeGreaterThanOrEqual(saved);
    await t.ticks(20);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: false });
    expect(inputOn(t, 1)).toBe(true);
    expect(t.hostGame()?.tick as number).toBeGreaterThan(saved + 15);
  });

  it("the wait runs out: the relay closes the room and the guests leave with the message", async () => {
    const t = await make();
    await t.start();
    await t.ticks(30);
    await t.disconnect(0);
    await t.advance(WAIT_MS - 1_000);
    expect(snap(t, 1)?.closed).toBeNull();
    await t.advance(2_000);
    for (const i of [1, 2]) {
      expect(snap(t, i)?.closed).toMatchObject({ reason: "room-closed", why: "owner-gone" });
    }
    expect(t.snapshot().rooms).toHaveLength(0);
  });
});

describe("owner: fixed, real-time: the owner hides", () => {
  it("owner hidden: pause, countdown, visible resumes", async () => {
    const t = await make();
    await t.start();
    await t.ticks(30);
    const commits = recordCommits(t);
    await t.setVisible(0, false);
    // No handoff for a fixed owner: the host stays, its simulation stops, the countdown runs.
    expect(t.hostIndex()).toBe(0);
    expect(t.hostGame()).toBeNull();
    expect(t.ownerState()?.deadline).toBe(t.clock.now() + WAIT_MS);
    expect(commits.marks("away")).toHaveLength(1);
    for (const i of [1, 2]) {
      expect(snap(t, i)?.fixedOwner?.deadline).toBe(t.ownerState()?.deadline);
      expect(inputOn(t, i)).toBe(false);
    }
    const frozen = t.game(1)?.tick;
    await t.advance(5_000);
    expect(t.hostIndex()).toBe(0);
    expect(t.game(1)?.tick).toBe(frozen);

    await t.setVisible(0, true);
    // ownerBack at once: the countdown stops, the load begins.
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: true });
    expect(snap(t, 1)?.fixedOwner).toMatchObject({ deadline: null, loading: true });
    expect(inputOn(t, 1)).toBe(false);
    await t.ticks(20);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: false });
    expect(inputOn(t, 1)).toBe(true);
    expect(t.hostGame()?.tick as number).toBeGreaterThan(frozen as number);
    expect(commits.marks("ready")).toHaveLength(1);
    commits.off();
  });

  it("hide, back, ready: three times in one term, the room is Present each time", async () => {
    const t = await make();
    await t.start();
    await t.ticks(30);
    const epoch = t.epoch();
    const commits = recordCommits(t);
    for (let round = 1; round <= 3; round++) {
      await t.setVisible(0, false);
      expect(t.ownerState()?.deadline).not.toBeNull();
      await t.advance(1_000);
      await t.setVisible(0, true);
      expect(t.ownerState()).toMatchObject({ deadline: null, loading: true });
      await t.ticks(20);
      expect(t.ownerState()).toMatchObject({ deadline: null, loading: false });
      expect(commits.marks("away")).toHaveLength(round);
      expect(commits.marks("ready")).toHaveLength(round);
    }
    // One term all along: no host change, the guests never lost their game.
    expect(t.epoch()).toBe(epoch);
    expect(inputOn(t, 1)).toBe(true);
    commits.off();
  });

  it("hidden in the lobby or at results starts no countdown (d226)", async () => {
    const t = await make();
    await t.setVisible(0, false);
    expect(t.ownerState()?.deadline).toBeNull();
    await t.setVisible(0, true);
    await t.start();
    await t.ticks(10);
    await t.act(1, { type: "finish" });
    await t.ticks(10);
    expect(snap(t, 1)?.phase).toBe("ended");
    await t.setVisible(0, false);
    expect(t.ownerState()?.deadline).toBeNull();
    await t.setVisible(0, true);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: false });
  });
});

describe("owner: fixed, real-time: loading", () => {
  it("slow takeover: ownerBack first, heartbeats every 2 s, no ready before the first full", async () => {
    const t = await make();
    await t.start();
    await t.ticks(30);
    await t.disconnect(0);
    t.freezeSimulation(0); // the run's first full will not come until woken
    const commits = recordCommits(t);
    const epoch = t.epoch();
    await t.advance(1_000);
    await t.reconnect(0);
    // Back and visible: ownerBack came before the takeover commit, the countdown is over.
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: true });
    expect(snap(t, 1)?.fixedOwner).toMatchObject({ deadline: null, loading: true });
    expect(inputOn(t, 1)).toBe(false);
    const takeover = commits.list[0];
    expect(takeover).toBeDefined();
    expect(takeover?.owner).toBeUndefined();

    // Slower than the relay's 3 s watchdog: the heartbeat keeps the term and the room.
    await t.advance(10_000);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: true });
    expect(t.hostIndex()).toBe(0);
    expect(t.epoch()).toBe(epoch === null ? null : epoch + 1); // the resume's election, then none
    const beats = commits.list.filter((c) => c.at > (takeover?.at ?? 0));
    expect(beats.length).toBeGreaterThanOrEqual(4);
    expect(beats.every((c) => c.owner === undefined)).toBe(true);
    for (let i = 1; i < commits.list.length; i++) {
      expect((commits.list[i]?.seq as number) > (commits.list[i - 1]?.seq as number)).toBe(true);
    }
    expect(commits.marks("ready")).toHaveLength(0);

    // The world loads: the first run commit ends Loading.
    await t.wakeSimulation(0);
    await t.ticks(20);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: false });
    expect(commits.marks("ready")).toHaveLength(1);
    expect(inputOn(t, 1)).toBe(true);
    commits.off();
  });

  it("slow takeover, page hidden: no ownerBack, only away, and the room closes at D", async () => {
    const t = await make();
    await t.start();
    await t.ticks(30);
    await t.disconnect(0);
    await t.setVisible(0, false);
    const deadline = t.ownerState()?.deadline as number;
    const commits = recordCommits(t);
    await t.advance(1_000);
    await t.reconnect(0);
    expect(t.ownerState()).toMatchObject({ deadline, loading: false });
    expect(commits.list[0]?.owner).toBe("away");
    expect(commits.marks("ready")).toHaveLength(0);
    await t.advance(deadline - t.clock.now() + 1_000);
    expect(snap(t, 1)?.closed).toMatchObject({ why: "owner-gone" });
    commits.off();
  });

  it("load failure, Retry: the owner sees the failure, heartbeats go on, Retry loads and marks ready", async () => {
    const t = await make();
    await t.start();
    await t.ticks(30);
    await t.disconnect(0);
    failLoad = true;
    const commits = recordCommits(t);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await t.reconnect(0);
    await t.advance(50); // the worker's failure is a message away
    expect(snap(t, 0)?.view?.loadFailed).toBe(true);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: true });
    await t.advance(10_000);
    // The room stays in Loading; guests can see it, nothing closes it.
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: true });
    expect(snap(t, 1)?.fixedOwner?.loading).toBe(true);
    expect(snap(t, 1)?.closed).toBeNull();
    expect(commits.list.length).toBeGreaterThanOrEqual(5);
    expect(commits.marks("ready")).toHaveLength(0);

    failLoad = false;
    (t.sessions[0] as { retryLoad(): void }).retryLoad();
    await t.ticks(20);
    expect(snap(t, 0)?.view?.loadFailed).toBeFalsy();
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: false });
    expect(commits.marks("ready")).toHaveLength(1);
    expect(inputOn(t, 1)).toBe(true);
    error.mockRestore();
    commits.off();
  });

  it("load failure: the owner reads why when the game says so, and never the text of a bug", async () => {
    const t = await make();
    await t.start();
    await t.ticks(30);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await t.disconnect(0);
    failLoad = "This city is not on this device.";
    await t.reconnect(0);
    await t.advance(50);
    expect(snap(t, 0)?.view).toMatchObject({ loadFailed: true, loadMessage: failLoad });

    // The next try fails for another reason: the old text is gone.
    failLoad = true;
    (t.sessions[0] as { retryLoad(): void }).retryLoad();
    await t.advance(50);
    expect(snap(t, 0)?.view?.loadFailed).toBe(true);
    expect(snap(t, 0)?.view?.loadMessage).toBeUndefined();

    failLoad = false;
    (t.sessions[0] as { retryLoad(): void }).retryLoad();
    await t.ticks(20);
    expect(snap(t, 0)?.view?.loadFailed).toBeFalsy();
    error.mockRestore();
  });

  it("load failure at the first Start: the heartbeat goes on, the owner stays host, a visible page does not retry alone", async () => {
    const t = await make();
    failLoad = true;
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const commits = recordCommits(t);
    await t.run(Promise.all(t.sessions.map((s) => s.setReady(true))));
    await t.run((t.sessions[0] as Table["sessions"][number]).start());
    await t.advance(500);
    expect(snap(t, 0)?.view?.loadFailed).toBe(true);
    const before = commits.list.length;
    await t.advance(10_000);
    expect(t.hostIndex()).toBe(0); // the watchdog does not move the host role
    expect(snap(t, 0)?.view?.loadFailed).toBe(true); // no flicker, no silent restart
    expect(commits.list.length).toBeGreaterThan(before + 2); // the heartbeat goes on
    expect(commits.marks("ready")).toHaveLength(0);
    expect(snap(t, 1)?.closed).toBeNull();

    // Hidden and visible again: still failed, nothing restarts without the owner's Retry tap.
    const tried = loads;
    await t.setVisible(0, false);
    await t.setVisible(0, true);
    await t.advance(1_000);
    expect(loads).toBe(tried);
    expect(snap(t, 0)?.view?.loadFailed).toBe(true);
    expect(commits.marks("ready")).toHaveLength(0);
    expect(t.hostIndex()).toBe(0);

    failLoad = false;
    (t.sessions[0] as { retryLoad(): void }).retryLoad();
    await t.ticks(20);
    expect(snap(t, 0)?.view?.loadFailed).toBeFalsy();
    expect(commits.marks("ready")).toHaveLength(1);
    error.mockRestore();
    commits.off();
  });

  it("load failure, Leave: the room closes with owner-left", async () => {
    const t = await make();
    await t.start();
    await t.ticks(30);
    await t.disconnect(0);
    failLoad = true;
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await t.reconnect(0);
    await t.advance(50); // the worker's failure is a message away
    expect(snap(t, 0)?.view?.loadFailed).toBe(true);
    await t.run(t.sessions[0]?.leaveConfirmed() as Promise<void>);
    for (const i of [1, 2]) {
      expect(snap(t, i)?.closed).toMatchObject({ reason: "room-closed", why: "owner-left" });
    }
    error.mockRestore();
  });

  it("hidden during the load: the heartbeat is marked away, a fresh countdown; visible again goes on", async () => {
    const t = await make();
    await t.start();
    await t.ticks(30);
    await t.disconnect(0);
    t.freezeSimulation(0);
    await t.reconnect(0);
    expect(t.ownerState()?.loading).toBe(true);
    const commits = recordCommits(t);
    await t.advance(2_500);

    await t.setVisible(0, false);
    const state = t.ownerState();
    expect(state?.loading).toBe(false);
    expect(state?.deadline).toBe(t.clock.now() + WAIT_MS);
    expect(commits.marks("away").length).toBeGreaterThanOrEqual(1);
    expect(snap(t, 1)?.fixedOwner?.deadline).toBe(state?.deadline);

    await t.advance(3_000);
    await t.setVisible(0, true);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: true });
    await t.wakeSimulation(0);
    await t.ticks(20);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: false });
    expect(commits.marks("ready")).toHaveLength(1);
    commits.off();
  });
});

describe("owner: fixed, real-time: results", () => {
  it("visible results recovery: the owner drops at results, its takeover commit carries ready", async () => {
    const t = await make();
    await t.start();
    await t.ticks(10);
    await t.act(1, { type: "finish" });
    await t.ticks(10);
    expect(snap(t, 1)?.phase).toBe("ended");
    await t.disconnect(0);
    expect(t.ownerState()?.deadline).not.toBeNull();
    const commits = recordCommits(t);
    await t.reconnect(0);
    await t.ticks(5);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: false });
    expect(commits.marks("ready")).toHaveLength(1);
    for (const i of [0, 1, 2]) {
      expect(snap(t, i)?.phase).toBe("ended");
      expect(snap(t, i)?.view?.result).toEqual({ winner: null, placements: [] });
    }
    commits.off();
  });

  it("takeover hidden at results, then visible: ownerBack and a ready re-commit end the wait", async () => {
    const t = await make();
    await t.start();
    await t.ticks(10);
    await t.act(1, { type: "finish" });
    await t.ticks(10);
    await t.disconnect(0);
    await t.setVisible(0, false);
    await t.reconnect(0);
    expect(t.ownerState()?.deadline).not.toBeNull();
    const commits = recordCommits(t);
    await t.setVisible(0, true);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: false });
    expect(commits.marks("ready")).toHaveLength(1);
    commits.off();
  });

  it("owner drops in the lobby: its takeover commit ends the wait", async () => {
    const t = await make();
    await t.disconnect(0);
    expect(t.ownerState()?.deadline).not.toBeNull();
    await t.reconnect(0);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: false });
    expect(snap(t, 0)?.isOwner).toBe(true);
  });
});

describe("owner: fixed, real-time: hooks", () => {
  it("ownerWaitMs: the worker's value reaches the relay when it changes, the page's in the lobby", async () => {
    const t = await make();
    expect(t.ownerState()?.waitMs).toBe(WAIT_MS);
    await t.start();
    await t.ticks(10);
    expect(t.ownerState()?.waitMs).toBe(WAIT_MS);
    expect(await t.act(0, { type: "setWait", v: 45 })).toEqual({ outcome: "accepted" });
    await t.ticks(5);
    expect(t.ownerState()?.waitMs).toBe(45_000);
    // A countdown that runs keeps its length.
    await t.disconnect(0);
    expect(t.ownerState()?.deadline).toBe(t.clock.now() + 45_000);
    await t.reconnect(0);
    await t.ticks(20);
    // The round ends and the owner goes back to the lobby: no run, the page evaluates (null game).
    await t.act(0, { type: "finish" });
    await t.ticks(10);
    await t.backToLobby();
    await t.ticks(5);
    expect(t.ownerState()?.waitMs).toBe(WAIT_MS);
  });

  it("approveJoiners: the worker's value, the page's when there is no run", async () => {
    const t = await make();
    const owner = t.sessions[0] as { approveJoiners(): boolean };
    expect(owner.approveJoiners()).toBe(false);
    await t.start();
    await t.ticks(10);
    expect(owner.approveJoiners()).toBe(false);
    await t.act(0, { type: "setApprove", v: true });
    await t.ticks(5);
    expect(owner.approveJoiners()).toBe(true);
    await t.act(0, { type: "finish" });
    await t.ticks(10);
    await t.backToLobby();
    await t.ticks(5);
    expect(owner.approveJoiners()).toBe(false);
  });
});

describe("2B design repro", () => {
  it("a host that stops committing past the watchdog is removed and re-elected in a new term, Loading, with its run gone", async () => {
    // R3-M6: a shell that holds the worker frozen for a local save longer than WATCHDOG_MS (3 s)
    // gets this today. The owner stays the only possible host, so it is re-elected at once (epoch
    // +2: one for the removal, one for the re-election), the room goes to Loading, and the page's
    // run is stopped. The run comes back by itself when the simulation wakes.
    const t = await make();
    await t.start();
    await t.ticks(30);
    expect(t.hostIndex()).toBe(0);
    const epoch = t.epoch() as number;
    const before = t.hostGame()?.tick as number;
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: false });

    t.freezeSimulation(0); // no commit from now on, the page and its socket live
    await t.advance(2_500);
    expect(t.epoch()).toBe(epoch); // inside the watchdog: nothing happened
    expect(inputOn(t, 1)).toBe(false); // guests already wait: no snapshots arrive
    await t.advance(1_000); // past WATCHDOG_MS
    expect(t.epoch()).toBe(epoch + 2);
    expect(t.hostIndex()).toBe(0); // the owner is host again (a fixed owner has no other)
    expect(snap(t, 0)?.isHost).toBe(true);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: true });
    expect(t.hostGame()).toBeNull(); // the run is gone
    expect(inputOn(t, 1)).toBe(false);

    await t.advance(10_000); // still frozen: nothing more happens, no countdown, no deadline
    expect(t.epoch()).toBe(epoch + 2);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: true });

    await t.wakeSimulation(0);
    // The run restarts from the relay's checkpoint, a little behind where it was.
    const restarted = t.hostGame()?.tick as number;
    expect(restarted).toBeGreaterThan(0);
    expect(restarted).toBeLessThanOrEqual(before);
    expect(t.epoch()).toBe(epoch + 2);
    await t.ticks(30);
    expect(t.hostGame()?.tick as number).toBeGreaterThan(restarted + 15); // ticks advance again
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: false });
    expect(inputOn(t, 1)).toBe(true);
  });
});

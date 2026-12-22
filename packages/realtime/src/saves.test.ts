/**
 * 2B, the core side of saves in `@games/realtime`: a round that starts from a stored envelope,
 * `capture`, and the teardown capture. A tiny game with `saves` (savegame.fixture.ts), a fake
 * clock, a real relay hub. Each test is named by its interleaving.
 */
import { loadSave, SAVE_MESSAGES } from "@games/game";
import { afterEach, describe, expect, it } from "vitest";
import type { RealtimeCapture } from "./client";
import {
  failRejoin,
  makeTable,
  type Page,
  refuseSeats,
  rejoinModes,
  type SaveState,
  type SaveTable,
  saveGame,
  takeEnvelope,
} from "./savegame.fixture";

afterEach(() => {
  refuseSeats.clear();
  failRejoin.on = false;
  rejoinModes.length = 0;
});

const snap = (t: SaveTable, i: number) => t.sessions[i]?.getSnapshot();
const host = (t: SaveTable) => t.hostGame() as NonNullable<ReturnType<SaveTable["hostGame"]>>;

describe("setup from a save", () => {
  it("a run after save and load continues the same random sequence as one that never saved", async () => {
    const a = await makeTable({ current: {} });
    await a.start();
    await a.ticks(60);
    const { cap, env } = await takeEnvelope(a);
    await a.ticks(150); // the run that never saved goes on
    const never = host(a);
    expect(never.game.draws).toHaveLength(never.tick);

    const b = await makeTable({ current: { fromSave: env } });
    await b.start();
    await b.ticks(60);
    const loaded = host(b);
    // The tick and the draws come from the save, then the sequence goes on.
    expect(loaded.tick).toBeGreaterThan(cap.tick);
    expect(loaded.game.draws).toHaveLength(loaded.tick);
    expect(loaded.game.draws).toEqual(never.game.draws.slice(0, loaded.tick));
    expect(loaded.game.sum).toBe(loaded.game.draws.reduce((x, y) => x + y, 0));
  });

  it("the new seats get characters through rejoin; the saved ones stay unassigned", async () => {
    const a = await makeTable({ current: {} });
    await a.start();
    await a.ticks(40);
    const { env } = await takeEnvelope(a);
    const savedIds = Object.keys((env.data as { owned: Record<string, number> }).owned);

    const b = await makeTable({ current: { fromSave: env } });
    await b.start();
    expect(rejoinModes).toEqual(["continue"]);
    await b.ticks(10);
    const owned = Object.keys(host(b).game.owned);
    for (const id of savedIds) expect(owned).toContain(id);
    for (const seat of host(b).seats) expect(owned).toContain(seat);
    expect(owned.length).toBeGreaterThan(host(b).seats.length - 1);
  });

  it("the host store is filled from the save before the first tick", async () => {
    const a = await makeTable({ current: {} });
    await a.start();
    await a.ticks(70);
    const { env } = await takeEnvelope(a);
    expect(Object.keys(env.kept ?? {})).toEqual(["day:1", "day:2"]);

    const b = await makeTable({ current: { fromSave: env } });
    await b.start();
    expect(b.sessions[0]?.kept.get("day:1")).toEqual({ state: "ready", value: { t: 30 } });
    expect(b.sessions[0]?.kept.keys()).toEqual(["day:1", "day:2"]);
    // A guest reads it through the host.
    b.sessions[1]?.kept.get("day:2");
    await b.advance(500);
    expect(b.sessions[1]?.kept.get("day:2")).toEqual({ state: "ready", value: { t: 60 } });
  });

  it("an ended world cannot be continued (d31): Start is refused with the text", async () => {
    const a = await makeTable({ current: {} });
    await a.start();
    await a.ticks(30);
    const { env } = await takeEnvelope(a);

    const b = await makeTable({ current: { fromSave: { ...env, ended: true } } });
    await expect(b.start()).rejects.toThrow(SAVE_MESSAGES.ended);
    expect(snap(b, 0)?.phase).toBe("lobby");
  });

  it("a save of a newer version is refused (d23), the lobby stays", async () => {
    const a = await makeTable({ current: {} });
    await a.start();
    await a.ticks(30);
    const { env } = await takeEnvelope(a);

    const b = await makeTable({ current: { fromSave: { ...env, gameVersion: 9 } } });
    await expect(b.start()).rejects.toThrow(SAVE_MESSAGES.newer);
    expect(snap(b, 0)?.phase).toBe("lobby");
  });

  it("a seat rejoin refuses stays out of the round and waits for the owner's let-in", async () => {
    const a = await makeTable({ current: {} });
    await a.start();
    await a.ticks(30);
    const { env } = await takeEnvelope(a);

    const b = await makeTable({ current: { fromSave: env } });
    const left = b.sessions[1]?.getSnapshot().me as string;
    refuseSeats.add(left);
    await b.start();
    await b.ticks(10);
    expect(host(b).seats).not.toContain(left);
    expect(b.sessions[0]?.joiners().map((j) => j.id)).toContain(left);
  });

  it("every seat refused stops Start: the world is full for this version", async () => {
    const a = await makeTable({ current: {} });
    await a.start();
    await a.ticks(30);
    const { env } = await takeEnvelope(a);

    const b = await makeTable({ current: { fromSave: env } });
    for (const s of b.sessions) refuseSeats.add(s.getSnapshot().me as string);
    await expect(b.start()).rejects.toThrow("The world is full for this version.");
  });

  it("the save is used by the first Start only", async () => {
    const a = await makeTable({ current: {} });
    await a.start();
    await a.ticks(40);
    const { env } = await takeEnvelope(a);

    const b = await makeTable({ current: { fromSave: env } });
    await b.start();
    await b.ticks(5);
    expect(host(b).tick).toBeGreaterThan(30);
    await b.act(1, { type: "finish" });
    await b.ticks(10);
    await b.backToLobby();
    await b.start();
    await b.ticks(5);
    expect(host(b).tick).toBeLessThan(30); // a new world
  });
});

describe("handle.capture", () => {
  it("copies the round at a tick boundary and pauses the worker until it is resumed", async () => {
    const t = await makeTable({ current: {} });
    await t.start();
    await t.ticks(40);
    const cap = (await t.run(
      t.sessions[0]?.capture() as Promise<RealtimeCapture<SaveState> | null>,
    )) as RealtimeCapture<SaveState>;
    expect(cap).not.toBeNull();
    expect(cap.kind).toBe("leave");
    expect(cap.ended).toBe(false);
    expect(host(t).tick).toBe(cap.tick);
    expect(cap.state).toEqual(host(t).game);
    expect(cap.run).toMatchObject({ rng: host(t).rng, tick: cap.tick, round: host(t).round });

    // Paused: no tick, no save, inside the watchdog nothing else happens.
    const epoch = t.epoch();
    await t.advance(2_500);
    expect(host(t).tick).toBe(cap.tick);
    expect(t.epoch()).toBe(epoch);

    t.sessions[0]?.resumeCapture();
    await t.ticks(30);
    expect(host(t).tick).toBeGreaterThan(cap.tick + 20);
  });

  it("pause: false copies the round and play goes on", async () => {
    const t = await makeTable({ current: {} });
    await t.start();
    await t.ticks(40);
    const cap = (await t.run(
      t.sessions[0]?.capture({
        pause: false,
        kind: "release",
      }) as Promise<RealtimeCapture<SaveState> | null>,
    )) as RealtimeCapture<SaveState>;
    expect(cap.kind).toBe("release");
    // What it cost the worker comes with it (nothing on a fake clock).
    expect(cap.blockMs).toBe(0);
    await t.ticks(30);
    expect(host(t).tick).toBeGreaterThan(cap.tick + 20);
  });

  it("only the owner's run captures: a guest gets null", async () => {
    const t = await makeTable({ current: {} });
    await t.start();
    await t.ticks(10);
    expect(await t.run(t.sessions[1]?.capture() as Promise<unknown>)).toBeNull();
  });

  it("the envelope holds toSave data, the recomputed meta and the host store, and loads again", async () => {
    const t = await makeTable({ current: {} });
    await t.start();
    await t.ticks(70);
    const { cap, env } = await takeEnvelope(t, { kind: "dayEnd" });
    expect(env).toMatchObject({
      gameId: "save-test",
      gameVersion: 2,
      kind: "dayEnd",
      ended: false,
      revision: 1,
      run: { tick: cap.tick, round: cap.round, rng: host(t).rng },
      meta: { day: cap.tick, money: 0 },
      data: saveGame.saves?.toSave(cap.state),
      kept: { "day:1": { t: 30 }, "day:2": { t: 60 } },
    });
    const loaded = loadSave(
      { id: saveGame.id, version: saveGame.version, saves: saveGame.saves as never },
      env,
    );
    expect(loaded.ok).toBe(true);
    if (loaded.ok) expect(loaded.state).toEqual(cap.state);
  });

  it("a capture before any keep has no kept", async () => {
    const t = await makeTable({ current: {} });
    await t.start();
    await t.ticks(5);
    const { cap, env } = await takeEnvelope(t);
    expect(cap.kept).toBeUndefined();
    expect(env.kept).toBeUndefined();
  });

  it("an action that arrives while paused applies nothing; it is applied after resume", async () => {
    const t = await makeTable({ current: {} });
    await t.start();
    await t.ticks(20);
    await t.run(t.sessions[0]?.capture() as Promise<unknown>);
    const pending = t.sessions[1]?.attach().act({ type: "add", v: 3 });
    await t.advance(1_500);
    expect(host(t).game.total).toBe(0);
    t.sessions[0]?.resumeCapture();
    await t.advance(1_500);
    expect(await pending).toEqual({ outcome: "accepted" });
    expect(host(t).game.total).toBe(3);
  });

  it("a capture asked as the page hides still answers: the worker ends with its answer", async () => {
    const t = await makeTable({ current: {} });
    await t.start();
    await t.ticks(20);
    t.freezeSimulation(0); // the worker answers a moment later, as a real one does
    const asked = t.sessions[0]?.capture({
      kind: "background",
    }) as Promise<RealtimeCapture<SaveState> | null>;
    await t.setVisible(0, false); // 2A's hidden path stops the run on the same event
    expect(t.hostGame()).not.toBeNull(); // not terminated yet: a capture is pending
    await t.wakeSimulation(0);
    const cap = await t.run(asked);
    expect(cap).not.toBeNull();
    expect(cap?.kind).toBe("background");
    expect(t.hostGame()).toBeNull(); // now it ended
  });

  it("timeoutMs: a capture that may take longer waits for a slow worker instead of giving up after 1 s", async () => {
    const t = await makeTable({ current: {} });
    await t.start();
    await t.ticks(20);
    t.freezeSimulation(0);
    const asked = t.sessions[0]?.capture({
      pause: false,
      kind: "background",
      timeoutMs: 3_000,
    }) as Promise<RealtimeCapture<SaveState> | null>;
    await t.advance(2_000); // past the default 1 s
    await t.wakeSimulation(0);
    const cap = await t.run(asked);
    expect(cap, "answered after 2 s, inside its own limit").not.toBeNull();
    expect(cap?.kind).toBe("background");
  });

  it("onLate: a capture that timed out and is answered anyway is handed over once, late, and nowhere else", async () => {
    const t = await makeTable({ current: {} });
    await t.start();
    await t.ticks(20);
    const late: RealtimeCapture<SaveState>[] = [];
    t.freezeSimulation(0);
    const asked = t.sessions[0]?.capture({
      pause: false,
      kind: "leave",
      onLate: (c) => late.push(c as RealtimeCapture<SaveState>),
    }) as Promise<RealtimeCapture<SaveState> | null>;
    await t.advance(1_200);
    expect(await t.run(asked), "the request itself timed out").toBeNull();
    expect(late).toEqual([]);
    await t.wakeSimulation(0);
    await t.advance(500);
    expect(late).toHaveLength(1);
    expect(late[0]?.kind).toBe("leave");
    expect(late[0]?.tick).toBeGreaterThan(0);
    // Asked again later: the late one is not handed over a second time.
    await t.run(t.sessions[0]?.capture({ pause: false }) as Promise<unknown>);
    expect(late).toHaveLength(1);
  });

  it("a worker that never answers: null after 1 s, and a paused worker is resumed", async () => {
    const t = await makeTable({ current: {} });
    await t.start();
    await t.ticks(20);
    t.freezeSimulation(0);
    const asked = t.sessions[0]?.capture() as Promise<RealtimeCapture<SaveState> | null>;
    await t.advance(1_200);
    expect(await t.run(asked)).toBeNull();
    await t.wakeSimulation(0); // capture and the resume that follows it, in order
    const tick = host(t).tick;
    await t.ticks(20);
    expect(host(t).tick).toBeGreaterThan(tick + 10);
  });
});

describe("teardown capture", () => {
  const withCaptures = () => {
    const captures: RealtimeCapture[] = [];
    const page: Page = { current: { onCapture: (c) => captures.push(c) } };
    return { captures, page };
  };

  it("first link loss mid-day: the capture is at least the last commit's tick, kind linkLost, then play goes on", async () => {
    const { captures, page } = withCaptures();
    const t = await makeTable(page);
    await t.start();
    await t.ticks(50);
    await t.disconnect(0);
    await t.advance(50); // the worker's answer is a message away
    expect(captures).toHaveLength(1);
    expect(captures[0]?.kind).toBe("linkLost");
    expect(captures[0]?.tick).toBeGreaterThanOrEqual((t.savedGame() as { tick: number }).tick);
    expect(captures[0]?.tick).toBeGreaterThan(0);

    await t.reconnect(0);
    await t.ticks(30);
    expect(t.hostIndex()).toBe(0);
    expect(host(t).tick).toBeGreaterThan(captures[0]?.tick as number);
    expect(captures).toHaveLength(1); // nothing more for a link that came back
  });

  it("a teardown capture says so (`teardown: true`): the run ended with it", async () => {
    const { captures, page } = withCaptures();
    const t = await makeTable(page);
    await t.start();
    await t.ticks(50);
    await t.disconnect(0);
    await t.advance(50);
    expect(captures[0]?.teardown).toBe(true);
    // A capture asked by the page is no teardown.
    await t.reconnect(0);
    await t.ticks(10);
    const asked = t.sessions[0]?.capture({ pause: false }) as Promise<RealtimeCapture | null>;
    expect((await t.run(asked))?.teardown).toBeUndefined();
  });

  it("run binding: the stamp is read at the trigger, not when the worker answers", async () => {
    const captures: RealtimeCapture[] = [];
    let binding = { worldId: "w-1", runId: 1 };
    const page: Page = {
      current: { onCapture: (c) => captures.push(c), stampCapture: () => binding },
    };
    const t = await makeTable(page);
    await t.start();
    await t.ticks(30);
    t.freezeSimulation(0);
    await t.disconnect(0);
    // The page binds another run before the worker answers: the capture keeps the old stamp.
    binding = { worldId: "w-2", runId: 2 };
    await t.wakeSimulation(0);
    await t.advance(100);
    expect(captures).toHaveLength(1);
    expect(captures[0]?.stamp).toEqual({ worldId: "w-1", runId: 1 });
    // handle.capture is stamped when asked too.
    await t.reconnect(0);
    await t.ticks(10);
    const asked = t.sessions[0]?.capture({ pause: false }) as Promise<RealtimeCapture | null>;
    binding = { worldId: "w-3", runId: 3 };
    expect((await t.run(asked))?.stamp).toEqual({ worldId: "w-2", runId: 2 });
  });

  it("the capture is built from the worker's round, with the host store", async () => {
    const { captures, page } = withCaptures();
    const t = await makeTable(page);
    await t.start();
    await t.ticks(70);
    await t.disconnect(0);
    await t.advance(50); // the worker's answer is a message away
    const cap = captures[0] as RealtimeCapture<SaveState>;
    expect(cap.kept).toEqual({ "day:1": { t: 30 }, "day:2": { t: 60 } });
    expect(cap.run.tick).toBe(cap.tick);
    expect(cap.state.ticks).toBe(cap.tick);
  });

  it("worker silent: no answer in 1 s, no capture", async () => {
    const { captures, page } = withCaptures();
    const t = await makeTable(page);
    await t.start();
    await t.ticks(30);
    t.freezeSimulation(0);
    await t.disconnect(0);
    await t.advance(1_500);
    await t.wakeSimulation(0);
    expect(captures).toHaveLength(0);
  });

  it("final bye only: one release capture before the page is disposed", async () => {
    const { captures, page } = withCaptures();
    const t = await makeTable(page);
    await t.start();
    await t.ticks(40);
    expect(snap(t, 0)?.drainAt).toBeNull(); // no drain seen
    await t.drain(t.clock.now()); // the relay closes every room: bye why "update"
    await t.advance(100);
    expect(snap(t, 0)?.closed).toMatchObject({ why: "update" });
    expect(captures).toHaveLength(1);
    expect(captures[0]?.kind).toBe("release");
    expect(captures[0]?.kept).toEqual({ "day:1": { t: 30 } });
  });

  it("final bye, the worker answers late: the capture still holds the reports kept before", async () => {
    const { captures, page } = withCaptures();
    const t = await makeTable(page);
    await t.start();
    await t.ticks(40);
    t.freezeSimulation(0); // the answer comes after the session's `closed` handler ran
    await t.drain(t.clock.now());
    await t.advance(100);
    expect(snap(t, 0)?.closed).toMatchObject({ why: "update" });
    expect(captures).toHaveLength(0);
    await t.wakeSimulation(0);
    await t.advance(100);
    expect(captures).toHaveLength(1);
    expect(captures[0]?.kind).toBe("release");
    expect(captures[0]?.kept).toMatchObject({ "day:1": { t: 30 } });
  });

  it("final bye, the worker answers late: a keep posted before the captured tick is in the capture", async () => {
    const { captures, page } = withCaptures();
    const t = await makeTable(page);
    await t.start();
    await t.ticks(55);
    t.freezeSimulation(0); // the worker goes on; its messages wait
    await t.advance(1_000); // past tick 60: day:2 is posted while the page is deaf
    await t.drain(t.clock.now());
    await t.advance(100);
    await t.wakeSimulation(0);
    await t.advance(100);
    expect(captures).toHaveLength(1);
    const cap = captures[0] as RealtimeCapture<SaveState>;
    expect(cap.tick).toBeGreaterThanOrEqual(60);
    expect(cap.kept).toMatchObject({ "day:1": { t: 30 }, "day:2": { t: 60 } });
  });

  it("dispose while the worker is slow: the capture holds the reports kept before", async () => {
    const { captures, page } = withCaptures();
    const t = await makeTable(page);
    await t.start();
    await t.ticks(70);
    t.freezeSimulation(0);
    t.sessions[0]?.destroy();
    await t.wakeSimulation(0);
    await t.advance(100);
    expect(captures).toHaveLength(1);
    expect(captures[0]?.kept).toEqual({ "day:1": { t: 30 }, "day:2": { t: 60 } });
  });

  it("a drain time is known and the link is lost: release", async () => {
    const { captures, page } = withCaptures();
    const t = await makeTable(page);
    await t.start();
    await t.ticks(40);
    await t.drain(t.clock.now() + 60_000);
    await t.disconnect(0);
    await t.advance(50); // the worker's answer is a message away
    expect(captures).toHaveLength(1);
    expect(captures[0]?.kind).toBe("release");
  });

  it("drain then bye: the drain capture, 10 s of play, then the bye: two captures, the later one is newer", async () => {
    const { captures, page } = withCaptures();
    const t = await makeTable(page);
    await t.start();
    await t.ticks(40);
    await t.drain(t.clock.now() + 30_000);
    const first = (await t.run(
      t.sessions[0]?.capture({ pause: false, kind: "release" }) as Promise<RealtimeCapture | null>,
    )) as RealtimeCapture;
    await t.advance(10_000);
    expect(captures).toHaveLength(0);
    await t.advance(25_000); // past the drain time: the relay says bye
    expect(snap(t, 0)?.closed).toMatchObject({ why: "update" });
    expect(captures).toHaveLength(1);
    expect(captures[0]?.kind).toBe("release");
    expect(captures[0]?.tick).toBeGreaterThan(first.tick + 100);
  });

  it("restart without state: one linkLost capture, then resume-failed finds no run and captures nothing", async () => {
    const { captures, page } = withCaptures();
    const t = await makeTable(page);
    await t.start();
    await t.ticks(40);
    await t.restart({ snapshot: null });
    expect(snap(t, 0)?.closed).toMatchObject({ reason: "resume-failed" });
    expect(captures).toHaveLength(1);
    expect(captures[0]?.kind).toBe("linkLost");
  });

  it("restart with the state file: one capture for the loss, the resume works and play goes on", async () => {
    const { captures, page } = withCaptures();
    const t = await makeTable(page);
    await t.start();
    await t.ticks(40);
    await t.restart();
    expect(snap(t, 0)?.closed).toBeNull();
    expect(captures).toHaveLength(1);
    expect(captures[0]?.kind).toBe("linkLost");
    const before = host(t).tick;
    await t.ticks(30);
    expect(host(t).tick).toBeGreaterThan(before + 20);
  });

  it("leave then closed: a capture the Leave took at the same tick adds nothing", async () => {
    const { captures, page } = withCaptures();
    const t = await makeTable(page);
    await t.start();
    await t.ticks(40);
    const leaveCapture = await t.run(t.sessions[0]?.capture() as Promise<unknown>); // the worker is paused
    expect(leaveCapture).not.toBeNull();
    await t.run(t.sessions[0]?.leaveConfirmed() as Promise<void>);
    expect(captures).toHaveLength(0);
    expect(snap(t, 1)?.closed).toMatchObject({ why: "owner-left" });
  });

  it("the link drops while a Leave capture holds the worker: the same tick adds no capture", async () => {
    const { captures, page } = withCaptures();
    const t = await makeTable(page);
    await t.start();
    await t.ticks(40);
    await t.run(t.sessions[0]?.capture() as Promise<unknown>);
    await t.disconnect(0);
    expect(captures).toHaveLength(0);
  });

  it("a recovery copy is no save: a link loss at the same tick still takes its capture", async () => {
    const { captures, page } = withCaptures();
    const t = await makeTable(page);
    await t.start();
    await t.ticks(40);
    // As the previous test, but the capture is a recovery copy (2C): it is not noted as the newest.
    const copy = await t.run(t.sessions[0]?.capture({ recovery: true }) as Promise<unknown>);
    expect(copy).not.toBeNull();
    await t.disconnect(0);
    await t.advance(50);
    expect(captures).toHaveLength(1);
    expect(captures[0]?.kind).toBe("linkLost");
  });

  it("a worker that ticked since the last capture is captured again", async () => {
    const { captures, page } = withCaptures();
    const t = await makeTable(page);
    await t.start();
    await t.ticks(40);
    await t.run(t.sessions[0]?.capture({ pause: false }) as Promise<unknown>);
    await t.ticks(20);
    await t.disconnect(0);
    await t.advance(50); // the worker's answer is a message away
    expect(captures).toHaveLength(1);
  });

  it("a session without onCapture is unchanged: nothing is asked of the worker", async () => {
    const t = await makeTable({ current: {} });
    await t.start();
    await t.ticks(40);
    await t.disconnect(0);
    expect(t.hostGame()).toBeNull();
  });
});

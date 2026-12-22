// @vitest-environment node
import "fake-indexeddb/auto";
import { createEnvelope, type SaveKind } from "@games/game";
import type { CaptureOptions, FinalizationFence, RealtimeCapture } from "@games/realtime";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, test, vi } from "vitest";
import { createSaveStore, type SaveStore } from "./save-store";
import { createFakeLocks, flakyFactory, toyGame, toyRun, toyState } from "./save-test-util";
import { createWorldController, type WorldSession } from "./world-controller";

/**
 * 2B review items 4 and 5: the game over save stays the last word, and each run is saved under the
 * world it actually is.
 */
const W = "world-1";

function fakeSession(phase = "playing") {
  let tick = 100;
  const calls: CaptureOptions[] = [];
  const fence = { release: vi.fn(), cancel: vi.fn(), setError: vi.fn() };
  const session = {
    calls,
    fence: () => fence as unknown as FinalizationFence,
    setRoomMeta: vi.fn(),
    getSnapshot: () => ({ roomMeta: null, status: "connected", phase }),
    async capture(options: CaptureOptions = {}) {
      calls.push(options);
      tick += 10;
      const at = tick;
      const kind: SaveKind = options.kind ?? "leave";
      const ended = options.ended ?? false;
      return {
        kind,
        tick: at,
        round: 1,
        state: toyState({ day: 3 }),
        run: toyRun({ tick: at }),
        ended,
        toEnvelope: (world) =>
          createEnvelope(toyGame, {
            ...world,
            kind,
            ended,
            run: toyRun({ tick: at }),
            state: toyState({ day: 3 }),
          }),
      } satisfies RealtimeCapture<unknown> as RealtimeCapture;
    },
  };
  return session as typeof session & WorldSession;
}

async function setup(renew = false) {
  const store: SaveStore = createSaveStore({
    idb: flakyFactory(new IDBFactory(), { failTx: 0, hangTx: false, blockedOpen: false }),
    locks: createFakeLocks(),
    storage: null,
    retryDelayMs: 1,
    writeTimeoutMs: 2000,
  });
  const opened = await store.open(toyGame, W);
  if (!opened.ok) throw new Error(opened.message);
  const session = fakeSession();
  let next = 1;
  const controller = createWorldController({
    session,
    writer: opened.writer,
    info: { worldId: W, name: "My world", createdAt: 1000 },
    store,
    now: () => 5000,
    lingerMs: 20,
    ...(renew && {
      openWorld: async () => {
        const worldId = `world-${++next}`;
        const o = await store.open(toyGame, worldId);
        if (!o.ok) return null;
        return { writer: o.writer, info: { worldId, name: "New world", createdAt: 6000 } };
      },
    }),
  });
  return { store, session, controller };
}

const row = (store: SaveStore, id = W) => store.get("toy", id);
const tearDown = async (session: ReturnType<typeof fakeSession>) =>
  (await session.capture({ kind: "linkLost" })) as RealtimeCapture;

/** A write in flight and an ended capture waiting behind it, as at the end of a day. */
function endedBehindAWrite(c: ReturnType<typeof createWorldController>) {
  const first = c.saveNow({ kind: "dayEnd", pause: false });
  const ended = c.saveNow({ kind: "dayEnd", pause: false, ended: true });
  return { first, ended };
}

describe("the ended save is the last word (review item 4)", () => {
  test("an ended capture waits behind a write and the teardown capture arrives: the row is ended", async () => {
    const { controller, session, store } = await setup();
    const { first, ended } = endedBehindAWrite(controller);
    controller.onTeardown(await tearDown(session));
    await Promise.all([first, ended]);
    await vi.waitFor(() => expect(controller.getState().writing).toBe(false));
    expect((await row(store))?.ended).toBe(true);
  });

  test("Leave while the ended capture is still waiting: the row is ended, no non-ended row", async () => {
    const { controller, session, store } = await setup();
    const { first, ended } = endedBehindAWrite(controller);
    await session.capture({ kind: "linkLost" });
    let atLeave: boolean | undefined;
    await controller.finalize({
      phase: "leave",
      kind: "leave",
      canDiscard: true,
      onProceedError: "release",
      proceed: async () => {
        atLeave = (await row(store))?.ended;
      },
    });
    await Promise.all([first, ended]);
    expect(atLeave).toBe(true);
    expect((await row(store))?.ended).toBe(true);
  });

  test("Leave after the game over was written adds no row", async () => {
    const { controller, store } = await setup();
    await controller.saveDayEnd({ ended: true });
    const before = await row(store);
    await controller.finalize({
      phase: "leave",
      kind: "leave",
      canDiscard: true,
      onProceedError: "release",
      proceed: async () => {},
    });
    expect(await row(store)).toEqual(before);
  });

  test("a teardown capture after the ended one was written is dropped", async () => {
    const { controller, session, store } = await setup();
    await controller.saveDayEnd({ ended: true });
    const before = await row(store);
    controller.onTeardown(await tearDown(session));
    await controller.saveNow({ kind: "background", pause: true });
    await vi.waitFor(() => expect(controller.getState().writing).toBe(false));
    expect(await row(store)).toEqual(before);
  });

  test("the writer's queue never lets a non-ended capture replace a waiting ended one", async () => {
    const { controller, store } = await setup();
    const w = controller.writer;
    const env = (ended: boolean, day: number) =>
      createEnvelope(toyGame, {
        worldId: W,
        name: "n",
        createdAt: 1,
        savedAt: 2,
        revision: w.nextRevision(),
        kind: ended ? "dayEnd" : "linkLost",
        ended,
        run: toyRun({ tick: day }),
        state: toyState({ day }),
      });
    const p1 = w.save(env(false, 1));
    const p2 = w.save(env(true, 2));
    const p3 = w.save(env(false, 3));
    await Promise.all([p1, p2, p3]);
    const stored = await row(store);
    expect(stored?.ended).toBe(true);
    expect(stored?.meta.day).toBe(2);
  });
});

describe("a run is saved under the world it is (review item 5)", () => {
  test("game over, back to the lobby, Start: the new run writes its own row, the old one stays ended", async () => {
    const { controller, store } = await setup(true);
    controller.roomCreated(null);
    await controller.runStarted({ usedSave: false });
    expect(controller.info.worldId).toBe(W); // the first run of a new world is that world
    await controller.saveDayEnd({ ended: true });
    expect((await row(store))?.ended).toBe(true);

    await controller.runStarted({ usedSave: false });
    expect(controller.info.worldId).toBe("world-2");
    expect(controller.writer.worldId).toBe("world-2");
    expect(controller.getState().savedAt).toBeNull();
    await controller.saveDayEnd();
    const fresh = await row(store, "world-2");
    expect(fresh?.ended).toBe(false);
    expect(fresh?.name).toBe("New world");
    expect((await row(store))?.ended).toBe(true);
    expect(controller.getState().savedAt).toBe(5000);
  });

  test("a Start from the save keeps the identity, also after Back to lobby and a second save Start", async () => {
    const { controller } = await setup(true);
    await controller.runStarted({ usedSave: true });
    expect(controller.info.worldId).toBe(W);
    await controller.saveDayEnd();
    await controller.runStarted({ usedSave: true });
    expect(controller.info.worldId).toBe(W);
  });

  test("a reloaded page's world is not a brand-new one: a Start that does not use its save renews", async () => {
    const { controller } = await setup(true);
    await controller.runStarted({ usedSave: false });
    expect(controller.info.worldId).toBe("world-2");
  });

  test("a later mid-day reload finds the new world's key: the controller tells its listeners", async () => {
    const { controller } = await setup(true);
    const listener = vi.fn();
    controller.subscribe(listener);
    await controller.runStarted({ usedSave: false });
    expect(listener).toHaveBeenCalled();
    expect(controller.info.worldId).toBe("world-2");
  });

  test("a save during the swap waits for the new world", async () => {
    const { controller, store } = await setup(true);
    const started = controller.runStarted({ usedSave: false });
    const saved = controller.saveDayEnd();
    await Promise.all([started, saved]);
    expect(await row(store)).toBeNull();
    expect((await row(store, "world-2"))?.kind).toBe("dayEnd");
  });

  test("the new world cannot be opened: the error sheet shows, nothing is saved under the old row", async () => {
    const { controller, store } = await setup(false);
    await controller.runStarted({ usedSave: false });
    expect(controller.getState().error).not.toBeNull();
    await controller.saveDayEnd();
    expect(await row(store)).toBeNull();
  });

  test("openWorld fails, a later renew succeeds: the next day end is written (re-review item 3)", async () => {
    const store: SaveStore = createSaveStore({
      idb: flakyFactory(new IDBFactory(), { failTx: 0, hangTx: false, blockedOpen: false }),
      locks: createFakeLocks(),
      storage: null,
      retryDelayMs: 1,
      writeTimeoutMs: 2000,
    });
    const opened = await store.open(toyGame, W);
    if (!opened.ok) throw new Error(opened.message);
    let fail = true;
    const controller = createWorldController({
      session: fakeSession(),
      writer: opened.writer,
      info: { worldId: W, name: "My world", createdAt: 1000 },
      store,
      now: () => 5000,
      lingerMs: 20,
      openWorld: async () => {
        if (fail) return null;
        const o = await store.open(toyGame, "world-2");
        if (!o.ok) return null;
        return {
          writer: o.writer,
          info: { worldId: "world-2", name: "New world", createdAt: 6000 },
        };
      },
    });
    await controller.runStarted({ usedSave: false });
    expect(controller.getState().error).not.toBeNull();
    // A capture that arrives while nothing can be saved keeps the error up and claims no save.
    await controller.saveDayEnd();
    expect(controller.getState().error).not.toBeNull();
    expect(controller.getState().savedAt).toBeNull();

    fail = false;
    await controller.runStarted({ usedSave: false });
    expect(controller.getState().error).toBeNull();
    await controller.saveDayEnd();
    expect((await row(store, "world-2"))?.kind).toBe("dayEnd");
    expect(controller.getState().savedAt).toBe(5000);
  });

  test("while nothing can be saved, Leave shows the save error instead of leaving silently", async () => {
    const { controller } = await setup(false);
    await controller.runStarted({ usedSave: false });
    const proceed = vi.fn(async () => {});
    void controller.finalize({
      phase: "leave",
      kind: "leave",
      canDiscard: true,
      onProceedError: "release",
      proceed,
    });
    await vi.waitFor(() => expect(controller.getState().error?.phase).toBe("leave"));
    expect(proceed).not.toHaveBeenCalled();
    await controller.leaveWithoutSaving();
    expect(proceed).toHaveBeenCalled();
  });
});

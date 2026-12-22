// @vitest-environment node
/**
 * 2B run binding: every capture carries the world and the run it was taken from (stamped when it
 * was asked for), and the controller writes nothing that is not of the run its writer is bound to.
 */
import "fake-indexeddb/auto";
import { createEnvelope } from "@games/game";
import type { CaptureOptions, FinalizationFence, RealtimeCapture } from "@games/realtime";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, test, vi } from "vitest";
import { createSaveStore, type SaveStore } from "./save-store";
import { createFakeLocks, toyEnvelope, toyGame, toyRun, toyState } from "./save-test-util";
import { createWorldController, type WorldSession } from "./world-controller";

const flush = (ms = 5) => new Promise((resolve) => setTimeout(resolve, ms));

/** A capture of the toy game at `day`, `tick` and `round`, with the stamp given (or none). */
function captureOf(over: { day: number; tick: number; round: number; stamp?: unknown }) {
  const { day, tick, round } = over;
  return {
    kind: "linkLost",
    tick,
    round,
    state: toyState({ day }),
    run: toyRun({ tick, round }),
    ended: false,
    ...(over.stamp !== undefined && { stamp: over.stamp }),
    toEnvelope: (world: Parameters<RealtimeCapture["toEnvelope"]>[0]) =>
      createEnvelope(toyGame, {
        ...world,
        kind: "linkLost",
        ended: false,
        run: toyRun({ tick, round }),
        state: toyState({ day }),
      }),
  } as unknown as RealtimeCapture;
}

function session(): WorldSession {
  return {
    capture: vi.fn(async (_o?: CaptureOptions) => null),
    fence: () => ({ release() {}, cancel() {}, setError() {} }) as FinalizationFence,
    setRoomMeta() {},
    getSnapshot: () => ({ roomMeta: null, status: "connected", phase: "playing" }),
  };
}

async function storeWithRow(worldId: string, day: number, revision: number) {
  const store: SaveStore = createSaveStore({
    idb: new IDBFactory(),
    locks: createFakeLocks(),
    storage: null,
    retryDelayMs: 1,
  });
  const seed = await store.open(toyGame, worldId);
  if (!seed.ok) throw new Error(seed.message);
  await seed.writer.save(toyEnvelope(null, { worldId, revision, state: { day } }));
  seed.writer.release();
  const opened = await store.open(toyGame, worldId, { steal: true });
  if (!opened.ok) throw new Error(opened.message);
  return { store, writer: opened.writer };
}

describe("finding 1: unmount while a new world opens", () => {
  test("Continue, Back to lobby, Start, unmount at once: the old row keeps day 12", async () => {
    const { store, writer } = await storeWithRow("w-old", 12, 6);
    let open!: (v: null) => void;
    const controller = createWorldController({
      session: session(),
      writer,
      info: { worldId: "w-old", name: "Old", createdAt: 1 },
      store,
      lingerMs: 1100, // the page's own: the teardown capture answers within it
      openWorld: () =>
        new Promise((resolve) => {
          open = resolve;
        }),
    });
    // Start without the save: a new world is opening.
    void controller.runStarted({ usedSave: false, round: 2 } as never);
    // The page unmounts at once; the worker's teardown capture of the new run (day 1) follows.
    const stamp = controller.stamp();
    expect(stamp).toEqual({ worldId: null, runId: 1 });
    controller.dispose();
    controller.onTeardown(captureOf({ day: 1, tick: 5, round: 2, stamp }));
    await vi.waitFor(() => expect(open).toBeTypeOf("function"));
    open(null);
    await flush(100);
    const row = await store.get("toy", "w-old");
    expect({ day: row?.meta.day, revision: row?.revision }).toEqual({ day: 12, revision: 6 });
  });
});

describe("the writer refuses what is not of its run", () => {
  const setup = async () => {
    const { store, writer } = await storeWithRow("w-1", 5, 3);
    let next = 0;
    const controller = createWorldController({
      session: session(),
      writer,
      info: { worldId: "w-1", name: "One", createdAt: 1 },
      store,
      openWorld: async () => {
        const id = `w-new-${++next}`;
        const opened = await store.open(toyGame, id);
        return opened.ok
          ? { writer: opened.writer, info: { worldId: id, name: "New", createdAt: 2 } }
          : null;
      },
    });
    const day = async (worldId: string) => (await store.get("toy", worldId))?.meta.day;
    return { store, controller, day };
  };

  test("a capture of an older run writes nothing, silently", async () => {
    const { controller, day } = await setup();
    const old = controller.stamp();
    await controller.runStarted({ usedSave: false, round: 2 });
    expect(controller.boundWorldId).toBe("w-new-1");
    controller.onTeardown(captureOf({ day: 9, tick: 900, round: 1, stamp: old }));
    await flush(50);
    expect(await day("w-1")).toBe(5);
    expect(await day("w-new-1")).toBeUndefined();
    expect(controller.getState().error).toBeNull();
  });

  test("a capture stamped while the run's world was opening goes to that world once it is open", async () => {
    const { controller, day } = await setup();
    const started = controller.runStarted({ usedSave: false, round: 2 });
    const stamp = controller.stamp();
    expect(stamp.worldId).toBeNull();
    controller.onTeardown(captureOf({ day: 1, tick: 10, round: 2, stamp }));
    await started;
    await vi.waitFor(async () => expect(await day("w-new-1")).toBe(1));
    expect(await day("w-1")).toBe(5);
  });

  test("a capture older than the last one of its run writes nothing", async () => {
    const { controller, day } = await setup();
    const stamp = controller.stamp();
    controller.onTeardown(captureOf({ day: 7, tick: 700, round: 1, stamp }));
    await vi.waitFor(async () => expect(await day("w-1")).toBe(7));
    controller.onTeardown(captureOf({ day: 6, tick: 600, round: 1, stamp }));
    await flush(50);
    expect(await day("w-1")).toBe(7);
  });

  test("a capture of another round than the bound run's writes nothing and the owner is told", async () => {
    const { controller, day } = await setup();
    await controller.runStarted({ usedSave: true, round: 4 });
    controller.onTeardown(captureOf({ day: 8, tick: 800, round: 5, stamp: controller.stamp() }));
    await flush(50);
    expect(await day("w-1")).toBe(5);
    expect(controller.getState().error).not.toBeNull();
  });

  test("a capture without a stamp writes nothing and the owner is told", async () => {
    const { controller, day } = await setup();
    controller.onTeardown(captureOf({ day: 8, tick: 800, round: 1 }));
    await flush(50);
    expect(await day("w-1")).toBe(5);
    expect(controller.getState().error).not.toBeNull();
  });

  test("the current run with no world: its capture writes nothing, the error shows with Leave", async () => {
    const { store, writer } = await storeWithRow("w-1", 5, 3);
    const leave = vi.fn(async () => {});
    const controller = createWorldController({
      session: session(),
      writer,
      info: { worldId: "w-1", name: "One", createdAt: 1 },
      store,
      leave,
      openWorld: async () => null,
    });
    await controller.runStarted({ usedSave: false, round: 2 });
    expect(controller.boundWorldId).toBeNull();
    expect(controller.getState().error).toEqual({
      phase: "auto",
      canDiscard: true,
      canExport: false,
    });
    controller.onTeardown(captureOf({ day: 1, tick: 5, round: 2, stamp: controller.stamp() }));
    await flush(50);
    expect((await store.get("toy", "w-1"))?.meta.day).toBe(5);
    await controller.leaveWithoutSaving();
    expect(leave).toHaveBeenCalledTimes(1);
    expect(controller.getState().error).toBeNull();
  });

  test("the store's writer never writes an envelope of another world under its key", async () => {
    const { store, writer } = await storeWithRow("w-1", 5, 3);
    const result = await writer.save(toyEnvelope(writer, { worldId: "w-2", state: { day: 1 } }));
    expect(result.status).toBe("failed");
    expect((await store.get("toy", "w-1"))?.meta.day).toBe(5);
  });
});

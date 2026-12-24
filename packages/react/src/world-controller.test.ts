// @vitest-environment node
import "fake-indexeddb/auto";
import { createEnvelope, type SaveEnvelope, type SaveKind } from "@games/game";
import type { Json } from "@games/protocol";
import type { CaptureOptions, FinalizationFence, RealtimeCapture } from "@games/realtime";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, test, vi } from "vitest";
import type { ExportFile } from "./save-file";
import { createSaveStore, type SaveStore } from "./save-store";
import {
  createFakeLocks,
  type Faults,
  flakyFactory,
  toyGame,
  toyRun,
  toyState,
} from "./save-test-util";
import {
  BACKGROUND_CAPTURE_TIMEOUT_MS,
  createWorldController,
  releaseLingering,
  type WorldController,
  type WorldSession,
} from "./world-controller";

const W = "world-1";

interface FakeSession extends WorldSession {
  fence: ReturnType<typeof vi.fn<() => FinalizationFence>>;
  fenceHandle: {
    release: ReturnType<typeof vi.fn>;
    cancel: ReturnType<typeof vi.fn>;
    setError: ReturnType<typeof vi.fn>;
  };
  capture: ReturnType<typeof vi.fn<(options?: CaptureOptions) => Promise<RealtimeCapture | null>>>;
  setRoomMeta: ReturnType<typeof vi.fn<(meta: Json) => void>>;
  calls: CaptureOptions[];
  status: string;
  phase: string;
  /** What `capture()` answers next; null means "no run". */
  running: boolean;
  tick: number;
  roomMeta: Json | null;
}

/** A session whose captures are toy-game envelopes at a rising tick. */
function fakeSession(over: Partial<{ running: boolean; phase: string }> = {}): FakeSession {
  const fenceHandle = { release: vi.fn(), cancel: vi.fn(), setError: vi.fn() };
  const s = {
    fenceHandle,
    calls: [] as CaptureOptions[],
    status: "connected",
    phase: over.phase ?? "playing",
    running: over.running ?? true,
    tick: 100,
    roomMeta: null as Json | null,
  } as unknown as FakeSession;
  s.fence = vi.fn(() => fenceHandle as unknown as FinalizationFence);
  s.capture = vi.fn(async (options: CaptureOptions = {}) => {
    s.calls.push(options);
    if (!s.running) return null;
    s.tick += 10;
    const kind: SaveKind = options.kind ?? "leave";
    const ended = options.ended ?? false;
    const tick = s.tick;
    return {
      kind,
      tick,
      round: 1,
      state: toyState({ day: 3 }),
      run: toyRun({ tick }),
      ended,
      toEnvelope: (world) =>
        createEnvelope(toyGame, {
          ...world,
          kind,
          ended,
          run: toyRun({ tick }),
          state: toyState({ day: 3 }),
        }),
    } satisfies RealtimeCapture<unknown> as RealtimeCapture;
  });
  s.setRoomMeta = vi.fn((meta: Json) => {
    s.roomMeta = meta;
  });
  s.getSnapshot = () => ({ roomMeta: s.roomMeta, status: s.status, phase: s.phase });
  return s;
}

const faults = (): Faults => ({ failTx: 0, hangTx: false, blockedOpen: false });

async function setup(options: { session?: FakeSession; faults?: Faults; store?: SaveStore } = {}) {
  const f = options.faults ?? faults();
  const idb = new IDBFactory();
  const store =
    options.store ??
    createSaveStore({
      idb: flakyFactory(idb, f),
      locks: createFakeLocks(),
      storage: null,
      retryDelayMs: 1,
      writeTimeoutMs: 2000,
    });
  const opened = await store.open(toyGame, W);
  if (!opened.ok) throw new Error(opened.message);
  const session = options.session ?? fakeSession();
  const downloads: ExportFile[] = [];
  const controller = createWorldController({
    session,
    writer: opened.writer,
    info: { worldId: W, name: "My world", createdAt: 1000 },
    store,
    now: () => 5000,
    download: (file) => downloads.push(file),
    lingerMs: 20,
  });
  return { store, session, controller, writer: opened.writer, downloads, faults: f, idb };
}

const rowOf = (store: SaveStore) => store.get("toy", W);
const flush = () => new Promise((resolve) => setTimeout(resolve, 5));

/**
 * A write is gzip + an IndexedDB transaction + the store's automatic retry: how long that takes
 * depends on the machine, so tests wait for the state the controller shows, never for a fixed time.
 */
const untilError = (controller: WorldController) =>
  vi.waitFor(() => expect(controller.getState().error).not.toBeNull());
const untilIdle = (controller: WorldController) =>
  vi.waitFor(() => expect(controller.getState().writing).toBe(false));

describe("save triggers", () => {
  test("day end writes one row, tells the lobby the size, and a second call for the tick is one save", async () => {
    const { controller, session, store } = await setup();
    const [a, b] = await Promise.all([controller.saveDayEnd(), controller.saveDayEnd()]);
    expect(a).toBe(b);
    expect(a?.status).toBe("written");
    // Nobody waits for a day end: the long limit, and a late answer still counts.
    expect(session.calls).toEqual([
      {
        pause: false,
        kind: "dayEnd",
        ended: false,
        timeoutMs: BACKGROUND_CAPTURE_TIMEOUT_MS,
        onLate: expect.any(Function),
      },
    ]);
    const row = await rowOf(store);
    expect(row?.kind).toBe("dayEnd");
    expect(row?.revision).toBe(1);
    const told = { saveBytes: row?.sizeBytes, name: "My world" };
    expect(session.setRoomMeta).toHaveBeenCalledWith(told);
    expect(controller.getState().savedAt).toBe(5000);
  });

  test("the game over save is final: ended, written at once, and a later save changes nothing", async () => {
    const { controller, store, session } = await setup();
    await controller.saveDayEnd({ ended: true });
    expect((await rowOf(store))?.ended).toBe(true);
    await controller.saveNow({ kind: "background", pause: true });
    expect((await rowOf(store))?.kind).toBe("dayEnd");
    expect(session.calls[0]).toMatchObject({ ended: true });
  });

  test("going to the background captures and pauses; not while a leave is under way", async () => {
    const { controller, session, store } = await setup();
    controller.onHidden();
    // The page went to the background: 1 s, but a late answer is still written.
    expect(session.calls).toEqual([
      { pause: true, kind: "background", ended: false, onLate: expect.any(Function) },
    ]);
    await vi.waitFor(async () => expect((await rowOf(store))?.kind).toBe("background"));
    void controller.finalize({
      phase: "leave",
      kind: "leave",
      canDiscard: true,
      onProceedError: "release",
      proceed: () => new Promise(() => {}),
    });
    // `finalize` sets `waiting` and takes its capture in the same tick: nothing to wait for.
    expect(controller.getState().waiting).toBe("leave");
    session.calls.length = 0;
    controller.onHidden();
    // `onHidden` takes its capture synchronously or not at all.
    expect(session.calls).toEqual([]);
  });

  test("an older save that lands later does not take away the error of a newer one; a newer save does", async () => {
    const { controller, session, writer } = await setup();
    let land = () => {};
    const held = new Promise<void>((resolve) => {
      land = resolve;
    });
    const save = writer.save.bind(writer);
    vi.spyOn(writer, "save").mockImplementationOnce(async (...args) => {
      await held;
      return save(...args);
    });
    const older = controller.saveNow({ kind: "background", pause: false });
    await flush();
    // The game's own `toSave` throws: this one never reaches the writer, so it fails at once.
    const capture = session.capture.getMockImplementation() as FakeSession["capture"];
    session.capture.mockImplementationOnce(async (options) => {
      const taken = await capture(options);
      if (!taken) return null;
      const toEnvelope = () => {
        throw new Error("toSave failed");
      };
      return { ...taken, toEnvelope };
    });
    await controller.saveNow({ kind: "background", pause: false });
    expect(controller.getState().error).not.toBeNull();
    land();
    expect((await older)?.status).toBe("written");
    expect(controller.getState().error, "the newest save is still not there").not.toBeNull();
    expect((await controller.saveNow({ kind: "background", pause: false }))?.status).toBe(
      "written",
    );
    expect(controller.getState().error).toBeNull();
  });

  test("a drain captures once without pausing; a changed time adds nothing; called off, a new drain captures again", async () => {
    const { controller, session, store } = await setup();
    controller.onDrain(1000);
    controller.onDrain(2000);
    expect(session.calls).toEqual([{ pause: false, kind: "release", ended: false }]);
    await vi.waitFor(async () => expect((await rowOf(store))?.kind).toBe("release"));
    controller.onDrain(null);
    controller.onDrain(3000);
    expect(session.calls).toHaveLength(2);
    await untilIdle(controller);
  });

  test("the runtime's teardown capture is written with the next revision", async () => {
    const { controller, session, store } = await setup();
    await controller.saveDayEnd();
    const capture = (await session.capture({ kind: "linkLost" })) as RealtimeCapture;
    // The runtime stamps a teardown capture at its trigger (`stampCapture`).
    capture.stamp = controller.stamp();
    controller.onTeardown(capture);
    // The write runs after compression and an IndexedDB transaction: under load one flush is not
    // always enough, so wait for the row.
    await vi.waitFor(async () => expect((await rowOf(store))?.kind).toBe("linkLost"));
    const row = await rowOf(store);
    expect(row?.revision).toBe(2);
  });

  test("no run, no save", async () => {
    const { controller, store } = await setup({ session: fakeSession({ running: false }) });
    expect(await controller.saveDayEnd()).toBeNull();
    expect(await rowOf(store)).toBeNull();
  });

  test("the lobby shows the size of the row a world was opened from, or none for a new world", async () => {
    const { controller, session } = await setup();
    controller.roomCreated(null);
    expect(session.setRoomMeta).toHaveBeenLastCalledWith({ saveBytes: null, name: "My world" });
    controller.roomCreated(null);
    expect(session.setRoomMeta).toHaveBeenCalledTimes(1);
  });

  test("another name goes to the room, but not before there is one, and not once the page left the world", async () => {
    const { controller, session } = await setup();
    const heard = vi.fn();
    controller.subscribe(heard);
    controller.setInfo({ ...controller.info, name: "Ravenport" });
    expect(session.setRoomMeta).not.toHaveBeenCalled();
    controller.roomCreated(null);
    expect(session.setRoomMeta).toHaveBeenLastCalledWith({ saveBytes: null, name: "Ravenport" });
    controller.setInfo({ ...controller.info, name: "Harbour mess" });
    expect(session.setRoomMeta).toHaveBeenLastCalledWith({ saveBytes: null, name: "Harbour mess" });
    expect(heard).toHaveBeenCalledTimes(2);
    controller.dispose({ immediate: true });
    controller.setInfo({ ...controller.info, name: "Too late" });
    expect(session.setRoomMeta).toHaveBeenCalledTimes(2);
  });

  test("a Failed write leaves the lobby size alone and shows the save error with Retry and Export", async () => {
    const { controller, session, faults: f, downloads } = await setup();
    await controller.saveDayEnd();
    const before = session.setRoomMeta.mock.calls.length;
    f.failTx = 2;
    await controller.saveDayEnd();
    await untilError(controller);
    expect(session.setRoomMeta.mock.calls.length).toBe(before);
    expect(controller.getState().error).toEqual({
      phase: "auto",
      canDiscard: false,
      canExport: true,
    });
    expect(await controller.exportBackup()).toBe(true);
    expect(downloads).toHaveLength(1);
    expect(downloads[0]?.fileName).toBe("My world.mod.json.gz");
    await controller.retry();
    expect(controller.getState().error).toBeNull();
    expect(session.setRoomMeta.mock.calls.length).toBe(before + 1);
  });
});

describe("Leave and Back to lobby (Final capture)", () => {
  const leaveOptions = (proceed: () => Promise<void>) => ({
    phase: "leave" as const,
    kind: "leave" as const,
    canDiscard: true,
    onProceedError: "release" as const,
    proceed,
  });

  test("Leave mid-day: the fence is held, the write settles, then and only then the leave runs", async () => {
    const { controller, session, store } = await setup();
    const order: string[] = [];
    const result = await controller.finalize(
      leaveOptions(async () => {
        order.push(`proceed row=${(await rowOf(store))?.kind}`);
      }),
    );
    expect(result).toBe("done");
    expect(order).toEqual(["proceed row=leave"]);
    expect(session.fence).toHaveBeenCalledTimes(1);
    expect(session.fenceHandle.release).toHaveBeenCalledTimes(1);
    // A person waits: the default 1 s, and a late answer is still taken while the sheet is open.
    expect(session.calls).toEqual([
      { pause: true, kind: "leave", ended: false, onLate: expect.any(Function) },
    ]);
  });

  test("two taps: one capture, one write, one leave", async () => {
    const { controller, session } = await setup();
    const proceed = vi.fn(async () => {});
    const [a, b] = await Promise.all([
      controller.finalize(leaveOptions(proceed)),
      controller.finalize(leaveOptions(proceed)),
    ]);
    expect([a, b]).toEqual(["done", "done"]);
    expect(proceed).toHaveBeenCalledTimes(1);
    expect(session.capture).toHaveBeenCalledTimes(1);
  });

  test("after the game over save no second capture is taken; the leave waits for the ended write", async () => {
    const { controller, session, store } = await setup();
    await controller.saveDayEnd({ ended: true });
    session.capture.mockClear();
    let rowAtLeave: boolean | undefined;
    await controller.finalize(
      leaveOptions(async () => {
        rowAtLeave = (await rowOf(store))?.ended;
      }),
    );
    expect(session.capture).not.toHaveBeenCalled();
    expect(rowAtLeave).toBe(true);
  });

  test("in the lobby nothing is frozen: no fence, the leave runs", async () => {
    const { controller, session } = await setup({ session: fakeSession({ phase: "lobby" }) });
    const proceed = vi.fn(async () => {});
    expect(await controller.finalize(leaveOptions(proceed))).toBe("done");
    expect(proceed).toHaveBeenCalledTimes(1);
    expect(session.fence).not.toHaveBeenCalled();
  });

  test("a failed write: the error sheet, the worker stays paused, nothing is left yet; Retry succeeds, then the leave runs", async () => {
    const { controller, session, faults: f } = await setup();
    f.failTx = 2;
    const proceed = vi.fn(async () => {});
    const done = controller.finalize(leaveOptions(proceed));
    await untilError(controller);
    expect(controller.getState().error).toEqual({
      phase: "leave",
      canDiscard: true,
      canExport: true,
    });
    expect(controller.getState().waiting).toBeNull();
    expect(proceed).not.toHaveBeenCalled();
    expect(session.fenceHandle.setError).toHaveBeenLastCalledWith(true);
    expect(session.fenceHandle.release).not.toHaveBeenCalled();
    expect(session.capture).toHaveBeenCalledTimes(1);
    await controller.retry();
    expect(await done).toBe("done");
    expect(proceed).toHaveBeenCalledTimes(1);
    expect(session.capture).toHaveBeenCalledTimes(1);
  });

  test("a failed write twice: Retry fails again and the same error shows", async () => {
    const { controller, faults: f } = await setup();
    f.failTx = 3;
    const proceed = vi.fn(async () => {});
    void controller.finalize(leaveOptions(proceed));
    await untilError(controller);
    await controller.retry();
    expect(controller.getState().error?.phase).toBe("leave");
    expect(proceed).not.toHaveBeenCalled();
  });

  test("Export backup downloads the capture of the Leave, not the stored row, and the error stays", async () => {
    const { controller, faults: f, downloads, store } = await setup();
    await controller.saveDayEnd();
    const stored = await rowOf(store);
    f.failTx = 2;
    void controller.finalize(leaveOptions(async () => {}));
    await untilError(controller);
    expect(await controller.exportBackup()).toBe(true);
    expect(downloads).toHaveLength(1);
    const { gunzipBytes } = await import("./gzip");
    const body = JSON.parse(
      new TextDecoder().decode(await gunzipBytes(downloads[0]?.bytes as Uint8Array, 1 << 20)),
    ) as SaveEnvelope;
    expect(body.kind).toBe("leave");
    expect(body.run.tick).toBeGreaterThan(stored?.revision ? 100 : 0);
    expect((await rowOf(store))?.kind).toBe("dayEnd");
    expect(controller.getState().error?.phase).toBe("leave");
  });

  test("Leave without saving: the leave runs, the row is the last completed save, no later write of the capture", async () => {
    const { controller, faults: f, store, writer } = await setup();
    await controller.saveDayEnd();
    f.failTx = 2;
    const proceed = vi.fn(async () => {});
    const done = controller.finalize(leaveOptions(proceed));
    await untilError(controller);
    await controller.leaveWithoutSaving();
    expect(await done).toBe("done");
    expect(proceed).toHaveBeenCalledTimes(1);
    expect((await rowOf(store))?.kind).toBe("dayEnd");
    expect(writer.failedCapture()).toBeNull();
    expect((await writer.retry()).status).toBe("stale");
  });

  test("Fenced: another tab owns the save, the leave goes on at once", async () => {
    const { controller, store, session } = await setup();
    await store.claim("toy", W);
    const proceed = vi.fn(async () => {});
    expect(await controller.finalize(leaveOptions(proceed))).toBe("done");
    expect(proceed).toHaveBeenCalledTimes(1);
    expect(controller.getState().fenced).toBe(true);
    expect(controller.getState().error).toBeNull();
    expect(session.fenceHandle.release).toHaveBeenCalled();
  });

  test("Back to lobby takes the fence, shows Saving… while the capture and the write are slow, and leaves only after the write", async () => {
    const { controller, session, faults: f } = await setup();
    // A slow capture: the Saving… state is up from the tap, the fence is taken first.
    const realCapture = session.capture.getMockImplementation() as NonNullable<
      ReturnType<typeof session.capture.getMockImplementation>
    >;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    session.capture.mockImplementation(async (options) => {
      await gate;
      return realCapture(options);
    });
    const order: string[] = [];
    const proceed = vi.fn(async () => {
      order.push("proceed");
    });
    const done = controller.finalize({
      phase: "finish",
      kind: "leave",
      canDiscard: true,
      onProceedError: "cancel",
      proceed,
    });
    expect(session.fence).toHaveBeenCalledTimes(1);
    expect(controller.getState().waiting).toBe("finish");
    await flush();
    expect(controller.getState().waiting).toBe("finish");
    expect(proceed).not.toHaveBeenCalled();
    // The write is slow too: the capture is in, the row is not.
    f.hangTx = true;
    release();
    // The capture is in and the write has started (and hangs): `writing` is the proof.
    await vi.waitFor(() => expect(controller.getState().writing).toBe(true));
    expect(session.capture).toHaveBeenCalledTimes(1);
    expect(controller.getState().waiting).toBe("finish");
    expect(proceed).not.toHaveBeenCalled();
    controller.cancelFinalize();
    expect(await done).toBe("stopped");
    expect(controller.getState().waiting).toBeNull();
  });

  test("Back to lobby: when it fails the fence is cancelled so play goes on; when it works the fence is released", async () => {
    const { controller, session } = await setup();
    const options = (proceed: () => Promise<void>) => ({
      phase: "finish" as const,
      kind: "leave" as const,
      canDiscard: true,
      onProceedError: "cancel" as const,
      proceed,
    });
    await expect(
      controller.finalize(options(() => Promise.reject(new Error("no")))),
    ).rejects.toThrow("no");
    expect(session.fenceHandle.cancel).toHaveBeenCalledTimes(1);
    expect(controller.getState().waiting).toBeNull();
    await controller.finalize(options(async () => {}));
    expect(session.fenceHandle.release).toHaveBeenCalledTimes(1);
  });

  test("the final capture times out and there is no row yet: the error sheet, never a silent leave", async () => {
    const { controller, session, store } = await setup();
    session.running = false; // the worker does not answer: the capture comes back with nothing
    const proceed = vi.fn(async () => {});
    const done = controller.finalize(leaveOptions(proceed));
    await untilError(controller);
    expect(proceed).not.toHaveBeenCalled();
    expect(controller.getState().error).toMatchObject({ phase: "leave", canDiscard: true });
    expect(controller.getState().waiting).toBeNull();
    expect(session.fenceHandle.setError).toHaveBeenLastCalledWith(true);
    expect(await rowOf(store)).toBeNull();
    // Retry: the worker answers now, the world is written, then the leave runs.
    session.running = true;
    await controller.retry();
    expect(await done).toBe("done");
    expect(proceed).toHaveBeenCalledTimes(1);
    expect((await rowOf(store))?.kind).toBe("leave");
  });

  test("a save handed in by the session whose worker lives on (a world's first or link-loss save) is no teardown: Leave still shows the sheet", async () => {
    const { controller, session } = await setup();
    for (const kind of ["background", "linkLost"] as const) {
      const capture = (await session.capture({ kind, pause: false })) as RealtimeCapture;
      capture.stamp = controller.stamp();
      controller.onTeardown(capture);
    }
    await untilIdle(controller);
    session.running = false; // the worker does not answer the Leave's capture
    const proceed = vi.fn(async () => {});
    void controller.finalize(leaveOptions(proceed));
    await untilError(controller);
    expect(controller.getState().error?.phase).toBe("leave");
    expect(proceed).not.toHaveBeenCalled();
  });

  test("after the run's real teardown capture, Leave goes on with it", async () => {
    const { controller, session, store } = await setup();
    const capture = (await session.capture({ kind: "linkLost", pause: false })) as RealtimeCapture;
    capture.stamp = controller.stamp();
    capture.teardown = true;
    controller.onTeardown(capture);
    session.running = false;
    const proceed = vi.fn(async () => {});
    expect(await controller.finalize(leaveOptions(proceed))).toBe("done");
    expect(proceed).toHaveBeenCalledTimes(1);
    expect((await rowOf(store))?.kind).toBe("linkLost");
  });

  test("the final capture times out: Leave without saving still leaves; Export offers the stored row", async () => {
    const { controller, session } = await setup();
    await controller.saveDayEnd();
    session.running = false;
    const proceed = vi.fn(async () => {});
    const done = controller.finalize(leaveOptions(proceed));
    await untilError(controller);
    expect(controller.getState().error).toEqual({
      phase: "leave",
      canDiscard: true,
      canExport: true,
    });
    expect(proceed).not.toHaveBeenCalled();
    await controller.leaveWithoutSaving();
    expect(await done).toBe("done");
    expect(proceed).toHaveBeenCalledTimes(1);
  });

  test("the link drops while the error shows: Retry and Export still work, no second capture", async () => {
    const { controller, session, faults: f } = await setup();
    f.failTx = 2;
    const done = controller.finalize(leaveOptions(async () => {}));
    await untilError(controller);
    session.status = "reconnecting";
    session.running = false;
    await controller.retry();
    expect(await done).toBe("done");
    expect(session.capture).toHaveBeenCalledTimes(1);
  });
});

describe("the move (steps 1 to 3)", () => {
  const moveOptions = (proceed: () => Promise<void>) => ({
    phase: "move" as const,
    kind: "release" as const,
    stopOnFenced: true,
    canDiscard: false,
    onProceedError: "cancel" as const,
    proceed,
  });

  test("the write settles before the old room is closed", async () => {
    const { controller, store, session } = await setup();
    let rowAtProceed: string | undefined;
    const result = await controller.finalize(
      moveOptions(async () => {
        rowAtProceed = (await rowOf(store))?.kind;
      }),
    );
    expect(result).toBe("done");
    expect(rowAtProceed).toBe("release");
    expect(session.calls[0]).toEqual({
      pause: true,
      kind: "release",
      ended: false,
      onLate: expect.any(Function),
    });
  });

  test("a day end during the wait is waited for too", async () => {
    const { controller, store } = await setup();
    let rowAtProceed: string | undefined;
    const done = controller.finalize(
      moveOptions(async () => {
        rowAtProceed = (await rowOf(store))?.kind;
      }),
    );
    const dayEnd = controller.saveDayEnd();
    await Promise.all([done, dayEnd]);
    // Whichever capture was the newest is the row; the move did not go on before it was written.
    expect(["dayEnd", "release"]).toContain(rowAtProceed);
    expect((await rowOf(store))?.revision).toBeGreaterThanOrEqual(1);
  });

  test("a Failed write stops the move: Retry and Export, no Leave without saving; Stay here lifts the fence", async () => {
    const { controller, faults: f, session } = await setup();
    f.failTx = 2;
    const proceed = vi.fn(async () => {});
    const done = controller.finalize(moveOptions(proceed));
    await untilError(controller);
    expect(controller.getState().error).toEqual({
      phase: "move",
      canDiscard: false,
      canExport: true,
    });
    await controller.leaveWithoutSaving();
    expect(proceed).not.toHaveBeenCalled();
    controller.cancelFinalize();
    expect(await done).toBe("stopped");
    expect(session.fenceHandle.cancel).toHaveBeenCalledTimes(1);
    expect(controller.getState().error).toBeNull();
  });

  test("the final capture times out: the move stops at the error sheet, Stay here lifts the fence", async () => {
    const { controller, session } = await setup();
    session.running = false;
    const proceed = vi.fn(async () => {});
    const done = controller.finalize(moveOptions(proceed));
    await untilError(controller);
    expect(controller.getState().error).toMatchObject({ phase: "move", canDiscard: false });
    expect(proceed).not.toHaveBeenCalled();
    controller.cancelFinalize();
    expect(await done).toBe("stopped");
    expect(proceed).not.toHaveBeenCalled();
    expect(session.fenceHandle.cancel).toHaveBeenCalledTimes(1);
  });

  test("a Fenced writer stops the move", async () => {
    const { controller, store, session } = await setup();
    await store.claim("toy", W);
    const proceed = vi.fn(async () => {});
    expect(await controller.finalize(moveOptions(proceed))).toBe("stopped");
    expect(proceed).not.toHaveBeenCalled();
    expect(session.fenceHandle.cancel).toHaveBeenCalled();
    expect(controller.getState().fenced).toBe(true);
  });

  test("announcing the move puts it in the room metadata and waits until the room carries it", async () => {
    const { controller, session } = await setup();
    controller.roomCreated(1234);
    let tick = 0;
    session.getSnapshot = () => ({
      roomMeta: tick++ > 2 ? (session.roomMeta as Json) : { saveBytes: 1234 },
      status: "connected",
      phase: "playing",
    });
    await controller.announceMove();
    const told = { saveBytes: 1234, name: "My world", moved: true };
    expect(session.setRoomMeta).toHaveBeenLastCalledWith(told);
  });
});

describe("holding the lock", () => {
  test("a controller of the same writer takes over a pending release; releaseLingering gives it back now", async () => {
    const { controller, writer, store } = await setup();
    const release = vi.spyOn(writer, "release");
    controller.dispose();
    const again = createWorldController({
      session: fakeSession(),
      writer,
      info: { worldId: W, name: "My world", createdAt: 1000 },
      lingerMs: 20,
    });
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(release).not.toHaveBeenCalled();
    again.dispose();
    releaseLingering("toy", W);
    await vi.waitFor(() => expect(release).toHaveBeenCalledTimes(1));
    void store;
  });

  test("a disposed controller still writes a teardown capture that arrives within the linger", async () => {
    const { controller, session, store } = await setup();
    const capture = (await session.capture({ kind: "linkLost" })) as RealtimeCapture;
    capture.stamp = controller.stamp();
    controller.dispose();
    controller.onTeardown(capture);
    await vi.waitFor(async () => expect((await rowOf(store))?.kind).toBe("linkLost"));
  });

  test("immediate dispose releases at once", async () => {
    const { controller, writer } = await setup();
    const release = vi.spyOn(writer, "release");
    controller.dispose({ immediate: true });
    await vi.waitFor(() => expect(release).toHaveBeenCalledTimes(1));
  });
});

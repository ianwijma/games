// @vitest-environment node
import "fake-indexeddb/auto";
import { createEnvelope, type SaveKind } from "@games/game";
import type { Json } from "@games/protocol";
import type { CaptureOptions, FinalizationFence, RealtimeCapture } from "@games/realtime";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, test, vi } from "vitest";
import { createSaveStore } from "./save-store";
import { createFakeLocks, toyGame, toyRun, toyState } from "./save-test-util";
import {
  AUTOSAVE_EVERY_MS,
  createWorldController,
  RECOVERY_EVERY_MS,
  RECOVERY_MAX_MS,
  RECOVERY_REST_MS,
  SAVE_PENDING_NOTICE,
  type WorldSession,
} from "./world-controller";

/**
 * The controller's recovery copies and autosave (2C, decision 281) against a fake session and
 * manual timers: when a copy is taken, when it is not, and when the five-minute autosave writes.
 */

const W = "world-1";

interface Fake extends WorldSession {
  capture: ReturnType<typeof vi.fn<(options?: CaptureOptions) => Promise<RealtimeCapture | null>>>;
  calls: CaptureOptions[];
  phase: string;
  /** Captures answer the same tick while true: nothing was played. */
  frozen: boolean;
  tick: number;
  /** Fake clock, ms; a capture can make it jump. */
  clock: number;
  /** Elapsed ms until a capture answers (a busy worker's queue included). */
  captureCost: number;
  /** What the worker says the capture blocked it for, ms. */
  blockMs: number;
}

function fakeSession(): Fake {
  const s = {
    calls: [] as CaptureOptions[],
    phase: "playing",
    frozen: false,
    tick: 100,
    clock: 5000,
    captureCost: 0,
    blockMs: 0,
  } as unknown as Fake;
  s.fence = vi.fn(
    () =>
      ({ release: vi.fn(), cancel: vi.fn(), setError: vi.fn() }) as unknown as FinalizationFence,
  );
  s.capture = vi.fn(async (options: CaptureOptions = {}) => {
    s.calls.push(options);
    if (!s.frozen) s.tick += 10;
    s.clock += s.captureCost;
    const kind: SaveKind = options.kind ?? "leave";
    const tick = s.tick;
    return {
      kind,
      tick,
      round: 1,
      state: toyState({ day: 3 }),
      run: toyRun({ tick }),
      ended: false,
      blockMs: s.blockMs,
      toEnvelope: (world) =>
        createEnvelope(toyGame, {
          ...world,
          kind,
          ended: false,
          run: toyRun({ tick }),
          state: toyState({ day: 3, money: tick }),
        }),
    } satisfies RealtimeCapture<unknown> as RealtimeCapture;
  });
  s.setRoomMeta = vi.fn((_meta: Json) => {});
  s.getSnapshot = () => ({ roomMeta: null, status: "connected", phase: s.phase });
  return s;
}

interface Timer {
  fn: () => void;
  ms: number;
  live: boolean;
}

async function setup(options: { recovery?: boolean } = {}) {
  const store = createSaveStore({
    idb: new IDBFactory(),
    locks: createFakeLocks(),
    storage: null,
    retryDelayMs: 1,
  });
  const opened = await store.open(toyGame, W);
  if (!opened.ok) throw new Error(opened.message);
  const session = fakeSession();
  const timers: Timer[] = [];
  const copies = vi.spyOn(opened.writer, "saveRecovery");
  const controller = createWorldController({
    session,
    writer: opened.writer,
    info: { worldId: W, name: "My world", createdAt: 1000 },
    store,
    now: () => session.clock,
    setTimer: (fn, ms) => {
      const timer: Timer = { fn, ms, live: true };
      timers.push(timer);
      return timer;
    },
    clearTimer: (handle) => {
      (handle as Timer).live = false;
    },
    lingerMs: 20,
    ...(options.recovery !== false && { recovery: {} }),
  });
  /** The live timers of one kind, newest first. */
  const live = (autosave: boolean) =>
    timers.filter((t) => t.live && (t.ms === AUTOSAVE_EVERY_MS) === autosave).reverse();
  /** Fires the newest live copy (or autosave) timer and waits until the work it started is done. */
  const fire = async (autosave = false) => {
    const timer = live(autosave)[0];
    if (!timer) throw new Error(autosave ? "no autosave timer" : "no copy timer");
    timer.live = false;
    timer.fn();
    // The cycle arms the next timer when its capture, envelope and write are done.
    await vi.waitFor(() => expect(live(autosave)).toHaveLength(1));
    await vi.waitFor(() => expect(controller.getState().writing).toBe(false));
  };
  return { store, session, controller, writer: opened.writer, copies, timers, live, fire };
}

const row = (store: Awaited<ReturnType<typeof setup>>["store"]) => store.get("toy", W);

describe("recovery copies", () => {
  test("off unless asked for: no timer, no capture", async () => {
    const { timers, session } = await setup({ recovery: false });
    expect(timers).toEqual([]);
    expect(session.calls).toEqual([]);
  });

  test("a copy about every 2.5 s: a capture that does not pause, written on top of the full save", async () => {
    const { controller, session, copies, store, live, fire, writer } = await setup();
    expect(live(false)[0]?.ms).toBe(RECOVERY_EVERY_MS);
    await controller.saveDayEnd();
    session.calls.length = 0;
    await fire();
    expect(session.calls).toEqual([
      { pause: false, kind: "background", ended: false, recovery: true },
    ]);
    expect(copies).toHaveBeenCalledTimes(1);
    const envelope = copies.mock.calls[0]?.[0];
    expect(envelope?.revision).toBe(writer.currentRevision());
    expect(envelope?.kind).toBe("background");
    // It is what a load finds now, on top of the day-end row (money = the copy's tick).
    const loaded = await store.load(toyGame, W);
    expect(loaded.ok && loaded.state.money).toBe(session.tick);
    expect((await row(store))?.kind).toBe("dayEnd");
    // The next copy is armed.
    expect(live(false)).toHaveLength(1);
  });

  test("nothing played since the last copy, or since the full save: no write", async () => {
    const { controller, session, copies, fire } = await setup();
    await controller.saveDayEnd();
    session.frozen = true; // the clock stands: a slip, a pause
    await fire();
    expect(copies, "the full save is this very tick").not.toHaveBeenCalled();
    session.frozen = false;
    await fire();
    expect(copies).toHaveBeenCalledTimes(1);
    session.frozen = true;
    await fire();
    expect(copies, "same tick as the last copy").toHaveBeenCalledTimes(1);
  });

  test("no copy while the page is in the background, in the lobby, or leaving", async () => {
    const { controller, session, copies, fire } = await setup();
    await controller.saveDayEnd();
    session.phase = "lobby";
    session.calls.length = 0;
    await fire();
    expect(session.calls).toEqual([]);
    session.phase = "playing";
    controller.onHidden();
    await vi.waitFor(() => expect(controller.getState().writing).toBe(false));
    session.calls.length = 0;
    await fire();
    expect(session.calls, "the hidden page's save pauses the run").toEqual([]);
    controller.onVisible();
    await fire();
    expect(copies).toHaveBeenCalledTimes(1);
    void controller.finalize({
      phase: "leave",
      kind: "leave",
      canDiscard: true,
      onProceedError: "release",
      proceed: () => new Promise(() => {}),
    });
    session.calls.length = 0;
    await fire();
    expect(session.calls.filter((c) => c.recovery)).toEqual([]);
  });

  test("a failing copy shows no error and the next one is tried", async () => {
    const { controller, copies, fire } = await setup();
    await controller.saveDayEnd();
    copies.mockResolvedValueOnce({ status: "failed", revision: 1, error: "disk" });
    await fire();
    expect(controller.getState().error).toBeNull();
    await fire();
    expect(copies).toHaveBeenCalledTimes(2);
  });

  test("a busy worker, a slow page or a slow write does not stretch the interval: copies keep starting every 2.5 s", async () => {
    const { controller, session, copies, live, fire } = await setup();
    await controller.saveDayEnd();
    session.blockMs = 3; // what the capture itself costs the worker: nothing
    // The answer waits 400 ms in the queue of a busy worker, the write takes another 600 ms.
    session.captureCost = 400;
    const write = copies.getMockImplementation();
    copies.mockImplementation(async (envelope) => {
      session.clock += 600;
      return write ? write(envelope) : { status: "written", revision: envelope.revision };
    });
    for (let i = 0; i < 6; i++) {
      await fire();
      // Counted from the start of the last copy, which took 1 s in all.
      expect(live(false)[0]?.ms, `copy ${i + 1}`).toBe(RECOVERY_EVERY_MS - 1000);
    }
    expect(copies).toHaveBeenCalledTimes(6);
  });

  test("a copy that takes longer than the interval: the next one starts after it, with a short rest, never beside it", async () => {
    const { controller, session, copies, live, timers } = await setup();
    await controller.saveDayEnd();
    session.blockMs = 3;
    let land!: () => void;
    copies.mockImplementationOnce(
      (envelope) =>
        new Promise((resolve) => {
          land = () => resolve({ status: "written", revision: envelope.revision });
        }),
    );
    const timer = live(false)[0];
    if (!timer) throw new Error("no copy timer");
    timer.live = false;
    timer.fn();
    await vi.waitFor(() => expect(copies).toHaveBeenCalledTimes(1));
    session.clock += 7000; // the write hangs past two intervals
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(live(false), "no copy is armed while one is in flight").toEqual([]);
    land();
    await vi.waitFor(() => expect(live(false)).toHaveLength(1));
    expect(live(false)[0]?.ms).toBe(RECOVERY_REST_MS);
    expect(timers.length).toBeGreaterThan(0);
  });

  test("a world whose capture blocks the worker long gets copies further apart, 2.5 s to 60 s", async () => {
    const { controller, session, live, fire } = await setup();
    await controller.saveDayEnd();
    /** Copies that block this long until the interval follows (the median of the recent ones). */
    const settleAt = async (cost: number) => {
      session.blockMs = cost;
      for (let i = 0; i < 3; i++) await fire();
      return live(false)[0]?.ms;
    };
    // A copy that blocks for less than 2.5 s / 50 stays at 2.5 s.
    expect(await settleAt(20)).toBe(RECOVERY_EVERY_MS);
    // A huge world on a development machine: 190 ms = 2% of 9.5 s.
    expect(await settleAt(190)).toBe(9500);
    // The same world on a phone.
    expect(await settleAt(1000)).toBe(50_000);
    expect(await settleAt(5000)).toBe(RECOVERY_MAX_MS);
    expect(await settleAt(0)).toBe(RECOVERY_EVERY_MS);
  });

  test("one slow or timed-out copy does not push the next one away; only successful copies count", async () => {
    const { controller, session, live, fire } = await setup();
    await controller.saveDayEnd();
    session.blockMs = 20;
    await fire();
    await fire();
    // The worker does not answer: the capture times out after 1 s with nothing.
    session.capture.mockImplementationOnce(async (options) => {
      session.calls.push(options ?? {});
      session.clock += 1000;
      return null;
    });
    await fire();
    expect(live(false)[0]?.ms, "a timed-out copy").toBe(RECOVERY_EVERY_MS - 1000);
    // One copy that blocked for a second (a GC pause), among fast ones.
    session.blockMs = 1000;
    await fire();
    expect(live(false)[0]?.ms, "a single slow copy").toBe(RECOVERY_EVERY_MS);
    session.blockMs = 20;
    await fire();
    expect(live(false)[0]?.ms).toBe(RECOVERY_EVERY_MS);
    // A world that is slow every time: the copies come further apart.
    session.blockMs = 1000;
    for (let i = 0; i < 3; i++) await fire();
    expect(live(false)[0]?.ms).toBe(50_000);
  });

  test("the first copy alone never stretches the interval", async () => {
    const { controller, session, live, fire } = await setup();
    await controller.saveDayEnd();
    session.blockMs = 1000;
    await fire();
    expect(live(false)[0]?.ms).toBe(RECOVERY_EVERY_MS);
  });

  test("the world resumes once the capture is taken, even when the write hangs", async () => {
    const { controller, session, writer } = await setup({ recovery: false });
    session.resumeCapture = vi.fn();
    // A hanging IndexedDB: the write never answers.
    vi.spyOn(writer, "save").mockImplementation(() => new Promise(() => {}));
    controller.onHidden();
    controller.onVisible();
    await vi.waitFor(() => expect(session.resumeCapture).toHaveBeenCalledTimes(1));
  });

  test("cancelling a move begun during the background save lets the copies and autosaves go on", async () => {
    const { controller, session, fire } = await setup();
    await controller.saveDayEnd();
    session.resumeCapture = vi.fn();
    const answer = session.capture.getMockImplementation() as NonNullable<
      ReturnType<typeof session.capture.getMockImplementation>
    >;
    let open!: () => void;
    const gate = new Promise<void>((resolve) => {
      open = resolve;
    });
    // The background save's capture is slow: the move begins before it is answered.
    session.capture.mockImplementationOnce(async (options) => {
      await gate;
      return answer(options);
    });
    controller.onHidden();
    void controller.finalize({
      phase: "move",
      kind: "release",
      canDiscard: false,
      onProceedError: "cancel",
      proceed: () => new Promise(() => {}),
    });
    controller.onVisible();
    open();
    // Both captures are answered (a call is logged when it is answered): the slow background one
    // and the move's own.
    await vi.waitFor(() => {
      expect(session.calls.some((c) => c.kind === "background")).toBe(true);
      expect(session.calls.some((c) => c.kind === "release")).toBe(true);
    });
    // From an answer to its write starting is a chain of promises only: one turn of the event
    // loop runs it, and then `writing` says whether a write is still open.
    await new Promise((resolve) => setImmediate(resolve));
    await vi.waitFor(() => expect(controller.getState().writing).toBe(false));
    controller.cancelFinalize();
    expect(session.resumeCapture).toHaveBeenCalled();
    session.calls.length = 0;
    await fire();
    expect(session.calls.filter((c) => c.recovery)).toHaveLength(1);
  });

  test("the page's end stops the copies", async () => {
    const { controller, live, session } = await setup();
    controller.dispose({ immediate: true });
    expect(live(false)).toEqual([]);
    expect(live(true)).toEqual([]);
    expect(session.calls).toEqual([]);
  });
});

describe("a new world's first full save", () => {
  /** A brand-new world: no row yet, its first run just started. */
  async function fresh() {
    const made = await setup();
    made.controller.roomCreated(null);
    await made.controller.runStarted({ usedSave: false, round: 1 });
    /** The timers of the first-save loop (not the copy's 2.5 s, not the autosave's 5 minutes). */
    const retries = () =>
      made.timers.filter((t) => t.live && t.ms !== RECOVERY_EVERY_MS && t.ms !== AUTOSAVE_EVERY_MS);
    const fireRetry = async () => {
      const timer = retries().reverse()[0];
      if (!timer) throw new Error("no first-save timer");
      timer.live = false;
      timer.fn();
      await vi.waitFor(async () => {
        if (retries().length === 0) expect(await row(made.store)).not.toBeNull();
      });
    };
    /** The first `n` captures of a full save are lost (the worker is still booting). */
    const lose = (n: number) => {
      const answer = made.session.capture.getMockImplementation() as NonNullable<
        ReturnType<typeof made.session.capture.getMockImplementation>
      >;
      let left = n;
      made.session.capture.mockImplementation(async (options) => {
        if (left > 0 && options?.recovery !== true) {
          left--;
          made.session.calls.push(options ?? {});
          return null;
        }
        return answer(options);
      });
    };
    return { ...made, retries, fireRetry, lose };
  }

  test("tried again until a row exists: no give-up, the wait doubles up to 5 s", async () => {
    const { store, retries, fireRetry, lose, controller } = await fresh();
    lose(12);
    const waits: number[] = [];
    expect(await row(store)).toBeNull();
    for (let i = 0; i < 12; i++) {
      waits.push(retries()[0]?.ms ?? -1);
      await fireRetry();
      expect(await row(store)).toBeNull();
    }
    expect(waits).toEqual([500, 500, 1000, 2000, 4000, 5000, 5000, 5000, 5000, 5000, 5000, 5000]);
    // The thirteenth try gets through.
    await fireRetry();
    const saved = await row(store);
    expect(saved?.kind).toBe("background");
    expect(saved?.revision).toBe(1);
    expect(retries()).toEqual([]);
    expect(controller.getState().error).toBeNull();
  });

  test("the owner is told after 3 tries, with a slip that never blocks play; it goes with the row", async () => {
    const { controller, retries, fireRetry, lose, session } = await fresh();
    lose(3);
    await fireRetry();
    await fireRetry();
    expect(controller.getState().notice).toBeNull();
    await fireRetry();
    expect(controller.getState().notice).toBe(SAVE_PENDING_NOTICE);
    expect(controller.getState().error, "a slip, not the save error sheet").toBeNull();
    expect(controller.getState().waiting).toBeNull();
    expect(retries()).toHaveLength(1);
    // Play was never held: no pause was asked of the run.
    expect(session.calls.every((c) => c.pause === false)).toBe(true);
    await fireRetry();
    expect(controller.getState().notice).toBeNull();
  });

  test("a copy refused for lack of a full row makes a full save at once", async () => {
    const { controller, store, retries, timers, copies } = await fresh();
    expect(controller.getState().savedAt).toBeNull();
    // The 3 s copy: nothing to build on.
    const copyTimer = timers.filter((t) => t.live && t.ms === RECOVERY_EVERY_MS)[0];
    if (!copyTimer) throw new Error("no copy timer");
    copyTimer.live = false;
    copyTimer.fn();
    await vi.waitFor(() => expect(copies).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(retries()[0]?.ms).toBe(0));
    // The refusal asked for a full save with no wait.
    expect(retries()[0]?.ms).toBe(0);
    const timer = retries()[0];
    if (!timer) throw new Error("no timer");
    timer.live = false;
    timer.fn();
    await vi.waitFor(async () => expect(await row(store)).not.toBeNull());
    expect((await row(store))?.revision).toBe(1);
  });

  test("a hidden page's save counts: the loop ends with the row", async () => {
    const { controller, store, retries, session } = await fresh();
    session.resumeCapture = vi.fn();
    controller.onHidden();
    await vi.waitFor(async () => expect(await row(store)).not.toBeNull());
    await vi.waitFor(() => expect(controller.getState().writing).toBe(false));
    // The first-save timer finds the row and ends.
    const timer = retries()[0];
    if (timer) {
      timer.live = false;
      timer.fn();
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(retries()).toEqual([]);
  });
});

describe("autosave", () => {
  test("a full save every 5 minutes, only when play went on since the last one", async () => {
    const { controller, session, store, live, fire } = await setup();
    expect(live(true)[0]?.ms).toBe(AUTOSAVE_EVERY_MS);
    await controller.saveDayEnd();
    expect((await row(store))?.revision).toBe(1);
    // A copy sees the same tick as the day-end save: nothing was played.
    session.frozen = true;
    await fire();
    session.calls.length = 0;
    await fire(true);
    expect(session.calls, "nothing changed: no capture, no write").toEqual([]);
    expect((await row(store))?.revision).toBe(1);
    expect(live(true), "the next one is armed").toHaveLength(1);
    // Play went on: the copy sees a new tick, and the autosave writes a full save.
    session.frozen = false;
    await fire();
    session.calls.length = 0;
    await fire(true);
    expect(session.calls).toEqual([{ pause: false, kind: "background", ended: false }]);
    const saved = await row(store);
    expect(saved?.revision).toBe(2);
    expect(saved?.kind).toBe("background");
    expect(live(true)).toHaveLength(1);
    // The full save dropped the copy: a load gives the full save's state.
    const loaded = await store.load(toyGame, W);
    expect(loaded.ok && loaded.state.money).toBe(session.tick);
  });

  test("not in the background, in the lobby or after the page went", async () => {
    const { controller, session, fire, store } = await setup();
    await controller.saveDayEnd();
    await fire();
    session.phase = "lobby";
    session.calls.length = 0;
    await fire(true);
    expect(session.calls).toEqual([]);
    session.phase = "playing";
    expect((await row(store))?.revision).toBe(1);
  });
});

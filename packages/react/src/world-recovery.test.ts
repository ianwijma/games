// @vitest-environment node
import "fake-indexeddb/auto";
import { createEnvelope, type SaveKind } from "@games/game";
import type { Json } from "@games/protocol";
import type { CaptureOptions, FinalizationFence, RealtimeCapture } from "@games/realtime";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, test, vi } from "vitest";
import { createSaveStore } from "./save-store";
import { createFakeLocks, toyEnvelope, toyGame, toyRun, toyState } from "./save-test-util";
import {
  AUTOSAVE_EVERY_MS,
  BACKGROUND_CAPTURE_TIMEOUT_MS,
  createWorldController,
  LEAVE_WAIT_OFFER_MS,
  NOT_SAVED_NOTICE,
  RECOVERY_EVERY_MS,
  RECOVERY_MAX_MS,
  RECOVERY_REST_MS,
  SAVE_PENDING_NOTICE,
  type WorldControllerOptions,
  type WorldSession,
} from "./world-controller";
import { startContinue } from "./world-ops";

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
  /**
   * How long the worker needs to answer a capture, ms (a slow device). Over the request's limit
   * (`timeoutMs`, else 1 s) the request answers null at once; the answer itself waits in `late`
   * until the test lets it arrive, and then goes to the request's `onLate`.
   */
  workMs: number;
  late: (() => void)[];
  /** While set, a capture's answer waits for it (the test decides when it arrives). */
  gate: Promise<void> | null;
  /** Holds one capture by its options until the test says (before anything else is decided). */
  before: ((options: CaptureOptions) => Promise<void>) | null;
  /** The round the captures are of. */
  round: number;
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
    workMs: 0,
    late: [],
    gate: null,
    before: null,
    round: 1,
  } as unknown as Fake;
  s.fence = vi.fn(
    () =>
      ({ release: vi.fn(), cancel: vi.fn(), setError: vi.fn() }) as unknown as FinalizationFence,
  );
  s.capture = vi.fn(async (options: CaptureOptions = {}) => {
    s.calls.push(options);
    if (s.before) await s.before(options);
    if (s.workMs > (options.timeoutMs ?? 1000)) {
      // Too slow for this request: it times out; the worker's answer comes later, if anyone
      // listens for it.
      const onLate = options.onLate;
      if (onLate) s.late.push(() => onLate(answer(options)));
      return null;
    }
    if (s.gate) await s.gate;
    s.clock += s.workMs;
    return answer(options);
  });
  const answer = (options: CaptureOptions): RealtimeCapture => {
    if (!s.frozen) s.tick += 10;
    s.clock += s.captureCost;
    const kind: SaveKind = options.kind ?? "leave";
    const tick = s.tick;
    const ended = options.ended ?? false;
    const round = s.round;
    return {
      kind,
      tick,
      round,
      state: toyState({ day: 3 }),
      run: toyRun({ tick, round }),
      ended,
      blockMs: s.blockMs,
      toEnvelope: (world) =>
        createEnvelope(toyGame, {
          ...world,
          kind,
          ended,
          run: toyRun({ tick, round }),
          state: toyState({ day: 3, money: tick }),
        }),
    } satisfies RealtimeCapture<unknown> as RealtimeCapture;
  };
  s.setRoomMeta = vi.fn((_meta: Json) => {});
  s.getSnapshot = () => ({ roomMeta: null, status: "connected", phase: s.phase });
  return s;
}

interface Timer {
  fn: () => void;
  ms: number;
  live: boolean;
}

async function setup(
  options: { recovery?: boolean; openWorld?: WorldControllerOptions["openWorld"] } = {},
) {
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
    ...(options.openWorld && { openWorld: options.openWorld }),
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
      {
        pause: false,
        kind: "background",
        ended: false,
        recovery: true,
        timeoutMs: BACKGROUND_CAPTURE_TIMEOUT_MS,
      },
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
    expect(session.calls).toEqual([
      {
        pause: false,
        kind: "background",
        ended: false,
        timeoutMs: BACKGROUND_CAPTURE_TIMEOUT_MS,
      },
    ]);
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

describe("a worker that needs 3 s for every capture (a slow device): saves still land", () => {
  /** Fires the newest live timer of `ms` and waits until the cycle it started is done. */
  async function fireAt(made: Awaited<ReturnType<typeof setup>>, ms: number) {
    const timer = made.timers.filter((t) => t.live && t.ms === ms).reverse()[0];
    if (!timer) throw new Error(`no ${ms} ms timer`);
    timer.live = false;
    timer.fn();
    await vi.waitFor(() => expect(made.session.calls.length).toBeGreaterThan(0));
    await new Promise((resolve) => setImmediate(resolve));
    await vi.waitFor(() => expect(made.controller.getState().writing).toBe(false));
  }

  test("a new world's first full save lands", async () => {
    const made = await setup();
    made.controller.roomCreated(null);
    await made.controller.runStarted({ usedSave: false, round: 1 });
    made.session.workMs = 3000;
    await fireAt(made, 500);
    expect((await row(made.store))?.revision, "the first row").toBe(1);
  });

  test("recovery copies land", async () => {
    const { controller, session, copies, fire } = await setup();
    await controller.saveDayEnd();
    session.workMs = 3000;
    await fire();
    expect(copies).toHaveBeenCalledTimes(1);
    expect((await copies.mock.results[0]?.value)?.status).toBe("written");
  });

  test("the autosave lands", async () => {
    const { controller, session, store, fire } = await setup();
    await controller.saveDayEnd();
    session.workMs = 3000;
    await fire(); // a copy sees that play went on
    await fire(true);
    expect((await row(store))?.revision, "the autosave's row").toBe(2);
  });

  test("the interval follows the blocking time, not the 3 s the answer took", async () => {
    const { controller, session, live, fire } = await setup();
    await controller.saveDayEnd();
    session.workMs = 3000;
    session.blockMs = 100; // 50 x 100 ms: 5 s from the start of one copy to the next
    for (let i = 0; i < 3; i++) await fire();
    expect(live(false)[0]?.ms).toBe(5000 - 3000);
  });

  test("a late answer of an older run, or of another world, is refused", async () => {
    const openWorld = async () => {
      const opened = await made.store.open(toyGame, "world-2");
      if (!opened.ok) return null;
      return { writer: opened.writer, info: { worldId: "world-2", name: "Next", createdAt: 2 } };
    };
    const made = await setup({ openWorld });
    const { controller, session, copies } = made;
    await controller.saveDayEnd();
    session.workMs = 3000;
    // The same run: a slow copy lands.
    await made.fire();
    expect(copies).toHaveBeenCalledTimes(1);
    // A copy is asked; before its answer, a new run starts (Back to lobby, Start): an older run.
    let open!: () => void;
    session.gate = new Promise<void>((resolve) => {
      open = resolve;
    });
    const timer = made.live(false)[0];
    if (!timer) throw new Error("no copy timer");
    timer.live = false;
    timer.fn();
    await vi.waitFor(() => expect(session.calls.at(-1)?.recovery).toBe(true));
    await controller.runStarted({ usedSave: true, round: 2 });
    session.gate = null;
    open();
    await vi.waitFor(() => expect(made.live(false)).toHaveLength(1));
    expect(copies, "the older run's answer").toHaveBeenCalledTimes(1);
    // Another world: the run that asked is saved under world-1, the answer comes after world-2 opened.
    session.gate = new Promise<void>((resolve) => {
      open = resolve;
    });
    const next = made.live(false)[0];
    if (!next) throw new Error("no copy timer");
    next.live = false;
    next.fn();
    await vi.waitFor(() => expect(session.calls.at(-1)?.recovery).toBe(true));
    await controller.runStarted({ usedSave: false, round: 3 });
    expect(controller.boundWorldId).toBe("world-2");
    session.gate = null;
    open();
    await vi.waitFor(() => expect(made.live(false).length).toBeGreaterThan(0));
    await new Promise((resolve) => setImmediate(resolve));
    expect(copies, "the other world's answer").toHaveBeenCalledTimes(1);
    expect(await made.store.get("toy", "world-2"), "nothing of world-1 under world-2").toBeNull();
  });

  test("the owner is told only when nothing was written for 3 minutes of play; a landed copy takes it away", async () => {
    const { controller, session, copies, fire } = await setup();
    await controller.saveDayEnd();
    // A world at rest: nothing to write, nothing to tell, however long.
    session.frozen = true;
    for (let i = 0; i < 4; i++) {
      session.clock += 60_000;
      await fire();
    }
    expect(controller.getState().notice, "nothing was played").toBeNull();
    // Played, but every write is lost on this device.
    session.frozen = false;
    copies.mockResolvedValue({ status: "failed", revision: 1, error: "disk" });
    session.clock += 60_000;
    await fire();
    expect(controller.getState().notice, "one minute").toBeNull();
    for (let i = 0; i < 3; i++) {
      session.clock += 60_000;
      await fire();
    }
    expect(controller.getState().notice).toBe(NOT_SAVED_NOTICE);
    expect(controller.getState().error, "a slip, never the sheet").toBeNull();
    copies.mockRestore();
    await fire();
    expect(controller.getState().notice, "a copy landed").toBeNull();
  });

  test("a Leave whose capture timed out: the sheet; the late answer is written and the leave goes on", async () => {
    const { controller, session, store } = await setup();
    await controller.saveDayEnd();
    session.workMs = 3000;
    const proceed = vi.fn(async () => {});
    const done = controller.finalize({
      phase: "leave",
      kind: "leave",
      canDiscard: true,
      onProceedError: "release",
      proceed,
    });
    await vi.waitFor(() => expect(controller.getState().error?.phase).toBe("leave"));
    expect(proceed).not.toHaveBeenCalled();
    expect(session.late, "the worker's answer is on its way").toHaveLength(1);
    session.late.shift()?.();
    expect(await done).toBe("done");
    expect(proceed).toHaveBeenCalledTimes(1);
    expect((await row(store))?.kind, "the late capture was written first").toBe("leave");
  });

  test("a late answer to a Leave after the page went does nothing: no write, no leave", async () => {
    const { controller, session, store, copies, writer } = await setup();
    await controller.saveDayEnd();
    const before = await row(store);
    const saves = vi.spyOn(writer, "save");
    session.workMs = 3000;
    const proceed = vi.fn(async () => {});
    void controller.finalize({
      phase: "leave",
      kind: "leave",
      canDiscard: true,
      onProceedError: "release",
      proceed,
    });
    await vi.waitFor(() => expect(controller.getState().error?.phase).toBe("leave"));
    // The page goes (its writer still lingers a moment, as after any page's end).
    controller.dispose();
    session.late.shift()?.();
    // Taking the late answer would hand it to the writer at once, in this same turn.
    expect(saves, "nothing is written for a page that went").not.toHaveBeenCalled();
    await new Promise((resolve) => setImmediate(resolve));
    expect(proceed, "the page is gone").not.toHaveBeenCalled();
    expect((await row(store))?.revision).toBe(before?.revision);
    expect(copies).not.toHaveBeenCalled();
  });

  test("day end and game over wait as long as a copy, and a late answer still counts", async () => {
    const { controller, session, store } = await setup();
    await controller.saveDayEnd();
    session.workMs = 3000;
    expect((await controller.saveDayEnd({ ended: true }))?.status, "game over, 3 s").toBe(
      "written",
    );
    expect((await row(store))?.ended).toBe(true);
  });

  test("game over whose capture never comes in time: whatever lands next for that run is written ended", async () => {
    const { controller, session, store, copies, timers } = await setup();
    await controller.saveDayEnd();
    session.workMs = 20_000; // past every limit
    expect(await controller.saveDayEnd({ ended: true })).toBeNull();
    // A copy finds nothing to do: the world is lost, no copy may build on the old row.
    const copyTimer = timers.filter((t) => t.live && t.ms === RECOVERY_EVERY_MS).at(-1);
    if (!copyTimer) throw new Error("no copy timer");
    copyTimer.live = false;
    copyTimer.fn();
    await vi.waitFor(() =>
      expect(timers.filter((t) => t.live && t.ms <= RECOVERY_EVERY_MS)).toHaveLength(1),
    );
    expect(copies).not.toHaveBeenCalled();
    // The page goes: its teardown capture (taken before, not ended) is written ended.
    session.workMs = 0;
    const teardown = (await session.capture({ kind: "linkLost", pause: false })) as RealtimeCapture;
    teardown.stamp = controller.stamp();
    controller.onTeardown(teardown);
    await vi.waitFor(async () => expect((await row(store))?.kind).toBe("linkLost"));
    expect((await row(store))?.ended, "the lost world stays lost").toBe(true);
  });

  test("the page goes to the background on a slow device: the late answer is written", async () => {
    const { controller, session, store } = await setup();
    await controller.saveDayEnd();
    session.workMs = 3000;
    session.resumeCapture = vi.fn();
    controller.onHidden();
    await vi.waitFor(() => expect(session.late).toHaveLength(1));
    session.late.shift()?.();
    await vi.waitFor(async () => expect((await row(store))?.kind).toBe("background"));
  });

  test("a copy under way when the page goes to the background still finishes", async () => {
    const { controller, session, copies, live } = await setup();
    await controller.saveDayEnd();
    session.resumeCapture = vi.fn();
    let open!: () => void;
    session.gate = new Promise<void>((resolve) => {
      open = resolve;
    });
    const timer = live(false)[0];
    if (!timer) throw new Error("no copy timer");
    timer.live = false;
    timer.fn();
    await vi.waitFor(() => expect(session.calls.at(-1)?.recovery).toBe(true));
    controller.onHidden();
    session.gate = null;
    open();
    await vi.waitFor(() => expect(copies, "the copy under way").toHaveBeenCalledTimes(1));
  });
});

describe("the 'not saved' notice", () => {
  /** Copies fail on the device (or not), and the clock moves a minute per copy. */
  async function minutes(made: Awaited<ReturnType<typeof setup>>, n: number) {
    for (let i = 0; i < n; i++) {
      made.session.clock += 60_000;
      await made.fire();
    }
  }
  const failing = (made: Awaited<ReturnType<typeof setup>>) =>
    made.copies.mockResolvedValue({ status: "failed", revision: 1, error: "disk" });

  test("never once the game is over: the world is saved, as ended", async () => {
    const made = await setup();
    await made.controller.saveDayEnd({ ended: true });
    await minutes(made, 4);
    expect(made.controller.getState().notice).toBeNull();
  });

  test("dismissed, it stays away until a save landed and then 3 more minutes passed without one", async () => {
    const made = await setup();
    await made.controller.saveDayEnd();
    failing(made);
    await minutes(made, 4);
    expect(made.controller.getState().notice).toBe(NOT_SAVED_NOTICE);
    made.controller.dismissNotice();
    await minutes(made, 4);
    expect(made.controller.getState().notice, "dismissed").toBeNull();
    made.copies.mockRestore();
    await made.fire(); // a copy lands
    const fresh = vi.spyOn(made.writer, "saveRecovery");
    fresh.mockResolvedValue({ status: "failed", revision: 1, error: "disk" });
    await minutes(made, 2);
    expect(made.controller.getState().notice, "2 minutes since the last landed copy").toBeNull();
    await minutes(made, 2);
    expect(made.controller.getState().notice, "then it fails for 3 minutes again").toBe(
      NOT_SAVED_NOTICE,
    );
  });

  test("minutes in the lobby do not count: a Start after them shows no notice", async () => {
    const made = await setup();
    made.session.phase = "lobby";
    made.session.clock += 600_000;
    made.session.phase = "playing";
    await made.controller.runStarted({ usedSave: true, round: 2 });
    failing(made);
    made.session.clock += 1000;
    await made.fire();
    expect(made.controller.getState().notice).toBeNull();
  });
});

describe("game over and the captures around it", () => {
  /** Holds the captures of `kind` until the returned function is called. */
  function holdKind(session: Fake, kind: string) {
    let open!: () => void;
    const gate = new Promise<void>((resolve) => {
      open = resolve;
    });
    session.before = async (options) => {
      if (options.kind === kind) await gate;
    };
    return open;
  }

  test("a Leave during the game-over capture waits for it: the room is left with the world ended", async () => {
    const { controller, session, store } = await setup();
    await controller.saveDayEnd();
    const release = holdKind(session, "dayEnd");
    const gameOver = controller.saveDayEnd({ ended: true });
    let rowAtLeave: { kind?: string; ended?: boolean } | null | undefined;
    const leaving = controller.finalize({
      phase: "leave",
      kind: "leave",
      canDiscard: true,
      onProceedError: "release",
      proceed: async () => {
        rowAtLeave = await row(store);
      },
    });
    await new Promise((resolve) => setImmediate(resolve));
    expect(rowAtLeave, "not left while the game-over save is on its way").toBeUndefined();
    release();
    await gameOver;
    expect(await leaving).toBe("done");
    expect(rowAtLeave?.ended, "the row the leave left behind").toBe(true);
  });

  test("an autosave asked before the game over and answered after it is not the ended row: the game-over save is", async () => {
    const { controller, session, store, fire } = await setup();
    await controller.saveDayEnd();
    await fire(); // a copy sees play, so the autosave writes
    // The autosave's capture is asked first and answered first, after the game over was asked.
    let open!: () => void;
    const gate = new Promise<void>((resolve) => {
      open = resolve;
    });
    session.before = async () => {
      await gate;
    };
    const autosave = made(fire);
    const gameOver = controller.saveDayEnd({ ended: true });
    open();
    await autosave;
    await gameOver;
    await vi.waitFor(() => expect(controller.getState().writing).toBe(false));
    const saved = await row(store);
    expect(saved?.kind, "the game-over save is the last row").toBe("dayEnd");
    expect(saved?.ended).toBe(true);
  });

  test("a capture of an earlier run that comes back with nothing does not undo this run's game over", async () => {
    const openWorld = async () => {
      const opened = await made.store.open(toyGame, "world-2");
      if (!opened.ok) return null;
      return { writer: opened.writer, info: { worldId: "world-2", name: "Next", createdAt: 2 } };
    };
    const made = await setup({ openWorld });
    const { controller, session } = made;
    await controller.saveDayEnd();
    // Run 1's game over: its capture is held, and in the end nothing comes back.
    session.workMs = 20_000;
    const release = holdKind(session, "dayEnd");
    const first = controller.saveDayEnd({ ended: true });
    await vi.waitFor(() => expect(session.calls.at(-1)?.ended).toBe(true));
    // A new run (another world), and its own game over is asked (it lands).
    session.before = null;
    session.workMs = 0;
    session.round = 2;
    await controller.runStarted({ usedSave: false, round: 2 });
    expect(controller.boundWorldId).toBe("world-2");
    // Run 1's capture: nothing.
    session.workMs = 20_000;
    session.before = async (options) => {
      if (options.kind === "dayEnd") await new Promise<void>(() => {});
    };
    void controller.saveNow({ kind: "dayEnd", pause: false, ended: true, long: true });
    await vi.waitFor(() => expect(session.calls.filter((c) => c.ended)).toHaveLength(2));
    release();
    expect(await first).toBeNull();
    // Run 2's world is over: nothing else is taken for it.
    session.workMs = 0;
    session.before = null;
    expect(await controller.saveNow({ kind: "background", pause: false })).toBeNull();
  });
});

/** Fires the autosave (its timer) without waiting for the cycle to end. */
function made(fire: (autosave?: boolean) => Promise<void>): Promise<void> {
  return fire(true);
}

describe("leaving while a day end is saved on a slow device", () => {
  const leave = (
    controller: Awaited<ReturnType<typeof setup>>["controller"],
    proceed: () => Promise<void>,
  ) =>
    controller.finalize({
      phase: "leave",
      kind: "leave",
      canDiscard: true,
      onProceedError: "release",
      proceed,
    });
  /** The day end's capture waits until the returned function is called. */
  function holdDayEnd(session: Fake) {
    let open!: () => void;
    const gate = new Promise<void>((resolve) => {
      open = resolve;
    });
    session.before = async (options) => {
      if (options.kind === "dayEnd") await gate;
    };
    return open;
  }
  const offerTimer = (timers: Awaited<ReturnType<typeof setup>>["timers"]) =>
    timers.filter((t) => t.live && t.ms === LEAVE_WAIT_OFFER_MS).at(-1);

  test("after a few seconds of Saving…, Leave without saving is offered, and leaves at once", async () => {
    const { controller, session, timers } = await setup();
    const release = holdDayEnd(session);
    void controller.saveDayEnd();
    const proceed = vi.fn(async () => {});
    const done = leave(controller, proceed);
    expect(controller.getState().waiting).toBe("leave");
    expect(controller.getState().leaveNow, "not at once").toBe(false);
    const timer = offerTimer(timers);
    expect(timer, "the offer comes after a few seconds").toBeDefined();
    timer?.fn();
    expect(controller.getState().leaveNow).toBe(true);
    await controller.leaveWithoutSaving();
    expect(await done).toBe("done");
    expect(proceed).toHaveBeenCalledTimes(1);
    release();
  });

  test("when the save lands first, the offer goes and the leave goes on as normal", async () => {
    const { controller, session, timers, store } = await setup();
    const release = holdDayEnd(session);
    const dayEnd = controller.saveDayEnd();
    let rowAtLeave: { kind?: string } | null | undefined;
    const done = leave(controller, async () => {
      rowAtLeave = await row(store);
    });
    release();
    await dayEnd;
    expect(await done).toBe("done");
    expect(rowAtLeave?.kind).toBe("leave");
    expect(offerTimer(timers), "no offer left armed").toBeUndefined();
    expect(controller.getState().leaveNow).toBe(false);
  });
});

describe("a game over whose capture is lost for good", () => {
  test("the stored row is marked ended (once the late answer can no longer come), and Continue refuses it", async () => {
    const { controller, session, store, timers, fire } = await setup();
    await controller.saveDayEnd();
    await fire(); // a copy sees play
    await fire(true); // the autosave lands: an open row, revision 2
    session.workMs = 20_000; // the game over's capture never comes
    expect(await controller.saveDayEnd({ ended: true })).toBeNull();
    expect((await row(store))?.ended).toBe(false);
    const mark = timers.filter((t) => t.live && t.ms === BACKGROUND_CAPTURE_TIMEOUT_MS).at(-1);
    expect(mark, "a last wait for a late answer").toBeDefined();
    mark?.fn();
    await vi.waitFor(async () => expect((await row(store))?.ended).toBe(true));
    const again = await startContinue(store, toyGame, W, { steal: true });
    expect(again.ok, "Continue refuses a lost world").toBe(false);
  });

  test("the page goes before that: the row is marked ended at once", async () => {
    const { controller, session, store } = await setup();
    await controller.saveDayEnd();
    session.workMs = 20_000;
    expect(await controller.saveDayEnd({ ended: true })).toBeNull();
    controller.dispose();
    await vi.waitFor(async () => expect((await row(store))?.ended).toBe(true));
  });

  test("a run without a world loses its game over: the world of the run before is never marked", async () => {
    const made = await setup({ openWorld: async () => null });
    const { controller, store, writer } = made;
    await controller.saveDayEnd(); // world A: a healthy row of the run before
    const before = await row(store);
    // Back to lobby, Start: the new run's world cannot be opened; it plays on with no world.
    await controller.runStarted({ usedSave: false, round: 2 });
    made.session.round = 2;
    expect(controller.boundWorldId).toBeNull();
    // Its game over has nowhere to go: lost at once.
    expect(await controller.saveDayEnd({ ended: true })).toBeNull();
    // Another run, then the page goes: world A must stay as it was.
    await controller.runStarted({ usedSave: false, round: 3 });
    controller.dispose();
    await writer.settled();
    expect(await row(store), "world A untouched").toEqual(before);
    expect((await startContinue(store, toyGame, W, { steal: true })).ok, "A can be continued").toBe(
      true,
    );
  });

  test("Leave without saving while the game-over capture is on its way: the row ends up ended", async () => {
    const { controller, session, store } = await setup();
    await controller.saveDayEnd();
    // The game over's capture never comes (the worker is stuck).
    session.before = async (options) => {
      if (options.ended) await new Promise<void>(() => {});
    };
    void controller.saveDayEnd({ ended: true });
    const done = controller.finalize({
      phase: "leave",
      kind: "leave",
      canDiscard: true,
      onProceedError: "release",
      proceed: async () => {},
    });
    await controller.leaveWithoutSaving();
    expect(await done).toBe("done");
    controller.dispose();
    await vi.waitFor(async () => expect((await row(store))?.ended).toBe(true));
  });

  test("a mark that failed is tried again at the next chance", async () => {
    const { controller, session, store, timers, writer } = await setup();
    await controller.saveDayEnd();
    session.workMs = 20_000;
    expect(await controller.saveDayEnd({ ended: true })).toBeNull();
    const marks = vi.spyOn(writer, "markEnded");
    marks.mockResolvedValueOnce({ status: "failed", revision: 1, error: "disk" });
    const mark = timers.filter((t) => t.live && t.ms === BACKGROUND_CAPTURE_TIMEOUT_MS).at(-1);
    mark?.fn();
    await vi.waitFor(() => expect(marks).toHaveBeenCalledTimes(1));
    expect((await row(store))?.ended).toBe(false);
    controller.dispose(); // the next chance
    await vi.waitFor(async () => expect((await row(store))?.ended, "tried again").toBe(true));
  });
});

describe("what can end a stored world: the right row, and no other", () => {
  type Made = Awaited<ReturnType<typeof setup>>;
  /** The game over's own capture never comes; the last wait for it ends. */
  async function loseGameOver(made: Made, fireMark = true) {
    made.session.workMs = 20_000;
    expect(await made.controller.saveDayEnd({ ended: true })).toBeNull();
    made.session.workMs = 0;
    if (!fireMark) return;
    const mark = made.timers.filter((t) => t.live && t.ms === BACKGROUND_CAPTURE_TIMEOUT_MS).at(-1);
    mark?.fn();
  }
  interface Case {
    name: string;
    /** The world the next run opens (null: it cannot be opened). */
    opens?: string | null;
    prepare(made: Made): Promise<void>;
    end(made: Made): Promise<void>;
    /** The worlds whose rows must be ended after `end`. */
    ended: string[];
  }
  const cases: Case[] = [
    {
      name: "a normal game over",
      prepare: async ({ controller }) => {
        await controller.saveDayEnd();
      },
      end: async ({ controller }) => {
        await controller.saveDayEnd({ ended: true });
      },
      ended: [W],
    },
    {
      name: "a lost game over",
      prepare: async ({ controller }) => {
        await controller.saveDayEnd();
      },
      end: (made) => loseGameOver(made),
      ended: [W],
    },
    {
      name: "a run without a world (its game over is lost)",
      opens: null,
      prepare: async ({ controller, session }) => {
        await controller.saveDayEnd();
        await controller.runStarted({ usedSave: false, round: 2 });
        session.round = 2;
      },
      end: async (made) => {
        await loseGameOver(made, false);
        await made.controller.runStarted({ usedSave: false, round: 3 });
        made.controller.dispose();
      },
      ended: [],
    },
    {
      name: "a new run after a lost game over (it opens world-2)",
      opens: "world-2",
      prepare: async ({ controller }) => {
        await controller.saveDayEnd();
      },
      end: async (made) => {
        await loseGameOver(made, false);
        await made.controller.runStarted({ usedSave: false, round: 2 });
        made.session.round = 2;
      },
      ended: [W],
    },
    {
      name: "a second tab took the world over",
      prepare: async ({ controller, store }) => {
        await controller.saveDayEnd();
        const tab = await store.open(toyGame, W, { steal: true });
        if (!tab.ok) throw new Error(tab.message);
        await tab.writer.save(toyEnvelope(tab.writer, { state: { money: 7 } }));
        await tab.writer.settled();
      },
      end: async (made) => {
        await loseGameOver(made);
        made.controller.dispose();
      },
      ended: [],
    },
    {
      name: "a world continued on this page (Back to lobby, Continue)",
      prepare: async ({ controller, session }) => {
        await controller.saveDayEnd();
        await controller.runStarted({ usedSave: true, round: 2 });
        session.round = 2;
      },
      end: (made) => loseGameOver(made),
      ended: [W],
    },
    {
      name: "a world continued on a new page, after its first copy",
      prepare: async ({ writer, fire }) => {
        // The row of an earlier page: this page never wrote it; its copy goes on top.
        await writer.save(toyEnvelope(writer, { state: { money: 50 } }), { stamp: "earlier:1" });
        await writer.settled();
        await fire();
      },
      end: (made) => loseGameOver(made),
      ended: [W],
    },
  ];

  test.each(cases)("$name", async (c) => {
    const worlds = [W, "world-2", "world-3"];
    let made!: Made;
    const openWorld = async () => {
      if (!c.opens) return null;
      const opened = await made.store.open(toyGame, c.opens);
      if (!opened.ok) return null;
      return { writer: opened.writer, info: { worldId: c.opens, name: "Next", createdAt: 2 } };
    };
    made = await setup({ openWorld });
    // A bystander: another world on the device, never played here.
    const other = await made.store.open(toyGame, "world-3");
    if (!other.ok) throw new Error(other.message);
    await other.writer.save(toyEnvelope(other.writer, { state: { money: 3 } }));
    await other.writer.settled();
    other.writer.release();
    await c.prepare(made);
    const before = new Map<string, unknown>();
    for (const id of worlds) before.set(id, (await made.store.get("toy", id)) ?? null);
    await c.end(made);
    for (const id of c.ended) {
      await vi.waitFor(async () => expect((await made.store.get("toy", id))?.ended, id).toBe(true));
    }
    await made.writer.settled();
    await new Promise((resolve) => setImmediate(resolve));
    for (const id of worlds.filter((w) => !c.ended.includes(w))) {
      const now = (await made.store.get("toy", id)) ?? null;
      // A row that was there stays as it was; one written meanwhile (a new run's world) is open.
      if (before.get(id) !== null) expect(now, `${id} untouched`).toEqual(before.get(id));
      else expect(now?.ended ?? false, `${id} not ended`).toBe(false);
    }
  });
});

describe("Leave without saving while the day end is saved, and the save lands meanwhile", () => {
  test("the leave runs once: never a second exit, never Back to lobby twice", async () => {
    const { controller, session } = await setup();
    let open!: () => void;
    const gate = new Promise<void>((resolve) => {
      open = resolve;
    });
    session.before = async (options) => {
      if (options.kind === "dayEnd") await gate;
    };
    const dayEnd = controller.saveDayEnd();
    let leaving!: () => void;
    const left = new Promise<void>((resolve) => {
      leaving = resolve;
    });
    const proceed = vi.fn(() => left);
    const done = controller.finalize({
      phase: "leave",
      kind: "leave",
      canDiscard: true,
      onProceedError: "release",
      proceed,
    });
    const leaveNow = controller.leaveWithoutSaving();
    expect(proceed).toHaveBeenCalledTimes(1);
    // While the leave is under way the day end's save lands.
    open();
    await dayEnd;
    await new Promise((resolve) => setImmediate(resolve));
    // The leave that waited for it does not go on a second time: no capture of its own now.
    expect(
      session.calls.filter((c) => c.kind === "leave"),
      "no second leave",
    ).toEqual([]);
    leaving();
    await leaveNow;
    expect(await done).toBe("done");
    await new Promise((resolve) => setImmediate(resolve));
    expect(proceed, "one leave").toHaveBeenCalledTimes(1);
  });
});

describe("Leave on the loading slip of a reload", () => {
  test("no world was loaded yet: no save error, the leave goes on", async () => {
    const { controller, session } = await setup();
    session.getSnapshot = () => ({
      roomMeta: null,
      status: "connected",
      phase: "playing",
      view: { ownerLoading: true },
    });
    session.workMs = 20_000; // no run answers: the world is still being read
    const proceed = vi.fn(async () => {});
    const done = controller.finalize({
      phase: "leave",
      kind: "leave",
      canDiscard: true,
      onProceedError: "release",
      proceed,
    });
    expect(await done).toBe("done");
    expect(proceed).toHaveBeenCalledTimes(1);
    expect(controller.getState().error).toBeNull();
  });
});

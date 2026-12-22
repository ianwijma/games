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
  captureCost: number;
}

function fakeSession(): Fake {
  const s = {
    calls: [] as CaptureOptions[],
    phase: "playing",
    frozen: false,
    tick: 100,
    clock: 5000,
    captureCost: 0,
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

  test("a copy about every 3 s: a capture that does not pause, written on top of the full save", async () => {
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

  test("a world whose copy is slow gets them further apart, at most 15 s", async () => {
    const { controller, session, live, fire } = await setup();
    await controller.saveDayEnd();
    session.captureCost = 500; // 500 ms a copy
    await fire();
    expect(live(false)[0]?.ms).toBe(4000);
    session.captureCost = 5000;
    await fire();
    expect(live(false)[0]?.ms).toBe(RECOVERY_MAX_MS);
    session.captureCost = 0;
    await fire();
    expect(live(false)[0]?.ms).toBe(RECOVERY_EVERY_MS);
  });

  test("the page's end stops the copies", async () => {
    const { controller, live, session } = await setup();
    controller.dispose({ immediate: true });
    expect(live(false)).toEqual([]);
    expect(live(true)).toEqual([]);
    expect(session.calls).toEqual([]);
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

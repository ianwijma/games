// @vitest-environment node
import "fake-indexeddb/auto";
import { createEnvelope, type SaveKind } from "@games/game";
import type { Json } from "@games/protocol";
import type { CaptureOptions, FinalizationFence, RealtimeCapture } from "@games/realtime";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, test, vi } from "vitest";
import { gunzipBytes } from "./gzip";
import type { ExportFile } from "./save-file";
import { createSaveStore } from "./save-store";
import {
  createFakeLocks,
  type Faults,
  flakyFactory,
  toyGame,
  toyRun,
  toyState,
} from "./save-test-util";
import {
  AUTOSAVE_EVERY_MS,
  createWorldController,
  type FinalizeOptions,
  type FinalizePhase,
  RECOVERY_EVERY_MS,
  type WorldSession,
} from "./world-controller";

/**
 * Every hold of the owner's run (the background save, Leave, Back to lobby, the move, the error
 * sheet) against every way out of it. The end state is one of: the world runs with its recovery
 * copies on, a visible sheet says why not, or the page left the world (Leave, Back to lobby,
 * Leave without saving). Never a world that stays paused, or copies that stay off, with nothing
 * shown.
 */

const W = "world-1";

interface Fake extends WorldSession {
  capture: ReturnType<typeof vi.fn<(options?: CaptureOptions) => Promise<RealtimeCapture | null>>>;
  resumeCapture: ReturnType<typeof vi.fn<() => void>>;
  calls: CaptureOptions[];
  phase: string;
  status: string;
  /** False: no run answers (the link is down, or the worker does not answer in time). */
  running: boolean;
  /** The worker is paused at a capture and nothing has let it go on yet. */
  paused: boolean;
  /** The next this many `toEnvelope` calls throw (the game's `toSave` failed). */
  toSaveThrows: number;
  tick: number;
  /** The runtime's `captureHeld` option (the controller's holds). */
  captureHeld?: () => boolean;
}

function fakeSession(): Fake {
  const s = {
    calls: [] as CaptureOptions[],
    phase: "playing",
    status: "connected",
    running: true,
    paused: false,
    toSaveThrows: 0,
    tick: 100,
  } as unknown as Fake;
  // As the real session: a cancelled fence resumes the paused worker only when the page's holds
  // let it (`captureHeld`); otherwise the page resumes it when its last hold ends.
  s.fence = () =>
    ({
      release() {},
      cancel() {
        if (!s.captureHeld?.()) s.paused = false;
      },
      setError() {},
    }) as FinalizationFence;
  s.resumeCapture = vi.fn(() => {
    s.paused = false;
  });
  s.capture = vi.fn(async (options: CaptureOptions = {}) => {
    s.calls.push(options);
    if (!s.running) return null;
    if (options.pause !== false) s.paused = true;
    if (!s.paused || options.pause !== false) s.tick += 10;
    const kind: SaveKind = options.kind ?? "leave";
    const tick = s.tick;
    const ended = options.ended ?? false;
    return {
      kind,
      tick,
      round: 1,
      state: toyState({ day: 3 }),
      run: toyRun({ tick }),
      ended,
      toEnvelope: (world) => {
        if (s.toSaveThrows > 0) {
          s.toSaveThrows--;
          throw new Error("toSave failed");
        }
        return createEnvelope(toyGame, {
          ...world,
          kind,
          ended,
          run: toyRun({ tick }),
          state: toyState({ day: 3, money: tick }),
        });
      },
    } satisfies RealtimeCapture<unknown> as RealtimeCapture;
  });
  s.setRoomMeta = vi.fn((_meta: Json) => {});
  s.getSnapshot = () => ({ roomMeta: null, status: s.status, phase: s.phase });
  return s;
}

interface Timer {
  fn: () => void;
  ms: number;
  live: boolean;
}

async function setup(options: { fresh?: boolean } = {}) {
  const faults: Faults = { failTx: 0, hangTx: false, blockedOpen: false };
  const store = createSaveStore({
    idb: flakyFactory(new IDBFactory(), faults),
    locks: createFakeLocks(),
    storage: null,
    retryDelayMs: 1,
    writeTimeoutMs: 2000,
  });
  const opened = await store.open(toyGame, W);
  if (!opened.ok) throw new Error(opened.message);
  const session = fakeSession();
  const timers: Timer[] = [];
  const downloads: ExportFile[] = [];
  let left = 0;
  const controller = createWorldController({
    session,
    writer: opened.writer,
    info: { worldId: W, name: "My world", createdAt: 1000 },
    store,
    game: toyGame,
    setTimer: (fn, ms) => {
      const timer: Timer = { fn, ms, live: true };
      timers.push(timer);
      return timer;
    },
    clearTimer: (handle) => {
      (handle as Timer).live = false;
    },
    lingerMs: 20,
    leave: async () => {
      left++;
    },
    download: (file) => void downloads.push(file),
    recovery: {},
  });
  session.captureHeld = () => controller.holdsRun();
  if (options.fresh) {
    // A brand-new world: no row yet, its first run just started (the first-save loop runs).
    controller.roomCreated(null);
    await controller.runStarted({ usedSave: false, round: 1 });
  } else {
    // A stored row and one capture of this run, as after a day end.
    await controller.saveDayEnd();
  }
  const copyTimers = () => timers.filter((t) => t.live && t.ms !== AUTOSAVE_EVERY_MS).reverse();
  /** Whether a recovery copy is taken when its timer fires now. */
  const copiesOn = async () => {
    const timer = copyTimers()[0];
    if (!timer) return false;
    const before = session.calls.filter((c) => c.recovery).length;
    timer.live = false;
    timer.fn();
    await vi.waitFor(() => expect(copyTimers()).toHaveLength(1));
    return session.calls.filter((c) => c.recovery).length > before;
  };
  return { controller, session, faults, timers, copiesOn, left: () => left, store, downloads };
}

type Setup = Awaited<ReturnType<typeof setup>>;

const settle = async (s: Setup) => {
  await new Promise((r) => setTimeout(r, 5));
  await vi.waitFor(() => expect(s.controller.getState().writing).toBe(false));
  await new Promise((r) => setTimeout(r, 5));
};

type Kind = "background" | "sheet" | FinalizePhase;
type Way =
  | "success"
  | "fail+retry"
  | "fail+leave"
  | "cancel"
  | "link drop"
  | "hide/show"
  | "proceed fails"
  | "unmount";

const finalizeOptions = (phase: FinalizePhase, proceed: () => Promise<void>): FinalizeOptions =>
  phase === "move"
    ? {
        phase,
        kind: "release",
        stopOnFenced: true,
        canDiscard: false,
        onProceedError: "cancel",
        proceed,
      }
    : {
        phase,
        kind: "leave",
        canDiscard: true,
        onProceedError: phase === "leave" ? "release" : "cancel",
        proceed,
      };

/** Runs one hold kind out one way. Returns how it ended. */
async function run(kind: Kind, way: Way): Promise<"running" | "sheet" | "left" | "gone"> {
  const s = await setup();
  const { controller, session, faults } = s;
  const failing = way === "fail+retry" || way === "fail+leave";
  if (failing) {
    if (kind === "sheet") session.toSaveThrows = 1;
    else faults.failTx = 2;
  }
  let proceeded = false;
  let finalizing: Promise<unknown> | null = null;
  // -- the hold begins
  if (kind === "background") {
    controller.onHidden();
  } else if (kind === "sheet") {
    session.toSaveThrows = Math.max(session.toSaveThrows, 1);
    controller.onHidden(); // the background save's capture pauses the run; its toSave throws
  } else {
    finalizing = controller
      .finalize(
        finalizeOptions(kind, async () => {
          if (way === "proceed fails") {
            // A Leave that fails is the page's own leave error (GameShell's "failed" leave state):
            // the fence is released, the room is being left.
            if (kind === "leave") proceeded = true;
            throw new Error("no link");
          }
          proceeded = true;
          if (kind === "finish") session.phase = "lobby";
        }),
      )
      .catch(() => null);
  }
  // -- the way out
  switch (way) {
    case "success":
      break;
    case "fail+retry":
    case "fail+leave":
      await vi.waitFor(() => expect(controller.getState().error).not.toBeNull());
      if (kind === "background" || kind === "sheet") controller.onVisible();
      await settle(s);
      expect(controller.getState().error, "the sheet is up").not.toBeNull();
      // The move offers no Leave without saving: Stay here.
      if (way === "fail+retry") await controller.retry();
      else if (kind === "move") controller.cancelFinalize();
      else await controller.leaveWithoutSaving();
      break;
    case "cancel":
      if (finalizing) controller.cancelFinalize();
      break;
    case "link drop":
      // A `world` run is kept while the link is down: a capture pause stays until a resume.
      session.status = "reconnecting";
      session.running = false;
      await settle(s);
      session.status = "connected";
      session.running = true;
      break;
    case "hide/show":
      controller.onHidden();
      await settle(s);
      controller.onVisible();
      break;
    case "proceed fails":
      break;
    case "unmount":
      controller.dispose({ immediate: true });
      expect(
        s.timers.filter((t) => t.live),
        "no copy or autosave after the page went",
      ).toEqual([]);
      return "gone";
  }
  if (finalizing) await finalizing;
  if (kind === "background" || kind === "sheet") controller.onVisible();
  await settle(s);
  if (s.left() > 0 || proceeded) return "left";
  const state = controller.getState();
  if (state.error !== null || state.fenced) return "sheet";
  expect(state.waiting, "no Saving… left over").toBeNull();
  expect(session.paused, "the world runs").toBe(false);
  expect(await s.copiesOn(), "the recovery copies are on").toBe(true);
  return "running";
}

const kinds: Kind[] = ["background", "sheet", "leave", "finish", "move"];
const ways: Way[] = [
  "success",
  "fail+retry",
  "fail+leave",
  "cancel",
  "link drop",
  "hide/show",
  "proceed fails",
  "unmount",
];

/** What each pair must end as (the sheet only where something failed and is still unanswered). */
function expected(kind: Kind, way: Way): string {
  if (way === "unmount") return "gone";
  const finalizing = kind === "leave" || kind === "finish" || kind === "move";
  if (way === "fail+leave") return kind === "move" ? "running" : "left";
  // The sheet of a failed save ends with a save that goes through: Retry, or the next hide's save.
  if (kind === "sheet" && way !== "fail+retry" && way !== "hide/show") return "sheet";
  if (!finalizing) return "running";
  if (way === "cancel") return "running";
  if (way === "proceed fails") return kind === "leave" ? "left" : "running";
  return "left";
}

describe("every hold ends: the world runs with copies on, a sheet says why not, or the page left", () => {
  for (const kind of kinds) {
    for (const way of ways) {
      test(`${kind} × ${way}`, async () => {
        expect(await run(kind, way)).toBe(expected(kind, way));
      });
    }
  }
});

describe("another tab took the world (fenced): this tab stops it, says so, offers Export and Leave", () => {
  test("found by the hide's own save: after show it stays stopped, under the bar, and Leave leaves", async () => {
    const { controller, session, store, left, copiesOn } = await setup();
    await store.claim("toy", W); // another tab opened the world
    controller.onHidden();
    await vi.waitFor(() => expect(controller.getState().fenced).toBe(true));
    controller.onVisible();
    await settle({ controller } as Setup);
    expect(controller.getState().error, "the bar, not the sheet").toBeNull();
    expect(session.paused, "this tab does not run the world").toBe(true);
    expect(controller.holdsRun(), "the runtime does not resume it either").toBe(true);
    expect(await copiesOn()).toBe(false);
    await controller.leaveWithoutSaving();
    expect(left()).toBe(1);
  });

  /** Fires the newest live timer of `ms` and waits a moment for the work it started. */
  const fireTimer = async (s: Setup, ms: number) => {
    const timer = s.timers.filter((t) => t.live && t.ms === ms).reverse()[0];
    if (!timer) throw new Error(`no ${ms} ms timer`);
    timer.live = false;
    timer.fn();
    await settle(s);
  };
  const finders: [string, boolean, (s: Setup) => Promise<void>][] = [
    ["a recovery copy", false, (s) => fireTimer(s, RECOVERY_EVERY_MS)],
    ["the first save", true, (s) => fireTimer(s, 500)],
    [
      "autosave",
      false,
      async (s) => {
        s.session.tick += 50; // play went on since the last full save, seen by no copy yet
        // The autosave writes only when a copy saw play since the last full save.
        const copies = vi.spyOn(s.controller.writer, "saveRecovery");
        copies.mockResolvedValueOnce({ status: "written", revision: 1 });
        await fireTimer(s, RECOVERY_EVERY_MS);
        await fireTimer(s, AUTOSAVE_EVERY_MS);
      },
    ],
    ["day end", false, async (s) => void (await s.controller.saveDayEnd())],
    [
      "hide",
      false,
      async (s) => {
        s.controller.onHidden();
        await settle(s);
        s.controller.onVisible();
      },
    ],
  ];
  for (const [finder, fresh, find] of finders) {
    test(`found first by ${finder}: the bar shows, the world stops, Leave is not silent`, async () => {
      const s = await setup({ fresh });
      await s.store.claim("toy", W); // the other tab
      await find(s);
      await settle(s);
      const state = s.controller.getState();
      expect(state.fenced, "the bar").toBe(true);
      expect(state.error).toBeNull();
      await vi.waitFor(() => expect(s.session.paused, "the world stopped here").toBe(true));
      expect(s.controller.holdsRun()).toBe(true);
      // Later triggers keep it so: a day end after the takeover writes nothing, the bar stays.
      expect(await s.controller.saveDayEnd()).toBeNull();
      expect(s.controller.getState().fenced).toBe(true);
      // Leave from the bar leaves (it was told first: the bar).
      await s.controller.leaveWithoutSaving();
      expect(s.left()).toBe(1);
    });
  }

  test("the bar's Export backup holds the world as it stopped, not the last full save", async () => {
    const s = await setup();
    const stored = s.session.tick; // the day end's row
    s.session.tick += 500; // minutes of play since then, kept only in copies
    await s.store.claim("toy", W);
    await fireTimer(s, RECOVERY_EVERY_MS); // a copy finds the takeover; the world stops at a capture
    await vi.waitFor(() => expect(s.session.paused).toBe(true));
    const stoppedAt = s.session.tick;
    expect(stoppedAt).toBeGreaterThan(stored + 500);
    expect(await s.controller.exportBackup()).toBe(true);
    const file = s.downloads.at(-1) as ExportFile;
    const envelope = JSON.parse(new TextDecoder().decode(await gunzipBytes(file.bytes, 1 << 20)));
    expect(envelope.run.tick, "the stopped world").toBe(stoppedAt);
  });

  test("found by a save while playing: the world stops here too", async () => {
    const { controller, session, store } = await setup();
    await store.claim("toy", W);
    await controller.saveDayEnd();
    await vi.waitFor(() => expect(controller.getState().fenced).toBe(true));
    await vi.waitFor(() => expect(session.paused, "this tab does not run the world").toBe(true));
    expect(session.calls.at(-1)).toMatchObject({ pause: true });
  });
});

describe("the two holds that were not released", () => {
  test("Retry with no failed capture stored (toSave threw) lets the world go on at once", async () => {
    const { controller, session, copiesOn } = await setup();
    session.toSaveThrows = 1;
    controller.onHidden();
    await vi.waitFor(() => expect(controller.getState().error).not.toBeNull());
    controller.onVisible();
    expect(session.paused, "the sheet holds the run").toBe(true);
    await controller.retry();
    await vi.waitFor(() => expect(controller.getState().writing).toBe(false));
    expect(controller.getState().error).toBeNull();
    expect(session.paused, "no hide and show needed").toBe(false);
    expect(await copiesOn()).toBe(true);
  });

  test("Back to lobby that fails while the background save held the run: copies come back", async () => {
    const { controller, session, copiesOn } = await setup();
    controller.onHidden();
    const done = controller
      .finalize(
        finalizeOptions("finish", async () => {
          throw new Error("no link");
        }),
      )
      .catch(() => "failed");
    controller.onVisible();
    expect(await done).toBe("failed");
    await vi.waitFor(() => expect(controller.getState().writing).toBe(false));
    expect(controller.getState().waiting).toBeNull();
    expect(session.paused).toBe(false);
    expect(await copiesOn(), "the copies are switched on again").toBe(true);
  });
});

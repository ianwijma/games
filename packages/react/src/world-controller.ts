/**
 * The owner page's save logic for one world (2B spec "When the owner's device saves", "Final
 * capture", "Leave save failed", "The move"). No React and no browser globals beyond what is
 * injected, so the tests drive it with a fake session and a fake writer.
 *
 *   submit(capture)      one capture -> envelope (next revision) -> the writer's queue -> result
 *   saveNow / onHidden / onDrain / onTeardown   the save triggers
 *   finalize({ phase })  Leave, Back to lobby and the move: fence, capture, "Saving...", wait for
 *                        the queue, then the error sheet or `proceed`
 *
 * The writer lives here, not in the driver, so a write goes on after the session is gone.
 */
import type { SaveEnvelope, SaveKind } from "@games/game";
import type { Json } from "@games/protocol";
import type { CaptureOptions, FinalizationFence, RealtimeCapture } from "@games/realtime";
import { type ExportFile, exportEnvelope, exportWorld } from "./save-file";
import type { SaveStore, WorldWriter, WriteResult } from "./save-store";

export interface WorldInfo {
  worldId: string;
  name: string;
  createdAt: number;
  generatorVersion?: number;
}

/** The part of the real-time session the controller uses. */
export interface WorldSession {
  capture(options?: CaptureOptions): Promise<RealtimeCapture | null>;
  fence(): FinalizationFence;
  setRoomMeta(meta: Json): void;
  getSnapshot(): { roomMeta: Json | null; status: string; phase: string | null };
}

export type FinalizePhase = "leave" | "finish" | "move";

export interface WorldError {
  /** What was running when the write failed: a save on its own, or Leave, Back to lobby, the move. */
  phase: FinalizePhase | "auto";
  /** Leave and Back to lobby may go on without the save (d152); the move may not. */
  canDiscard: boolean;
  /** There is a capture to export. */
  canExport: boolean;
}

export interface WorldState {
  /** A write is queued or running. */
  writing: boolean;
  /** Leave, Back to lobby or the move waits: "Saving...". */
  waiting: FinalizePhase | null;
  /** The save error sheet. */
  error: WorldError | null;
  /** Another tab owns this world's save. This tab no longer saves. */
  fenced: boolean;
  /** When the last write completed (ms), or null. */
  savedAt: number | null;
}

export interface FinalizeOptions {
  phase: FinalizePhase;
  /** The kind of the capture this takes. */
  kind: SaveKind;
  /** Step 4: the leave, the finish or the move's closing steps. Runs once the save settled. */
  proceed(): Promise<void>;
  /** Fenced writer: the move stops, Leave and Back to lobby go on at once. */
  stopOnFenced?: boolean;
  /** "Leave without saving" is offered (d152). */
  canDiscard: boolean;
  /** `proceed` failed: `release` the fence (the room is gone) or `cancel` it (play restarts). */
  onProceedError: "release" | "cancel";
}

export type FinalizeResult = "done" | "stopped";

export interface WorldControllerOptions {
  session: WorldSession;
  writer: WorldWriter;
  info: WorldInfo;
  /** For "Export backup" when no capture is at hand: the stored row. */
  store?: SaveStore | null;
  now?: () => number;
  /** Starts the download of an export file. */
  download?: (file: ExportFile) => void;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
  /** How long the write queue is given to answer after the page's teardown capture. */
  lingerMs?: number;
  /**
   * A new world identity for a run that is not the one this controller was bound to: a new
   * worldId, its claim and lock (`store.open`), and the info of the new row. Null: it could not be
   * opened. The shell writes the new world key for the room when `info.worldId` changes.
   */
  openWorld?: () => Promise<{ writer: WorldWriter; info: WorldInfo } | null>;
  /**
   * The run has no world to save under (its `openWorld` already failed, with an `inertWriter`):
   * the save error shows from the start and Retry tries `openWorld` again.
   */
  unbound?: boolean;
}

export interface WorldController {
  /** The world this page saves now. Changes when a Start makes a new world (`runStarted`). */
  readonly info: WorldInfo;
  readonly writer: WorldWriter;
  /**
   * A round was started on this page (the session's `onRunStart`). Started from a save: this is
   * that world, nothing changes. Otherwise it is a new world: the first run of a world made for
   * this room keeps the identity, every later one gets a new worldId (`openWorld`), so the old
   * row (ended or not) stays what it was and the new run saves under its own row. Saves wait for
   * the swap. Listeners are told when `info` changes.
   */
  runStarted(event: { usedSave: boolean }): Promise<void>;
  getState(): WorldState;
  subscribe(listener: () => void): () => void;
  /** The room was created from this world: the lobby shows the row's size, or none for a new world. */
  roomCreated(sizeBytes: number | null): void;
  /** Takes one capture and writes it. Null when there is no run to capture. */
  saveNow(options: {
    kind: SaveKind;
    pause: boolean;
    ended?: boolean;
  }): Promise<WriteResult | null>;
  /** The game's day end begins (`ended`: the world is lost, d31). Written at once. */
  saveDayEnd(options?: { ended?: boolean }): Promise<WriteResult | null>;
  /** The owner's page went to the background: capture and pause in the same tick. */
  onHidden(): void;
  /** The relay's drain time (null: called off). One `release` capture per drain. */
  onDrain(at: number | null): void;
  /** The runtime's teardown capture (`onCapture`). */
  onTeardown(capture: RealtimeCapture): void;
  /** Leave, Back to lobby or the move. Two calls share one run. */
  finalize(options: FinalizeOptions): Promise<FinalizeResult>;
  /** The error sheet: write the failed capture again, one attempt. */
  retry(): Promise<void>;
  /** The error sheet or the fenced notice: download the capture (or the stored row). */
  exportBackup(): Promise<boolean>;
  /** The error sheet, Leave and Back to lobby only: go on without writing. */
  leaveWithoutSaving(): Promise<void>;
  /** The error sheet, the move: stop it. The fence lifts and play goes on. */
  cancelFinalize(): void;
  /** The move: tells the guests why the room closes (waits briefly for the room to carry it). */
  announceMove(): Promise<void>;
  /** The page leaves this world. Written work is given a moment, then the lock is released. */
  dispose(options?: { immediate?: boolean }): void;
}

/** Writers of a world this page just left: still held for a moment so a late capture is written. */
const lingering = new Map<WorldWriter, { cancel(): void; releaseNow(): void }>();

/** Gives the lock of a world this page left a moment ago back now (a Continue of it follows). */
export function releaseLingering(gameId: string, worldId: string): void {
  for (const [writer, entry] of [...lingering]) {
    if (writer.gameId === gameId && writer.worldId === worldId) entry.releaseNow();
  }
}

const isRecord = (v: unknown): v is Record<string, Json> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

export const SAVE_ERROR_TEXT = "The world could not be saved.";

/**
 * The writer of a run that has no world yet (the new world could not be opened): it writes
 * nothing and holds no lock. Used with `unbound`; Retry swaps it for a real one.
 */
export function inertWriter(gameId: string, worldId: string): WorldWriter {
  return {
    gameId,
    worldId,
    gen: 0,
    fenced: false,
    lockLost: false,
    nextRevision: () => 0,
    save: async () => ({ status: "failed", revision: 0, error: "no world" }),
    retry: async () => ({ status: "stale", revision: 0 }),
    failedCapture: () => null,
    settled: async () => {},
    discard() {},
    release() {},
  };
}

export function createWorldController(options: WorldControllerOptions): WorldController {
  const { session } = options;
  let writer = options.writer;
  let info = options.info;
  const now = options.now ?? Date.now;
  const setTimer = options.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer =
    options.clearTimer ??
    ((handle: unknown) => clearTimeout(handle as ReturnType<typeof setTimeout>));
  const lingerMs = options.lingerMs ?? 1100;

  // A controller of a writer that was about to be released takes it over (StrictMode, a quick return).
  lingering.get(writer)?.cancel();
  lingering.delete(writer);

  let state: WorldState = {
    writing: false,
    waiting: null,
    error: options.unbound ? { phase: "auto", canDiscard: false, canExport: false } : null,
    fenced: false,
    savedAt: null,
  };
  const listeners = new Set<() => void>();
  const set = (patch: Partial<WorldState>) => {
    state = { ...state, ...patch };
    for (const listener of [...listeners]) listener();
  };

  let disposed = false;
  let writes = 0;
  let lastEnvelope: SaveEnvelope | null = null;
  /**
   * An ended capture of this world was asked for, is queued, running or written (d31): from then on
   * nothing else is captured or written for it ("A capture after the ended row is dropped as Final").
   */
  let endedKnown = false;
  /** Brand-new world made for this room, no run started yet: its first Start keeps the identity. */
  let pristine = false;
  let renewing: Promise<void> | null = null;
  /** A new world was needed and could not be opened: nothing is saved (the error sheet shows). */
  let unbound = options.unbound === true;
  let sizeSet: number | null | undefined;
  let moved = false;
  let drainSeen = false;
  let lastCaptured: { round: number; tick: number; ended: boolean } | null = null;
  let dayEnd: Promise<WriteResult | null> | null = null;

  interface Finalizing {
    options: FinalizeOptions;
    fence: FinalizationFence;
    promise: Promise<FinalizeResult>;
    resolve(result: FinalizeResult): void;
    reject(error: unknown): void;
  }
  let fin: Finalizing | null = null;

  const publishSize = (bytes: number | null) => {
    if (sizeSet === bytes) return;
    sizeSet = bytes;
    try {
      session.setRoomMeta({ saveBytes: bytes, ...(moved && { moved: true }) });
    } catch {
      // the session is gone, or the value was refused: the lobby keeps what it shows
    }
  };

  /** A capture came while no world could be opened for this run: the save error stays up. */
  const showUnbound = () => {
    if (state.error === null || state.savedAt !== null) {
      set({
        savedAt: null,
        error: state.error ?? { phase: "auto", canDiscard: false, canExport: false },
      });
    }
  };

  const failedExportable = () => (writer.failedCapture() ?? lastEnvelope) !== null;

  /** What a finished write means for the state and the lobby. */
  function settle(result: WriteResult, envelope: SaveEnvelope | null) {
    if (result.status === "written") {
      if (envelope?.ended) endedKnown = true;
      if (result.sizeBytes !== undefined) publishSize(result.sizeBytes);
      set({
        savedAt: now(),
        ...(fin === null && state.error?.phase === "auto" && { error: null }),
      });
    } else if (result.status === "final") {
      endedKnown = true;
      set({ savedAt: now() });
    } else if (result.status === "fenced") {
      set({ fenced: true, ...(state.error?.phase === "auto" && { error: null }) });
    } else if (result.status === "failed" && fin === null) {
      set({ error: { phase: "auto", canDiscard: false, canExport: failedExportable() } });
    }
  }

  async function write(
    envelope: SaveEnvelope,
    saveOptions: { auto?: boolean } = {},
  ): Promise<WriteResult> {
    writes++;
    set({ writing: true });
    let result: WriteResult;
    try {
      result = await writer.save(envelope, saveOptions);
    } finally {
      writes--;
      if (writes === 0) set({ writing: false });
    }
    settle(result, envelope);
    return result;
  }

  async function submit(capture: RealtimeCapture): Promise<WriteResult> {
    if (writer.fenced) {
      set({ fenced: true });
      return { status: "fenced", revision: 0 };
    }
    let envelope: SaveEnvelope;
    try {
      envelope = capture.toEnvelope({
        worldId: info.worldId,
        name: info.name,
        createdAt: info.createdAt,
        savedAt: now(),
        revision: writer.nextRevision(),
        ...(info.generatorVersion !== undefined && { generatorVersion: info.generatorVersion }),
      });
    } catch (error) {
      // The game's own `toSave` threw: nothing to write, nothing to export.
      const failed: WriteResult = {
        status: "failed",
        revision: 0,
        error: error instanceof Error ? error.message : String(error),
      };
      settle(failed, null);
      return failed;
    }
    lastEnvelope = envelope;
    lastCaptured = { round: capture.round, tick: capture.tick, ended: capture.ended };
    if (envelope.ended) endedKnown = true;
    return write(envelope);
  }

  async function saveNow(opts: { kind: SaveKind; pause: boolean; ended?: boolean }) {
    if (renewing) await renewing;
    if (unbound) {
      showUnbound();
      return null;
    }
    if (disposed || writer.fenced) return null;
    // Final: an ended capture exists, so nothing later is taken (the ended row is the last save).
    if (endedKnown && !opts.ended) return null;
    // Set before the capture is awaited: a capture that arrives meanwhile sees it.
    const wasKnown = endedKnown;
    if (opts.ended) endedKnown = true;
    const capture = await session.capture({
      pause: opts.pause,
      kind: opts.kind,
      ended: opts.ended ?? false,
    });
    if (!capture) {
      endedKnown = wasKnown; // no run, so no ended capture exists
      return null;
    }
    // The same tick of the same round with the same end flag is the same save.
    if (
      lastCaptured &&
      lastCaptured.round === capture.round &&
      lastCaptured.tick === capture.tick &&
      lastCaptured.ended === capture.ended &&
      lastEnvelope?.kind === opts.kind
    ) {
      return null;
    }
    return submit(capture);
  }

  // -- finalization ------------------------------------------------------------------------

  async function complete(f: Finalizing) {
    set({ error: null, waiting: f.options.phase });
    try {
      await f.options.proceed();
    } catch (error) {
      if (f.options.onProceedError === "cancel") f.fence.cancel();
      else f.fence.release();
      fin = null;
      set({ waiting: null });
      f.reject(error);
      return;
    }
    f.fence.release();
    fin = null;
    set({ waiting: null });
    f.resolve("done");
  }

  /** After a write: Fenced, Failed (the error sheet) or on to step 4. */
  async function evaluate() {
    const f = fin;
    if (!f) return;
    do {
      await writer.settled();
    } while (writes > 0);
    if (fin !== f) return;
    if (writer.fenced) {
      set({ fenced: true });
      if (f.options.stopOnFenced) {
        f.fence.cancel();
        fin = null;
        set({ waiting: null, error: null });
        f.resolve("stopped");
        return;
      }
      return complete(f);
    }
    // Unbound: this run has no world to save under, so Leave and Back to lobby say so, and the
    // owner decides (they may go on without the save, never silently).
    if (writer.failedCapture() !== null || unbound) {
      f.fence.setError(true);
      set({
        waiting: null,
        error: {
          phase: f.options.phase,
          canDiscard: f.options.canDiscard,
          canExport: !unbound,
        },
      });
      return;
    }
    return complete(f);
  }

  function finalize(opts: FinalizeOptions): Promise<FinalizeResult> {
    // Two taps: one leave, one finish.
    if (fin) return fin.promise;
    const lobby = session.getSnapshot().phase === "lobby";
    if (lobby && opts.phase !== "move") {
      let resolve!: (r: FinalizeResult) => void;
      let reject!: (e: unknown) => void;
      const promise = new Promise<FinalizeResult>((res, rej) => {
        resolve = res;
        reject = rej;
      });
      // No run to freeze in the lobby: wait for a write that may be running, then go.
      void writer.settled().then(async () => {
        try {
          await opts.proceed();
          resolve("done");
        } catch (error) {
          reject(error);
        }
      });
      return promise;
    }
    const fence = session.fence();
    let resolve!: (r: FinalizeResult) => void;
    let reject!: (e: unknown) => void;
    const promise = new Promise<FinalizeResult>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    const f: Finalizing = { options: opts, fence, promise, resolve, reject };
    fin = f;
    set({ waiting: opts.phase, error: null });
    void (async () => {
      try {
        if (renewing) await renewing;
        // After an ended capture there is nothing more to take: the queue below writes that one.
        if (!endedKnown && !unbound) {
          const capture = await session.capture({ pause: true, kind: opts.kind, ended: false });
          if (capture && !(endedKnown && !capture.ended)) await submit(capture);
        }
      } catch {
        // a capture that could not be taken: the queue below decides
      }
      await evaluate();
    })();
    return promise;
  }

  async function retry() {
    const f = fin;
    set({ error: null, ...(f && { waiting: f.options.phase }) });
    f?.fence.setError(false);
    if (unbound) {
      // No world was opened for this run: try again. A failure puts the error back.
      renewing ??= renew().finally(() => {
        renewing = null;
      });
      await renewing;
      if (f) await evaluate();
      return;
    }
    const failed = writer.failedCapture();
    if (failed) {
      writes++;
      set({ writing: true });
      try {
        const result = await writer.retry();
        settle(result, failed);
      } finally {
        writes--;
        if (writes === 0) set({ writing: false });
      }
    }
    if (f) await evaluate();
    else if (writer.failedCapture() !== null) {
      set({ error: { phase: "auto", canDiscard: false, canExport: true } });
    }
  }

  async function leaveWithoutSaving() {
    const f = fin;
    if (!f?.options.canDiscard) return;
    writer.discard();
    set({ error: null });
    await complete(f);
  }

  function cancelFinalize() {
    const f = fin;
    if (!f) return;
    f.fence.cancel();
    fin = null;
    set({ waiting: null, error: null });
    f.resolve("stopped");
  }

  // -- triggers ----------------------------------------------------------------------------

  async function announceMove() {
    moved = true;
    try {
      session.setRoomMeta({ saveBytes: sizeSet ?? null, moved: true });
    } catch {
      return;
    }
    // The guests learn it from the view, so wait (briefly) until the room carries it.
    const until = now() + 2500;
    while (now() < until) {
      const meta = session.getSnapshot().roomMeta;
      if (isRecord(meta) && meta.moved === true) return;
      await new Promise<void>((resolve) => setTimer(resolve, 100));
    }
  }

  function onTeardown(capture: RealtimeCapture) {
    if (renewing) {
      void renewing.then(() => onTeardown(capture));
      return;
    }
    if (unbound) {
      showUnbound();
      return;
    }
    if (writer.fenced) {
      set({ fenced: true });
      return;
    }
    // Final: a capture after an ended one is dropped, so a Leave or a closing page keeps it.
    if (endedKnown && !capture.ended) return;
    void submit(capture);
  }

  // -- the world a run belongs to ------------------------------------------------------------

  async function renew() {
    const old = writer;
    await old.settled(); // what the old world still writes (its ended row) is done first
    let next: Awaited<ReturnType<NonNullable<WorldControllerOptions["openWorld"]>>> = null;
    try {
      next = (await options.openWorld?.()) ?? null;
    } catch {
      next = null;
    }
    if (disposed) {
      next?.writer.release();
      return;
    }
    if (!next) {
      // Saving this run under the old world would hide it behind a row that is final or another
      // run's: nothing is saved, and the error sheet says so.
      unbound = true;
      set({ savedAt: null, error: { phase: "auto", canDiscard: false, canExport: false } });
      return;
    }
    unbound = false;
    writer = next.writer;
    info = next.info;
    endedKnown = false;
    lastEnvelope = null;
    lastCaptured = null;
    sizeSet = undefined;
    drainSeen = false;
    publishSize(null);
    set({ savedAt: null, error: null, fenced: false });
    old.release();
  }

  function runStarted(event: { usedSave: boolean }): Promise<void> {
    if (disposed) return Promise.resolve();
    const wasPristine = pristine;
    pristine = false;
    if (event.usedSave || wasPristine) return Promise.resolve();
    renewing ??= renew().finally(() => {
      renewing = null;
    });
    return renewing;
  }

  return {
    get info() {
      return info;
    },
    get writer() {
      return writer;
    },
    runStarted,
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    roomCreated(sizeBytes) {
      if (sizeBytes === null) pristine = true;
      publishSize(sizeBytes);
    },
    saveNow,
    saveDayEnd(opts = {}) {
      dayEnd ??= saveNow({ kind: "dayEnd", pause: false, ended: opts.ended ?? false }).finally(
        () => {
          dayEnd = null;
        },
      );
      return dayEnd;
    },
    onHidden() {
      if (fin || disposed) return;
      void saveNow({ kind: "background", pause: true });
    },
    onDrain(at) {
      if (at === null) {
        drainSeen = false;
        return;
      }
      if (drainSeen) return;
      drainSeen = true;
      void saveNow({ kind: "release", pause: false });
    },
    onTeardown,
    finalize,
    retry,
    exportBackup: async () => {
      try {
        const envelope = writer.failedCapture() ?? lastEnvelope;
        if (envelope) {
          options.download?.(await exportEnvelope(envelope));
          return true;
        }
        if (options.store) {
          const file = await exportWorld(options.store, writer.gameId, writer.worldId);
          if (file.ok) {
            options.download?.(file);
            return true;
          }
        }
      } catch {
        // nothing to hand over
      }
      return false;
    },
    leaveWithoutSaving,
    cancelFinalize,
    announceMove,
    dispose(opts = {}) {
      if (disposed) return;
      disposed = true;
      let handle: unknown;
      const release = () => {
        if (handle !== undefined) clearTimer(handle);
        lingering.delete(writer);
        void writer.settled().then(() => writer.release());
      };
      if (opts.immediate) {
        release();
        return;
      }
      // The teardown capture of a page that is closing answers within a second: let it be written.
      handle = setTimer(release, lingerMs);
      lingering.set(writer, {
        cancel() {
          clearTimer(handle);
          lingering.delete(writer);
        },
        releaseNow: release,
      });
    },
  };
}

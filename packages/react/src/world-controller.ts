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
 * Run binding: the controller is bound to one run at a time (`bound`: a run id it counts, the
 * round id the runtime gave that run, and the world it saves under, or null while it has none).
 * Every capture carries the binding of the moment it was asked for (`stamp()`, read by the runtime
 * at a teardown's trigger and here for the controller's own captures). `admit` is the one gate in
 * front of the writer: a capture of an older run, of another world, of another round or older
 * than the last one taken of this run writes nothing. One of the current run that has no world to
 * go to shows the save error, never nothing.
 *
 * The writer lives here, not in the driver, so a write goes on after the session is gone.
 */
import { createUnplayed, type SaveEnvelope, type SaveKind } from "@games/game";
import type { Json } from "@games/protocol";
import type {
  CaptureOptions,
  CaptureStamp,
  FinalizationFence,
  RealtimeCapture,
} from "@games/realtime";
import { type ExportFile, exportEnvelope, exportWorld } from "./save-file";
import type { AnySaveGame, SaveStore, WorldWriter, WriteResult } from "./save-store";

export interface WorldInfo {
  worldId: string;
  name: string;
  createdAt: number;
  generatorVersion?: number;
  /** What it was made with (`SaveEnvelope.setup`): every save of it carries that. */
  setup?: Json;
}

/** The part of the real-time session the controller uses. */
export interface WorldSession {
  capture(options?: CaptureOptions): Promise<RealtimeCapture | null>;
  fence(): FinalizationFence;
  /** Ends the pause of a capture (the worker goes on from now). */
  resumeCapture?(): void;
  setRoomMeta(meta: Json): void;
  getSnapshot(): {
    roomMeta: Json | null;
    status: string;
    phase: string | null;
    /** This page hosts the room now. */
    isHost?: boolean;
    /** The run's view: its load sheet (`saveLost`, `loadFailed`) says the world was never installed. */
    view?: { saveLost?: unknown; loadFailed?: unknown; ownerLoading?: unknown } | null;
  };
  /**
   * The page that is going has a last (teardown) capture on its way. A session without it is
   * taken to have none: a recovery then does not wait for the linger time.
   */
  teardownPending?(): boolean;
}

export type FinalizePhase = "leave" | "finish" | "move";

export interface WorldError {
  /** What was running when the write failed: a save on its own, or Leave, Back to lobby, the move. */
  phase: FinalizePhase | "auto";
  /** "Leave without saving" is offered: Leave and Back to lobby (d152), and any save error of a page that can leave. */
  canDiscard: boolean;
  /** There is a capture to export. */
  canExport: boolean;
}

export interface WorldState {
  /** A write is queued or running. */
  writing: boolean;
  /** Leave, Back to lobby or the move waits: "Saving...". */
  waiting: FinalizePhase | null;
  /**
   * "Saving…" has lasted `LEAVE_WAIT_OFFER_MS` (a slow device): "Leave without saving" is offered
   * beside it (Leave and Back to lobby). The save goes on; landing first, the step goes on.
   */
  leaveNow: boolean;
  /** The save error sheet. */
  error: WorldError | null;
  /** Another tab owns this world's save. This tab no longer saves. */
  fenced: boolean;
  /** When the last write completed (ms), or null. */
  savedAt: number | null;
  /** Something the owner must know about this world (e.g. it is saved as a new world now). */
  notice: string | null;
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
  /** The game, so the exported row is only a recovery copy the game accepts (as `load` does). */
  game?: AnySaveGame;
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
   * opened. The shell writes the new world key for the room when `boundWorldId` changes.
   */
  openWorld?: () => Promise<{ writer: WorldWriter; info: WorldInfo } | null>;
  /**
   * The run has no world to save under (its `openWorld` already failed, with an `inertWriter`):
   * the save error shows from the start and Retry tries `openWorld` again.
   */
  unbound?: boolean;
  /**
   * The run has no world yet (an `inertWriter`): `openWorld` is asked at once. Captures wait for
   * it; if it fails the save error shows, as with `unbound`.
   */
  openNow?: boolean;
  /** Shown to the owner from the start (`WorldState.notice`). */
  notice?: string;
  /**
   * The page's own leave, without a save: with it every save error offers "Leave without saving",
   * so the owner is never held on a sheet whose only choice is Retry.
   */
  leave?: () => Promise<void>;
  /**
   * Recovery copy and autosave (2C, `world` games; off when absent): while the run plays, a copy
   * of the world goes to the device every few seconds, so a plain reload or a crash loses only
   * those; and a full save about every five minutes, only when something was played since the
   * last one. See `RECOVERY_EVERY_MS`.
   */
  recovery?: RecoveryOptions | null;
}

export interface RecoveryOptions {
  /** The shortest time between two copies, ms (default `RECOVERY_EVERY_MS`). */
  everyMs?: number;
  /** Time between autosave checks, ms (default `AUTOSAVE_EVERY_MS`). */
  autosaveMs?: number;
}

/**
 * A recovery copy starts about this often (decision 281). A reload loses at most this much play plus
 * the time a copy needs to reach the device (0.2 s on a desktop, up to 1.5 s on a phone-like page
 * slowed 5 to 6 times): about 4 s there. More for a huge world, see `RECOVERY_COST_FACTOR`.
 */
export const RECOVERY_EVERY_MS = 2_500;
/**
 * From the start of one copy to the start of the next: at least this many times as long as a
 * capture blocks the worker (`RealtimeCapture.blockMs`), so copies take at most about 2% of the
 * time play has (1 / 50), also on a slow phone: a huge world's copies come further apart. Never
 * under `RECOVERY_EVERY_MS`, at most `RECOVERY_MAX_MS`. Waiting for a busy worker, packing and
 * writing do not count: they do not hold up a tick, and on a busy phone they are always slow.
 */
export const RECOVERY_COST_FACTOR = 50;
export const RECOVERY_MAX_MS = 60_000;
/** The rest after a copy that took longer than the interval itself. Copies never overlap. */
export const RECOVERY_REST_MS = 500;
/**
 * The cost is the median of this many recent copies that got a capture (a timed-out capture or a
 * skipped turn is no sample), and only once there are `RECOVERY_COST_MIN_SAMPLES` of them.
 */
export const RECOVERY_COST_SAMPLES = 5;
export const RECOVERY_COST_MIN_SAMPLES = 3;
/** A full save about this often while playing (decision 281, replaces the "no timer" of decision 55). */
export const AUTOSAVE_EVERY_MS = 300_000;
/**
 * How long a capture nobody waits for (a recovery copy, the autosave, the retried first save) may
 * take, ms. On a slow device a capture of a large world can take more than the 1 s a person waits
 * (Leave, the background save): it still lands. One such capture at a time.
 */
export const BACKGROUND_CAPTURE_TIMEOUT_MS = 15_000;
/**
 * After this long of "Saving…" (Leave, Back to lobby waiting for a slow save), "Leave without
 * saving" is offered beside it, ms.
 */
export const LEAVE_WAIT_OFFER_MS = 3_000;
/** The owner is told when nothing was written for this long while play went on. */
export const NOT_SAVED_NOTICE_AFTER_MS = 180_000;
export const NOT_SAVED_NOTICE =
  "This world was not saved for a few minutes. This device may be too slow for it.";

/** One save's capture: what it is, and how long it may take. */
export interface SaveNowOptions {
  kind: SaveKind;
  pause: boolean;
  ended?: boolean;
  /** Nobody waits for it: it may take `BACKGROUND_CAPTURE_TIMEOUT_MS`, one such at a time. */
  background?: boolean;
  /** It may take `BACKGROUND_CAPTURE_TIMEOUT_MS` (day end, game over), never skipped for another. */
  long?: boolean;
  /** An answer after the limit is still written, if it fits the run. */
  late?: boolean;
}

export interface WorldController {
  /** The world this page saves now. Changes when a Start makes a new world (`runStarted`). */
  readonly info: WorldInfo;
  readonly writer: WorldWriter;
  /**
   * The world the current run saves under, or null while it has none (a new world still opening,
   * or none could be opened). The room's world key follows it: null removes the key, so a reload
   * never restores another run's world over this one.
   */
  readonly boundWorldId: string | null;
  /** The current run binding, for a capture asked for now (the runtime's `stampCapture`). */
  stamp(): CaptureStamp;
  /**
   * A hold keeps the run paused (the runtime's `captureHeld`): the session does not resume a
   * worker a capture paused on its own; the controller does when its last hold ends.
   */
  holdsRun(): boolean;
  /** This page hosts the room now (the fenced bar: leaving closes it for everyone). */
  hosting?(): boolean;
  /**
   * The world has another name: the owner renamed a new one, or a recovery read the saved row after
   * all (it was late) and its name and dates are the row's. The room is told.
   */
  setInfo(info: WorldInfo): void;
  /**
   * Puts a world that nobody played in on the device: its name and its settings. Only when it has
   * settings, and never once its first round began. The room keeps showing it as new.
   */
  saveUnplayed(): Promise<void>;
  /**
   * A round was started on this page (the session's `onRunStart`). Started from a save: this is
   * that world, nothing changes. Otherwise it is a new world: the first run of a world made for
   * this room keeps the identity, every later one gets a new worldId (`openWorld`), so the old
   * row (ended or not) stays what it was and the new run saves under its own row. Either way the
   * controller binds the new run: captures of the run before are refused from now on.
   */
  runStarted(event: { usedSave: boolean; round?: number }): Promise<void>;
  getState(): WorldState;
  subscribe(listener: () => void): () => void;
  /** The room was created from this world: the lobby shows the row's size, or none for a new world. */
  roomCreated(sizeBytes: number | null): void;
  /** Takes one capture and writes it. Null when there is no run to capture. */
  saveNow(options: SaveNowOptions): Promise<WriteResult | null>;
  /** The game's day end begins (`ended`: the world is lost, d31). Written at once. */
  saveDayEnd(options?: { ended?: boolean }): Promise<WriteResult | null>;
  /** The owner's page went to the background: capture and pause in the same tick. */
  onHidden(): void;
  /**
   * The owner's page is visible again: the background save's pause is released, once. Never while
   * a Leave (fence), an error sheet or the fenced notice still holds the run; it is released when
   * that ends (a save that goes through).
   */
  onVisible(): void;
  /** The relay's drain time (null: called off). One `release` capture per drain. */
  onDrain(at: number | null): void;
  /** The runtime's teardown capture (`onCapture`), with the stamp it took at the trigger. */
  onTeardown(capture: RealtimeCapture): void;
  /** Leave, Back to lobby or the move. Two calls share one run. */
  finalize(options: FinalizeOptions): Promise<FinalizeResult>;
  /** The error sheet: write the failed capture again, one attempt. */
  retry(): Promise<void>;
  /** The error sheet or the fenced notice: download the capture (or the stored row). */
  exportBackup(): Promise<boolean>;
  /** The same file, of the world as it is now: it is saved first when that works. Null: there is none. */
  backupNow(): Promise<ExportFile | null>;
  /** The error sheet: go on without writing (Leave, Back to lobby, or the page's `leave`). */
  leaveWithoutSaving(): Promise<void>;
  /** The error sheet, the move: stop it. The fence lifts and play goes on. */
  cancelFinalize(): void;
  /** The notice was read. */
  dismissNotice(): void;
  /** The move: tells the guests why the room closes (waits briefly for the room to carry it). */
  announceMove(): Promise<void>;
  /** The page leaves this world. Written work is given a moment, then the lock is released. */
  dispose(options?: { immediate?: boolean }): void;
}

/** Writers of a world this page just left: still held for a moment so a late capture is written. */
const lingering = new Map<
  WorldWriter,
  { cancel(): void; releaseNow(): void; landed: Promise<void> }
>();

/** Gives the lock of a world this page left a moment ago back now (a Continue of it follows). */
export function releaseLingering(gameId: string, worldId: string): void {
  for (const [writer, entry] of [...lingering]) {
    if (writer.gameId === gameId && writer.worldId === worldId) entry.releaseNow();
  }
}

/**
 * Same-room recovery of a world this page left a moment ago (a reload): its lock goes back only
 * after the page's last write of it landed. The teardown capture of the page that went is on its
 * way (the worker answers within a second) and is the newest save there is; reading before it
 * would find an older row, or none. The wait ends when that write settled, or when the linger
 * time is up, whichever is first. Null: nothing lingers, nothing to wait for (not even a tick).
 */
export function awaitLingering(gameId: string, worldId: string): Promise<void> | null {
  const entries = [...lingering]
    .filter(([writer]) => writer.gameId === gameId && writer.worldId === worldId)
    .map(([, entry]) => entry);
  // Nothing lingers: nothing to wait for, not even a tick.
  if (entries.length === 0) return null;
  return Promise.all(
    entries.map(async (entry) => {
      await entry.landed;
      entry.releaseNow();
    }),
  ).then(() => {});
}

const isRecord = (v: unknown): v is Record<string, Json> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

export const SAVE_ERROR_TEXT = "The world could not be saved.";

/** A new world's first save keeps failing (a slip, never a blocking sheet): play goes on. */
export const SAVE_PENDING_NOTICE =
  "This world is not saved on this device yet. Trying again. Do not close the page.";

/** The first save of a new world is tried again after this long, doubling up to the cap, ms. */
export const FIRST_SAVE_RETRY_MS = 500;
export const FIRST_SAVE_RETRY_MAX_MS = 5_000;
/** After this many tries without a row the owner is told (the tries go on). */
export const FIRST_SAVE_NOTICE_AFTER = 3;

/** The owner resumed a running room whose world this browser has no key for (2B). */
export const MISSING_WORLD_NOTICE =
  "This room's world was not found on this device. It is saved as a new world from now on.";

/**
 * The writer of a run that has no world yet (the new world is opening, or could not be opened):
 * it writes nothing and holds no lock. Used with `unbound` or `openNow`; a real one replaces it.
 */
export function inertWriter(gameId: string, worldId = ""): WorldWriter {
  return {
    gameId,
    worldId,
    gen: 0,
    fenced: false,
    lockLost: false,
    nextRevision: () => 0,
    currentRevision: () => 0,
    saveRecovery: async () => ({ status: "stale", revision: 0 }),
    save: async () => ({ status: "failed", revision: 0, error: "no world" }),
    retry: async () => ({ status: "stale", revision: 0 }),
    failedCapture: () => null,
    markEnded: async () => ({ status: "stale", revision: 0 }),
    settled: async () => {},
    discard() {},
    release() {},
  };
}

/** One run of the page and the world it saves under (null: none yet, or none could be opened). */
interface RunBinding {
  runId: number;
  /** The runtime's round id of the run; null for the run a page found running (recovered). */
  round: number | null;
  worldId: string | null;
  /** The newest capture of this run handed to the writer: an older one is never written after it. */
  lastTick: number | null;
  /**
   * What every row this run writes carries (`markEnded`): this page and this binding of its world.
   * A run that continues the world of the run before keeps it; a run that opens a world gets its own.
   */
  stamp: string;
}

/** Why `admit` refused a capture. `unbound` is the current run with no world: the owner is told. */
type Refusal = "older-run" | "older-tick" | "unbound" | "foreign";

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
  const canLeave = options.leave !== undefined;
  const autoError = (canExport: boolean): WorldError => ({
    phase: "auto",
    canDiscard: canLeave,
    canExport,
  });

  const madeWith = () => ({
    ...(info.generatorVersion !== undefined && { generatorVersion: info.generatorVersion }),
    ...(info.setup !== undefined && { setup: info.setup }),
  });

  // A controller of a writer that was about to be released takes it over (StrictMode, a quick return).
  lingering.get(writer)?.cancel();
  lingering.delete(writer);

  /** This page, for the stamp a row carries of the run that wrote it (`markEnded`). */
  const pageId =
    typeof globalThis.crypto?.randomUUID === "function"
      ? globalThis.crypto.randomUUID()
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  let worldSeq = 0;
  const newStamp = () => `${pageId}:${++worldSeq}`;

  const startsUnbound = options.unbound === true || options.openNow === true;
  let bound: RunBinding = {
    runId: 0,
    round: null,
    worldId: startsUnbound ? null : info.worldId,
    lastTick: null,
    stamp: newStamp(),
  };

  let state: WorldState = {
    writing: false,
    waiting: null,
    leaveNow: false,
    error: options.unbound ? autoError(false) : null,
    fenced: false,
    savedAt: null,
    notice: options.notice ?? null,
  };
  const listeners = new Set<() => void>();
  const set = (patch: Partial<WorldState>) => {
    const wasFenced = state.fenced;
    state = { ...state, ...patch };
    // The offer belongs to "Saving…": it goes with it (the sheet, the step going on).
    if (state.waiting === null && state.leaveNow) state = { ...state, leaveNow: false };
    // The sheet and the fenced notice hold the run for as long as they show.
    holdWhile("sheet", state.error !== null);
    holdWhile("fenced", state.fenced);
    if (state.fenced && !wasFenced) stopFenced();
    for (const listener of [...listeners]) listener();
  };

  /**
   * Another tab took the world: this tab no longer owns it, so it does not run it either (the two
   * would play it apart). The run is paused at a capture that is never written; the fenced bar
   * says so and offers Export backup and Leave. A Leave, Back to lobby or move under way has
   * paused it already. Only a new world of its own (`renew`) lifts the hold, and resumes it.
   */
  function stopFenced() {
    if (disposed || fin !== null) return;
    // The fenced hold keeps it paused whatever the answer (a capture that times out included).
    pausedByCapture = true;
    void session
      .capture({ pause: true, kind: "background", ended: false })
      .then((capture) => {
        if (!capture || !state.fenced) return;
        // Never written (the other tab owns the row): it is what the bar's Export backup hands
        // over, the world as it stopped here, not the last full save.
        fencedEnvelope = capture.toEnvelope({
          worldId: info.worldId,
          name: info.name,
          createdAt: info.createdAt,
          savedAt: now(),
          revision: Math.max(1, writer.currentRevision()),
          ...madeWith(),
        });
      })
      .catch(() => null);
  }
  /** The capture `stopFenced` took, as an envelope for Export backup; null until it answered. */
  let fencedEnvelope: SaveEnvelope | null = null;

  // -- holds ---------------------------------------------------------------------------------
  /**
   * Everything that holds the owner's run, in one place. A hold is taken with `acquire(kind)` and
   * ends with the release it returned (once; a second call does nothing). While any hold is taken
   * the run is held: no recovery copy, no autosave, no first-save try (`ready`), and a worker that
   * the background save's capture paused stays paused. When the last hold ends, that worker goes
   * on (`resumeCapture`, once). Nothing else resumes it or switches the copies on.
   *
   *   hidden    the page is in the background (onHidden .. onVisible)
   *   capture   the background save's capture is on its way (the world is not in it yet)
   *   finalize  Leave, Back to lobby or the move, from the tap until it is done, stopped or failed
   *   sheet     the save error sheet shows (follows `state.error`, in `set`)
   *   fenced    another tab owns the save (follows `state.fenced`, in `set`)
   */
  type HoldKind = "hidden" | "capture" | "finalize" | "sheet" | "fenced";
  const holds = new Map<HoldKind, number>();
  /** The background save's capture paused the worker: it goes on when the last hold ends. */
  let pausedByCapture = false;

  function acquire(kind: HoldKind): () => void {
    holds.set(kind, (holds.get(kind) ?? 0) + 1);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      const left = (holds.get(kind) ?? 1) - 1;
      if (left > 0) holds.set(kind, left);
      else holds.delete(kind);
      onHoldsChanged();
    };
  }

  /** The release of each hold that follows a flag (`holdWhile`). */
  const flagHolds = new Map<HoldKind, () => void>();
  /** One hold of `kind`, taken while `on` is true and released when it is not. */
  function holdWhile(kind: HoldKind, on: boolean) {
    const release = flagHolds.get(kind);
    if (on && !release) flagHolds.set(kind, acquire(kind));
    else if (!on && release) {
      flagHolds.delete(kind);
      release();
    }
  }

  const isHeld = (kind?: HoldKind) => (kind ? holds.has(kind) : holds.size > 0);
  // A run with no world starts on the sheet.
  holdWhile("sheet", state.error !== null);

  function onHoldsChanged() {
    if (holds.size > 0 || !pausedByCapture || disposed || discarded) return;
    pausedByCapture = false;
    try {
      session.resumeCapture?.();
    } catch {
      // the session is gone
    }
  }

  let disposed = false;
  /** "Leave without saving" outside a finalize: nothing more is written for this page. */
  let discarded = false;
  let writes = 0;
  let lastEnvelope: SaveEnvelope | null = null;
  /**
   * An ended capture of this world was asked for, is queued, running or written (d31): from then on
   * nothing else is captured or written for it ("A capture after the ended row is dropped as Final").
   */
  let endedKnown = false;
  /**
   * The run whose world is lost (an ended save was asked for it), also while it had no world:
   * every capture of that run is written ended.
   */
  let endedRun: number | null = null;
  /** Brand-new world made for this room, no run started yet: its first Start keeps the identity. */
  let pristine = false;
  let renewing: Promise<void> | null = null;
  let sizeSet: number | null | undefined;
  let moved = false;
  let drainSeen = false;
  let lastCaptured: { round: number; tick: number; ended: boolean } | null = null;
  /** The day end or game over whose capture or write is under way, and the run it is of. */
  let dayEnd: { runId: number; promise: Promise<WriteResult | null> } | null = null;
  /**
   * A full row of this world is on the device. False for a world that was just made (its first
   * save is still to come): until it is true, `ensureFull` keeps trying and a recovery copy has
   * nothing to build on. A world that was loaded from a row starts true.
   */
  let haveFull = true;
  /** The first-save loop of the current world, if one runs. */
  let fullLoop: { stop(): void; now(): void } | null = null;
  /** A capture nobody waits for (copy, autosave, first save) is on its way: one at a time. */
  let backgroundCapture = false;
  /** Counts the captures asked for, in order (`saveNowInner`). */
  let askSeq = 0;
  /**
   * Counts the saves handed in, in order (`submit`), and which of them failed last. One that never
   * reached the writer (`toSave` threw) fails at once, while an older one can still be on its way.
   */
  let saveSeq = 0;
  let failedSeq = 0;
  /**
   * The game over of a run: when it was asked for, and whether its own capture is lost (no answer
   * in time, or no world to save it under). See `submit`.
   */
  let gameOver: {
    runId: number;
    asked: number;
    lost: boolean;
    /** The world and the writer of that run when its game over was asked for (null: none). */
    worldId: string | null;
    writer: WorldWriter;
    /** The run's stamp (`RunBinding.stamp`): the stored row must carry it to be marked. */
    stamp: string;
    /** An ended row of this run is on the device (written, or marked). */
    landed?: boolean;
    marking?: boolean;
  } | null = null;
  /** The last wait for a late answer of a lost game-over capture, before the row is marked. */
  let lostMarkTimer: unknown = null;

  /**
   * The game over's own capture is lost for good (no late answer in time, or the run or the page
   * ended): the stored row of that run's own world is marked ended, so the lost world is never
   * continued. Only while this is still that run, with that world and that writer: a run without a
   * world marks nothing, and never another run's world. The store checks it again (the row must
   * carry the run's stamp). A mark that failed is tried again at the next chance.
   */
  function markLostGameOver() {
    const over = gameOver;
    if (lostMarkTimer !== null) {
      clearTimer(lostMarkTimer);
      lostMarkTimer = null;
    }
    if (!over || !over.lost || over.landed || over.marking) return;
    if (
      over.worldId === null ||
      over.runId !== bound.runId ||
      bound.worldId !== over.worldId ||
      bound.stamp !== over.stamp ||
      writer !== over.writer ||
      writer.worldId !== over.worldId
    ) {
      return;
    }
    over.marking = true;
    void over.writer.markEnded({ worldId: over.worldId, stamp: over.stamp }).then(
      (result) => {
        over.marking = false;
        if (result.status === "final") over.landed = true;
        if (!disposed) settle(result, null);
      },
      () => {
        over.marking = false;
      },
    );
  }
  /** When the world was last known to be safe on the device: a write landed, or nothing changed. */
  let safeAt = now();
  /** The tick of the newest recovery copy that was written. */
  let lastCopied: { round: number; tick: number } | null = null;
  /** The world is safe on the device as of now: the "not saved" notice goes. */
  /** The owner dismissed the "not saved" notice; cleared by the next save that lands. */
  let notSavedDismissed = false;
  function safeNow() {
    safeAt = now();
    notSavedDismissed = false;
    if (state.notice === NOT_SAVED_NOTICE) set({ notice: null });
  }
  /** The newest capture of a run that had no world then (refused as `unbound`). */
  let unsaved: { capture: RealtimeCapture; given: CaptureStamp } | null = null;

  interface Finalizing {
    options: FinalizeOptions;
    fence: FinalizationFence;
    promise: Promise<FinalizeResult>;
    resolve(result: FinalizeResult): void;
    reject(error: unknown): void;
    /** The save settled: step 4 runs. */
    proceeding?: boolean;
  }
  let fin: Finalizing | null = null;
  /** The finalization starts or ends: its hold goes with it. */
  function setFin(next: Finalizing | null) {
    fin = next;
    holdWhile("finalize", next !== null);
    if (leaveOfferTimer !== null) {
      clearTimer(leaveOfferTimer);
      leaveOfferTimer = null;
    }
    if (next === null) {
      if (state.leaveNow) set({ leaveNow: false });
      return;
    }
    // A slow device can keep "Saving…" up for many seconds: after a few, the owner may leave
    // without the save (as on the sheet), while it goes on.
    if (next.options.canDiscard) {
      leaveOfferTimer = setTimer(() => {
        leaveOfferTimer = null;
        if (fin === next && state.waiting !== null && !next.proceeding) set({ leaveNow: true });
      }, LEAVE_WAIT_OFFER_MS);
    }
  }
  /** The offer of "Leave without saving" beside a long "Saving…". */
  let leaveOfferTimer: unknown = null;

  /** The current run has no world (and none is opening): nothing can be saved. */
  const unbound = () => renewing === null && bound.worldId === null;

  const stamp = (): CaptureStamp => ({ worldId: bound.worldId, runId: bound.runId });

  /** What everybody in the room may know about the world: its name and how big its save is. */
  const roomMeta = () => ({
    saveBytes: sizeSet ?? null,
    name: info.name,
    ...(moved && { moved: true }),
  });
  let published = "";
  const publish = () => {
    // Not before there is a room, and never for a world this page went on from: another one is shown.
    if (disposed || sizeSet === undefined) return;
    const meta = roomMeta();
    const text = JSON.stringify(meta);
    if (text === published) return;
    published = text;
    try {
      session.setRoomMeta(meta);
    } catch {
      // the session is gone, or the value was refused: the lobby keeps what it shows
    }
  };
  const publishSize = (bytes: number | null) => {
    sizeSet = bytes;
    publish();
  };

  /** A capture of the current run has no world to go to: the save error stays up (never silent). */
  const showUnbound = () => {
    if (discarded) return;
    if (state.error === null || state.savedAt !== null) {
      set({ savedAt: null, error: state.error ?? autoError(false) });
    }
  };

  /**
   * The gate in front of the writer (run binding). Null: the capture is of the run the writer is
   * bound to and newer than what this run handed in before.
   */
  function admit(capture: RealtimeCapture, given: CaptureStamp | null | undefined): Refusal | null {
    // A capture with no stamp cannot be placed: refused, and the owner is told.
    if (!given) return "unbound";
    if (given.runId < bound.runId) return "older-run";
    if (given.runId !== bound.runId) return "foreign";
    // The world of this run, resolved since the trigger when it was still opening then.
    const worldId = given.worldId ?? bound.worldId;
    if (worldId === null || bound.worldId === null) return "unbound";
    if (worldId !== bound.worldId || writer.worldId !== bound.worldId) return "foreign";
    if (bound.round !== null && capture.round !== bound.round) return "foreign";
    if (bound.lastTick !== null && capture.tick < bound.lastTick) return "older-tick";
    return null;
  }

  const failedExportable = () => (writer.failedCapture() ?? lastEnvelope) !== null;

  /**
   * The writer is fenced (another tab took the world), found by any write or check: the bar shows
   * and the world stops. Every path that sees `writer.fenced` goes through here.
   */
  function markFenced() {
    if (state.fenced) return;
    set({ fenced: true, ...(state.error?.phase === "auto" && { error: null }) });
  }

  /**
   * What a finished write means for the state and the lobby. EVERY writer result goes through
   * here (full saves, Retry, recovery copies), so no caller can miss an outcome such as `fenced`.
   * `copy`: a recovery copy, which never shows an error and is never a full row. `seq`: which save it
   * is (`saveSeq`), the newest when it is not said.
   */
  function settle(
    result: WriteResult,
    envelope: SaveEnvelope | null,
    copy = false,
    seq = ++saveSeq,
  ) {
    if (result.status === "fenced" || writer.fenced) {
      markFenced();
      return;
    }
    if (copy) {
      if (result.status === "written") safeNow();
      if (result.status === "final") endedKnown = true;
      // Refused for lack of a full row to build on: write a full save now, not at the next retry.
      else if (result.status === "stale" && !haveFull) ensureFull(true);
      // A copy that failed is not an error: the next copy is the retry.
      return;
    }
    if (result.status === "written") {
      haveFull = true;
      safeNow();
      if (state.notice === SAVE_PENDING_NOTICE) set({ notice: null });
      if (envelope?.ended) {
        endedKnown = true;
        if (gameOver) gameOver.landed = true; // the ended row is there: nothing to mark
      }
      if (result.sizeBytes !== undefined) publishSize(result.sizeBytes);
      // A save that went through ends the sheet of an earlier one (and so its hold), never that of a
      // newer one: what that one had to save is still not on the device.
      const ends = seq > failedSeq && fin === null && state.error?.phase === "auto";
      set({ savedAt: now(), ...(ends && { error: null }) });
    } else if (result.status === "final") {
      endedKnown = true;
      set({ savedAt: now() });
    } else if (result.status === "failed" && fin === null && !discarded) {
      failedSeq = Math.max(failedSeq, seq);
      set({ error: autoError(failedExportable()) });
    }
  }

  async function write(
    envelope: SaveEnvelope,
    saveOptions: { auto?: boolean; stamp?: string } = {},
    seq = ++saveSeq,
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
    settle(result, envelope, false, seq);
    return result;
  }

  /**
   * Writes a capture of the bound run; refuses (writes nothing) any other. `asked`: when it was
   * asked for (`askSeq`); absent for one the runtime took on its own (a teardown), taken as now.
   */
  async function submit(
    capture: RealtimeCapture,
    given: CaptureStamp | null | undefined,
    asked?: number,
  ): Promise<WriteResult | null> {
    if (discarded) return null;
    const refused = admit(capture, given);
    if (refused !== null) {
      // The newest capture of this run while it has no world: Retry writes it once one opened.
      if (refused === "unbound" && given && given.runId === bound.runId) {
        if (unsaved === null || capture.tick >= unsaved.capture.tick) unsaved = { capture, given };
      }
      if (refused === "unbound" || refused === "foreign") showUnbound();
      return null;
    }
    if (writer.fenced) {
      const fenced: WriteResult = { status: "fenced", revision: 0 };
      settle(fenced, null);
      return fenced;
    }
    const seq = ++saveSeq;
    let envelope: SaveEnvelope;
    try {
      envelope = capture.toEnvelope({
        worldId: info.worldId,
        name: info.name,
        createdAt: info.createdAt,
        savedAt: now(),
        revision: writer.nextRevision(),
        ...madeWith(),
      });
      // The run's world is lost: a capture asked for after the game over (or any, once the game
      // over's own capture is lost) is saved as the ended world it is. One asked for before it is
      // written as it is, so the game over's own capture, with the last seconds and the report,
      // is never refused as Final behind it.
      const over = gameOver;
      if (
        over !== null &&
        given?.runId === over.runId &&
        (asked === undefined || asked > over.asked || over.lost) &&
        !envelope.ended
      ) {
        envelope = { ...envelope, ended: true };
      }
    } catch (error) {
      // The game's own `toSave` threw: nothing to write, nothing to export.
      const failed: WriteResult = {
        status: "failed",
        revision: 0,
        error: error instanceof Error ? error.message : String(error),
      };
      settle(failed, null, false, seq);
      return failed;
    }
    bound.lastTick = capture.tick;
    lastEnvelope = envelope;
    lastCaptured = { round: capture.round, tick: capture.tick, ended: capture.ended };
    if (envelope.ended) endedKnown = true;
    // The row carries the run that wrote it: only that run's lost game over may end it.
    return write(envelope, { stamp: bound.stamp }, seq);
  }

  async function saveNow(
    opts: SaveNowOptions,
    /** Called once the capture is taken (or none could be), before the write starts. */
    captured?: () => void,
  ) {
    try {
      return await saveNowInner(opts, captured);
    } finally {
      captured?.(); // also when nothing was captured: never leaves the caller waiting
    }
  }

  async function saveNowInner(opts: SaveNowOptions, captured?: () => void) {
    if (renewing) await renewing;
    // The order in which captures are asked for: what came before a game over is not ended.
    const asked = ++askSeq;
    // The world is lost (game over): that sticks for this run whatever arrives first, so every
    // capture of it asked for from now on (a teardown, a Leave, a late answer) is written ended
    // (d31). One asked for before it is written as it is, unless the game over's own capture is
    // lost (see `gameOver`).
    if (opts.ended) {
      endedRun = bound.runId;
      gameOver = {
        runId: bound.runId,
        asked,
        lost: false,
        worldId: bound.worldId,
        writer,
        stamp: bound.stamp,
      };
    }
    if (unbound()) {
      // The world is lost even while the run has no world: it sticks (Retry writes it ended).
      if (opts.ended && gameOver) gameOver.lost = true;
      showUnbound();
      return null;
    }
    if (disposed || discarded) return null;
    if (writer.fenced) {
      markFenced();
      return null;
    }
    // Final: an ended capture exists, so nothing later is taken (the ended row is the last save).
    if (endedKnown && !opts.ended) return null;
    // Set before the capture is awaited: a capture that arrives meanwhile sees it.
    const wasKnown = endedKnown;
    if (opts.ended) endedKnown = true;
    // The binding of this moment, the trigger: the answer may come after another run started.
    const given = stamp();
    // A pausing capture's pause belongs to the registry, whatever its answer.
    if (opts.pause) pausedByCapture = true;
    // Nobody waits for a background save: it may take long on a slow device, one at a time.
    if (opts.background) {
      if (backgroundCapture) {
        endedKnown = wasKnown;
        return null;
      }
      backgroundCapture = true;
    }
    let capture: RealtimeCapture | null;
    try {
      capture = await session.capture({
        pause: opts.pause,
        kind: opts.kind,
        ended: opts.ended ?? false,
        ...((opts.background || opts.long) && { timeoutMs: BACKGROUND_CAPTURE_TIMEOUT_MS }),
        // An answer after the limit is still a true picture of its tick: written if it fits.
        ...(opts.late && { onLate: (late: RealtimeCapture) => lateSave(late, given, asked) }),
      });
    } finally {
      if (opts.background) backgroundCapture = false;
    }
    captured?.();
    if (!capture) {
      // No answer (yet). Only this run's state is put back: another run's game over stays.
      if (given.runId === bound.runId) {
        endedKnown = wasKnown;
        // The game over's own capture is lost: what this run already asked for carries the end.
        if (opts.ended && gameOver?.runId === given.runId && gameOver.asked === asked) {
          gameOver.lost = true;
          // One last wait for a late answer (or a later capture of the run, written ended), then
          // the stored row is marked ended.
          if (lostMarkTimer !== null) clearTimer(lostMarkTimer);
          lostMarkTimer = setTimer(() => {
            lostMarkTimer = null;
            markLostGameOver();
          }, BACKGROUND_CAPTURE_TIMEOUT_MS);
        }
      }
      return null;
    }
    // The same tick of the same round with the same end flag is the same save.
    // (Not while no full row exists: the earlier capture of this tick may have been lost.)
    if (
      haveFull &&
      lastCaptured &&
      lastCaptured.round === capture.round &&
      lastCaptured.tick === capture.tick &&
      lastCaptured.ended === capture.ended &&
      lastEnvelope?.kind === opts.kind
    ) {
      return null;
    }
    return submit(capture, given, asked);
  }

  /**
   * A save's capture answered after its limit (day end, game over, the page going to the
   * background on a slow device): written if the page is still there and it fits the run (`admit`
   * in `submit`: the same world and run, nothing newer stored); written ended when the run's world
   * is lost.
   */
  function lateSave(late: RealtimeCapture, given: CaptureStamp, asked: number) {
    if (disposed || discarded || writer.fenced) return;
    if (endedKnown && !late.ended && endedRun !== given.runId) return;
    void submit(late, given, asked);
  }

  // -- finalization ------------------------------------------------------------------------

  async function complete(f: Finalizing) {
    // Once: a save that lands while Leave without saving is under way leaves nothing to do.
    if (f.proceeding) return;
    // Back to lobby: the save is safe now, so no "Saving…" while `finish` waits for the link (the
    // page shows its reconnecting state, with its way out).
    f.proceeding = true;
    set({ error: null, waiting: f.options.phase === "finish" ? null : f.options.phase });
    try {
      await f.options.proceed();
    } catch (error) {
      if (f.options.onProceedError === "cancel") f.fence.cancel();
      else f.fence.release();
      // Its hold ends with it: a background pause it outlasted ends now, the copies go on.
      setFin(null);
      set({ waiting: null });
      f.reject(error);
      return;
    }
    f.fence.release();
    // The run is over here (the room was left, or it is back in the lobby): nothing to resume.
    pausedByCapture = false;
    setFin(null);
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
      markFenced();
      if (f.options.stopOnFenced) {
        f.fence.cancel();
        setFin(null);
        set({ waiting: null, error: null });
        f.resolve("stopped");
        return;
      }
      return complete(f);
    }
    // Unbound: this run has no world to save under, so Leave and Back to lobby say so, and the
    // owner decides (they may go on without the save, never silently).
    if (writer.failedCapture() !== null || unbound()) {
      f.fence.setError(true);
      set({
        waiting: null,
        error: {
          phase: f.options.phase,
          canDiscard: f.options.canDiscard,
          canExport: !unbound(),
        },
      });
      return;
    }
    return complete(f);
  }

  function finalize(opts: FinalizeOptions): Promise<FinalizeResult> {
    // Leave while Back to lobby waits for the link: the save settled, so the leave goes on.
    if (fin?.proceeding && fin.options.phase === "finish" && opts.phase === "leave") {
      return opts.proceed().then((): FinalizeResult => "done");
    }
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
    setFin(f);
    set({ waiting: opts.phase, error: null });
    void (async () => {
      // A day end or game over whose capture is still on its way comes first: the leave waits for
      // it, and when it came back with nothing the run's own capture below carries the end.
      const pending = dayEnd;
      if (pending) await pending.promise.catch(() => null);
      // Left meanwhile (Leave without saving): that leave is the one.
      if (f.proceeding || fin !== f) return;
      if (renewing) {
        // The world was still opening: the same rule as Retry, so a run that stopped meanwhile
        // (the page hid) writes its kept save or keeps the sheet up, never a silent leave.
        await renewing.catch(() => {});
        if (await saveRun(f)) await evaluate();
        return;
      }
      // A final capture that came back with nothing (the worker did not answer in time) is no
      // save: the error sheet says so, as on Retry, never a silent leave or move.
      if (await saveRun(f)) await evaluate();
    })();
    return promise;
  }

  /**
   * Step 2 of a finalization: the run's capture, handed to the writer. Nothing for a run with no
   * world (the error sheet says so) or after an ended capture (the queue writes that one).
   * False: there was no run to capture.
   */
  async function finalCapture(kind: SaveKind): Promise<boolean> {
    if (endedKnown || unbound()) return true;
    const given = stamp();
    const ended = endedRun === bound.runId;
    // The worker is paused at this capture (also one that times out: it may answer late): the
    // registry resumes it when the last hold ends (a stopped move, a failed Back to lobby),
    // never the session on its own.
    pausedByCapture = true;
    const f = fin;
    const capture = await session.capture({
      pause: true,
      kind,
      ended,
      // A person waits: 1 s, then the sheet. Should the answer come after all while that sheet is
      // open, it is the save the sheet waits for.
      onLate: (late) => {
        if (f) void lateFinal(f, late, given);
      },
    });
    // Stopped while the worker answered (Stay here at once): nothing holds it any more.
    onHoldsChanged();
    if (capture && !(endedKnown && !capture.ended)) await submit(capture, given);
    return capture !== null;
  }

  /**
   * The final capture of `f` answered after its time ran out, while its sheet ("the world could not
   * be saved", no capture to write) is still open: written if it fits the run, then the
   * finalization goes on the way a Retry that worked does. Ignored once the owner chose otherwise.
   */
  async function lateFinal(f: Finalizing, late: RealtimeCapture, given: CaptureStamp) {
    // The page went: nothing is written or run for it any more.
    if (disposed || discarded) return;
    if (fin !== f || runUnsaved !== f || admit(late, given) !== null) return;
    if (endedKnown && !late.ended) return;
    runUnsaved = null;
    f.fence.setError(false);
    set({ error: null, waiting: f.options.phase });
    await submit(late, given);
    await evaluate();
  }

  /** A finalization whose run could not be captured on Retry: its sheet stays until it is. */
  let runUnsaved: Finalizing | null = null;
  /** The run whose teardown capture (the worker's last state of it) was handed to the writer. */
  let tornDownRun: number | null = null;
  const linkUp = () => {
    try {
      return session.getSnapshot().status === "connected";
    } catch {
      return false;
    }
  };
  /** The load sheet shows: no world was installed on this page, so there is nothing to capture. */
  const neverLoaded = () => {
    try {
      const view = session.getSnapshot().view;
      // The load sheet, or the loading slip of a reload: no world is installed on this page yet.
      return (
        view != null &&
        (view.saveLost != null || view.loadFailed != null || view.ownerLoading === true)
      );
    } catch {
      return false;
    }
  };

  /**
   * The final save of a finalization (and Retry's, when it was not written). The run may have
   * stopped meanwhile (the page hid, the fence keeps it stopped, the worker did not answer): the
   * newest capture this run handed in while it had no world is written instead, or the run's
   * teardown capture (its last state) settles it. With neither, the error sheet shows (false):
   * nothing goes on silently.
   */
  async function saveRun(f: Finalizing): Promise<boolean> {
    runUnsaved = null;
    let taken = false;
    try {
      taken = await finalCapture(f.options.kind);
    } catch {
      // a capture that could not be taken: the queue below decides
    }
    if (taken || fin !== f || unbound()) return true;
    const held = unsaved;
    if (held !== null && held.given.runId === bound.runId) {
      await submit(held.capture, held.given);
      return true;
    }
    // The run's teardown capture (its last state) was handed to the writer (e.g. the link dropped
    // while the world opened), or the link is down and a capture of this run was handed in (the
    // run is gone with the link, 2B "tap while reconnecting"): the queue decides, as for any
    // write. The load sheet shows (no world was installed here): it already told the owner, and
    // its Leave goes on. A worker that did not answer on a live link is no save.
    if (tornDownRun === bound.runId || (bound.lastTick !== null && !linkUp()) || neverLoaded()) {
      return true;
    }
    runUnsaved = f;
    f.fence.setError(true);
    set({
      waiting: null,
      error: {
        phase: f.options.phase,
        canDiscard: f.options.canDiscard,
        canExport: failedExportable() || (options.store != null && haveFull && !unbound()),
      },
    });
    return false;
  }

  async function retry() {
    const f = fin;
    set({ error: null, ...(f && { waiting: f.options.phase }) });
    f?.fence.setError(false);
    if (unbound()) {
      // No world was opened for this run: try again. A failure puts the error back.
      renewing ??= renew(bound).finally(() => {
        renewing = null;
      });
      await renewing;
      // The world is open now: Leave, Back to lobby or the move saves the run first (its final
      // capture was skipped while it had no world), and goes on only once that write settled.
      if (f && fin === f && (await saveRun(f))) await evaluate();
      return;
    }
    if (f && runUnsaved === f) {
      // The run is still unsaved (no capture last time): try again, never go on without it.
      if (await saveRun(f)) await evaluate();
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
    else if (writer.failedCapture() !== null) set({ error: autoError(true) });
    else if (!failed) {
      // Nothing was kept to write again (the game's `toSave` threw): the sheet and its hold are
      // gone (the world goes on), and Retry is a new save of the world as it is now.
      await saveNow({ kind: "background", pause: false });
    }
  }

  async function leaveWithoutSaving() {
    const f = fin;
    if (f) {
      if (!f.options.canDiscard) return;
      writer.discard();
      set({ error: null });
      await complete(f);
      return;
    }
    // A save error outside Leave or Back to lobby: the page's own leave, with nothing more written.
    if (!options.leave) return;
    discarded = true;
    writer.discard();
    set({ error: null });
    await options.leave();
  }

  function cancelFinalize() {
    const f = fin;
    if (!f) return;
    f.fence.cancel();
    // A background pause that began before or during the finalization ends with its hold.
    setFin(null);
    set({ waiting: null, error: null });
    f.resolve("stopped");
    // Its write failed and stays unwritten: until a full save lands every copy builds on a
    // revision that never landed and is refused. A new save now; if it fails too, the sheet.
    if (writer.failedCapture() !== null && !disposed && !discarded) {
      void saveNow({ kind: "background", pause: false }).catch(() => null);
    }
  }

  /** The newest there is of this world, as a file. Null: there is nothing to hand over. */
  async function newestFile(): Promise<ExportFile | null> {
    try {
      // Taken over: the world as it stopped here is the newest; else the failed or last capture.
      const envelope =
        (state.fenced ? fencedEnvelope : null) ?? writer.failedCapture() ?? lastEnvelope;
      if (envelope) return await exportEnvelope(envelope);
      if (options.store && bound.worldId !== null) {
        const file = await exportWorld(options.store, writer.gameId, writer.worldId, {
          ...(options.game && { game: options.game }),
        });
        if (file.ok) return file;
      }
    } catch {
      // nothing to hand over
    }
    return null;
  }

  // -- triggers ----------------------------------------------------------------------------

  async function announceMove() {
    moved = true;
    try {
      session.setRoomMeta(roomMeta());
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

  /** Set by `dispose`: says the page's last write (a teardown capture) has landed or was dropped. */
  let landing: (() => void) | null = null;

  function onTeardown(capture: RealtimeCapture) {
    if (renewing) {
      // The run's world may still be opening: the binding decides once it settled.
      void renewing.then(() => onTeardown(capture));
      return;
    }
    if (discarded) return landing?.();
    if (writer.fenced && admit(capture, capture.stamp) === null) {
      markFenced();
      return landing?.();
    }
    // Final: a capture after an ended one is dropped, so a Leave or a closing page keeps it.
    if (endedKnown && !capture.ended) return landing?.();
    // Only a capture the session marks as the run's end: a world's first save and its link-loss
    // save come through here too, and their worker lives on.
    if (capture.teardown === true && capture.stamp && capture.stamp.runId === bound.runId) {
      tornDownRun = bound.runId;
    }
    void submit(capture, capture.stamp).finally(() => landing?.());
  }

  // -- the world a run belongs to ------------------------------------------------------------

  /** Opens a world for the run `binding`; it binds only if that is still the current run. */
  async function renew(binding: RunBinding) {
    const old = writer;
    await old.settled(); // what the old world still writes (its ended row) is done first
    let next: Awaited<ReturnType<NonNullable<WorldControllerOptions["openWorld"]>>> = null;
    try {
      next = (await options.openWorld?.()) ?? null;
    } catch {
      next = null;
    }
    if (disposed || discarded || bound !== binding) {
      // The page went away, or another run started meanwhile: this world is no one's. The run
      // stays without a world, so a capture of it is refused, never written to the old one.
      next?.writer.release();
      return;
    }
    if (!next) {
      // Saving this run under the old world would hide it behind a row that is final or another
      // run's: nothing is saved, and the error sheet says so.
      set({ savedAt: null, error: autoError(false) });
      return;
    }
    writer = next.writer;
    info = next.info;
    binding.worldId = next.info.worldId;
    binding.stamp = newStamp();
    endedKnown = false;
    lastEnvelope = null;
    lastCopied = null;
    lastCaptured = null;
    sizeSet = undefined;
    drainSeen = false;
    // A new world has no row yet: its first save is tried until it lands.
    haveFull = false;
    fullLoop?.stop();
    publishSize(null);
    fencedEnvelope = null;
    set({ savedAt: null, error: null, fenced: false });
    if (old !== next.writer) old.release();
    ensureFull();
  }

  function runStarted(event: { usedSave: boolean; round?: number }): Promise<void> {
    if (disposed) return Promise.resolve();
    // The run whose game over was lost is over: its world's row is marked ended now.
    markLostGameOver();
    const wasPristine = pristine;
    pristine = false;
    const keep = event.usedSave || wasPristine;
    // A new run: every capture of the run before is refused from here on.
    bound = {
      runId: bound.runId + 1,
      round: event.round ?? null,
      worldId: keep ? bound.worldId : null,
      lastTick: null,
      stamp: keep ? bound.stamp : newStamp(),
    };
    // The kept save of the run before is not this run's: Retry never weighs it against this one.
    unsaved = null;
    lastSeen = null;
    // Time in the lobby is no time without a save: the "not saved" clock starts with the run.
    safeAt = now();
    fullLoop?.stop(); // it belonged to the run before
    if (keep) {
      ensureFull(); // a brand-new world's first run: its first save is not there yet
      return Promise.resolve();
    }
    // The old world's end (d31) is not this run's: its captures are not Final.
    endedKnown = false;
    lastCaptured = null;
    const binding = bound;
    const opening = renew(binding);
    const settled = opening.finally(() => {
      if (renewing === settled) renewing = null;
    });
    renewing = settled;
    return settled;
  }

  // -- recovery copy and autosave (2C, decision 281) -------------------------------------------

  const recoveryOptions = options.recovery ?? null;
  const everyMs = recoveryOptions?.everyMs ?? RECOVERY_EVERY_MS;
  const autosaveMs = recoveryOptions?.autosaveMs ?? AUTOSAVE_EVERY_MS;
  let recoveryTimer: unknown = null;
  let autosaveTimer: unknown = null;
  /** The newest tick a recovery copy looked at: what "something was played" is measured against. */
  let lastSeen: { round: number; tick: number } | null = null;

  const isPlaying = () => {
    try {
      return session.getSnapshot().phase === "playing";
    } catch {
      return false;
    }
  };

  /** Nothing holds, ends or fences this run now, and a run is playing: the copies are on. */
  const ready = () =>
    !disposed &&
    !discarded &&
    !isHeld() &&
    !writer.fenced &&
    !endedKnown &&
    endedRun !== bound.runId &&
    renewing === null &&
    !unbound() &&
    isPlaying();

  /**
   * One copy: a capture that does not pause the run, written on top of the stored full save.
   * Returns the ms it blocked the worker (`blockMs`, the only part that holds up play), or null when
   * no capture came back (skipped, or the worker did not answer in time): that says nothing about
   * what a copy of this world costs. How long it waited, and what the page and the device needed to
   * pack and write it, is not in it: a busy phone is slow at those all the time.
   */
  async function recoveryCopy(): Promise<number | null> {
    // A full save in flight comes first (it drops the copy anyway).
    if (!ready() || writes > 0 || backgroundCapture) return null;
    const given = stamp();
    let blocked: number | null = null;
    backgroundCapture = true;
    try {
      let capture: RealtimeCapture | null;
      try {
        // Nobody waits for it: on a slow device it may take long, and still lands.
        capture = await session.capture({
          pause: false,
          kind: "background",
          ended: false,
          recovery: true,
          timeoutMs: BACKGROUND_CAPTURE_TIMEOUT_MS,
        });
      } finally {
        backgroundCapture = false;
      }
      if (!capture) return null;
      blocked = capture.blockMs ?? null;
      // Written only if it still fits: the same world, the same run, nothing newer stored. A hold
      // that began meanwhile (the page went to the background) does not drop it: it is taken.
      const fits =
        !disposed &&
        !discarded &&
        !writer.fenced &&
        !endedKnown &&
        endedRun !== bound.runId &&
        renewing === null &&
        !unbound();
      if (!fits || admit(capture, given) !== null) return blocked;
      const at = (t: { round: number; tick: number } | null) =>
        t !== null && t.round === capture.round && t.tick === capture.tick;
      const same = at(lastSeen);
      lastSeen = { round: capture.round, tick: capture.tick };
      // Nothing was played since the last copy, or the stored full save is this very tick.
      if (same || at(lastCaptured)) {
        // Nothing to lose when the device holds this very tick already.
        if ((haveFull && at(lastCaptured)) || at(lastCopied)) safeNow();
        return blocked;
      }
      const envelope = capture.toEnvelope({
        worldId: info.worldId,
        name: info.name,
        createdAt: info.createdAt,
        savedAt: now(),
        revision: writer.currentRevision(),
        ...madeWith(),
      });
      const written = await writer.saveRecovery(envelope, { stamp: bound.stamp });
      if (written.status === "written") lastCopied = { round: capture.round, tick: capture.tick };
      settle(written, envelope, true);
    } catch {
      // A copy that could not be taken or written is not an error: the next copy is the retry.
    }
    return blocked;
  }

  /**
   * A new world's first full save, tried until a full row exists (no give-up, backing off). A
   * capture can fail on a cold phone (the worker is still booting) and a lost one is silent, and
   * until a row exists every recovery copy is refused, so a reload would find no world at all.
   * After a few tries the owner gets a slip (never a blocking sheet). `immediate`: try at once (a
   * copy was refused for lack of a row).
   */
  function ensureFull(immediate = false) {
    if (!recoveryOptions || haveFull || disposed || discarded) return;
    if (fullLoop) {
      if (immediate) fullLoop.now();
      return;
    }
    const mine = bound;
    let stopped = false;
    let running = false;
    let handle: unknown = null;
    let tries = 0;
    const arm = (ms: number) => {
      if (handle !== null) clearTimer(handle);
      handle = setTimer(() => void attempt(), ms);
    };
    const loop = {
      stop() {
        stopped = true;
        if (handle !== null) clearTimer(handle);
        handle = null;
        if (fullLoop === loop) fullLoop = null;
      },
      now() {
        if (!stopped && !running) arm(0);
      },
    };
    async function attempt() {
      handle = null;
      if (stopped) return;
      if (writer.fenced) markFenced();
      if (haveFull || disposed || discarded || endedKnown || writer.fenced || bound !== mine) {
        loop.stop();
        return;
      }
      running = true;
      try {
        // Not while a Leave saves by itself, an error sheet waits for its Retry, or no run plays.
        if (!isHeld("finalize") && !isHeld("sheet") && isPlaying()) {
          tries++;
          await saveNow({ kind: "background", pause: false, background: true });
        }
      } catch {
        // a capture that could not be taken: the next try
      } finally {
        running = false;
      }
      if (stopped) return;
      if (haveFull) {
        loop.stop();
        return;
      }
      if (tries >= FIRST_SAVE_NOTICE_AFTER && state.notice === null) {
        set({ notice: SAVE_PENDING_NOTICE });
      }
      arm(Math.min(FIRST_SAVE_RETRY_MAX_MS, FIRST_SAVE_RETRY_MS * 2 ** Math.max(tries - 1, 0)));
    }
    fullLoop = loop;
    arm(immediate ? 0 : FIRST_SAVE_RETRY_MS);
  }

  /** How long the recent captures blocked the worker, ms, oldest first (at most `RECOVERY_COST_SAMPLES`). */
  const copyCosts: number[] = [];

  /**
   * The time from the start of one copy to the start of the next. A huge world's captures block the
   * worker longer, so they come further apart: the median of the recent ones, so one slow capture
   * (a GC pause) never pushes the next one away. Until there are a few, the base interval.
   */
  function recoveryInterval(): number {
    if (copyCosts.length < RECOVERY_COST_MIN_SAMPLES) return everyMs;
    const sorted = [...copyCosts].sort((a, b) => a - b);
    const typical = sorted[(sorted.length - 1) >> 1] ?? 0;
    return Math.min(RECOVERY_MAX_MS, Math.max(everyMs, typical * RECOVERY_COST_FACTOR));
  }

  /**
   * Nothing reached the device for `NOT_SAVED_NOTICE_AFTER_MS` while the world was played and
   * nothing held it: the owner is told (a slip, never a sheet). The next write that lands, or a copy
   * that finds the device holds the newest tick already, takes it away.
   */
  function notSavedCheck() {
    if (disposed || discarded || isHeld() || !isPlaying() || state.notice !== null) return;
    // The game is over: the world is saved as ended, nothing more is to be written.
    if (endedKnown || endedRun === bound.runId) return;
    // Dismissed: not again until a save has landed and then none came for as long again.
    if (notSavedDismissed) return;
    if (now() - safeAt >= NOT_SAVED_NOTICE_AFTER_MS) set({ notice: NOT_SAVED_NOTICE });
  }

  function scheduleRecovery(ms: number) {
    if (!recoveryOptions || disposed) return;
    recoveryTimer = setTimer(() => {
      recoveryTimer = null;
      void (async () => {
        const started = now();
        const blocked = await recoveryCopy();
        if (blocked !== null) {
          copyCosts.push(blocked);
          if (copyCosts.length > RECOVERY_COST_SAMPLES) copyCosts.shift();
        }
        notSavedCheck();
        // Armed only now, so two copies never overlap; what this one took is already waited.
        const took = Math.max(0, now() - started);
        scheduleRecovery(Math.max(Math.min(RECOVERY_REST_MS, everyMs), recoveryInterval() - took));
      })();
    }, ms);
  }

  function scheduleAutosave() {
    if (!recoveryOptions || disposed) return;
    autosaveTimer = setTimer(() => {
      autosaveTimer = null;
      void (async () => {
        try {
          const unchanged =
            lastSeen !== null &&
            lastCaptured !== null &&
            lastSeen.round === lastCaptured.round &&
            lastSeen.tick === lastCaptured.tick;
          // Only when play went on since the last full save (the clock only runs while playing).
          if (ready() && writes === 0 && !unchanged) {
            await saveNow({ kind: "background", pause: false, background: true });
          }
        } catch {
          // a failed capture is tried again at the next autosave
        }
        scheduleAutosave();
      })();
    }, autosaveMs);
  }

  scheduleRecovery(everyMs);
  scheduleAutosave();

  if (options.openNow) {
    const binding = bound;
    const settled = renew(binding).finally(() => {
      if (renewing === settled) renewing = null;
    });
    renewing = settled;
  }

  return {
    get info() {
      return info;
    },
    get writer() {
      return writer;
    },
    get boundWorldId() {
      return bound.worldId;
    },
    stamp,
    holdsRun: () => !disposed && !discarded && isHeld(),
    hosting() {
      try {
        return session.getSnapshot().isHost === true;
      } catch {
        return false;
      }
    },
    setInfo(next) {
      info = next;
      publish();
      // Nothing of the state changed, but the page reads the name again when it does.
      set({});
    },
    async saveUnplayed() {
      const { game } = options;
      const { setup, ...own } = info;
      if (!game || !pristine || disposed || setup === undefined || info.worldId === "") return;
      const revision = writer.nextRevision();
      await writer.save(createUnplayed(game, { ...own, setup, savedAt: now(), revision }));
    },
    runStarted,
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    roomCreated(sizeBytes) {
      if (sizeBytes === null) {
        pristine = true;
        haveFull = false; // a brand-new world has no row until its first save lands
      }
      publishSize(sizeBytes);
    },
    saveNow,
    saveDayEnd(opts = {}) {
      // Day end and game over: nobody waits, so the long limit, and a later answer still counts.
      // One per run at a time: a new run's day end never shares the last run's capture.
      if (dayEnd && dayEnd.runId === bound.runId) return dayEnd.promise;
      const mine = {
        runId: bound.runId,
        promise: saveNow({
          kind: "dayEnd",
          pause: false,
          ended: opts.ended ?? false,
          long: true,
          late: true,
        }).finally(() => {
          if (dayEnd === mine) dayEnd = null;
        }),
      };
      dayEnd = mine;
      return mine.promise;
    },
    onHidden() {
      if (disposed) return;
      holdWhile("hidden", true);
      // A Leave, Back to lobby or the move takes its own capture under its own hold.
      if (fin) return;
      pausedByCapture = true;
      // The capture's hold ends once it is taken: the world is in the capture, so the write goes
      // on in the background and a hanging disk never freezes the room.
      const captureTaken = acquire("capture");
      // A person may come back at once: 1 s, but a later answer is still written.
      void saveNow({ kind: "background", pause: true, late: true }, captureTaken)
        .catch(() => null)
        .finally(captureTaken);
    },
    onVisible() {
      holdWhile("hidden", false);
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
      const file = await newestFile();
      if (!file) return false;
      options.download?.(file);
      return true;
    },
    backupNow: async () => {
      // An autosave a bit early. Not while a Leave saves by itself, or an error sheet waits.
      if (isPlaying() && !isHeld("finalize") && !isHeld("sheet")) {
        await saveNow({ kind: "background", pause: false, background: true }).catch(() => null);
      }
      return newestFile();
    },
    leaveWithoutSaving,
    cancelFinalize,
    dismissNotice() {
      if (state.notice === NOT_SAVED_NOTICE) notSavedDismissed = true;
      if (state.notice !== null) set({ notice: null });
    },
    announceMove,
    dispose(opts = {}) {
      if (disposed) return;
      // A game over whose capture was lost, or is still on its way (Leave without saving, a page
      // that goes): the row is marked ended before the writer lets go. A late game-over capture
      // that still lands changes nothing: the store refuses a write to an ended row.
      if (gameOver && gameOver.runId === bound.runId && !gameOver.landed) gameOver.lost = true;
      markLostGameOver();
      disposed = true;
      if (leaveOfferTimer !== null) clearTimer(leaveOfferTimer);
      leaveOfferTimer = null;
      // No more copies or autosaves: the page's teardown capture is the last write.
      fullLoop?.stop();
      if (recoveryTimer !== null) clearTimer(recoveryTimer);
      if (autosaveTimer !== null) clearTimer(autosaveTimer);
      recoveryTimer = null;
      autosaveTimer = null;
      let handle: unknown;
      let land!: () => void;
      const landed = new Promise<void>((resolve) => {
        land = resolve;
      });
      let released = false;
      const release = () => {
        if (released) return;
        released = true;
        if (handle !== undefined) clearTimer(handle);
        lingering.delete(writer);
        land();
        void writer.settled().then(() => writer.release());
      };
      if (opts.immediate) {
        release();
        return;
      }
      // The teardown capture of a page that is closing answers within a second: let it be written.
      landing = land;
      // No capture on its way (a lobby, a run that never started): nothing to wait for.
      let pending = false;
      try {
        pending = session.teardownPending?.() === true;
      } catch {
        pending = false;
      }
      if (!pending) land();
      handle = setTimer(() => {
        land();
        release();
      }, lingerMs);
      lingering.set(writer, {
        cancel() {
          clearTimer(handle);
          lingering.delete(writer);
          land();
        },
        releaseNow: release,
        landed,
      });
    },
  };
}

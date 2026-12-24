/**
 * How the owner's page wires its world (2B) into one real-time session: the session options
 * (`onCapture`, `stampCapture`, `restore`, `onRunStart`, `fromSave`), the world controller each
 * run is bound to (a new world, Continue, Same-room recovery, a Recovered world) and the three
 * finalizations (Leave, Back to lobby, the move). No React and no browser globals beyond what is
 * injected: GameShell and the real-session lifecycle test use this same code.
 */
import { loadSave, type SaveFailureCode } from "@games/game";
import type { Json } from "@games/protocol";
import type { RealtimeCapture, RealtimeSessionOptions, RestoreOutcome } from "@games/realtime";
import { type MarkStorage, readWorldId } from "./room-mark";
import type { ExportFile } from "./save-file";
import type { AnySaveGame, SaveStore } from "./save-store";
import {
  awaitLingering,
  createWorldController,
  type FinalizeResult,
  inertWriter,
  MISSING_WORLD_NOTICE,
  type RecoveryOptions,
  type WorldController,
  type WorldInfo,
  type WorldSession,
} from "./world-controller";
import { infoOf, type WorldStart } from "./world-ops";
import { defaultWorldName } from "./worlds";

export const RECOVERED_NAME = "Recovered world";

/** The session as the wiring reads it: the controller's part and who owns the room. */
export interface WiringSession extends WorldSession {
  getSnapshot(): {
    roomMeta: Json | null;
    status: string;
    phase: string | null;
    code: string | null;
    me: string | null;
    fixedOwner: { creator: string } | null;
  };
  /** The next Start begins from this save, or null for a fresh world. False: not now, not here. */
  pickSave(envelope: unknown): boolean;
}

export interface WorldWiringOptions {
  saveGame: AnySaveGame;
  store: SaveStore;
  /** The page's session, once it exists (it is made with `sessionOptions`). */
  session(): WiringSession | null;
  /** The owner's name: a new world made here is called after it. */
  runName: string;
  /** The room is made from this world (new world, Continue, import, the move). */
  worldOp: WorldStart | null;
  /** Where the room's world key is read (`games:world:<game>:<code>`). */
  marks: MarkStorage;
  /** The page's own leave, without a save ("Leave without saving"). */
  leave(): Promise<void>;
  download?: (file: ExportFile) => void;
  /** A controller was adopted (the page shows it). */
  onController?(controller: WorldController): void;
  now?: () => number;
  newWorldId?: () => string;
  /** Test: the world controller's timers. */
  lingerMs?: number;
  /**
   * Recovery copy and autosave (2C): on for a `world` game (`{}` takes the defaults), off when
   * absent. A game whose state is small keeps saving at its moments only.
   */
  recovery?: RecoveryOptions | null;
  /**
   * How long a recovery waits in the world lock's line for an older document, ms (default 600): a
   * document that is going away lets go of its lock at once, a live second tab never does.
   */
  lockWaitMs?: number;
  /**
   * How long a recovery that finds no row waits for the old tab's last write before it opens (and
   * so fences) the world, ms (default 4000).
   */
  lateWriteMs?: number;
}

export type WorldSessionOptions = Pick<
  RealtimeSessionOptions,
  "onCapture" | "stampCapture" | "captureHeld" | "restore" | "onRunStart" | "fromSave"
>;

export interface WorldWiring {
  /** The world of the current run, or null (none yet, or the page went). */
  readonly controller: WorldController | null;
  /** What `createRealtimeSession` is made with. */
  readonly sessionOptions: WorldSessionOptions;
  /** The session exists: a room made from a world adopts it. */
  start(): void;
  /**
   * A Continue room reloaded in the lobby: the data of the save it will start from, for the
   * owner's lobby (the page was not made from the world, so nothing handed it over). Read only (no
   * lock, no claim). Null on a guest's page and when there is nothing usable.
   */
  lobbySave(): Promise<Json | null>;
  /**
   * The owner picks another world in the lobby (decision 293). The room stays as it is: this world
   * takes the place of the one before, which is let go, and the next Start is from it. False, with
   * the lock of `start` given back, when that cannot be now: outside the lobby, or not the owner.
   */
  pickWorld(start: WorldStart): boolean;
  /**
   * Back in the lobby after a round: the next Start goes on with the world that was just played,
   * from its save. Its data, for the lobby, or null when there is nothing to go on with (it ended, or
   * its save cannot be read): then a Start is a new world, unless another one is picked.
   */
  keepWorld(): Promise<Json | null>;
  /** The page goes. A teardown capture that comes later is still written (it lingers). */
  dispose(options?: { immediate?: boolean }): void;
}

/** What the world's own record says when a recovered room finds no usable row. */
const recoveredInfo = (worldId: string, now: number): WorldInfo => ({
  worldId,
  name: RECOVERED_NAME,
  createdAt: now,
});

export function createWorldWiring(options: WorldWiringOptions): WorldWiring {
  const { saveGame, store, worldOp } = options;
  const now = options.now ?? Date.now;
  const lockWaitMs = options.lockWaitMs ?? 600;
  const lateWriteMs = options.lateWriteMs ?? 4000;
  const newWorldId = options.newWorldId ?? (() => crypto.randomUUID());
  let cancelled = false;
  /** Goes up when the owner picks another world: a recovery that began before that adopts nothing. */
  let picks = 0;
  /** The controller of the current run, cleared when the page goes. */
  let controller: WorldController | null = null;
  /** This session's controller. Unlike `controller` it survives `dispose` (the teardown capture). */
  let owned: WorldController | null = null;

  /** A world of its own: new id, its own claim and lock. Null when it could not be opened. */
  const openNewWorld = async (name: string, generatorVersion: number | undefined) => {
    const worldId = newWorldId();
    try {
      const opened = await store.open(saveGame, worldId, { steal: true });
      if (!opened.ok) return null;
      if (cancelled) {
        opened.writer.release();
        return null;
      }
      return {
        writer: opened.writer,
        info: {
          worldId,
          name,
          createdAt: now(),
          ...(generatorVersion !== undefined && { generatorVersion }),
        },
      };
    } catch {
      return null;
    }
  };

  const adopt = (
    writer: WorldController["writer"],
    info: WorldInfo,
    extra: { openNow?: boolean; notice?: string } = {},
  ) => {
    const made = createWorldController({
      session: options.session() as WorldSession,
      writer,
      info,
      store,
      game: saveGame,
      ...extra,
      now,
      ...(options.download && { download: options.download }),
      ...(options.lingerMs !== undefined && { lingerMs: options.lingerMs }),
      ...(options.recovery && { recovery: options.recovery }),
      // A save error always offers "Leave without saving": the page's own leave, no save.
      leave: () => options.leave(),
      // A Start that is not this world (a fresh round after an ended or recovered one) saves
      // under a world of its own: new id, its own lock and claim, the same name.
      openWorld: () => openNewWorld(info.name, info.generatorVersion),
    });
    controller = made;
    owned = made;
    options.onController?.(made);
    return made;
  };

  /** The world of a recovery whose row was read as missing: the runtime may ask again (a late write). */
  let recovering: { worldId: string; writer: WorldController["writer"] } | null = null;

  /**
   * The room's own world when nobody played in it yet, for a page reloaded in the lobby: its name, as
   * the room was told. Such a world has no row, so there is none to wait for, and nothing to recover.
   */
  const unplayedName = (): string | null => {
    const snap = options.session()?.getSnapshot();
    const meta = snap?.roomMeta as { saveBytes?: unknown; name?: unknown } | null | undefined;
    if (snap?.phase !== "lobby" || meta?.saveBytes !== null) return null;
    return typeof meta.name === "string" && meta.name !== "" ? meta.name : null;
  };

  /** Reads the row of `worldId` with the writer this page holds. The writer is released on an error. */
  const readRow = async (
    worldId: string,
    writer: WorldController["writer"],
    first: boolean,
  ): Promise<RestoreOutcome> => {
    const pick = picks;
    let loaded: Awaited<ReturnType<SaveStore["load"]>>;
    try {
      loaded = await store.load(saveGame, worldId);
    } catch {
      if (first) writer.release();
      return loadError("unreadable");
    }
    // The page went during the read, or another world was picked: no controller is adopted for it,
    // its lock goes back.
    if (cancelled || pick !== picks) {
      if (first) writer.release();
      return loadError("unreadable");
    }
    if (!loaded.ok) {
      // Only a row that is not there starts from the room's copy. A row the page could not read
      // is never replaced: no writer is adopted, so nothing of this page can overwrite it.
      if (loaded.code === "missing") {
        if (first) {
          const name = unplayedName();
          const made = adopt(writer, {
            ...recoveredInfo(worldId, now()),
            ...(name !== null && { name }),
          });
          // The first round of a world nobody played in is that world, not one more.
          if (name !== null) made.roomCreated(null);
          recovering = { worldId, writer };
        }
        return { status: "missing" };
      }
      if (first) writer.release();
      return loadError(loadErrorKind(loaded.code));
    }
    // The runtime would fall back to the room's copy for a row the game cannot load: ask first.
    const playable = loadSave(saveGame, loaded.envelope);
    if (!playable.ok) {
      if (first) writer.release();
      return loadError(loadErrorKind(playable.code));
    }
    const { envelope } = loaded;
    const info = infoOf(envelope);
    // Read before the controller is there: it is what the room was told about the world.
    const lobby = options.session()?.getSnapshot().phase === "lobby";
    // A later read found the row (a write that was late): the world is the saved one, not "Recovered".
    if (first) adopt(writer, info);
    else controller?.setInfo(info);
    if (envelope.unplayed) {
      // Only its name and settings are there. In the lobby its first round is still to come; a round
      // that runs already goes on from the room's copy, saved under it.
      if (lobby) controller?.roomCreated(null);
      return { status: "missing" };
    }
    return { status: "save", envelope };
  };

  /**
   * No row yet: the old tab's last write may still be on its way, and `open` fences that tab (its
   * claim is replaced), so a write that comes later is refused and no re-read could ever find it.
   * So the row is waited for first, before anything is opened or fenced: up to `lateWriteMs`,
   * looking every 100 ms. A row that is there (the normal case) costs one read. A world nobody played
   * in has none to wait for, but the page may hear that a moment after this began.
   */
  const awaitLateRow = async (worldId: string, gone: () => boolean) => {
    const end = Date.now() + lateWriteMs;
    const over = () => gone() || unplayedName() !== null;
    try {
      while (!over() && (await store.get(saveGame.id, worldId)) === null) {
        if (Date.now() >= end) return;
        await new Promise<void>((resolve) => setTimeout(resolve, 100));
      }
    } catch {
      // unreadable: `open` and the read after it say so
    }
  };

  /**
   * Same-room recovery (d118): this page is the owner of a room whose world key is on file. The
   * old page's last write is waited for first: this page's own old document (its linger), or an
   * older tab or document that holds the world's lock (it lets go on its own, or after
   * `lockWaitMs` the lock is stolen).
   */
  const recover = async (worldId: string): Promise<RestoreOutcome> => {
    const pick = picks;
    const gone = () => cancelled || pick !== picks;
    const lingers = awaitLingering(saveGame.id, worldId);
    if (lingers) await lingers;
    // A page that went during a wait opens nothing: `open` claims the world and so fences the tab
    // that plays it now. Nor does one whose owner picked another world meanwhile.
    if (gone()) return loadError("unreadable");
    await awaitLateRow(worldId, gone);
    if (gone()) return loadError("unreadable");
    let opened: Awaited<ReturnType<SaveStore["open"]>>;
    try {
      opened = await store.open(saveGame, worldId, { steal: true, waitMs: lockWaitMs });
    } catch {
      return loadError("unreadable");
    }
    if (!opened.ok) return loadError(opened.code === "newer" ? "newer" : "unreadable");
    if (gone()) {
      opened.writer.release();
      return loadError("unreadable");
    }
    return readRow(worldId, opened.writer, true);
  };

  const isOwner = (snap: ReturnType<WiringSession["getSnapshot"]>) =>
    snap.fixedOwner !== null && snap.fixedOwner.creator === snap.me;

  /**
   * A run on the owner's page that has no world: the load of its room's world failed (the row is
   * left alone, no writer was taken), or the room's world key is not on file. Saving it under an
   * old key would hide it behind another world, and a reconnect would recover that world over
   * it: it gets a world of its own at once (an inert writer until it is open, so a capture taken
   * meanwhile waits for it or shows the save error), and the world key follows (RoomMark reads
   * the controller's `boundWorldId`; null, while it has none, removes the key).
   */
  const startFreshWorld = (notice?: string, knownOwner = false) => {
    const current = options.session();
    if (!current || controller || cancelled) return;
    if (!knownOwner && !isOwner(current.getSnapshot())) return;
    const name = notice ? RECOVERED_NAME : defaultWorldName(options.runName);
    adopt(
      inertWriter(saveGame.id),
      { worldId: "", name, createdAt: now() },
      { openNow: true, ...(notice && { notice }) },
    );
  };

  /**
   * `running`: the runtime's `load`, asked only when this page became host of a running round as
   * the room's fixed owner. The snapshot does not know that yet (its phase is still null then), so
   * the call says it, not the snapshot. `loadForStart` is asked in the lobby.
   */
  const loadWorld = (running: boolean): Promise<RestoreOutcome> | null => {
    const current = options.session();
    // The runtime asks again after a read that found no row: the same writer reads it once more.
    if (controller && recovering && running && !cancelled) {
      return readRow(recovering.worldId, recovering.writer, false);
    }
    if (controller || !current) return null;
    const snap = current.getSnapshot();
    if (snap.code === null) return null;
    const owner = running || isOwner(snap);
    const worldId = readWorldId(options.marks, saveGame.id, snap.code, owner);
    if (worldId !== null) return recover(worldId);
    // The owner resumes a running round of a game with saves, and this browser has no world key
    // for the room (cleared storage, another tab's close before 2B's fix): the round goes on
    // from the room's copy, which holds the whole world, saved as a new world, and the owner is
    // told so. Never an unsaved run with nothing said.
    if (running) startFreshWorld(MISSING_WORLD_NOTICE, true);
    return null;
  };

  const sessionOptions: WorldSessionOptions = {
    // The controller of this session, not `controller`: the answer of the worker to `destroy`
    // comes after the page went, and its write goes on (it lingers).
    onCapture: (capture: RealtimeCapture) => owned?.onTeardown(capture),
    // The run binding of this moment: the runtime reads it at a capture's trigger.
    stampCapture: () => owned?.stamp() ?? null,
    // One owner for the capture pause: the controller's holds (it resumes when the last ends).
    captureHeld: () => owned?.holdsRun() ?? false,
    restore: { load: () => loadWorld(true), loadForStart: () => loadWorld(false) },
    onRunStart: (event: { usedSave: boolean; round: number }) => {
      if (controller) void controller.runStarted(event);
      else if (!event.usedSave) startFreshWorld();
    },
    ...(worldOp?.envelope && { fromSave: worldOp.envelope }),
  };

  return {
    get controller() {
      return controller;
    },
    sessionOptions,
    start() {
      if (worldOp && !controller) adopt(worldOp.writer, worldOp.info);
    },
    async lobbySave() {
      const snap = options.session()?.getSnapshot();
      if (cancelled || !snap || snap.code === null || !isOwner(snap)) return null;
      const worldId = readWorldId(options.marks, saveGame.id, snap.code, true);
      if (worldId === null) return null;
      try {
        // An ended world is not started from again: nothing to pick from.
        const loaded = await store.load(saveGame, worldId, { refuseEnded: true });
        return loaded.ok ? loaded.data : null;
      } catch {
        return null;
      }
    },
    pickWorld(start) {
      const taken = !cancelled && options.session()?.pickSave(start.envelope) === true;
      if (!taken) {
        start.writer.release();
        return false;
      }
      picks++;
      recovering = null;
      // Nothing of the world before is still to come: in the lobby its last save is written. What
      // still runs is waited for before its lock goes back.
      controller?.dispose({ immediate: true });
      adopt(start.writer, start.info).roomCreated(start.sizeBytes);
      return true;
    },
    async keepWorld() {
      const mine = controller;
      const pick = picks;
      const worldId = mine?.boundWorldId;
      if (!mine || !worldId) return null;
      try {
        await mine.writer.settled();
        const loaded = await store.load(saveGame, worldId, { refuseEnded: true });
        // The page went, a round began or another world was picked while it was read.
        if (cancelled || pick !== picks || controller !== mine || !loaded.ok) return null;
        if (loaded.envelope.unplayed) return null;
        return options.session()?.pickSave(loaded.envelope) ? loaded.data : null;
      } catch {
        return null;
      }
    },
    dispose(opts = {}) {
      cancelled = true;
      // The teardown capture of `destroy` answers within a second; the world's lock waits for it.
      controller?.dispose(opts);
      controller = null;
    },
  };
}

// -- the finalizations (2B "Final capture", "The move") --------------------------------------

/** Leave: the owner of a world saves first, then the page's leave. */
export function finalizeLeave(
  owner: WorldController,
  proceed: () => Promise<void>,
): Promise<FinalizeResult> {
  return owner.finalize({
    phase: "leave",
    kind: "leave",
    canDiscard: true,
    onProceedError: "release",
    proceed,
  });
}

/** Back to lobby: save first, then the session's `backToLobby`. */
export function finalizeBackToLobby(
  owner: WorldController,
  proceed: () => Promise<void>,
): Promise<FinalizeResult> {
  return owner.finalize({
    phase: "finish",
    kind: "leave",
    canDiscard: true,
    onProceedError: "cancel",
    proceed,
  });
}

/**
 * The move: stop play, wait for the write, then `steps` (close the old room, write the handoff)
 * with the world the save went to. `worldId` is that world, or null when the move did not finish.
 * The world is read once the save settled, never before: a world still opening when the move was
 * tapped is the one the handoff carries. With no world at all the move does not go on (the save
 * error stays up: the finalization shows it for a run with no world).
 */
export async function finalizeMove(
  owner: WorldController,
  steps: (worldId: string) => Promise<void>,
): Promise<{ result: FinalizeResult; worldId: string | null }> {
  let worldId: string | null = null;
  const result = await owner.finalize({
    phase: "move",
    kind: "release",
    stopOnFenced: true,
    canDiscard: false,
    onProceedError: "cancel",
    proceed: () => {
      const bound = owner.boundWorldId;
      if (bound === null || bound === "") throw new Error("The world could not be saved.");
      worldId = bound;
      return steps(bound);
    },
  });
  return { result, worldId: result === "done" ? worldId : null };
}

// -- load errors ---------------------------------------------------------------------------

/** Why Same-room recovery could not read the world's row (never "play on from the room's copy"). */
type LoadErrorKind = "newer" | "unreadable" | "damaged";

const LOAD_ERROR_TEXT: Record<LoadErrorKind, string> = {
  newer: "This world was saved by a newer version. Update the page.",
  unreadable: "The saved world could not be read. Try again.",
  damaged: "The saved world is damaged.",
};

/**
 * The load's answer for a row the page could not use. A `RestoreOutcome` kind of its own, so the
 * runtime shows the load error (Retry, Leave) instead of installing the room's copy over the row.
 */
function loadError(kind: LoadErrorKind): RestoreOutcome {
  return { status: "error", kind, message: LOAD_ERROR_TEXT[kind] };
}

function loadErrorKind(
  code: SaveFailureCode | "missing" | "tooLarge" | "locked" | "unavailable",
): LoadErrorKind {
  if (code === "newer") return "newer";
  return code === "unavailable" || code === "locked" ? "unreadable" : "damaged";
}

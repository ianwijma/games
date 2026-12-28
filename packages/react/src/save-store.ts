/**
 * The save store (2B spec "Save store", "Write order", "Design pass: Save storage"): the owner's
 * device keeps every world in IndexedDB `games-saves`. One row per world (its latest save), one
 * `claims` row per world that fences older writers, a Web Lock for the visible "open in another
 * tab" check, and a write queue per world.
 *
 *   store.open(game, worldId)      lock first, claim after -> a `WorldWriter`
 *   writer.save(envelope)          queue; resolves with Written / Final / Stale / Fenced / Failed
 *   store.list(gameId)             the Continue list; never unpacks a body
 *   store.load(game, worldId)      read, unpack and `loadSave` (every load is validated)
 *
 * No React in here: the shell wires it. Every browser dependency (IndexedDB, locks, clock, gzip,
 * `storage.persist`) can be injected, so the tests run it on `fake-indexeddb`.
 */

import {
  isCleanJson,
  type LoadedSave,
  type LoadOptions,
  loadSave,
  readMeta,
  SAVE_FORMAT,
  SAVE_LIMITS,
  SAVE_MESSAGES,
  type SaveEnvelope,
  type SaveFailure,
  type SaveFailureCode,
  type SaveGame,
  type SaveKind,
  type SaveMeta,
  validateEnvelope,
} from "@games/game";
import type { Clock } from "@games/relay-core";
import { gunzipBytes, gzipBytes, hasGzip } from "./gzip";

export const DB_NAME = "games-saves";
export const DB_VERSION = 1;
/** A write (or `markEnded`) that has not settled this long after it began counts as Failed. */
export const WRITE_TIMEOUT_MS = 10_000;
/** A Failed write is tried once more after this long. */
export const RETRY_DELAY_MS = 1_000;

export const LOCKED_MESSAGE = "This world is open in another tab.";
export const FENCED_MESSAGE = "This world is now saved in another tab. This tab no longer saves.";

export type StoreFailureCode = SaveFailureCode | "missing" | "tooLarge" | "locked" | "unavailable";

export interface StoreFailure {
  ok: false;
  code: StoreFailureCode;
  /** Text for the player. */
  message: string;
}

export const STORE_MESSAGES: Record<StoreFailureCode, string> = {
  ...SAVE_MESSAGES,
  missing: "This world was not found on this device",
  tooLarge: "This file is too large",
  locked: LOCKED_MESSAGE,
  unavailable: "Saving is not available in this browser",
};

const failure = (code: StoreFailureCode): StoreFailure => ({
  ok: false,
  code,
  message: STORE_MESSAGES[code],
});

/** One stored row: the envelope's list columns plus the encoded `{ run, data, kept }`. */
export interface SaveRow {
  gameId: string;
  worldId: string;
  format: 1;
  name: string;
  gameVersion: number;
  generatorVersion?: number;
  createdAt: number;
  savedAt: number;
  kind: SaveKind;
  ended: boolean;
  revision: number;
  meta: SaveMeta;
  /** The stored `body` length in bytes. */
  sizeBytes: number;
  enc: "gzip" | "json";
  body: Uint8Array;
  /** The run that wrote it (the page and its run), so `markEnded` ends only that run's row. */
  stamp?: string;
  /** Nobody played in it yet: only its name and its settings are there. */
  unplayed?: true;
}

/** A row without its body: what the Continue list shows. */
export type SaveListEntry = Omit<SaveRow, "body">;

export type WriteStatus = "written" | "final" | "stale" | "fenced" | "failed";

export interface WriteResult {
  status: WriteStatus;
  /** The revision of the capture this result is about. */
  revision: number;
  /** `written`: the stored body length. */
  sizeBytes?: number;
  /** `failed`: why. */
  error?: string;
  /** `final` after a failed write of an ended capture: the old row was marked ended instead. */
  markedEnded?: boolean;
}

/** The part of `navigator.locks` the store uses. */
export interface WorldLocks {
  request(
    name: string,
    options: { ifAvailable?: boolean; steal?: boolean; signal?: AbortSignal },
    callback: (lock: unknown) => Promise<unknown> | unknown,
  ): Promise<unknown>;
}

export interface SaveStoreOptions {
  /** Default `indexedDB`. */
  idb?: IDBFactory;
  /** Default `navigator.locks`; `null` skips the visible check (the generation still protects). */
  locks?: WorldLocks | null;
  /** Default `navigator.storage`; `persist()` is asked once, on the first save. */
  storage?: { persist?: () => Promise<boolean> } | null;
  /** Timers for the retry and the write timeout. Default: the system's. */
  clock?: Pick<Clock, "setTimer" | "clearTimer">;
  /** Compress bodies with gzip. Default: when `CompressionStream` exists. */
  gzip?: boolean;
  writeTimeoutMs?: number;
  retryDelayMs?: number;
}

/** What a game's saves are loaded against (any state type). */
// biome-ignore lint/suspicious/noExplicitAny: the store holds worlds of every game
export type AnySaveGame = SaveGame<any>;

export interface WorldWriter {
  readonly gameId: string;
  readonly worldId: string;
  /** The writer generation this page holds. */
  readonly gen: number;
  /** True once a newer claim fenced this writer. It writes nothing any more. */
  readonly fenced: boolean;
  /** True when another page stole the Web Lock (same-room recovery). */
  readonly lockLost: boolean;
  /** The next `revision` for a capture of this writer (the claim's revision + 1, + 2, ...). */
  nextRevision(): number;
  /**
   * Queues a capture. One write runs and at most one capture waits; a newer capture replaces the
   * waiting one (both promises then resolve with the newer one's result). A Failed write is tried
   * once more after 1 s unless `auto` is false (the Retry button).
   */
  save(envelope: SaveEnvelope, options?: { auto?: boolean; stamp?: string }): Promise<WriteResult>;
  /** Writes the newest Failed capture again, one attempt. `stale` when there is none. */
  retry(): Promise<WriteResult>;
  /** The newest `revision` handed out so far (what a recovery copy built on, see `saveRecovery`). */
  currentRevision(): number;
  /**
   * Writes a recovery copy (2C, "Recovery copy"): the world as it is now, on top of the stored full
   * save. Its `revision` is `currentRevision()` at the capture. It never replaces the full save: it
   * is a row of its own, written only while the stored full save still has that revision (one
   * transaction), dropped by the next full save that lands, and never queued behind or in front of
   * one: while a full save runs or waits it is `stale` at once. It never retries and never shows an
   * error: the next copy is the retry. At most one is written at a time; a newer one replaces the
   * waiting one.
   */
  saveRecovery(envelope: SaveEnvelope, options?: { stamp?: string }): Promise<WriteResult>;
  /** The newest capture whose write ended Failed, for "Export backup". */
  failedCapture(): SaveEnvelope | null;
  /**
   * The world is lost but its game-over capture never came (2C): marks the stored row ended
   * (nothing else changed, the recovery copy dropped), after the writes queued before it, so
   * Continue refuses it. Only for `expected.worldId` (this writer's world) and only when the
   * stored row, or the recovery copy on it, was written by the run `expected.stamp` names (the
   * `stamp` given to `save`/`saveRecovery`); anything else is `stale` and left as it is. `final`
   * once marked; from then on nothing that is not ended is written.
   */
  markEnded(expected: { worldId: string; stamp: string }): Promise<WriteResult>;
  /** Resolves when the running write and the waiting capture have settled. */
  settled(): Promise<void>;
  /** "Leave without saving": empties the queue so no later retry writes the capture. */
  discard(): void;
  /** Stops the writer and gives the lock back (the room is gone, or the page leaves the world). */
  release(): void;
}

export interface OpenedWorld {
  ok: true;
  writer: WorldWriter;
  /** The stored row's revision at the claim (0 when there is none). */
  revision: number;
}

export interface SaveStore {
  /** One `readwrite` transaction: `gen` + 1 of the world, and the row's revision (0 when absent). */
  claim(gameId: string, worldId: string): Promise<{ gen: number; revision: number }>;
  /**
   * Opens a world for writing. Lock first, claim after: a refused lock claims nothing and fences
   * no one. `steal` is for same-room recovery; the default asks `ifAvailable`. `waitMs` with
   * `steal`: the lock is first asked for in the line (up to `waitMs`), so an older document that is
   * still writing its last save (a reload) lets go on its own and is never fenced mid-write; only
   * when it does not, the lock is stolen.
   */
  open(
    game: AnySaveGame,
    worldId: string,
    options?: { steal?: boolean; waitMs?: number },
  ): Promise<OpenedWorld | StoreFailure>;
  /** The device's worlds of one game, newest save first. Bodies stay packed. */
  list(gameId: string): Promise<SaveListEntry[]>;
  get(gameId: string, worldId: string): Promise<SaveRow | null>;
  /** The stored envelope of a world, unpacked and shape-checked, no game code run (for export). */
  readEnvelope(
    gameId: string,
    worldId: string,
  ): Promise<{ ok: true; envelope: SaveEnvelope } | StoreFailure>;
  /**
   * `readEnvelope`, with the recovery copy on top when it builds on exactly the stored full save
   * (merged the way `load` does). For export: after a crash the file holds the newest state. With
   * `game`, a copy the game refuses (`loadSave`, as `load` checks it) is skipped for the full save.
   */
  readNewest(
    gameId: string,
    worldId: string,
    game?: AnySaveGame,
  ): Promise<{ ok: true; envelope: SaveEnvelope } | StoreFailure>;
  /** Reads, unpacks and validates a world with `loadSave`. Every load goes through here. */
  load<State>(
    game: SaveGame<State>,
    worldId: string,
    options?: LoadOptions,
  ): Promise<LoadedSave<State> | StoreFailure>;
  /** Deletes a world and its claim. A writer of it is fenced from then on. */
  delete(gameId: string, worldId: string): Promise<void>;
  /** Closes the connection. */
  close(): void;
}

const key = (gameId: string, worldId: string): [string, string] => [gameId, worldId];

/**
 * The recovery copy of a world (2C): a row of the same store under a key of its own. It has no
 * `savedAt` (it has `at`), so the list's index never holds it, and `list` never shows it.
 */
const recoveryKey = (gameId: string, worldId: string): [string, string] => [
  gameId,
  `${worldId}#recovery`,
];

/** What a recovery row stores of the envelope besides its body. */
type RecoveryHeader = Omit<SaveEnvelope, "run" | "data" | "kept" | "setup" | "unplayed">;

/** One recovery row: the envelope's header and body, and the full save it builds on. */
interface RecoveryRow {
  gameId: string;
  /** `${worldId}#recovery`. */
  worldId: string;
  /** The `revision` the stored full save had when the copy was made; the copy is valid only while it still has it. */
  base: number;
  /** When it was taken (ms). */
  at: number;
  header: RecoveryHeader;
  sizeBytes: number;
  enc: "gzip" | "json";
  body: Uint8Array;
  /** The run that wrote it, as on `SaveRow`: a run whose only writes were copies may mark the row. */
  stamp?: string;
}
const lockName = (gameId: string, worldId: string) => `games-world:${gameId}:${worldId}`;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** A byte array, also one made in another realm (a test's jsdom window against Node's IndexedDB). */
const isBytes = (v: unknown): v is Uint8Array =>
  v instanceof Uint8Array || Object.prototype.toString.call(v) === "[object Uint8Array]";

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder("utf-8", { fatal: true });

const errorText = (error: unknown) =>
  error instanceof Error && error.message ? error.message : String(error);

/** The list columns of a row, or null when the row is not one of ours. */
function rowEntry(raw: unknown): SaveListEntry | null {
  if (!isRecord(raw)) return null;
  const meta = readMeta(raw.meta);
  const kind = ["dayEnd", "leave", "background", "release", "linkLost"].includes(
    raw.kind as string,
  );
  if (
    typeof raw.gameId !== "string" ||
    typeof raw.worldId !== "string" ||
    typeof raw.name !== "string" ||
    typeof raw.gameVersion !== "number" ||
    typeof raw.createdAt !== "number" ||
    typeof raw.savedAt !== "number" ||
    typeof raw.ended !== "boolean" ||
    typeof raw.revision !== "number" ||
    typeof raw.sizeBytes !== "number" ||
    (raw.enc !== "gzip" && raw.enc !== "json") ||
    !kind ||
    meta === null
  ) {
    return null;
  }
  return {
    gameId: raw.gameId,
    worldId: raw.worldId,
    format: SAVE_FORMAT,
    name: raw.name,
    gameVersion: raw.gameVersion,
    ...(typeof raw.generatorVersion === "number" && { generatorVersion: raw.generatorVersion }),
    createdAt: raw.createdAt,
    savedAt: raw.savedAt,
    kind: raw.kind as SaveKind,
    ended: raw.ended,
    revision: raw.revision,
    meta,
    sizeBytes: raw.sizeBytes,
    enc: raw.enc,
    ...(raw.unplayed === true && { unplayed: true }),
  };
}

/** What a transaction decided. */
type TxVerdict = "written" | "final" | "stale" | "fenced";

export function createSaveStore(options: SaveStoreOptions = {}): SaveStore {
  const clock = options.clock ?? {
    setTimer: (fn: () => void, ms: number) => setTimeout(fn, ms),
    clearTimer: (handle: unknown) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  };
  const writeTimeoutMs = options.writeTimeoutMs ?? WRITE_TIMEOUT_MS;
  const retryDelayMs = options.retryDelayMs ?? RETRY_DELAY_MS;
  const useGzip = options.gzip ?? hasGzip();
  const factory = (): IDBFactory => {
    const f = options.idb ?? (typeof indexedDB !== "undefined" ? indexedDB : undefined);
    if (!f) throw new Error("IndexedDB is not available");
    return f;
  };
  const locks: WorldLocks | null =
    options.locks !== undefined
      ? options.locks
      : typeof navigator !== "undefined" && navigator.locks
        ? (navigator.locks as unknown as WorldLocks)
        : null;
  const storageManager =
    options.storage !== undefined
      ? options.storage
      : typeof navigator !== "undefined"
        ? navigator.storage
        : null;

  const delay = (ms: number) => new Promise<void>((resolve) => clock.setTimer(resolve, ms));
  const withTimeout = <T>(promise: Promise<T>, ms: number): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const handle = clock.setTimer(() => reject(new Error("The write timed out")), ms);
      promise.then(
        (v) => {
          clock.clearTimer(handle);
          resolve(v);
        },
        (e) => {
          clock.clearTimer(handle);
          reject(e);
        },
      );
    });

  // -- the connection ---------------------------------------------------------------------

  let connection: Promise<IDBDatabase> | null = null;
  let closed = false;

  function db(): Promise<IDBDatabase> {
    if (connection) return connection;
    const opened = new Promise<IDBDatabase>((resolve, reject) => {
      let request: IDBOpenDBRequest;
      try {
        request = factory().open(DB_NAME, DB_VERSION);
      } catch (error) {
        reject(error);
        return;
      }
      let gaveUp = false;
      let blockedTimer: unknown;
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains("saves")) {
          const saves = database.createObjectStore("saves", { keyPath: ["gameId", "worldId"] });
          saves.createIndex("gameId", "gameId");
          saves.createIndex("gameSavedAt", ["gameId", "savedAt"]);
        }
        if (!database.objectStoreNames.contains("claims")) database.createObjectStore("claims");
      };
      // An open that stays blocked by another tab's old connection is a Failed write.
      request.onblocked = () => {
        blockedTimer ??= clock.setTimer(() => {
          gaveUp = true;
          reject(new Error("The save database is blocked by another tab"));
        }, writeTimeoutMs);
      };
      request.onerror = () =>
        reject(request.error ?? new Error("Could not open the save database"));
      request.onsuccess = () => {
        if (blockedTimer !== undefined) clock.clearTimer(blockedTimer);
        const database = request.result;
        if (gaveUp || closed) {
          database.close();
          return;
        }
        // A schema upgrade in another tab: step aside, the next call reopens.
        database.onversionchange = () => {
          database.close();
          if (connection === opened) connection = null;
        };
        database.onclose = () => {
          if (connection === opened) connection = null;
        };
        resolve(database);
      };
    });
    connection = opened;
    opened.catch(() => {
      if (connection === opened) connection = null;
    });
    return opened;
  }

  /** Runs `body` in one transaction; resolves with what `done` was given once it committed. */
  function transact<T>(
    database: IDBDatabase,
    stores: string[],
    mode: IDBTransactionMode,
    body: (tx: IDBTransaction, done: (value: T) => void) => void,
    initial: T,
  ): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      let tx: IDBTransaction;
      try {
        tx = database.transaction(stores, mode);
      } catch (error) {
        reject(error);
        return;
      }
      let result = initial;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error ?? new Error("The transaction was aborted"));
      tx.onerror = () => {};
      try {
        body(tx, (value) => {
          result = value;
        });
      } catch (error) {
        try {
          tx.abort();
        } catch {
          // already finished
        }
        reject(error);
      }
    });
  }

  const get = <T>(
    store: IDBObjectStore | IDBIndex,
    query: IDBValidKey | IDBKeyRange,
    then: (v: T) => void,
  ) => {
    const request = store.get(query);
    request.onsuccess = () => then(request.result as T);
  };

  // -- claims -----------------------------------------------------------------------------

  async function claim(
    gameId: string,
    worldId: string,
  ): Promise<{ gen: number; revision: number }> {
    const database = await db();
    return transact(
      database,
      ["saves", "claims"],
      "readwrite",
      (tx, done) => {
        const claims = tx.objectStore("claims");
        const saves = tx.objectStore("saves");
        get<{ gen?: unknown } | undefined>(claims, key(gameId, worldId), (old) => {
          const before = typeof old?.gen === "number" ? old.gen : 0;
          get<{ revision?: unknown } | undefined>(saves, key(gameId, worldId), (row) => {
            const gen = before + 1;
            claims.put({ gen }, key(gameId, worldId));
            done({ gen, revision: typeof row?.revision === "number" ? row.revision : 0 });
          });
        });
      },
      { gen: 0, revision: 0 },
    );
  }

  // -- locks ------------------------------------------------------------------------------

  /**
   * Waits in the lock's line for up to `waitMs`: the lock, or null when the holder did not let go
   * in time (the caller then steals). A lock stolen after it was granted calls `onLost`.
   */
  function waitForLock(
    manager: WorldLocks,
    name: string,
    waitMs: number,
    onLost: () => void,
  ): Promise<{ release(): void } | null> {
    return new Promise((resolve) => {
      let granted = false;
      const controller = typeof AbortController === "undefined" ? null : new AbortController();
      const timer = clock.setTimer(() => {
        if (!granted) {
          if (controller) controller.abort();
          else resolve(null);
        }
      }, waitMs);
      try {
        manager
          .request(name, controller ? { signal: controller.signal } : {}, () => {
            granted = true;
            clock.clearTimer(timer);
            return new Promise<void>((release) => resolve({ release: () => release() }));
          })
          .catch(() => {
            clock.clearTimer(timer);
            // Not granted: the wait ran out. Granted: another page stole it.
            if (granted) onLost();
            else resolve(null);
          });
      } catch {
        clock.clearTimer(timer);
        resolve(null);
      }
    });
  }

  /** Holds the Web Lock until `release`; null when it is taken (`ifAvailable`) or unsupported. */
  function acquireLock(
    name: string,
    mode: "ifAvailable" | "steal",
    onLost: () => void,
    waitMs = 0,
  ): Promise<{ release(): void } | null> {
    const manager = locks;
    if (!manager) return Promise.resolve({ release() {} });
    if (mode === "steal" && waitMs > 0) {
      return waitForLock(manager, name, waitMs, onLost).then(
        (waited) => waited ?? acquireLock(name, mode, onLost),
      );
    }
    return new Promise((resolve) => {
      try {
        manager
          .request(name, mode === "steal" ? { steal: true } : { ifAvailable: true }, (lock) => {
            if (lock === null) {
              resolve(null);
              return undefined;
            }
            return new Promise<void>((release) => resolve({ release: () => release() }));
          })
          .catch(() => {
            // A stolen lock rejects with AbortError; a manager that fails counts as "no lock".
            onLost();
            resolve({ release() {} });
          });
      } catch {
        resolve({ release() {} });
      }
    });
  }

  // -- encoding ---------------------------------------------------------------------------

  async function encode(
    envelope: SaveEnvelope,
  ): Promise<{ enc: "gzip" | "json"; body: Uint8Array }> {
    const json = JSON.stringify({
      run: envelope.run,
      data: envelope.data,
      ...(envelope.kept !== undefined && { kept: envelope.kept }),
      ...(envelope.setup !== undefined && { setup: envelope.setup }),
    });
    const bytes = textEncoder.encode(json);
    if (bytes.length > SAVE_LIMITS.unpackedBytes) throw new Error("The save is too large");
    if (useGzip) return { enc: "gzip", body: await gzipBytes(bytes) };
    return { enc: "json", body: bytes };
  }

  async function decode(row: SaveListEntry & { body: Uint8Array }): Promise<unknown> {
    if (!isBytes(row.body) || row.body.byteLength !== row.sizeBytes) {
      throw new Error("The stored body does not match its size");
    }
    const bytes =
      row.enc === "gzip" ? await gunzipBytes(row.body, SAVE_LIMITS.unpackedBytes) : row.body;
    return JSON.parse(textDecoder.decode(bytes));
  }

  // -- reading ----------------------------------------------------------------------------

  async function getRow(gameId: string, worldId: string): Promise<SaveRow | null> {
    const database = await db();
    const raw = await transact<unknown>(
      database,
      ["saves"],
      "readonly",
      (tx, done) => get(tx.objectStore("saves"), key(gameId, worldId), done),
      undefined,
    );
    if (raw === undefined) return null;
    const entry = rowEntry(raw);
    if (!entry || entry.gameId !== gameId || entry.worldId !== worldId) return null;
    const body = (raw as { body?: unknown }).body;
    if (!isBytes(body)) return null;
    return { ...entry, body };
  }

  async function readEnvelope(
    gameId: string,
    worldId: string,
  ): Promise<{ ok: true; envelope: SaveEnvelope } | StoreFailure> {
    let row: SaveRow | null;
    try {
      row = await getRow(gameId, worldId);
    } catch {
      return failure("unavailable");
    }
    if (!row) return failure("missing");
    try {
      const body = await decode(row);
      if (!isRecord(body) || !isCleanJson(body)) return failure("invalid");
      const checked = validateEnvelope(
        {
          format: row.format,
          gameId: row.gameId,
          worldId: row.worldId,
          name: row.name,
          gameVersion: row.gameVersion,
          ...(row.generatorVersion !== undefined && { generatorVersion: row.generatorVersion }),
          createdAt: row.createdAt,
          savedAt: row.savedAt,
          kind: row.kind,
          ended: row.ended,
          revision: row.revision,
          meta: row.meta,
          run: body.run,
          data: body.data,
          ...(body.kept !== undefined && { kept: body.kept }),
          ...(body.setup !== undefined && { setup: body.setup }),
          ...(row.unplayed && { unplayed: true }),
        },
        { gameId },
      );
      if (!checked.ok) return { ok: false, code: checked.code, message: checked.message };
      return checked;
    } catch {
      return failure("invalid");
    }
  }

  /**
   * The recovery copy of a world as an envelope, or null: none stored, it builds on another
   * revision than `base` (a newer full save landed, or an older one is stored), it cannot be read,
   * or it is not a valid envelope. Never throws: a copy that is not usable is no copy, and the
   * caller goes on with the full save.
   */
  async function readRecovery(
    gameId: string,
    worldId: string,
    base: number,
  ): Promise<SaveEnvelope | null> {
    try {
      const database = await db();
      const raw = await transact<unknown>(
        database,
        ["saves"],
        "readonly",
        (tx, done) => get(tx.objectStore("saves"), recoveryKey(gameId, worldId), done),
        undefined,
      );
      if (!isRecord(raw) || raw.gameId !== gameId || raw.base !== base) return null;
      const { header, body: stored, enc, sizeBytes } = raw;
      if (
        !isRecord(header) ||
        !isBytes(stored) ||
        (enc !== "gzip" && enc !== "json") ||
        typeof sizeBytes !== "number" ||
        header.worldId !== worldId
      ) {
        return null;
      }
      // `decode` reads the columns it checks from a row-like value.
      const decoded = await decode({ enc, sizeBytes, body: stored } as SaveListEntry & {
        body: Uint8Array;
      });
      if (!isRecord(decoded) || !isCleanJson(decoded)) return null;
      const checked = validateEnvelope(
        {
          ...header,
          run: decoded.run,
          data: decoded.data,
          ...(decoded.kept !== undefined && { kept: decoded.kept }),
          ...(decoded.setup !== undefined && { setup: decoded.setup }),
        },
        { gameId },
      );
      return checked.ok ? checked.envelope : null;
    } catch {
      return null;
    }
  }

  // -- writing ----------------------------------------------------------------------------

  let persistAsked = false;
  function askPersist() {
    if (persistAsked) return;
    persistAsked = true;
    try {
      void Promise.resolve(storageManager?.persist?.()).catch(() => {});
    } catch {
      // not available
    }
  }

  /** The write transaction of "Write order": claim check, ended check, revision check, put. */
  async function writeRow(row: SaveRow, gen: number): Promise<TxVerdict> {
    const database = await db();
    return transact<TxVerdict>(
      database,
      ["saves", "claims"],
      "readwrite",
      (tx, done) => {
        const claims = tx.objectStore("claims");
        const saves = tx.objectStore("saves");
        get<{ gen?: unknown } | undefined>(claims, key(row.gameId, row.worldId), (current) => {
          if (current?.gen !== gen) {
            done("fenced");
            return;
          }
          get<{ revision?: unknown; ended?: unknown } | undefined>(
            saves,
            key(row.gameId, row.worldId),
            (old) => {
              if (old?.ended === true) done("final");
              else if (typeof old?.revision === "number" && old.revision >= row.revision) {
                done("stale");
              } else {
                saves.put(row);
                // The recovery copy builds on the full save before this one: it goes with it, in
                // the same transaction (a newer full save always drops it).
                saves.delete(recoveryKey(row.gameId, row.worldId));
                done("written");
              }
            },
          );
        });
      },
      "stale",
    );
  }

  /**
   * The write transaction of a recovery copy: the claim is this writer's, the full save is there,
   * not ended, and still at the revision the copy builds on; then the copy replaces the one before.
   * One `put`: a write that does not finish leaves the old copy, never half of one.
   */
  async function writeRecoveryRow(
    row: RecoveryRow,
    gen: number,
    worldId: string,
  ): Promise<TxVerdict> {
    const database = await db();
    return transact<TxVerdict>(
      database,
      ["saves", "claims"],
      "readwrite",
      (tx, done) => {
        const claims = tx.objectStore("claims");
        const saves = tx.objectStore("saves");
        get<{ gen?: unknown } | undefined>(claims, key(row.gameId, worldId), (current) => {
          if (current?.gen !== gen) {
            done("fenced");
            return;
          }
          get<{ revision?: unknown; ended?: unknown } | undefined>(
            saves,
            key(row.gameId, worldId),
            (full) => {
              if (full?.ended === true) done("final");
              else if (full === undefined || full.revision !== row.base) done("stale");
              else {
                saves.put(row);
                done("written");
              }
            },
          );
        });
      },
      "stale",
    );
  }

  /**
   * `markEnded`: the stored row back with `ended: true`, nothing else changed. With `stamp`, only
   * when the run it names wrote that row, or the recovery copy on top of it; otherwise "none" and
   * nothing changes (a row of another run, another world or another tab is never ended this way).
   */
  async function markEnded(
    gameId: string,
    worldId: string,
    gen: number,
    stamp?: string,
  ): Promise<"marked" | "fenced" | "none"> {
    const database = await db();
    return transact<"marked" | "fenced" | "none">(
      database,
      ["saves", "claims"],
      "readwrite",
      (tx, done) => {
        const claims = tx.objectStore("claims");
        const saves = tx.objectStore("saves");
        get<{ gen?: unknown } | undefined>(claims, key(gameId, worldId), (current) => {
          if (current?.gen !== gen) {
            done("fenced");
            return;
          }
          get<Record<string, unknown> | undefined>(saves, key(gameId, worldId), (old) => {
            if (!old) return;
            const mark = () => {
              if (old.ended !== true) saves.put({ ...old, ended: true });
              saves.delete(recoveryKey(gameId, worldId));
              done("marked");
            };
            if (stamp === undefined || old.stamp === stamp) {
              mark();
              return;
            }
            get<Record<string, unknown> | undefined>(
              saves,
              recoveryKey(gameId, worldId),
              (copy) => {
                // The run only made copies on this row since it was written: they say it is its.
                if (copy?.stamp === stamp && copy.base === old.revision) mark();
              },
            );
          });
        });
      },
      "none",
    );
  }

  interface Job {
    envelope: SaveEnvelope;
    auto: boolean;
    waiters: ((result: WriteResult) => void)[];
    /** The run that asked for it (see `markEnded`), stored with the row. */
    stamp?: string;
  }

  function createWriter(
    game: AnySaveGame,
    gameId: string,
    worldId: string,
    gen: number,
    baseRevision: number,
    lock: { release(): void },
    flags: { lockLost: boolean },
  ): WorldWriter {
    let counter = baseRevision;
    let fenced = false;
    let released = false;
    let running: Promise<void> | null = null;
    let pending: Job | null = null;
    let lastFailed: SaveEnvelope | null = null;
    let lastFailedStamp: string | undefined;
    let endedSeen = false;
    let endedDone = false;
    let idleWaiters: (() => void)[] = [];

    const finishIdle = () => {
      const list = idleWaiters;
      idleWaiters = [];
      for (const resolve of list) resolve();
    };
    const stopped = (revision: number): WriteResult => ({ status: "fenced", revision });

    const fence = () => {
      if (fenced) return;
      fenced = true;
      const waiting = pending;
      pending = null;
      for (const resolve of waiting?.waiters ?? [])
        resolve(stopped(waiting?.envelope.revision ?? 0));
      lock.release();
    };

    /** One attempt: validate, encode, write. Never throws. `stamp`: the run that wrote it. */
    async function attempt(envelope: SaveEnvelope, stamp?: string): Promise<WriteResult> {
      const revision = envelope.revision;
      if (fenced || released) return stopped(revision);
      const checked = loadSave(game, envelope);
      if (!checked.ok) return { status: "failed", revision, error: checked.message };
      askPersist();
      try {
        const { enc, body } = await encode(envelope);
        const row: SaveRow = {
          gameId,
          worldId,
          format: SAVE_FORMAT,
          name: envelope.name,
          gameVersion: envelope.gameVersion,
          ...(envelope.generatorVersion !== undefined && {
            generatorVersion: envelope.generatorVersion,
          }),
          createdAt: envelope.createdAt,
          savedAt: envelope.savedAt,
          kind: envelope.kind,
          ended: envelope.ended,
          revision,
          meta: checked.meta,
          sizeBytes: body.byteLength,
          enc,
          body,
          ...(stamp !== undefined && { stamp }),
          ...(envelope.unplayed && { unplayed: true }),
        };
        const verdict = await withTimeout(writeRow(row, gen), writeTimeoutMs);
        if (verdict === "fenced") {
          fence();
          return stopped(revision);
        }
        // A full save's transaction ended: IndexedDB ran every earlier one of this world first, so
        // no copy's transaction is open any more.
        openCopy = null;
        return verdict === "written"
          ? { status: "written", revision, sizeBytes: row.sizeBytes }
          : { status: verdict, revision };
      } catch (error) {
        return { status: "failed", revision, error: errorText(error) };
      }
    }

    /** `markEnded` after a Failed write of an ended capture. */
    async function tryMarkEnded(envelope: SaveEnvelope, failed: WriteResult): Promise<WriteResult> {
      if (!envelope.ended) return failed;
      try {
        const verdict = await withTimeout(markEnded(gameId, worldId, gen), writeTimeoutMs);
        if (verdict === "fenced") {
          fence();
          return stopped(envelope.revision);
        }
        if (verdict === "marked") {
          return { status: "final", revision: envelope.revision, markedEnded: true };
        }
      } catch {
        // the old row stays open
      }
      return failed;
    }

    async function process(job: Job): Promise<void> {
      let { envelope, stamp } = job;
      let result = await attempt(envelope, stamp);
      if (result.status === "failed" && job.auto) {
        await delay(retryDelayMs);
        if (pending) {
          // A newer capture came while we waited: that is the one to retry.
          job.waiters.push(...pending.waiters);
          envelope = pending.envelope;
          stamp = pending.stamp;
          pending = null;
        }
        result = await attempt(envelope, stamp);
      }
      if (result.status === "failed") {
        result = await tryMarkEnded(envelope, result);
        if (result.status === "failed") {
          lastFailed = envelope;
          lastFailedStamp = stamp;
        }
      }
      if (result.status !== "failed") lastFailed = null;
      if (envelope.ended && (result.status === "written" || result.status === "final")) {
        endedDone = true;
      }
      for (const resolve of job.waiters) resolve(result);
    }

    function pump(job: Job) {
      running = (async () => {
        let next: Job | null = job;
        while (next) {
          await process(next);
          next = pending;
          pending = null;
          if (fenced || released) next = null;
        }
        running = null;
        if (marking === 0) finishIdle();
      })();
    }

    /** `markEnded` calls under way: `settled` waits for them too (a page that goes lets them land). */
    let marking = 0;

    /**
     * The world is lost but its game-over capture never came (2C): the stored row is marked ended,
     * nothing else changed, after the writes queued before it. Only for the world and the run that
     * ask: `expected.worldId` must be this writer's world, and the stored row (or the recovery copy
     * on it) must carry `expected.stamp`, the run that wrote it. Anything else is refused (`stale`)
     * and left as it is. Never throws.
     */
    async function markEndedNow(expected: {
      worldId: string;
      stamp: string;
    }): Promise<WriteResult> {
      const revision = counter;
      if (fenced || released) return stopped(revision);
      if (expected.worldId !== worldId || expected.stamp === "") {
        return { status: "stale", revision };
      }
      marking++;
      try {
        while (running) await running;
        const verdict = await withTimeout(
          markEnded(gameId, worldId, gen, expected.stamp),
          writeTimeoutMs,
        );
        if (verdict === "fenced") {
          fence();
          return stopped(revision);
        }
        if (verdict === "marked") {
          endedSeen = true;
          endedDone = true;
          return { status: "final", revision, markedEnded: true };
        }
        return { status: "stale", revision };
      } catch (error) {
        return { status: "failed", revision, error: errorText(error) };
      } finally {
        marking--;
        if (marking === 0 && !running) finishIdle();
      }
    }

    function save(
      envelope: SaveEnvelope,
      saveOptions: { auto?: boolean; stamp?: string } = {},
    ): Promise<WriteResult> {
      if (fenced || released) return Promise.resolve(stopped(envelope.revision));
      // A capture of another world is never written under this one's key (run binding, 2B).
      if (envelope.worldId !== worldId || envelope.gameId !== gameId) {
        return Promise.resolve<WriteResult>({
          status: "failed",
          revision: envelope.revision,
          error: "The capture belongs to another world",
        });
      }
      // The game over save is the last word (d31): once an ended capture was handed in, nothing
      // that is not ended is ever written for this world, whether the ended one waits, runs, was
      // written or failed (then it is the capture to retry or export).
      if (endedSeen && !envelope.ended) {
        return Promise.resolve<WriteResult>({
          status: endedDone ? "final" : "stale",
          revision: envelope.revision,
        });
      }
      if (envelope.ended) endedSeen = true;
      return new Promise<WriteResult>((resolve) => {
        const job: Job = {
          envelope,
          auto: saveOptions.auto ?? true,
          waiters: [resolve],
          ...(saveOptions.stamp !== undefined && { stamp: saveOptions.stamp }),
        };
        if (running) {
          // A newer capture replaces the waiting one; both callers get the newer result. A
          // waiting ended capture is never replaced by one that is not ended (dropped above).
          if (pending) job.waiters.unshift(...pending.waiters);
          pending = job;
        } else {
          pump(job);
        }
      });
    }

    // -- the recovery copy (2C) ----------------------------------------------------------------

    let recoveryRunning = false;
    let recoveryPending: Job | null = null;

    /**
     * The transaction of the last copy, until it completes or aborts. A copy that timed out gave up,
     * but its transaction stays queued; a new one behind it would only make the queue longer (and a
     * full save wait longer), so no copy starts while one is open.
     */
    let openCopy: object | null = null;

    /** One attempt at one copy. Never throws, never retries. */
    async function recoveryAttempt(envelope: SaveEnvelope, stamp?: string): Promise<WriteResult> {
      const revision = envelope.revision;
      if (fenced || released) return stopped(revision);
      // A full save in flight comes first: it drops the copy when it lands anyway.
      if (running || pending) return { status: "stale", revision };
      // An earlier copy's transaction is still open (its write hung): this one waits for the next turn.
      if (openCopy !== null) return { status: "stale", revision };
      try {
        const { enc, body } = await encode(envelope);
        const row: RecoveryRow = {
          gameId,
          worldId: recoveryKey(gameId, worldId)[1],
          base: revision,
          at: envelope.savedAt,
          header: {
            format: envelope.format,
            gameId: envelope.gameId,
            worldId: envelope.worldId,
            name: envelope.name,
            gameVersion: envelope.gameVersion,
            ...(envelope.generatorVersion !== undefined && {
              generatorVersion: envelope.generatorVersion,
            }),
            createdAt: envelope.createdAt,
            savedAt: envelope.savedAt,
            kind: envelope.kind,
            ended: false,
            revision,
            meta: envelope.meta,
          },
          sizeBytes: body.byteLength,
          enc,
          body,
          ...(stamp !== undefined && { stamp }),
        };
        // Open until the transaction itself ends, completed or aborted, whatever the timeout says.
        const mine = {};
        openCopy = mine;
        const ends = () => {
          if (openCopy === mine) openCopy = null;
        };
        const transaction = writeRecoveryRow(row, gen, worldId);
        transaction.then(ends, ends);
        const verdict = await withTimeout(transaction, writeTimeoutMs);
        if (verdict === "fenced") {
          fence();
          return stopped(revision);
        }
        return verdict === "written"
          ? { status: "written", revision, sizeBytes: row.sizeBytes }
          : { status: verdict, revision };
      } catch (error) {
        return { status: "failed", revision, error: errorText(error) };
      }
    }

    function saveRecovery(
      envelope: SaveEnvelope,
      copyOptions: { stamp?: string } = {},
    ): Promise<WriteResult> {
      if (fenced || released) return Promise.resolve(stopped(envelope.revision));
      if (envelope.worldId !== worldId || envelope.gameId !== gameId) {
        return Promise.resolve<WriteResult>({
          status: "failed",
          revision: envelope.revision,
          error: "The capture belongs to another world",
        });
      }
      // An ended capture is a full save's business (d31), never a copy.
      if (envelope.ended) return Promise.resolve({ status: "stale", revision: envelope.revision });
      return new Promise<WriteResult>((resolve) => {
        const job: Job = {
          envelope,
          auto: false,
          waiters: [resolve],
          ...(copyOptions.stamp !== undefined && { stamp: copyOptions.stamp }),
        };
        if (recoveryRunning) {
          // The newer copy replaces the waiting one.
          for (const waiter of recoveryPending?.waiters ?? []) {
            waiter({ status: "stale", revision: recoveryPending?.envelope.revision ?? 0 });
          }
          recoveryPending = job;
          return;
        }
        recoveryRunning = true;
        void (async () => {
          let next: Job | null = job;
          while (next) {
            const result = await recoveryAttempt(next.envelope, next.stamp);
            for (const waiter of next.waiters) waiter(result);
            next = recoveryPending;
            recoveryPending = null;
          }
          recoveryRunning = false;
        })();
      });
    }

    return {
      gameId,
      worldId,
      gen,
      get fenced() {
        return fenced;
      },
      get lockLost() {
        return flags.lockLost;
      },
      nextRevision: () => ++counter,
      currentRevision: () => counter,
      saveRecovery,
      save,
      retry() {
        const capture = lastFailed;
        if (!capture) return Promise.resolve({ status: "stale", revision: counter });
        return save(capture, {
          auto: false,
          ...(lastFailedStamp !== undefined && { stamp: lastFailedStamp }),
        });
      },
      failedCapture: () => lastFailed,
      markEnded: markEndedNow,
      settled: () =>
        running || marking > 0
          ? new Promise<void>((resolve) => idleWaiters.push(resolve))
          : Promise.resolve(),
      discard() {
        const waiting = pending;
        pending = null;
        lastFailed = null;
        for (const resolve of waiting?.waiters ?? []) {
          resolve({ status: "stale", revision: waiting?.envelope.revision ?? 0 });
        }
      },
      release() {
        if (released) return;
        released = true;
        const waiting = pending;
        pending = null;
        for (const resolve of waiting?.waiters ?? [])
          resolve(stopped(waiting?.envelope.revision ?? 0));
        const copy = recoveryPending;
        recoveryPending = null;
        for (const resolve of copy?.waiters ?? []) resolve(stopped(copy?.envelope.revision ?? 0));
        lock.release();
      },
    };
  }

  // -- the store --------------------------------------------------------------------------

  return {
    claim,

    async open(game, worldId, openOptions = {}) {
      const gameId = game.id;
      const flags = { lockLost: false };
      const lock = await acquireLock(
        lockName(gameId, worldId),
        openOptions.steal ? "steal" : "ifAvailable",
        () => {
          flags.lockLost = true;
        },
        openOptions.waitMs ?? 0,
      );
      if (!lock) return failure("locked");
      try {
        const claimed = await withTimeout(claim(gameId, worldId), writeTimeoutMs);
        return {
          ok: true,
          writer: createWriter(game, gameId, worldId, claimed.gen, claimed.revision, lock, flags),
          revision: claimed.revision,
        };
      } catch (error) {
        lock.release();
        // The database is at a newer schema than this page knows: only a newer page can open it.
        const name = (error as { name?: unknown } | null)?.name;
        return failure(name === "VersionError" ? "newer" : "unavailable");
      }
    },

    async list(gameId) {
      const database = await db();
      const rows = await transact<unknown[]>(
        database,
        ["saves"],
        "readonly",
        (tx, done) => {
          const out: unknown[] = [];
          const range = IDBKeyRange.bound([gameId, 0], [gameId, Number.POSITIVE_INFINITY]);
          const request = tx.objectStore("saves").index("gameSavedAt").openCursor(range, "prev");
          request.onsuccess = () => {
            const cursor = request.result;
            if (!cursor) {
              done(out);
              return;
            }
            out.push(cursor.value);
            cursor.continue();
          };
        },
        [],
      );
      const entries: SaveListEntry[] = [];
      for (const raw of rows) {
        const entry = rowEntry(raw);
        if (entry && entry.gameId === gameId) entries.push(entry);
      }
      return entries;
    },

    get: getRow,
    readEnvelope,

    async readNewest(gameId, worldId, game) {
      const read = await readEnvelope(gameId, worldId);
      if (!read.ok || read.envelope.ended) return read;
      const copy = await readRecovery(gameId, worldId, read.envelope.revision);
      if (!copy) return read;
      // The same check as `load`: a copy the game refuses is no copy, the full save goes out.
      if (game && !loadSave(game, copy).ok) return read;
      return { ok: true, envelope: copy };
    },

    async load(game, worldId, loadOptions) {
      const read = await readEnvelope(game.id, worldId);
      if (!read.ok) return read;
      // The newest state: the recovery copy on top of this full save, when it builds on exactly
      // this revision and the game accepts it. A copy that is missing, older, damaged or refused
      // is ignored: the full save is what loads, never worse than without copies.
      if (!read.envelope.ended) {
        const copy = await readRecovery(game.id, worldId, read.envelope.revision);
        if (copy) {
          const fromCopy = loadSave(game, copy, loadOptions);
          if (fromCopy.ok) return fromCopy;
        }
      }
      const loaded = loadSave(game, read.envelope, loadOptions);
      return loaded.ok ? loaded : toFailure(loaded);
    },

    async delete(gameId, worldId) {
      const database = await db();
      await transact<undefined>(
        database,
        ["saves", "claims"],
        "readwrite",
        (tx) => {
          tx.objectStore("saves").delete(key(gameId, worldId));
          tx.objectStore("saves").delete(recoveryKey(gameId, worldId));
          tx.objectStore("claims").delete(key(gameId, worldId));
        },
        undefined,
      );
    },

    close() {
      closed = true;
      const open = connection;
      connection = null;
      open?.then(
        (database) => database.close(),
        () => {},
      );
    },
  };
}

const toFailure = (f: SaveFailure): StoreFailure => ({
  ok: false,
  code: f.code,
  message: f.message,
});

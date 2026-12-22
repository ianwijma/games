/**
 * The "this browser is in a live room" mark. The site's updater holds a browser on its current
 * version only while it is really in a room, and reads this key to know. Pure key handling with
 * injectable storage and timer, so it is tested without a browser; `GameShell.tsx` wires it up.
 *
 *   localStorage["games:active:<gameId>:<CODE>"] = String(Date.now())   while that room is open
 *   localStorage["games:world:<gameId>:<CODE>"]  = worldId   the owner's page, room opened from a world
 *
 * One key per room (2B, R3-M2), so one tab's move or close never erases another tab's live mark.
 * The updater scans every `games:active:` key, so the value stays a number. A legacy
 * `games:active:<gameId>` key (older pages) is still read as live by the updater; a 2B page never
 * writes it.
 */
import { seatKey } from "./leave";

/** How often the mark is refreshed while a room is open. The reader treats an older one as stale. */
export const MARK_INTERVAL_MS = 60_000;
/** Same as the updater's `HOLD_MS`: a mark older than this no longer counts. */
export const MARK_HOLD_MS = 75 * 60 * 1000;

const codeOf = (code: string) => code.toUpperCase();
export const activeKey = (gameId: string, code: string) => `games:active:${gameId}:${codeOf(code)}`;
/** The key older pages wrote (one per game). Read by the updater, never written from 2B on. */
export const legacyActiveKey = (gameId: string) => `games:active:${gameId}`;
/** The world a room was opened from: the owner's page only. */
export const worldKey = (gameId: string, code: string) => `games:world:${gameId}:${codeOf(code)}`;
const lastKey = (gameId: string) => `games:last:${gameId}`;

/** The calls the marks need. Must not throw: use `safeStorage` for the browser's. */
export interface MarkStorage {
  set(key: string, value: string): void;
  remove(key: string): void;
  get(key: string): string | null;
  keys(): string[];
}

type WebStorageLike = Pick<Storage, "setItem" | "removeItem"> &
  Partial<Pick<Storage, "getItem" | "key" | "length">>;

/** Wraps a Web Storage so that a storage that throws (private mode, blocked) is quietly ignored. */
export function safeStorage(get: () => WebStorageLike): MarkStorage {
  return {
    set(key, value) {
      try {
        get().setItem(key, value);
      } catch {
        // storage unavailable: the site just does not know about this room
      }
    },
    remove(key) {
      try {
        get().removeItem(key);
      } catch {
        // see above
      }
    },
    get(key) {
      try {
        return get().getItem?.(key) ?? null;
      } catch {
        return null;
      }
    },
    keys() {
      try {
        const s = get();
        const out: string[] = [];
        for (let i = 0; i < (s.length ?? 0); i++) {
          const k = s.key?.(i);
          if (typeof k === "string") out.push(k);
        }
        return out;
      } catch {
        return [];
      }
    },
  };
}

export const localMarkStorage = (): MarkStorage => safeStorage(() => localStorage);

export interface MarkClock {
  now(): number;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
}

export interface ActiveMark {
  /** The room became active: writes the mark and keeps it fresh. Idempotent. */
  start(): void;
  /** Writes the mark now (page hidden or going away). No-op unless started. */
  touch(): void;
  /**
   * The page stops showing the room: removes the active mark and stops the timer. Idempotent.
   * The world key stays unless `roomOver` (owner left, room closed, move, seat token gone).
   */
  stop(options?: { roomOver?: boolean }): void;
}

export interface ActiveMarkOptions {
  intervalMs?: number;
  /**
   * The owner's page, room opened from a world: written with the mark, removed when the room is
   * over. Null: the run has no world (none could be opened yet), so the key is removed at once and
   * a reload never restores another run's world over it.
   */
  worldId?: string | null;
}

/**
 * Whether a close ends this page's seat for good, so the room's world key may go (2B). Only
 * `left`, `kicked` and `room-closed` (any `why`: update, owner-gone, owner-left), or a seat token
 * the client forgot (`resume-failed`, `room-not-found`, `bad-token`, a room closed for an update
 * while away). `replaced`, `outdated`, `game-mismatch`, `error` and `local` keep the seat: another
 * tab or a newer page of this browser resumes it and needs the key.
 */
export function seatGone(closed: { reason: string } | null, hasToken: boolean): boolean {
  if (!hasToken) return true;
  if (closed === null) return false;
  return closed.reason === "left" || closed.reason === "kicked" || closed.reason === "room-closed";
}

/** The mark of one room (`code`) of one game. Only this room's own keys are ever removed. */
export function createActiveMark(
  storage: MarkStorage,
  clock: MarkClock,
  gameId: string,
  code: string,
  options: ActiveMarkOptions = {},
): ActiveMark {
  const key = activeKey(gameId, code);
  const world = worldKey(gameId, code);
  const intervalMs = options.intervalMs ?? MARK_INTERVAL_MS;
  let timer: unknown;
  let running = false;
  const write = () => storage.set(key, String(clock.now()));
  const tick = () => {
    write();
    timer = clock.setTimer(tick, intervalMs);
  };
  return {
    start() {
      if (running) return;
      running = true;
      if (options.worldId === null) storage.remove(world);
      else if (options.worldId !== undefined) storage.set(world, options.worldId);
      tick();
    },
    touch() {
      if (running) write();
    },
    stop(stopOptions = {}) {
      if (!running) return;
      running = false;
      if (timer !== undefined) clock.clearTimer(timer);
      timer = undefined;
      storage.remove(key);
      // The world key outlives an unmount ("Close for now" keeps the seat, and the reopened room
      // must find its world again). Only a room that is really over for this page takes it along.
      if (stopOptions.roomOver) storage.remove(world);
    },
  };
}

/**
 * The world a recovered room binds to: `games:world:<gameId>:<CODE>`, and only when the resumed
 * room's code is that code and this page is the room's fixed owner. A guest page never reads it.
 */
export function readWorldId(
  storage: MarkStorage,
  gameId: string,
  code: string,
  isFixedOwner: boolean,
): string | null {
  if (!isFixedOwner) return null;
  const value = storage.get(worldKey(gameId, code));
  return value !== null && value !== "" ? value : null;
}

/**
 * When a page opens a room: deletes this game's `games:active:` and `games:world:` keys whose code
 * has no seat token left in this browser (a tab closed mid-room only refreshed its mark on
 * `pagehide`). A seated room keeps its world key even without a live mark ("Closed for now").
 * `keep` is the room being opened. The legacy per-game key is left alone: it expires as today.
 */
export function sweepRoomMarks(
  storage: MarkStorage,
  gameId: string,
  options: { now: number; keep?: string },
): void {
  const activePrefix = `games:active:${gameId}:`;
  const worldPrefix = `games:world:${gameId}:`;
  const keep = options.keep === undefined ? null : codeOf(options.keep);
  for (const key of storage.keys()) {
    const isActive = key.startsWith(activePrefix);
    if (!isActive && !key.startsWith(worldPrefix)) continue;
    const code = key.slice(isActive ? activePrefix.length : worldPrefix.length);
    if (code === "" || code === keep) continue;
    // A room "Closed for now" has no active key but still has its seat token: its world key stays,
    // the reopened room needs it. Only a code this browser holds no seat for loses its keys.
    if (storage.get(seatKey(gameId, code)) === null) storage.remove(key);
  }
}

/**
 * Before `window.location.reload()` on a "New version" screen: forgets the remembered room, so the
 * next load starts at the entry screen. The mark is not touched: this tab's went with its room,
 * and another tab of the browser may have a live room of its own.
 */
export function prepareReload(gameId: string, local: MarkStorage) {
  local.remove(lastKey(gameId));
}

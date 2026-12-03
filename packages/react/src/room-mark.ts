/**
 * The "this browser is in a live room" mark. The site's updater holds a browser on its current
 * version only while it is really in a room, and reads this key to know. Pure key handling with
 * injectable storage and timer, so it is tested without a browser; `GameShell.tsx` wires it up.
 *
 *   localStorage["games:active:<gameId>"] = String(Date.now())   while a room session is open
 *   sessionStorage["games:force-update"] = "1"                   set right before a Reload
 */

/** How often the mark is refreshed while a room is open. The reader treats an older one as stale. */
export const MARK_INTERVAL_MS = 60_000;

export const FORCE_UPDATE_KEY = "games:force-update";

export const activeKey = (gameId: string) => `games:active:${gameId}`;

/** The two calls the mark needs. Must not throw: use `safeStorage` for the browser's. */
export interface MarkStorage {
  set(key: string, value: string): void;
  remove(key: string): void;
}

/** Wraps a Web Storage so that a storage that throws (private mode, blocked) is quietly ignored. */
export function safeStorage(get: () => Pick<Storage, "setItem" | "removeItem">): MarkStorage {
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
  };
}

export const localMarkStorage = (): MarkStorage => safeStorage(() => localStorage);
export const sessionMarkStorage = (): MarkStorage => safeStorage(() => sessionStorage);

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
  /** The room ended or the player left: removes the mark and stops the timer. Idempotent. */
  stop(): void;
}

export function createActiveMark(
  storage: MarkStorage,
  clock: MarkClock,
  gameId: string,
  intervalMs: number = MARK_INTERVAL_MS,
): ActiveMark {
  const key = activeKey(gameId);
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
      tick();
    },
    touch() {
      if (running) write();
    },
    stop() {
      if (!running) return;
      running = false;
      if (timer !== undefined) clock.clearTimer(timer);
      timer = undefined;
      storage.remove(key);
    },
  };
}

/**
 * Before `window.location.reload()` on a "New version" screen: the page must not count as being in a
 * room, and the next load must take the newest site version at once. (`games:last:` is cleared by the shell.)
 */
export function prepareReload(gameId: string, local: MarkStorage, session: MarkStorage) {
  local.remove(activeKey(gameId));
  session.set(FORCE_UPDATE_KEY, "1");
}

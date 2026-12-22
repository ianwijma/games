/**
 * The move to a new version (2B spec "The move", steps 4 and 7): the handoff that carries a world
 * across a reload. Pure key handling with injectable storage, so it is tested without a browser.
 *
 *   sessionStorage["games:move:<gameId>"] = { worldId, from, at, game }
 *
 * `sessionStorage` survives every reload of this tab (the updater's network fallback too) and no
 * other tab reads it. It is written before the reload and deleted in the task in which `create`
 * resolves, so a reload in between (an even newer site) repeats the step instead of losing the world.
 */

/** A handoff older than this is ignored and deleted. */
export const HANDOFF_MAX_AGE_MS = 10 * 60 * 1000;

export const handoffKey = (gameId: string) => `games:move:${gameId}`;

export interface Handoff {
  worldId: string;
  /** The site version that wrote it. */
  from: string;
  at: number;
}

export interface HandoffStorage {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

/** `sessionStorage`, with every failure swallowed (blocked storage: the move just has no handoff). */
export function sessionHandoffStorage(): HandoffStorage {
  const store = (): Storage | null => {
    try {
      return sessionStorage;
    } catch {
      return null;
    }
  };
  return {
    get(key) {
      try {
        return store()?.getItem(key) ?? null;
      } catch {
        return null;
      }
    },
    set(key, value) {
      try {
        store()?.setItem(key, value);
      } catch {
        // blocked
      }
    },
    remove(key) {
      try {
        store()?.removeItem(key);
      } catch {
        // blocked
      }
    },
  };
}

export function writeHandoff(storage: HandoffStorage, gameId: string, handoff: Handoff): void {
  storage.set(handoffKey(gameId), JSON.stringify({ ...handoff, game: gameId }));
}

export function clearHandoff(storage: HandoffStorage, gameId: string): void {
  storage.remove(handoffKey(gameId));
}

/** The stored handoff, or null (and it is deleted) when it is unreadable, stale or another game's. */
export function readHandoff(storage: HandoffStorage, gameId: string, now: number): Handoff | null {
  const raw = storage.get(handoffKey(gameId));
  if (raw === null) return null;
  try {
    const body: unknown = JSON.parse(raw);
    if (typeof body === "object" && body !== null) {
      const { worldId, from, at, game } = body as Record<string, unknown>;
      if (
        typeof worldId === "string" &&
        worldId !== "" &&
        typeof from === "string" &&
        typeof at === "number" &&
        Number.isFinite(at) &&
        (game === undefined || game === gameId) &&
        now - at <= HANDOFF_MAX_AGE_MS &&
        at - now <= HANDOFF_MAX_AGE_MS
      ) {
        return { worldId, from, at };
      }
    }
  } catch {
    // unreadable
  }
  clearHandoff(storage, gameId);
  return null;
}

/** What a page load does with the handoff. */
export type LoadHandoff =
  | { action: "none" }
  /** A newer site: open a new room from the world. The handoff stays until `create` resolves. */
  | { action: "open"; worldId: string }
  /** The same site: the entry screen with the world on top and "Still the old version". */
  | { action: "stillOld"; worldId: string };

export function handoffOnLoad(
  storage: HandoffStorage,
  gameId: string,
  siteVersion: string | undefined,
  now: number,
): LoadHandoff {
  const handoff = readHandoff(storage, gameId, now);
  if (!handoff) return { action: "none" };
  if (siteVersion !== undefined && siteVersion !== handoff.from) {
    return { action: "open", worldId: handoff.worldId };
  }
  clearHandoff(storage, gameId);
  return { action: "stillOld", worldId: handoff.worldId };
}

/** What `moveSite()` of the site answers (apps/web `movePlan`). */
export type MoveResult = "current" | "blocked" | "switch";
export type MoveSite = () => Promise<MoveResult>;

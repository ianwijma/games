"use client";
import { useMemo, useSyncExternalStore } from "react";

/**
 * Per-device "has seen the tutorial" flag, one per game: `games:tutorial:<gameId>` = "done".
 * It lives in this browser only. Blocked storage counts as seen, so a broken browser never re-opens
 * the tutorial on every visit; the choice then lasts for this page load only.
 */
export const tutorialKey = (gameId: string) => `games:tutorial:${gameId}`;

export interface TutorialStore {
  /** True once the tutorial was closed on this device (or when storage is unusable). */
  seen(): boolean;
  markSeen(): void;
  subscribe(listener: () => void): () => void;
}

type KeyValue = Pick<Storage, "getItem" | "setItem">;

/** `storage` is read lazily and may be missing or blocked. */
export function createTutorialStore(
  gameId: string,
  storage?: () => KeyValue | undefined,
): TutorialStore {
  const key = tutorialKey(gameId);
  const listeners = new Set<() => void>();
  let seen: boolean | null = null;
  const area = () => {
    try {
      return storage ? storage() : globalThis.localStorage;
    } catch {
      return undefined;
    }
  };
  const read = () => {
    try {
      const a = area();
      return a ? a.getItem(key) === "done" : true;
    } catch {
      return true;
    }
  };
  return {
    seen() {
      seen ??= read();
      return seen;
    },
    markSeen() {
      seen = true;
      try {
        area()?.setItem(key, "done");
      } catch {
        // Not saved; still applies for this visit.
      }
      for (const listener of [...listeners]) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      const onStorage = (event: StorageEvent) => {
        if (event.key !== key) return;
        seen = null;
        listener();
      };
      if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
      return () => {
        listeners.delete(listener);
        if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
      };
    },
  };
}

const stores = new Map<string, TutorialStore>();

/** The store every caller shares for one game. */
export function tutorialStore(gameId: string): TutorialStore {
  let store = stores.get(gameId);
  if (!store) {
    store = createTutorialStore(gameId);
    stores.set(gameId, store);
  }
  return store;
}

/**
 * `[seen, markSeen]`. Server render and the first client render say seen (nothing opens), so
 * hydration always matches; an unseen device then flips to false right after hydration.
 */
export function useTutorialSeen(gameId: string): readonly [boolean, () => void] {
  const store = useMemo(() => tutorialStore(gameId), [gameId]);
  const seen = useSyncExternalStore(store.subscribe, store.seen, () => true);
  return [seen, store.markSeen] as const;
}

/** Whether the tutorial is on screen: asked for, or due for the first time, and only in the lobby. */
export function tutorialOpen(args: {
  hasTutorial: boolean;
  inLobby: boolean;
  seen: boolean;
  asked: boolean;
}): boolean {
  return args.hasTutorial && args.inLobby && (args.asked || !args.seen);
}

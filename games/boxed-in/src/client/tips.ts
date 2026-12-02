"use client";
/**
 * The per-device switch for coaching tips in tutorial rounds. On until the player turns it off; the
 * choice lives in this browser only (`boxed-in:tips` = "off"), so the others in the room keep their
 * tips. Storage may be missing or blocked: the choice then lasts for this visit.
 */
import { useSyncExternalStore } from "react";

export const TIPS_KEY = "boxed-in:tips";

export interface TipsStore {
  get(): boolean;
  set(on: boolean): void;
  subscribe(listener: () => void): () => void;
}

type KeyValue = Pick<Storage, "getItem" | "setItem">;

export function createTipsStore(storage?: () => KeyValue | undefined): TipsStore {
  const listeners = new Set<() => void>();
  let on: boolean | null = null;
  const area = (): KeyValue | undefined => {
    try {
      return storage ? storage() : globalThis.localStorage;
    } catch {
      return undefined;
    }
  };
  const read = (): boolean => {
    try {
      // Only an explicit "off" turns tips off; nothing stored means on.
      return area()?.getItem(TIPS_KEY) !== "off";
    } catch {
      return true;
    }
  };
  const emit = (): void => {
    for (const listener of [...listeners]) listener();
  };
  return {
    get() {
      on ??= read();
      return on;
    },
    set(next) {
      on = next;
      try {
        area()?.setItem(TIPS_KEY, next ? "on" : "off");
      } catch {
        // Not saved; still applies for this visit.
      }
      emit();
    },
    subscribe(listener) {
      listeners.add(listener);
      // Another tab changed it: forget what we cached and tell the listeners.
      const onStorage = (event: StorageEvent): void => {
        if (event.key !== TIPS_KEY) return;
        on = null;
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

/** The store this device shares. */
export const tipsStore: TipsStore = createTipsStore();

/**
 * `[on, setOn]`. The server render and the first client render say off (the server cannot know the
 * stored choice), so hydration always matches; the real value follows right after.
 */
export function useTips(): readonly [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(tipsStore.subscribe, tipsStore.get, () => false);
  return [on, tipsStore.set] as const;
}

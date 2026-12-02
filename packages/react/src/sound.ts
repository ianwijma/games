"use client";
import { useSyncExternalStore } from "react";

/**
 * The shared sound switch: one per-device option for every game, on until the player turns it off.
 * It lives in this browser only (nothing goes to the room). The lobby shows the toggle; a game reads
 * it with `useSound()` or `soundStore` and plays nothing while it is off. No sound code lives here.
 */
export const SOUND_KEY = "games:sound";

export interface SoundStore {
  get(): boolean;
  set(on: boolean): void;
  subscribe(listener: () => void): () => void;
}

type KeyValue = Pick<Storage, "getItem" | "setItem">;

/** `storage` is read lazily and may be missing or blocked: the value then lasts for this visit. */
export function createSoundStore(storage?: () => KeyValue | undefined): SoundStore {
  const listeners = new Set<() => void>();
  let on: boolean | null = null;
  const area = () => {
    try {
      return storage ? storage() : globalThis.localStorage;
    } catch {
      return undefined;
    }
  };
  const read = () => {
    try {
      // Only an explicit "0" turns it off; nothing stored means on.
      return area()?.getItem(SOUND_KEY) !== "0";
    } catch {
      return true;
    }
  };
  const emit = () => {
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
        area()?.setItem(SOUND_KEY, next ? "1" : "0");
      } catch {
        // Not saved; still applies for this visit.
      }
      emit();
    },
    subscribe(listener) {
      listeners.add(listener);
      // Another tab changed it: forget what we cached and tell the listeners.
      const onStorage = (event: StorageEvent) => {
        if (event.key !== SOUND_KEY) return;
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

/** The store every game shares. */
export const soundStore: SoundStore = createSoundStore();

/**
 * `[on, setOn]`. Server render and the first client render say off (the server cannot know the
 * stored choice), so hydration always matches; the real value follows right after hydration.
 */
export function useSound(): readonly [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(soundStore.subscribe, soundStore.get, () => false);
  return [on, soundStore.set] as const;
}

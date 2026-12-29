"use client";
import { useId, useSyncExternalStore } from "react";

/** Something that everybody decides for themselves. It stays on their own device, and nobody else hears of it. */
export interface DeviceSwitch {
  readonly fallback: boolean;
  get(): boolean;
  set(on: boolean): void;
  watch(listener: () => void): () => void;
  /** Another tab changed it, or a test did. */
  forget(): void;
}

/** `fallback`: what it is until somebody says something else. */
function deviceSwitch(key: string, fallback: boolean): DeviceSwitch {
  const listeners = new Set<() => void>();
  let now: boolean | null = null;
  const tell = () => {
    for (const listener of listeners) listener();
  };
  const forget = () => {
    now = null;
    tell();
  };
  return {
    fallback,
    forget,
    get() {
      if (now !== null) return now;
      try {
        const text = localStorage.getItem(key);
        now = text === null ? fallback : text === "1";
      } catch {
        // No storage: then it only lasts as long as the page.
        now = fallback;
      }
      return now;
    },
    set(on) {
      now = on;
      try {
        localStorage.setItem(key, on ? "1" : "0");
      } catch {
        // The same.
      }
      tell();
    },
    watch(listener) {
      listeners.add(listener);
      const other = (e: StorageEvent) => e.key === key && forget();
      addEventListener("storage", other);
      return () => {
        listeners.delete(listener);
        removeEventListener("storage", other);
      };
    },
  };
}
export const useSwitch = (of: DeviceSwitch): boolean =>
  useSyncExternalStore(of.watch, of.get, () => of.fallback);

/** How often you win, in percent. */
export const CHANCES = deviceSwitch("fast-poker:chances", false);
/** Your cards lie face down until you lift them. Else they turn over by themselves. */
export const LIFTS = deviceSwitch("fast-poker:lifts", true);

function Switch({
  of,
  name,
  yes,
  no,
}: {
  of: DeviceSwitch;
  name: string;
  /** What it means when it is on, and when it is off. */
  yes: string;
  no: string;
}) {
  const on = useSwitch(of);
  const id = useId();
  return (
    <label className="switch" htmlFor={id}>
      <input
        id={id}
        type="checkbox"
        role="switch"
        checked={on}
        aria-checked={on}
        aria-describedby={`${id}-detail`}
        onChange={(e) => of.set(e.target.checked)}
      />
      <span className="switch-track" aria-hidden="true">
        <span className="switch-knob" />
      </span>
      <span className="switch-text">
        <span className="switch-name">{name}</span>
        <span id={`${id}-detail`} className="muted">
          {on ? `On. ${yes}` : `Off. ${no}`}
        </span>
      </span>
    </label>
  );
}

/** In the lobby and in the menu at the table. */
export function OwnSwitches() {
  return (
    <>
      <Switch
        of={LIFTS}
        name="Lift your cards"
        yes="Hold the table to look at them."
        no="They open by themselves."
      />
      <Switch
        of={CHANCES}
        name="Chance of winning"
        yes="In percent, while you see your cards."
        no="In percent, while you see your cards."
      />
    </>
  );
}

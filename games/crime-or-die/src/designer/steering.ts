/**
 * Which way somebody steers a car or a boat (rows 21 and 52). Two ways, and one can pick another one for their thumb, their keys and
 * the stick of a controller. This device keeps it. The choices are in `steering-app.tsx`.
 */
import { useSyncExternalStore } from "react";
import type { Does } from "../play/keys";
import { DEAD, FULL, type Stick } from "./pad";

/** points: they push where the car should go. turns: left and right turn the wheel, and gas and brake are apart. */
export const HOWS = ["points", "turns"] as const;
export type How = (typeof HOWS)[number];
/** What they steer with. How that is as long as they picked nothing, and under which name this device keeps it. */
const WITH = {
  thumb: { usual: "points", kept: "crime-or-die:thumb" },
  keys: { usual: "turns", kept: "crime-or-die:wheel" },
  stick: { usual: "turns", kept: "crime-or-die:stick" },
} as const satisfies Record<string, { usual: How; kept: string }>;
export type SteersWith = keyof typeof WITH;

const now = new Map<SteersWith, How>();
const heard = new Set<() => void>();
const subscribe = (tell: () => void) => {
  heard.add(tell);
  return () => {
    heard.delete(tell);
  };
};

export function steersNow(what: SteersWith): How {
  const own = now.get(what);
  if (own) return own;
  const { usual, kept } = WITH[what];
  let how: How = usual;
  try {
    how = HOWS.find((h) => h === localStorage.getItem(kept)) ?? usual;
  } catch {
    // A private window. Then it is as usual.
  }
  now.set(what, how);
  return how;
}
export function useSteers(what: SteersWith): [how: How, set: (how: How) => void] {
  const { usual, kept } = WITH[what];
  const how = useSyncExternalStore(
    subscribe,
    () => steersNow(what),
    () => usual,
  );
  return [
    how,
    (next) => {
      now.set(what, next);
      for (const tell of heard) tell();
      try {
        if (next === usual) localStorage.removeItem(kept);
        else localStorage.setItem(kept, next);
      } catch {
        // Then it counts until the page closes.
      }
    },
  ];
}

/** What hands at the wheel want: the wheel from -1 to 1, and gas and brake from 0 to 1. */
export interface Hands {
  turn: number;
  gas: number;
  brake: number;
}
const part = (px: number): number => {
  const far = Math.min(1, Math.max(0, (Math.abs(px) - DEAD) / (FULL - DEAD)));
  return Math.sign(px) * far;
};
/** How soon a thumb that goes up or down is all the way there, so somebody can turn sharply with the gas down. */
const SOON = 1.5;
/** A thumb as a wheel with two pedals: left and right turn it, up is the gas and down the brake. A little is very little. */
export function wheelOf({ dx, dy }: Pick<Stick, "dx" | "dy">): Hands {
  const [x, y] = [part(dx), Math.min(1, Math.abs(part(dy)) * SOON)];
  return { turn: x * (0.4 + 0.6 * Math.abs(x)), gas: dy < 0 ? y : 0, brake: dy > 0 ? y : 0 };
}

/** The keys that point where the car should go, on the screen. Null: none of them is down, or they say the opposite. */
export function pointedAt(keys: { has(key: Does): boolean }): number | null {
  const by = (more: Does, less: Does) => (keys.has(more) ? 1 : 0) - (keys.has(less) ? 1 : 0);
  const [x, y] = [by("right", "left"), by("down", "up")];
  return x === 0 && y === 0 ? null : Math.atan2(y, x);
}

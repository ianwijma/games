/** How loud this browser plays everything, and the radio. The switch itself is the one that all games share. */
import { useSyncExternalStore } from "react";

const KEPT = "crime-or-die:loud";
export interface Loud {
  /** From 0 to 1. */
  all: number;
  radio: number;
}
const START: Loud = { all: 0.8, radio: 0.7 };
let now: Loud | null = null;
const heard = new Set<() => void>();

const level = (v: unknown, usual: number): number =>
  typeof v === "number" && v >= 0 && v <= 1 ? v : usual;
export function loudFrom(text: string | null): Loud {
  try {
    const { all, radio } = JSON.parse(text ?? "{}") as Partial<Loud>;
    return { all: level(all, START.all), radio: level(radio, START.radio) };
  } catch {
    // Somebody else wrote there.
    return START;
  }
}
export function loudNow(): Loud {
  if (now) return now;
  let kept: string | null = null;
  try {
    kept = localStorage.getItem(KEPT);
  } catch {
    // A private window. Then it is as loud as usual.
  }
  now = loudFrom(kept);
  return now;
}
function set(next: Partial<Loud>) {
  now = { ...loudNow(), ...next };
  for (const tell of heard) tell();
  try {
    localStorage.setItem(KEPT, JSON.stringify(now));
  } catch {
    // Then it counts until the page closes.
  }
}
export function onLoud(tell: () => void): () => void {
  heard.add(tell);
  return () => heard.delete(tell);
}
export function useLoud(): [loud: Loud, set: (next: Partial<Loud>) => void] {
  return [useSyncExternalStore(onLoud, loudNow, () => START), set];
}

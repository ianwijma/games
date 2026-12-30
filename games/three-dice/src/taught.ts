/** Which lessons were done on this device, and which were offered. Without storage nobody remembers, and that is fine. */
import { useSyncExternalStore } from "react";
import type { Mode } from "./config";

const KEY = "three-dice:taught";
const listeners = new Set<() => void>();
let known: string | null = null;

function read(): string {
  if (known !== null) return known;
  try {
    known = localStorage.getItem(KEY) ?? "";
  } catch {
    known = "";
  }
  return known;
}
const has = (word: string) => read().split(" ").includes(word);
function add(word: string): void {
  if (has(word)) return;
  known = `${read()} ${word}`.trim();
  try {
    localStorage.setItem(KEY, known);
  } catch {
    // Then it is only known until the page is closed.
  }
  for (const each of listeners) each();
}

export const isTaught = (mode: Mode): boolean => has(mode);
export const learned = (mode: Mode): void => add(mode);
/** They said that they just want to play. */
export const declined = (mode: Mode): void => add(`no-${mode}`);
/** For tests: as on a new device. */
export function forget(): void {
  known = null;
}

const watch = (each: () => void) => {
  listeners.add(each);
  return () => {
    listeners.delete(each);
  };
};
export const useTaught = (mode: Mode): boolean =>
  useSyncExternalStore(
    watch,
    () => has(mode),
    () => false,
  );
/** Nobody asked them yet whether they want this lesson. */
export const useIsNew = (mode: Mode): boolean =>
  useSyncExternalStore(
    watch,
    () => !has(mode) && !has(`no-${mode}`),
    () => false,
  );

/** streak: the best run on this device. */
const BEST = "three-dice:best";
export function bestRun(run = 0): number {
  try {
    const best = Math.max(run, Number(localStorage.getItem(BEST)) || 0);
    if (run > 0 && run === best) localStorage.setItem(BEST, `${best}`);
    return best;
  } catch {
    return run;
  }
}

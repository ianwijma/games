/** Which of the short races that explain it were done on this device. Without storage nobody remembers, and that is fine. */
import { useSyncExternalStore } from "react";
import { MODES, type Mode } from "./config";

const KEY = "games:tin-crooks:taught";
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
export const isTaught = (mode: Mode): boolean => read().split(" ").includes(mode);
export function learned(mode: Mode): void {
  if (isTaught(mode)) return;
  known = MODES.filter((one) => one === mode || isTaught(one)).join(" ");
  try {
    localStorage.setItem(KEY, known);
  } catch {
    // Then it is only known until the page is closed.
  }
  for (const each of listeners) each();
}
/** For tests: as on a new device. */
export function forget(): void {
  known = null;
}

export const useTaught = (mode: Mode): boolean =>
  useSyncExternalStore(
    (each) => {
      listeners.add(each);
      return () => listeners.delete(each);
    },
    () => isTaught(mode),
    () => false,
  );

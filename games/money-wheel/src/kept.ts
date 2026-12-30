/** What this device remembers: how many evenings you did at most in "Your wheel", and which lessons. Without storage nobody does. */
import { useSyncExternalStore } from "react";
import { MODES, type Mode } from "./config";

const KEY = "games:money-wheel";
interface Kept {
  evenings: number;
  taught: Mode[];
}
const NONE: Kept = { evenings: 0, taught: [] };
const listeners = new Set<() => void>();
let known: Kept | null = null;

function read(): Kept {
  if (known) return known;
  known = NONE;
  try {
    const own = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Kept>;
    const { evenings, taught } = own;
    known = {
      evenings: Number.isInteger(evenings) ? Math.max(0, evenings as number) : 0,
      taught: Array.isArray(taught) ? MODES.filter((mode) => taught.includes(mode)) : [],
    };
  } catch {
    // Somebody blocked it, or wrote something else there.
  }
  return known;
}
function write(next: Kept): void {
  known = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Then it is only known until the page is closed.
  }
  for (const each of listeners) each();
}

export const bestEvenings = (): number => read().evenings;
/** True: that is more than ever. */
export function didEvenings(many: number): boolean {
  if (many <= read().evenings) return false;
  write({ ...read(), evenings: many });
  return true;
}
export const isTaught = (mode: Mode): boolean => read().taught.includes(mode);
export function learned(mode: Mode): void {
  if (!isTaught(mode)) write({ ...read(), taught: [...read().taught, mode] });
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

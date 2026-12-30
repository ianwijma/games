/** What this device remembers: words in one line of storage. Without storage it lasts until the page is closed. */
import { useSyncExternalStore } from "react";
import type { Mode } from "./config";

function words(key: string) {
  const listeners = new Set<() => void>();
  let known: string | null = null;
  const read = (): string => {
    if (known !== null) return known;
    try {
      known = localStorage.getItem(key) ?? "";
    } catch {
      known = "";
    }
    return known;
  };
  const write = (text: string) => {
    known = text;
    try {
      localStorage.setItem(key, text);
    } catch {
      // Then it is only known here.
    }
    for (const each of listeners) each();
  };
  return {
    has: (word: string) => read().split(" ").includes(word),
    put(word: string, on: boolean) {
      const all = read()
        .split(" ")
        .filter((w) => w !== "" && w !== word);
      write([...all, ...(on ? [word] : [])].join(" "));
    },
    watch(each: () => void) {
      listeners.add(each);
      return () => {
        listeners.delete(each);
      };
    },
    /** For tests: as on a new device. */
    forget() {
      known = null;
    },
  };
}
const taught = words("baccarat:taught");
const choices = words("baccarat:choices");
export const forget = (): void => {
  taught.forget();
  choices.forget();
};

/** They took this lesson. `cards`: how you count, that comes before all of them. */
export const learned = (what: Mode | "cards"): void => taught.put(what, true);
export const knowsCards = (): boolean => taught.has("cards");
/** They said that they just want to play. */
export const declined = (mode: Mode): void => taught.put(`no-${mode}`, true);
export const useTaught = (mode: Mode): boolean =>
  useSyncExternalStore(
    taught.watch,
    () => taught.has(mode),
    () => false,
  );
/** Nobody asked them yet whether they want this lesson. */
export const useIsNew = (mode: Mode): boolean =>
  useSyncExternalStore(
    taught.watch,
    () => !taught.has(mode) && !taught.has(`no-${mode}`),
    () => false,
  );

/** The chances and the good places, on this device. On, until somebody wants to find out alone. */
export const useHelp = (): readonly [on: boolean, set: (on: boolean) => void] => [
  useSyncExternalStore(
    choices.watch,
    () => !choices.has("alone"),
    () => true,
  ),
  (on) => choices.put("alone", !on),
];

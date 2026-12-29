/**
 * What makes the game easier to read, see and feel for whoever sits at this device (row 79), and which hints they had already
 * (row 78). This browser keeps it. The switches are in `comfort-app.tsx`.
 */
import { useSyncExternalStore } from "react";
import { DETAILS, USUAL_DETAIL } from "../draw/detail";
import { HINT_IDS, type HintId } from "../play/hints";

const KEPT = "crime-or-die:comfort";
/** How much bigger the text is, in the order of the choices. */
export const SIZES = [1, 1.18, 1.36] as const;
export interface Comfort {
  /** Which of `SIZES`. */
  text: number;
  /** The police lights do not blink from one colour to another, and say their number. */
  clear: boolean;
  /** The device or the controller shakes when something hits them. */
  buzz: boolean;
  /** Which of `DETAILS`: how good the picture is. Only somebody with a mouse can pick it. */
  detail: number;
  /** Somebody who is new is told what to do. */
  hints: boolean;
  /** At poker their cards lie face down until they lift them. Else they turn over by themselves. */
  lift: boolean;
  /** At poker it says how often they win, in percent. */
  odds: boolean;
  /** What they were told already. */
  told: readonly HintId[];
}
export const USUAL: Comfort = {
  ...{ text: 0, clear: false, buzz: true, detail: USUAL_DETAIL, hints: true },
  ...{ lift: true, odds: false, told: [] },
};

/** What it does not know is left out, and what is missing is as usual. */
export function comfortFrom(text: string | null): Comfort {
  let kept: Partial<Record<keyof Comfort, unknown>> = {};
  try {
    kept = (JSON.parse(text ?? "{}") ?? {}) as typeof kept;
  } catch {
    // Somebody else wrote there.
  }
  const flag = (what: "clear" | "buzz" | "hints" | "lift" | "odds") => {
    const own = kept[what];
    return typeof own === "boolean" ? own : USUAL[what];
  };
  const told = Array.isArray(kept.told) ? kept.told : [];
  return {
    text: SIZES[kept.text as number] ? (kept.text as number) : USUAL.text,
    detail: DETAILS[kept.detail as number] ? (kept.detail as number) : USUAL.detail,
    ...{ clear: flag("clear"), buzz: flag("buzz"), hints: flag("hints") },
    ...{ lift: flag("lift"), odds: flag("odds") },
    told: HINT_IDS.filter((id) => told.includes(id)),
  };
}

let now: Comfort | null = null;
const heard = new Set<() => void>();
export function comfortNow(): Comfort {
  if (now) return now;
  let kept: string | null = null;
  try {
    kept = localStorage.getItem(KEPT);
  } catch {
    // A private window. Then it is as usual.
  }
  now = comfortFrom(kept);
  return now;
}
export function setComfort(next: Partial<Comfort>) {
  now = { ...comfortNow(), ...next };
  for (const tell of heard) tell();
  try {
    localStorage.setItem(KEPT, JSON.stringify(now));
  } catch {
    // Then it counts until the page closes.
  }
}
const subscribe = (tell: () => void) => {
  heard.add(tell);
  return () => heard.delete(tell);
};
export const useComfort = (): Comfort => useSyncExternalStore(subscribe, comfortNow, () => USUAL);

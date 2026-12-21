/**
 * The steps of the day-end sequence and how long each lasts (spec 1B, "Day-end sequence" and
 * "Defaults"): splash 3 s, each graph 4 s, then the final report. A tap skips ahead, per device.
 */
import type { State } from "../../types";

export type Step = "splash" | "money" | "actions" | "walk" | "report";

export const SPLASH_MS = 3000;
export const GRAPH_MS = 4000;

export const NEXT: Record<Step, Step | null> = {
  splash: "money",
  money: "actions",
  actions: "walk",
  walk: "report",
  report: null,
};

export const DURATION: Record<Step, number> = {
  splash: SPLASH_MS,
  money: GRAPH_MS,
  actions: GRAPH_MS,
  walk: GRAPH_MS,
  report: 0,
};

/** The sequence is for the first look only; a tap anywhere on steps 1 to 3 skips it (d163). */
export const isAnimating = (s: Step): boolean => s !== "report";

/**
 * Which day-end this is, from the state: a reload or a late device that has already shown it
 * lands on the report, not on the splash. Not the clock, which a reload loses. The round id is in
 * the key: a typed seed replayed in the same tab is another round and shows its sequence again.
 */
export const seenKey = (game: Pick<State, "seed" | "day" | "phase">, round = 0): string =>
  `mod-dayend:${round}:${game.seed}:${game.day}:${game.phase}`;

/** Storage may be absent or throw (a private window); then the sequence just plays. */
export function wasSeen(key: string): boolean {
  try {
    return globalThis.sessionStorage?.getItem(key) === "1";
  } catch {
    return false;
  }
}

export function markSeen(key: string): void {
  try {
    globalThis.sessionStorage?.setItem(key, "1");
  } catch {
    // Nothing to remember it with; a reload plays the sequence again.
  }
}

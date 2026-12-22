/**
 * The steps of the day-end sequence and how long each lasts (spec 1B, "Day-end sequence" and
 * "Defaults"): splash 3 s, each graph 4 s, then the final report. A tap skips ahead, per device.
 */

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
 * What a page remembers of the day-end sequences it has started (2C, "The sequence is one-shot"):
 * the newest report id whose sequence began. The head's `reportId` says which day end this is; a
 * page that has not started it yet begins at the splash, one that has (or that loaded into the
 * shift) lands on the report. Page memory only: nothing is stored, a reload lands on the report.
 */
export class DayEndMemory {
  private round: unknown = Symbol("no round yet");
  private started = 0;

  /** The first head this page sees: if it is in the shift already, that day end counts as seen. */
  land(round: unknown, reportId: number, inShift: boolean): void {
    if (this.round === round) return;
    this.round = round;
    this.started = inShift ? reportId : 0;
  }

  /** Where the sequence for report `id` starts: the splash the first time, the report after. */
  start(id: number): Step {
    return id > this.started ? "splash" : "report";
  }

  /** The sequence for `id` began (called when its screen mounts): it never starts again. */
  begin(id: number): void {
    if (id > this.started) this.started = id;
  }
}

/**
 * What a run of days is, and what others may ask of one. How it goes on, and what a save has of it, is in `room/run.ts`: only the core of a
 * room asks that.
 *
 * Who asks this: the screens of the day, and every feature that wants to know whether it is day. So it has types and small questions, and
 * nothing in here changes a run. What nobody outside of a room asks has no place here, unless one of these is made of it: as `canForce` is of
 * `PATIENCE`, and `Phase` of `PHASES`.
 */
import type { DayNow } from "./daynow";
import type { Rules } from "./quota";
import type { SharedSteps } from "./upgrades";

/** Seconds that are left when everybody hears that the day is almost over. */
export const LAST_CALL = 120;
/** The hour a day ends on the clock of the city, however long it lasts. */
export const EVENING = 23;
/** Seconds after which the owner can begin the next day without who is not ready. */
export const PATIENCE = 60;
/** Seconds that everybody has to be ready before the next day really begins. */
export const GOES = 3;
/** Seconds to say where the day begins (row 55). */
export const VOTE = 15;

/**
 * What somebody did in one day. `haul`: the most they brought to the bank at once. `jump`: their longest one, in tenths of a
 * second. `combo`: their best one, in hundredths. `hits`: how many jobs of their own list they did.
 */
export interface Tally {
  earned: number;
  banked: number;
  haul: number;
  lost: number;
  downs: number;
  crashes: number;
  arrests: number;
  jump: number;
  combo: number;
  hits: number;
}
export interface Row extends Tally {
  id: string;
  name: string;
}
/** How a day went. `line`: what was in the bank at every half minute. `heats`: the most heat anybody had in each of them. */
export interface Report {
  day: number;
  quota: number;
  banked: number;
  line: number[];
  heats: number[];
  rows: Row[];
}

/**
 * - wait: the day is about to begin. The team looks at the city and says at which safehouse. Before the first day it also
 *   waits for a device that still makes the city.
 * - day: the clock runs. When they begin inside a safehouse it waits for the first one who goes out (feedback 272): until then
 *   `until` is 0.
 * - night: the quota was made. They are in the safehouse, and the next day comes when everybody stands at the spot for that.
 * - over: it was not. That is the end of this saved game (row 292).
 */
export const PHASES = ["wait", "day", "night", "over"] as const;
export type Phase = (typeof PHASES)[number];
export interface Run {
  rules: Rules;
  phase: Phase;
  day: number;
  /**
   * When this phase began and when the day ends, in seconds on the clock of the city. While they wait: when the vote ends,
   * and at night when the next day begins. Both are 0 as long as there is no clock for that.
   */
  since: number;
  until: number;
  /** The safehouse the day begins at, by its number in `homesOf`, and what everybody says before that. */
  place: number;
  picks: Record<string, number>;
  /** How many players the quota is for: who was there when the day began. */
  crew: number;
  quota: number;
  /** In the bank today, on all days together, and what the team still has of that. */
  banked: number;
  total: number;
  wallet: number;
  /** How far what the team earns got better: see `play/upgrades.ts`. */
  ups: SharedSteps;
  line: number[];
  heats: number[];
  /** Who wants to end the day, or is ready for the next one. */
  yes: string[];
  /** The last day that is over. */
  report: Report | null;
  /** What everybody did on all days that are over. `haul` is the best one of those. */
  sums: Row[];
}

/** Everybody is still in the safehouse, and the clock of the day waits for the first one who goes out. */
export const isWaiting = ({ phase, until }: Pick<Run, "phase" | "until">): boolean =>
  phase === "day" && until === 0;
/** They are out in the city, or can go there. Who roams free always is. */
export const isDay = (run: Pick<Run, "phase"> | null): boolean => !run || run.phase === "day";
export const madeIt = ({ banked, quota }: Pick<Run, "banked" | "quota">): boolean =>
  banked >= quota;

/** Whether the owner may begin the next day without who is not ready. */
export const canForce = (run: Pick<Run, "phase" | "since">, now: number): boolean =>
  run.phase === "night" && now - run.since >= PATIENCE;

/** How the day stands, for the top of the screen. */
export const dayNow = (run: Run, now: number): DayNow => ({
  day: run.day,
  waits: isWaiting(run),
  left: isWaiting(run)
    ? run.rules.minutes * 60
    : run.phase === "day"
      ? Math.max(0, run.until - now)
      : null,
  banked: run.banked,
  quota: run.quota,
});

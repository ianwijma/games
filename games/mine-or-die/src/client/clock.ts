/**
 * How fast the factory runs now, for everything the page moves by itself (belt items, arms,
 * machines): the host's cheat time rate in a running day, 0 (all stands still) at a day's end and
 * while a loaded world waits for "Go on".
 */
export const factoryRate = (dayOn: boolean, waiting: boolean, rate: number | undefined): number =>
  dayOn && !waiting ? (rate ?? 1) : 0;

/**
 * The clock the arms' swings (`armCycle`) and the machines' smoke and gantries run on: the host tick
 * now and the factory's rate. While the factory stands (rate 0) host ticks still pass, but no swing
 * does, so the clock stays where it was and all hold their pose; it runs on when the factory does.
 */
export interface ArmClock {
  /** Host ticks, a fraction between snapshots. */
  tick: number;
  /** The rate swings run at: 1 or more. */
  rate: number;
}

/** The clock for this frame, given the last one (null before any), the host tick and the factory's rate. */
export function armClock(prev: ArmClock | null, tick: number, rate: number): ArmClock {
  if (rate <= 0) return prev ?? { tick, rate: 1 };
  return { tick, rate };
}

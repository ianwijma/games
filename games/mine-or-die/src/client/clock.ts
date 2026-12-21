/**
 * The clock the arms' swings run on (`armCycle`): the host tick now and the cheat time rate. While
 * the host's time is paused (rate 0) host ticks still pass, but no swing does, so the clock stays
 * where it was and the arms hold their pose; it runs on from there when time does.
 */
export interface ArmClock {
  /** Host ticks, a fraction between snapshots. */
  tick: number;
  /** The rate swings run at: 1 or more. */
  rate: number;
}

/** The clock for this frame, given the last one (null before any), the host tick and the snapshot's rate. */
export function armClock(prev: ArmClock | null, tick: number, rate: number): ArmClock {
  if (rate <= 0) return prev ?? { tick, rate: 1 };
  return { tick, rate };
}

/**
 * How fast the factory runs now, for everything the page moves by itself (belt items, arms,
 * machines): the host's cheat time rate in a running day, 0 (all stands still) at a day's end and
 * while a loaded world waits for "Go on".
 */
export const factoryRate = (dayOn: boolean, waiting: boolean, rate: number | undefined): number =>
  dayOn && !waiting ? (rate ?? 1) : 0;

/**
 * The clock the arms' swings (`armCycle`) and the machines' smoke and gantries run on: the host tick
 * now less the ticks the factory stood, and the factory's rate. While the factory stands (rate 0)
 * host ticks still pass, but no swing does, so the clock stays where it was and all hold their pose;
 * when the factory runs on, so does the clock, from where it stood.
 */
export interface ArmClock {
  /** The factory's ticks: host ticks (a fraction between snapshots) less the ticks it stood. */
  tick: number;
  /** The rate swings run at: 1 or more. */
  rate: number;
  /** The host tick of the last frame. */
  host: number;
  /** The host ticks that passed while the factory stood. */
  stood: number;
}

/**
 * The host tick going back by more than this is a reload of the owner's world, not the small step
 * back a new snapshot makes of the ticks the page had run ahead (at most 10).
 */
const RELOAD_BACK = 10;

/** The clock for this frame, given the last one (null before any), the host tick and the factory's rate. */
export function armClock(prev: ArmClock | null, tick: number, rate: number): ArmClock {
  // A first frame, or a reloaded world whose ticks start again: the clock is the host's.
  if (!prev || tick < prev.host - RELOAD_BACK) {
    return { tick, rate: rate > 0 ? rate : 1, host: tick, stood: 0 };
  }
  if (rate <= 0) return { tick: prev.tick, rate: prev.rate, host: tick, stood: tick - prev.tick };
  return { tick: tick - prev.stood, rate, host: tick, stood: prev.stood };
}

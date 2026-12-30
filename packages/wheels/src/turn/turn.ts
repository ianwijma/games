/**
 * A thing that turns and stops, as a function of time: it gives a small jolt back, gets up to speed, and locks.
 * It stops on a place that was drawn before (`aimed`), or where the player taps (`tapped`). Counted in places,
 * such as the signs on a drum: more is further. Seconds, and places a second. Pure.
 */
export interface Turning {
  /** Where it stood, in places since ever. */
  readonly from: number;
  readonly since: number;
  readonly speed: number;
  readonly lock: Lock | null;
}
interface Lock {
  /** When it locks, and on which place. */
  readonly at: number;
  readonly to: number;
  /** How far it was from there, and how fast it came in. */
  readonly off: number;
  readonly push: number;
  /** How it bounces: how quickly, and how soon it is over. */
  readonly swing: number;
  readonly calm: number;
}

/** The jolt back before it goes, as when a spring lets go: seconds, and places. */
const JOLT = 0.07;
const BACK = 0.22;
/** Seconds from there until it is up to speed. */
const RAMP = 0.2;
/** The lock takes most of the speed away. This much is left for the bounce. */
const PUSH = 13;
const LOCK = { swing: 2 * Math.PI * 8.5, calm: 17 };
const NUDGE = { swing: 2 * Math.PI * 3.4, calm: 15 };
/** So long after it locked nobody sees it move. */
export const SETTLED = 0.3;

export const still = (at: number): Turning => ({ from: at, since: 0, speed: 0, lock: null });

/** As if nobody stops it. */
function free({ from, since, speed }: Turning, t: number): number {
  const gone = t - since;
  if (speed === 0 || gone <= 0) return from;
  if (gone < JOLT) return from - BACK * Math.sin((Math.PI * gone) / JOLT / 2);
  const u = gone - JOLT;
  // The jolt is made good while it speeds up, so what it went is exactly speed times time.
  const back = BACK * Math.max(0, 1 - u / RAMP);
  return from - back + (u < RAMP ? (speed * u * u) / (2 * RAMP) : speed * (u - RAMP / 2));
}

/** Where it is. Not rounded, and it never starts again at 0. */
export function turnedAt(it: Turning, t: number): number {
  const { lock } = it;
  if (!lock || t < lock.at) return free(it, t);
  const s = t - lock.at;
  if (s > SETTLED * 2) return lock.to;
  const { off, push, swing, calm } = lock;
  const side = (push + calm * off) / swing;
  return lock.to + Math.exp(-calm * s) * (off * Math.cos(swing * s) + side * Math.sin(swing * s));
}

const MOMENT = 0.008;
export const speedAt = (it: Turning, t: number) =>
  (turnedAt(it, t) - turnedAt(it, t - MOMENT)) / MOMENT;

/** Where it ends, or where it stands. Null as long as nobody stopped it. */
export const endOf = (it: Turning): number | null =>
  it.lock ? it.lock.to : it.speed === 0 ? it.from : null;

export const isStill = (it: Turning, t: number) =>
  it.lock ? t > it.lock.at + SETTLED : it.speed === 0;

/** Turns until somebody stops it. */
export const spin = (from: number, since: number, speed: number): Turning => ({
  ...{ from, since, speed },
  lock: null,
});

/**
 * Turns, and locks at the moment `at` on `place`, out of `size` places. Its speed is changed a little so that it
 * comes out exactly. So no two of them go as fast as each other, and that looks real.
 */
export function aimed(
  from: number,
  { since, at, place, size, speed }: Aim & { since: number },
): Turning {
  const time = at - since - JOLT - RAMP / 2;
  const first = (((place - from) % size) + size) % size;
  const rounds = Math.max(0, Math.round((speed * time - first) / size));
  const way = first + rounds * size;
  const own = way / time;
  return {
    ...{ from, since, speed: own },
    lock: { at, to: from + way, off: 0, push: Math.min(PUSH, own), ...LOCK },
  };
}
export interface Aim {
  at: number;
  place: number;
  size: number;
  speed: number;
}

/**
 * The player taps: it locks on what was on the line at `seen`, the moment of the picture they tapped at. By `now`
 * it is a bit further, and goes back to it.
 */
export function tapped(it: Turning, now: number, seen: number): Turning {
  const to = Math.round(free(it, seen));
  const push = Math.min(PUSH, it.speed) * 0.6;
  return { ...it, lock: { at: now, to, off: free(it, now) - to, push, ...LOCK } };
}

/** One place on (1) or back (-1), from where it stands. */
export const nudged = (at: number, way: number, now: number): Turning => ({
  ...{ from: at, since: now, speed: 0 },
  lock: { at: now, to: at + way, off: -way, push: 0, ...NUDGE },
});

/**
 * Lag compensation (plan S4). The host keeps the last 500 ms (15 ticks) of every seat's position in
 * the scratch, a ring keyed by tick: entry `[tick, x, y, aim]` lives at slot `tick mod 16`.
 *
 * A shot or swing carries what the shooter was shown: the muzzle pose and two snapshot ticks with
 * a fraction between them. The moment shown is `from + frac * (to - from)`, clamped to the kept
 * window (older than that uses the oldest kept position; a tick not yet simulated uses the live
 * position). Time `now` is the tick being simulated (in `tick`) or the last simulated tick (in
 * `action`); positions at `now` and later are the live ones, which have not been recorded yet.
 *
 * Gun: targets stand where they were shown; the bullet flies from that moment to now through
 * targets at `shown + age` and the walls, then flies normally. Melee: judged at the moment shown.
 */
import { HISTORY_MS, type Muzzle, type Point, type ShotTiming, TICK_MS } from "@games/realtime";
import type { Target } from "./damage";
import type { Scratch, State } from "./types";
import { mapOf, pl, segmentWallHit, wrapAngle } from "./world";

/** Ticks of history kept: 500 ms. */
export const HISTORY_TICKS = Math.round(HISTORY_MS / TICK_MS);
const RING = HISTORY_TICKS + 1;
/** A reported muzzle further than this from where the host saw the shooter is not believed. */
export const MUZZLE_SLACK = 1.5;

const slot = (tick: number) => ((tick % RING) + RING) % RING;

/** A history with every kept tick holding the state's positions (a new host starts like this). */
export function newHistory(state: State, tick: number): number[][][] {
  return state.players.map((p) => {
    const ring: number[][] = new Array(RING);
    for (let t = tick - HISTORY_TICKS; t <= tick; t++) {
      ring[slot(t)] = [t, p.x, p.y, p.aim, p.gliding ? 1 : 0];
    }
    return ring;
  });
}

/** Records every seat's position at the end of `tick`. */
export function recordHistory(state: State, scratch: Scratch, tick: number): void {
  state.players.forEach((p, seat) => {
    const ring = scratch.history[seat];
    if (!ring) return;
    const e = ring[slot(tick)];
    const gliding = p.gliding ? 1 : 0;
    if (e) {
      e[0] = tick;
      e[1] = p.x;
      e[2] = p.y;
      e[3] = p.aim;
      e[4] = gliding;
    } else ring[slot(tick)] = [tick, p.x, p.y, p.aim, gliding];
  });
}

/**
 * Whether `seat` was still gliding at `time` (fractional ticks, same window and rounding down as
 * `positionAt`). A shot or swing judged at a past moment must not hit a token that had not landed
 * yet, whatever its flag says now. Time at `now` or later uses the live flag.
 */
export function glidingAt(
  state: State,
  scratch: Scratch,
  seat: number,
  time: number,
  now: number,
): boolean {
  const live = pl(state, seat).gliding;
  const t = Math.min(now, Math.max(now - HISTORY_TICKS, time));
  const lo = Math.floor(t);
  if (lo >= now) return live;
  const e = scratch.history[seat]?.[slot(lo)];
  return e && e[0] === lo && e[4] !== undefined ? e[4] === 1 : live;
}

function pointAtTick(state: State, scratch: Scratch, seat: number, tick: number, now: number) {
  const p = pl(state, seat);
  if (tick >= now) return { x: p.x, y: p.y };
  const want = Math.max(tick, now - HISTORY_TICKS);
  const e = scratch.history[seat]?.[slot(want)];
  return e && e[0] === want ? { x: e[1] as number, y: e[2] as number } : { x: p.x, y: p.y };
}

/** Where `seat` was at `time` (fractional ticks), interpolated; clamped to the kept window. */
export function positionAt(
  state: State,
  scratch: Scratch,
  seat: number,
  time: number,
  now: number,
): Point {
  const t = Math.min(now, Math.max(now - HISTORY_TICKS, time));
  const lo = Math.floor(t);
  const a = pointAtTick(state, scratch, seat, lo, now);
  const f = t - lo;
  if (f <= 0) return a;
  const b = pointAtTick(state, scratch, seat, lo + 1, now);
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
}

/** Every living, landed seat at `time`. */
export function targetsAt(state: State, scratch: Scratch, time: number, now: number): Target[] {
  const out: Target[] = [];
  state.players.forEach((p, seat) => {
    if (p.alive && !glidingAt(state, scratch, seat, time, now)) {
      out.push({ seat, ...positionAt(state, scratch, seat, time, now) });
    }
  });
  return out;
}

/** The moment the shooter was shown, in ticks, within the kept window; null for a malformed timing. */
export function shownTime(t: ShotTiming, now: number): number | null {
  if (![t.x, t.y, t.aim, t.from, t.to, t.frac].every(Number.isFinite)) return null;
  const frac = Math.min(1, Math.max(0, t.frac));
  const time = Math.min(now, Math.max(now - HISTORY_TICKS, t.from + frac * (t.to - t.from)));
  return Math.round(time * 1000) / 1000;
}

/**
 * Where the shooter fires from: the reported pose when the host's history puts the shooter within
 * `MUZZLE_SLACK` of it at some tick from the moment shown up to now (and no wall between), else
 * the host's current pose.
 */
export function shooterPose(
  state: State,
  scratch: Scratch,
  seat: number,
  timing: ShotTiming | null,
  now: number,
): Muzzle {
  const p = pl(state, seat);
  const host: Muzzle = { x: p.x, y: p.y, aim: p.aim };
  const shown = timing ? shownTime(timing, now) : null;
  if (!timing || shown === null) return host;
  let best = Number.POSITIVE_INFINITY;
  let at = host as Point;
  for (let t = Math.floor(shown); t <= now; t++) {
    const q = pointAtTick(state, scratch, seat, t, now);
    const d = Math.hypot(q.x - timing.x, q.y - timing.y);
    if (d < best) {
      best = d;
      at = q;
    }
  }
  if (best > MUZZLE_SLACK) return host;
  if (segmentWallHit(mapOf(state), at.x, at.y, timing.x, timing.y) !== null) return host;
  return { x: timing.x, y: timing.y, aim: wrapAngle(timing.aim) };
}

/** How a gun shot is rewound: the pose, the targets at the start, and the span up to now. */
export interface ShotRewind {
  pose: Muzzle;
  /** Targets at the moment shown, for the muzzle segment. */
  targets: Target[];
  /** Ticks (fractional) the bullet is flown through past targets before it flies normally. */
  age: number;
  /** Targets for the sweep that ends at bullet age `a` (0..age): where they were at shown + a. */
  targetsAtAge(a: number): Target[];
}

export function rewindShot(
  state: State,
  scratch: Scratch,
  seat: number,
  timing: ShotTiming,
  now: number,
): ShotRewind | null {
  const shown = shownTime(timing, now);
  if (shown === null) return null;
  return {
    pose: shooterPose(state, scratch, seat, timing, now),
    targets: targetsAt(state, scratch, shown, now),
    age: now - shown,
    targetsAtAge: (a) => targetsAt(state, scratch, shown + a, now),
  };
}

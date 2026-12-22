import { TICK_RATE } from "../tuning";

/**
 * How fast the factory runs now, for everything the page moves by itself (belt items, arms,
 * machines): the host's cheat time rate in a running day, 0 (all stands still) at a day's end and
 * while a loaded world waits for "Go on", while the owner is away on a guest's page, and while the
 * page shows a connection overlay ("reconnecting", "waiting", "switching-host": the page's frame
 * time is frozen and no news comes, so nothing may go on by itself behind the slip).
 */
export const factoryRate = (
  dayOn: boolean,
  waiting: boolean,
  rate: number | undefined,
  ownerAway = false,
  overlaid = false,
): number => (dayOn && !waiting && !ownerAway && !overlaid ? (rate ?? 1) : 0);

/**
 * Is the owner away on this guest's page (gone or hidden, or loading): the runtime has the input off
 * and no connection overlay (the shell's own slip says why), in a round the guest plays and that is
 * not over. Nothing of the factory moves then: no news comes, so the page holds still.
 */
export const ownerAway = (
  isOwner: boolean,
  view: { seat: number | null; inputEnabled: boolean; overlay: unknown; result: unknown },
): boolean =>
  !isOwner &&
  view.seat !== null &&
  !view.inputEnabled &&
  view.overlay === null &&
  view.result === null;

/** Milliseconds of one rules tick. */
export const STEP_MS = 1000 / TICK_RATE;

/** How far past the newest snapshot's host tick the arms' and machines' clock may run (ticks). */
export const HOST_AHEAD_TICKS = 10;

/** The most a smoothed clock speeds up or slows down to meet the news (0.2: 20%). */
export const MAX_CORRECTION = 0.2;
/** The share of the error (in ticks) a clock corrects per tick it runs: about 0.4 s to meet the news. */
const GAIN = 1 / 12;
/** Ticks per tick the newest-news line sinks, so a host that runs a little slow is not outrun. */
const SINK = 0.01;
/**
 * More sink per tick for each tick the line is ahead of the newest news (`off` less the news' own
 * offset): after a stall the news is behind the line by the ticks lost, and a gentle sink alone
 * takes half a minute to let go of them. Close (a late piece of news) it is a little, far it is firm.
 */
const SINK_GAIN = 0.02;
/** Ticks the line may be ahead of the newest news with no extra sink: ordinary lateness (0.2 s). */
const SINK_FREE = 3;
/** Ticks of error at which the correction gain has doubled: gentle when close, firmer when far. */
const GAIN_SOFT = 6;
/** Ticks per tick the remembered lateness of the news fades. */
const LATE_FADE = 0.002;
/** The most lateness (ticks) the cap makes room for: 0.5 s. */
const MAX_LATE = 15;
/** News this many ticks (1 s) behind the best so far is not late but a stall: the line starts over. */
const RESYNC = 30;
/** News going back by more than this is another world's count, not a late piece. */
const RELOAD_BACK = 10;

/**
 * A clock on the owner's ticks that the page runs by itself, between pieces of news that arrive late
 * and unevenly. It keeps the line `off + ftime`: the least delayed news so far puts the owner's tick
 * now (`ftime` is the ticks the page's clock ran at the factory's rate). The clock runs towards that
 * line a little faster or slower (never more than `MAX_CORRECTION`, so never back and never still
 * while it runs) instead of stopping at a limit and jumping at the next piece. The limit stays as a
 * safety: never more than `ahead` ticks (times the rate) plus twice the lateness seen past the newest
 * tick heard, so a pause nobody tells of cannot run it away.
 */
export class SmoothClock {
  /** The estimate of the owner's tick now, or -1 before any news. */
  est = -1;
  /** The newest tick heard, or -1. */
  heard = -1;
  private off = Number.NaN;
  private ftime = 0;
  /** The offset the newest news alone gives (`heard` less `ftime` then). */
  private news = Number.NaN;
  private late = 0;
  private lastAt = -1;

  constructor(private readonly ahead: number) {}

  /** Forgets the news: the next piece starts the clock over. */
  reset(): void {
    this.est = -1;
    this.heard = -1;
    this.off = Number.NaN;
    this.late = 0;
  }

  /** The furthest past the newest tick heard the clock may run now, at `rate`. */
  cap(rate: number): number {
    return this.ahead * Math.max(1, rate) + 2 * this.late;
  }

  /**
   * The clock at frame time `now` (ms), the rate the owner's ticks run at (0 stands) and the newest
   * tick heard (-1 for none). Returns the estimate, or -1 before any news.
   */
  step(now: number, rate: number, heard: number): number {
    const since = this.lastAt < 0 ? 0 : Math.max(0, now - this.lastAt) / STEP_MS;
    this.lastAt = now;
    const dt = since * Math.max(0, rate);
    this.ftime += dt;
    this.late = Math.max(0, this.late - dt * LATE_FADE);
    this.off -= dt * (SINK + SINK_GAIN * Math.max(0, this.off - this.news - SINK_FREE));
    if (heard !== this.heard) this.hear(heard);
    if (this.heard < 0) return -1;
    if (this.est < 0) {
      this.est = this.heard;
    } else {
      const err = this.off + this.ftime - this.est;
      const gain = GAIN * (1 + Math.abs(err) / GAIN_SOFT);
      const corr = Math.max(-MAX_CORRECTION, Math.min(MAX_CORRECTION, err * gain));
      const next = this.est + dt * (1 + corr);
      this.est = Math.max(this.est, Math.min(next, this.heard + this.cap(rate)));
    }
    // A standing clock is at the newest tick heard.
    if (rate <= 0) this.est = Math.max(this.est, this.heard);
    return this.est;
  }

  private hear(heard: number): void {
    if (heard < 0 || (this.heard >= 0 && heard < this.heard - RELOAD_BACK)) this.reset();
    if (heard < 0) return;
    this.heard = heard;
    const cand = heard - this.ftime;
    this.news = cand;
    if (Number.isNaN(this.off) || this.off - cand > RESYNC) {
      // The first news, or one so far behind that the owner stood (or the world is another).
      this.off = cand;
      this.late = 0;
    } else {
      this.late = Math.min(MAX_LATE, Math.max(this.late, this.off - cand));
      this.off = Math.max(this.off, cand);
    }
  }
}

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
 * The arms' clock for this frame from the host's smoothed tick. The host's own ticks run at one a
 * tick whatever the cheat rate (the timed part repeats inside a tick), so the host clock runs at 1
 * and only the swings take the factory's `rate`.
 */
export function stepArmClock(
  host: SmoothClock,
  prev: ArmClock | null,
  now: number,
  heard: number,
  rate: number,
): ArmClock {
  return armClock(prev, host.step(now, 1, heard), rate);
}

/** The clock for this frame, given the last one (null before any), the host tick and the factory's rate. */
export function armClock(prev: ArmClock | null, tick: number, rate: number): ArmClock {
  // A first frame, or a reloaded world whose ticks start again: the clock is the host's.
  if (!prev || tick < prev.host - RELOAD_BACK) {
    return { tick, rate: rate > 0 ? rate : 1, host: tick, stood: 0 };
  }
  if (rate <= 0) return { tick: prev.tick, rate: prev.rate, host: tick, stood: tick - prev.tick };
  return { tick: tick - prev.stood, rate, host: tick, stood: prev.stood };
}

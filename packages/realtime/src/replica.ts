/**
 * The page's copy of a running round (plan R8, R10): the last full game plus applied batches, a
 * short buffer of received snapshots, and what the board pulls each animation frame. The host's own
 * page keeps one too and feeds it from its simulation.
 */
import type { PlayerId } from "@games/game";
import type {
  FrameEvent,
  FrameNear,
  RealtimeFrame,
  ReceivedSnapshot,
  SpectateInfo,
} from "./client";
import {
  type AnyRealtimeGame,
  INTERPOLATION_DELAY_MS,
  type Point,
  type RoundState,
  type ShotTiming,
  TICK_MS,
} from "./types";
import type { BatchMessage, SnapshotMessage, Verdict } from "./wire";

/** How many received snapshots are kept (2 s at 15 a second), and `near` values a board left undrained. */
const KEEP_SNAPSHOTS = 30;
/** How many unacknowledged control samples are replayed for prediction. */
const KEEP_SAMPLES = 60;
/** Visual events a board may leave undrained; older ones are dropped. */
const MAX_PENDING_EVENTS = 256;
/** When drained, events older than this (in ticks, 2 s) behind the newest news are stale effects. */
const STALE_EVENT_TICKS = 60;

/** One board's pull state: events, `near` values and the restored flag are drained per handle. */
export interface FrameSink {
  events: FrameEvent<unknown>[];
  near: FrameNear[];
  restored: boolean;
}

export interface Shown<Snapshot> {
  from: ReceivedSnapshot<Snapshot>;
  to: ReceivedSnapshot<Snapshot>;
  frac: number;
}

export type BatchResult = "applied" | "old" | "gap";

export class Replica<State, Controls, Snapshot, Event> {
  game: RoundState<State> | null = null;
  snaps: ReceivedSnapshot<Snapshot>[] = [];
  readonly sinks = new Set<FrameSink>();
  /** Samples sent and not yet acknowledged by a snapshot, oldest first. */
  private samples: { n: number; controls: Controls }[] = [];
  /** An `applyEvent` failure was logged already (once per replica, not per batch). */
  private applyFailed = false;
  /**
   * `world` games: the page's area cache of the installed round (`WorldCache`), handed to `predict`
   * as its fifth argument. One per round: the session makes a new one when the round changes.
   * `undefined` for a game without a world.
   */
  cache: unknown = undefined;
  /** Called when `clear` dropped a cache, so a board that draws from it re-renders. */
  onCacheDropped: (() => void) | null = null;

  constructor(private readonly definition: AnyRealtimeGame) {}

  clear(): void {
    this.game = null;
    this.snaps = [];
    const hadCache = this.cache !== undefined;
    this.cache = undefined;
    if (hadCache) this.onCacheDropped?.();
    this.clearPrediction();
  }

  /**
   * Drops prediction, pending effects and undrained `near` values (a lost link, a host change). The
   * last frame stays.
   */
  clearPrediction(): void {
    this.samples = [];
    for (const sink of this.sinks) {
      sink.events = [];
      sink.near = [];
    }
  }

  /** Installs a full game whole. `restore` sets `frame.restored` for every board. */
  install(state: RoundState<State>, restore: boolean): void {
    this.game = state;
    this.snaps = [];
    this.clearPrediction();
    if (restore) for (const sink of this.sinks) sink.restored = true;
  }

  /** Keeps the snapshot, and hands its `near` value to every board, unless it is not newer than the newest. */
  snapshot(m: SnapshotMessage<Snapshot>, now: number): boolean {
    if (!this.game) return false;
    const newest = this.snaps[this.snaps.length - 1];
    if (newest && m.t <= newest.tick) return false;
    this.snaps.push({ tick: m.t, at: now, acks: m.a, snapshot: m.d });
    if (this.snaps.length > KEEP_SNAPSHOTS) this.snaps.shift();
    if (m.n !== undefined) {
      for (const sink of this.sinks) {
        sink.near.push({ tick: m.t, at: now, d: m.n });
        if (sink.near.length > KEEP_SNAPSHOTS) sink.near.shift();
      }
    }
    return true;
  }

  /** Applies batch `m.b` if it is the next one. Verdicts go to `onVerdict`. */
  batch(m: BatchMessage<Event>, onVerdict: (v: Verdict) => void): BatchResult {
    const game = this.game;
    if (!game) return "old";
    if (m.b <= game.batch) return "old";
    if (m.b > game.batch + 1) return "gap";
    // Seat changes first, in batch order: this batch's events belong to the seating they announce.
    for (const change of m.sv ?? []) {
      if (change.g > (game.seatGen ?? 0)) {
        game.seats = [...change.seats];
        game.seatGen = change.g;
      }
    }
    for (const [tick, event] of m.ev) {
      try {
        this.definition.applyEvent(game.game, event);
      } catch (error) {
        // The copy is now wrong, and the batch number must not advance over it: report a gap, so
        // the page asks for a full game at once instead of waiting for a number that never skips.
        if (!this.applyFailed) {
          this.applyFailed = true;
          console.error("realtime: applying an event failed; asking for a full game", error);
        }
        return "gap";
      }
      for (const sink of this.sinks) {
        sink.events.push({ tick, event });
        // A board that is not drawing (hidden tab) must not collect effects without bound. The
        // game state above is always applied; only the visual queue is capped.
        if (sink.events.length > MAX_PENDING_EVENTS) sink.events.shift();
      }
    }
    for (const v of m.v) {
      game.acts[v.p] = { n: v.n, ok: v.ok, ...(v.m !== undefined && { error: v.m }) };
      onVerdict(v);
    }
    game.batch = m.b;
    return "applied";
  }

  // -- own samples and prediction -------------------------------------------------

  noteSample(n: number, controls: Controls): void {
    this.samples.push({ n, controls });
    if (this.samples.length > KEEP_SAMPLES) this.samples.shift();
  }

  // -- frames ---------------------------------------------------------------------

  /** The pair of snapshots around `INTERPOLATION_DELAY_MS` behind the newest, at local time `now`. */
  shown(now: number): Shown<Snapshot> | null {
    const snaps = this.snaps;
    const latest = snaps[snaps.length - 1];
    if (!latest) return null;
    const render = latest.tick + (now - latest.at) / TICK_MS - INTERPOLATION_DELAY_MS / TICK_MS;
    const first = snaps[0] as ReceivedSnapshot<Snapshot>;
    if (render <= first.tick) return { from: first, to: first, frac: 0 };
    if (render >= latest.tick) {
      const before = snaps[snaps.length - 2];
      return before ? { from: before, to: latest, frac: 1 } : { from: latest, to: latest, frac: 0 };
    }
    for (let i = snaps.length - 1; i > 0; i--) {
      const to = snaps[i] as ReceivedSnapshot<Snapshot>;
      const from = snaps[i - 1] as ReceivedSnapshot<Snapshot>;
      if (from.tick <= render && render <= to.tick) {
        return { from, to, frac: (render - from.tick) / (to.tick - from.tick) };
      }
    }
    return { from: latest, to: latest, frac: 0 };
  }

  /** Muzzle plus the shown pair, as the host rewinds to it. */
  timing(muzzle: { x: number; y: number; aim: number }, now: number): ShotTiming {
    const shown = this.shown(now);
    return {
      x: muzzle.x,
      y: muzzle.y,
      aim: muzzle.aim,
      from: shown?.from.tick ?? this.game?.tick ?? 0,
      to: shown?.to.tick ?? this.game?.tick ?? 0,
      frac: shown?.frac ?? 0,
    };
  }

  /** Newest snapshot plus the samples the host has not handled yet. */
  predicted(seat: number | null): Point | null {
    const latest = this.snaps[this.snaps.length - 1];
    const game = this.game;
    if (!latest || !game || seat === null || !this.definition.predict) return null;
    const ack = latest.acks[seat] ?? 0;
    this.samples = this.samples.filter((s) => s.n > ack);
    return this.definition.predict(
      latest.snapshot,
      seat,
      this.samples.map((s) => s.controls),
      game.game,
      this.cache,
    );
  }

  frame(
    sink: FrameSink,
    now: number,
    seat: number | null,
    live: boolean,
  ): RealtimeFrame<State, Snapshot, Event> {
    const latest = this.snaps[this.snaps.length - 1] ?? null;
    let events = sink.events as FrameEvent<Event>[];
    sink.events = [];
    const last = events[events.length - 1];
    if (last) {
      // Returning to a hidden tab: drop effects from long ago instead of playing them all at once.
      const newest = Math.max(latest?.tick ?? 0, last.tick);
      events = events.filter((e) => newest - e.tick <= STALE_EVENT_TICKS);
    }
    const near = sink.near;
    sink.near = [];
    const restored = sink.restored;
    sink.restored = false;
    return {
      now,
      latest,
      shown: this.shown(now),
      predicted: live ? this.predicted(seat) : null,
      events,
      near,
      restored,
      game: this.game,
    };
  }
}

// -- spectating ----------------------------------------------------------------------

/**
 * Who the camera follows. Keeps `followed` while it is still a candidate; when it fell or left,
 * moves to the next candidate after it in the old order, else the first.
 */
export function pickFollowing(
  previous: PlayerId | null,
  oldOrder: readonly PlayerId[],
  candidates: readonly PlayerId[],
): PlayerId | null {
  if (candidates.length === 0) return null;
  if (previous !== null && candidates.includes(previous)) return previous;
  if (previous !== null) {
    const at = oldOrder.indexOf(previous);
    for (let i = at + 1; at >= 0 && i < oldOrder.length; i++) {
      const id = oldOrder[i] as PlayerId;
      if (candidates.includes(id)) return id;
    }
  }
  return candidates[0] as PlayerId;
}

export function spectateInfo(following: PlayerId | null, candidates: PlayerId[]): SpectateInfo {
  return { following, candidates };
}

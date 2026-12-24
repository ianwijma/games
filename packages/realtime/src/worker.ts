/**
 * The simulation and how the host's page talks to it (plan R5, R9).
 *
 * The simulation runs in a Web Worker that the game supplies: an entry file that imports its pure
 * rules and calls `runRealtimeWorker`:
 *
 * ```ts
 * // games/boxed-in/src/worker.ts
 * import { runRealtimeWorker } from "@games/realtime";
 * import { game } from "./game";
 * runRealtimeWorker(game);
 * ```
 *
 * and the game module creates it: `createWorker: () => new Worker(new URL("./worker.ts",
 * import.meta.url), { type: "module" })`. The page wraps it with `workerPort`. Tests and local
 * play use `inProcessSimulation`, the same loop on an injected clock with no worker.
 *
 * Only the host's page runs a simulation. Its own page then receives snapshots, batches and full
 * games locally, through the same code path as a guest.
 */
import type { PlayerId } from "@games/game";
import type { Json } from "@games/protocol";
import type { Clock } from "@games/relay-core";
import { RealtimeSimulation } from "./simulation";
import type {
  AnyHostTools,
  AnyRealtimeGame,
  RealtimeResult,
  RoundState,
  ShotTiming,
} from "./types";
import type { SeatsEvent, Verdict } from "./wire";

/**
 * Page -> simulation. `sim` is the id the page gave the run in `start` or `load`; the simulation
 * echoes it on everything it sends, and the page drops messages from any other run, so a worker
 * from an older connection, round or epoch can never speak.
 */
export type PageToSim =
  /** A new round. The simulation builds the state with `setup` and tick 0. */
  | {
      t: "start";
      sim: number;
      players: { id: PlayerId; name: string }[];
      config: unknown;
      /** Seeds RoundState.rng. */
      seed: number;
      round: number;
      /** Relay clock minus the simulation's clock, ms (see `clock`). */
      offset: number;
      /** The room owner now (`ctx.owner`); absent or null: none known. */
      owner?: PlayerId | null;
    }
  /** Continue a saved round (new host, reload of the host). Held controls start neutral. */
  | {
      t: "load";
      sim: number;
      state: RoundState<unknown>;
      offset: number;
      /** Additive: seats of the round that the relay no longer has. All are knocked out first. */
      missing?: PlayerId[];
      /** The room owner now (`ctx.owner`); absent or null: none known. */
      owner?: PlayerId | null;
      /** Additive: the tools flag of `state` is this worker's own build, on or off (every run start). */
      own?: true;
      /** Additive: the room's config, for the definition's `ownerWaitMs` and `approveJoiners`. */
      config?: unknown;
      /**
       * Additive, `world` games: how the worker builds its world: `WorldDef.create({ config, seed,
       * save })`. `save` null is a new world; else the world's save data (`WorldDef.fromSave`).
       */
      world?: { seed: number; save: Json | null };
    }
  /**
   * Additive, `world` games: the page wants area pieces for these seats (their queues in the core
   * are empty); `budget` is the bytes the core can take for the seat now. The answers come in the
   * next `save` message. Seats are player ids. `s` is the seat's stream number when it asked; the
   * answer echoes it, so an answer to a stream that was reset since is recognised and dropped.
   */
  | { t: "areaWant"; seats: { seat: PlayerId; budget: number; s?: number }[] }
  /** Additive, `world` games: a seat's cache news (`WorldCache.news`), for `WorldDef.areaAck`. */
  | { t: "areaAck"; seat: PlayerId; news: Json }
  /** Additive, `world` games: a seat's area stream restarted (`WorldDef.areaReset`). */
  | { t: "areaReset"; seat: PlayerId }
  /**
   * Additive. The room owner changed (a leave, the owner grace running out, a takeover). Replaces
   * the simulation's in-memory owner; the same value twice changes nothing.
   */
  | { t: "owner"; player: PlayerId | null }
  /** Additive: asks for the current round; answered with a `full` message (after a pending batch). */
  | { t: "full" }
  /** Fresh relay-clock offset; the simulation's relay time is `clock.now() + offset`. */
  | { t: "clock"; offset: number }
  /** A control sample that passed the page's wire checks (round, epoch, generation, order). */
  | {
      t: "controls";
      player: PlayerId;
      /** Echoed per seat in snapshots as the last handled sequence. */
      n: number;
      /** Relay-clock ms of the sample. */
      at: number;
      /** Raw; the simulation runs `parseControls`. */
      controls: unknown;
      shot?: ShotTiming;
      /** True when `controls` is the page's neutral stand-in (input off), not the player's sample. */
      standIn?: boolean;
    }
  /** An action that passed the wire checks. The simulation judges it, or answers a repeat. */
  | { t: "action"; player: PlayerId; n: number; action: unknown; shot?: ShotTiming }
  /** Relay says the seat dropped or came back. On drop its held controls become neutral. */
  | { t: "connected"; player: PlayerId; connected: boolean }
  /**
   * The seat left or was kicked: `playerGone`, once. With `lateJoin` it is queued and applied at
   * the next tick boundary, which also removes the seat; a let-in still queued for it is dropped.
   */
  | { t: "gone"; player: PlayerId }
  /**
   * Additive, `lateJoin` only: the owner let `player` in. Queued and applied at the next tick
   * boundary, after departures (guards, then `admit`, then the seat is added).
   */
  | { t: "letin"; player: { id: PlayerId; name: string }; connected?: boolean }
  /** The relay confirmed the save of this tick. The simulation may run MAX_AHEAD_TICKS past it. */
  | { t: "confirmed"; tick: number }
  /**
   * Additive (2B). Copies the round at this tick boundary and answers with `captured` (the same
   * `id`). With `pause` the simulation then stays paused (no tick, no action applied, no save)
   * until `resume`, `stop` or a new `load`.
   */
  | { t: "capture"; id: number; pause: boolean }
  /** Additive (2B). Ends the pause of a `capture` and goes on from this moment (no catch-up). */
  | { t: "resume" }
  /**
   * Additive, `world` games (2C, "World lifetime"): the host term ended. Sets `hostHeld`, cancels
   * the tick timer and drops the outbox, unflushed events and verdicts (verdicts stay in `acts`).
   * Independent of the 2B capture pause: `resume` never clears it and `unhold` never clears that.
   */
  | { t: "hold" }
  /**
   * Additive, `world` games. Only while `hostHeld`, and only with a `sim` newer than the run's: the
   * run takes `sim`, clears every seat's held input, lets the `missing` seats it still has depart
   * (its own seating and `seatGen` stand: no head sets them), raises `worldEpoch` by one and
   * answers with one `captured` (no `id`) under the new `sim`. May repeat (a refused capture).
   */
  | { t: "rebind"; sim: number; missing: PlayerId[]; offset: number }
  /**
   * Additive, `world` games. Ends `hostHeld`: only when `sim` is the run's and `tick` is the tick
   * of the last `rebind`'s `captured`; sets `confirmedTick` to it. A stale or duplicate one is
   * ignored. Never ends a capture pause (a finalization fence keeps it).
   */
  | { t: "unhold"; sim: number; tick: number }
  /**
   * Additive, `world` games (2A background pause): the owner's page is hidden (`hidden: true`) or
   * visible again. A flag of its own: no tick while it is set, and clearing it re-anchors the clock
   * (the hidden time is not caught up). Independent of `hostHeld` and the 2B capture pause.
   */
  | { t: "hidden"; hidden: boolean }
  /** Stop ticking for good (round over, host lost, tab hidden). */
  | { t: "stop" };

/** Simulation -> page. Every message carries the `sim` of the run that produced it. */
export type SimToPage<State = unknown, Snapshot = unknown, Event = unknown> =
  /** Every SNAPSHOT_EVERY ticks. `acks[seat]` = last handled control sequence. */
  | {
      t: "snapshot";
      sim: number;
      tick: number;
      acks: number[];
      snapshot: Snapshot;
      /** `lateJoin` only: the seat generation the snapshot was built under. */
      sg?: number;
      /**
       * Additive, `world` games with a `near`: what `WorldDef.near` gave each seat, each at most
       * `NEAR_BYTES`. A seat it gave nothing is not in it; absent when no seat is.
       */
      near?: [seat: PlayerId, d: Json][];
    }
  /** Events and verdicts since the previous batch; only sent when there is something. */
  | {
      t: "batch";
      sim: number;
      b: number;
      events: [tick: number, event: Event][];
      verdicts: Verdict[];
      /** `lateJoin` only: seat changes in this batch, in order. */
      seats?: SeatsEvent[];
    }
  /** Additive, `lateJoin` only: `admit` refused the let-in of `player`; it stays pending. */
  | { t: "refused"; sim: number; player: PlayerId; why: string }
  /**
   * Additive. The whole round for a full-game message. Sent right after `start` and `load` (before
   * the first tick; after a load it already contains the knock-outs of missing seats) and in
   * answer to `full`. `state.batch` is the last batch number it contains: pending events are
   * flushed as a batch before it.
   */
  | {
      t: "full";
      sim: number;
      state: RoundState<State>;
      bytes?: number;
      /**
       * Additive. A host tool asked for a resync: the page sends this to every seat and installs
       * it as its own copy (instead of answering the pending requests).
       */
      all?: true;
    }
  /**
   * Additive. A host tool call was accepted and announced `text`: the page posts it in chat as a
   * note about `player`.
   */
  | { t: "note"; sim: number; player: PlayerId; text: string }
  /**
   * Every SAVE_EVERY ticks: the page commits it. The state already counts batch `state.batch`.
   * `bytes` is the UTF-8 size of the state's JSON, measured on the string the copy was made
   * from, so the page can check the whole message size without encoding the state again.
   */
  | {
      t: "save";
      sim: number;
      state: RoundState<State>;
      bytes?: number;
      /** `world` games: this tick's pieces for the seats the page asked for, in the order asked. */
      area?: { seat: PlayerId; pieces: Json[]; s?: number }[];
    }
  /** The round ended on this state; the simulation stopped. The page calls `DriverContext.end`. */
  | { t: "over"; sim: number; state: RoundState<State>; result: RealtimeResult }
  /** Paused because it is MAX_AHEAD_TICKS past the last confirmed save. */
  | { t: "waiting"; sim: number; tick: number }
  /**
   * Additive (2B). The answer to `capture`: a copy of the round at the tick boundary. Posted after
   * every `keep` of the ticks it holds, so the page's host store is complete when it arrives.
   */
  | {
      t: "captured";
      sim: number;
      /**
       * The request id of a 2B disk capture. Its answer is matched by this id alone, never fenced
       * by the run id or by held state. Absent: the answer to a `rebind` (2C), fenced by `sim`.
       */
      id?: number;
      state: RoundState<State>;
      /** A `rebind`'s answer: the UTF-8 size of the state's JSON, for the page's 48,000 guard. */
      bytes?: number;
      /** `world` games: `WorldDef.toSave(head, world)` taken at the same tick boundary. */
      save?: Json;
      /**
       * Additive (2C). A disk capture: ms this simulation could not tick because of it, by its own
       * clock. The copy and `toSave` of this one, plus the post (structured clone) of the capture
       * before it: its own post cannot be in the message. No waiting in any queue.
       */
      block?: number;
    }
  /**
   * Additive. The rules called `ctx.keep`: the page stores `value` under `key` in its host store,
   * outside the saved round. Posted at once, so before every later `save` and `full`.
   */
  | { t: "keep"; sim: number; key: string; value: Json }
  /**
   * Additive. The definition's `ownerWaitMs` or `approveJoiners` changed value (evaluated after
   * `start`/`load` and after every tick; the first evaluation counts as a change). Only the
   * changed fields are present.
   */
  | { t: "hooks"; sim: number; ownerWaitMs?: number; approveJoiners?: boolean }
  /** A rules exception; the simulation stopped. `show`: a GameError, so its text is for the player. */
  | { t: "error"; sim: number; message: string; show?: true };

/** The page's handle on one simulation, worker or in-process. */
export interface SimulationPort {
  post(message: PageToSim): void;
  /** Returns an unsubscribe function. */
  listen(listener: (message: SimToPage) => void): () => void;
  /** Ends it at once; no message arrives afterwards. */
  terminate(): void;
}

/** Makes a fresh simulation. Called once per host term; the old one is terminated first. */
export type CreateSimulation = () => SimulationPort;

/** The parts of a worker's global scope the loop uses. */
export interface WorkerScope {
  postMessage(message: unknown): void;
  addEventListener(type: "message", listener: (event: { data: unknown }) => void): void;
}

export interface RunWorkerOptions {
  /** Default: the worker's global scope. */
  scope?: WorkerScope;
  /** Default: the system clock. */
  clock?: Clock;
  /**
   * Loads the host tool code (a test build). The worker holds every message until it resolves, so
   * the tools are there when a round starts or loads. Absent: no tools, `@tools` is refused. A
   * loader that fails is logged and the worker goes on without tools.
   */
  tools?: () => Promise<AnyHostTools>;
}

/**
 * Runs the tick loop inside a worker. Fixed step of TICK_MS on `clock`; after a stall it catches
 * up at most MAX_CATCHUP_TICKS and skips the rest of the gap.
 */
export function runRealtimeWorker(
  definition: AnyRealtimeGame,
  options: RunWorkerOptions = {},
): void {
  const scope = options.scope ?? (globalThis as unknown as WorkerScope);
  const simulation = new RealtimeSimulation(definition, options.clock ?? workerClock, (message) =>
    scope.postMessage(message),
  );
  const loader = options.tools;
  if (!loader) {
    scope.addEventListener("message", (event) => simulation.handle(event.data as PageToSim));
    return;
  }
  // Messages wait, in order, until the tool code is loaded (or failed to load).
  let queue: PageToSim[] | null = [];
  scope.addEventListener("message", (event) => {
    const message = event.data as PageToSim;
    if (queue) queue.push(message);
    else simulation.handle(message);
  });
  const release = () => {
    const waiting = queue ?? [];
    queue = null;
    for (const message of waiting) simulation.handle(message);
  };
  loader().then(
    (tools) => {
      simulation.setTools(tools);
      release();
    },
    (error) => {
      console.error("realtime: the host tools failed to load; going on without them", error);
      release();
    },
  );
}

/**
 * The worker's clock in epoch ms (`timeOrigin + now()`, monotonic but on the same scale as the
 * page's `Date.now()`), so the page's `offset` (relay time minus its own clock) is right for it too.
 */
const workerClock: Clock = {
  now: () => performance.timeOrigin + performance.now(),
  setTimer: (fn, ms) => setTimeout(fn, ms),
  clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/** Wraps a Worker running `runRealtimeWorker`. */
export function workerPort(worker: Worker): SimulationPort {
  const listeners = new Set<(message: SimToPage) => void>();
  let ended = false;
  const onMessage = (event: MessageEvent) => {
    if (ended) return;
    for (const listener of [...listeners]) listener(event.data as SimToPage);
  };
  worker.addEventListener("message", onMessage);
  return {
    post(message) {
      if (!ended) worker.postMessage(message);
    },
    listen(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    terminate() {
      if (ended) return;
      ended = true;
      listeners.clear();
      worker.removeEventListener("message", onMessage);
      worker.terminate();
    },
  };
}

/** The same loop in this thread, for tests (fake clock) and play without workers. */
export function inProcessSimulation(
  definition: AnyRealtimeGame,
  options: { clock: Clock; tools?: AnyHostTools | (() => Promise<AnyHostTools>) },
): SimulationPort {
  const listeners = new Set<(message: SimToPage) => void>();
  let ended = false;
  const loader = typeof options.tools === "function" ? options.tools : null;
  const simulation = new RealtimeSimulation(
    definition,
    options.clock,
    (message) => {
      for (const listener of [...listeners]) if (!ended) listener(message);
    },
    loader ? null : ((options.tools as AnyHostTools | undefined) ?? null),
  );
  // With a loader (local play), messages wait in order until the tool code is there, as in the worker.
  let waiting: PageToSim[] | null = null;
  if (loader) {
    waiting = [];
    const release = () => {
      const queued = waiting ?? [];
      waiting = null;
      for (const message of queued) if (!ended) simulation.handle(message);
    };
    loader().then(
      (tools) => {
        simulation.setTools(tools);
        release();
      },
      (error) => {
        console.error("realtime: the host tools failed to load; going on without them", error);
        release();
      },
    );
  }
  return {
    post(message) {
      if (ended) return;
      if (waiting) waiting.push(message);
      else simulation.handle(message);
    },
    listen(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    terminate() {
      ended = true;
      listeners.clear();
      simulation.dispose();
    },
  };
}

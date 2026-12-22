/**
 * What the page gets (plan R10, R11): a session like the turn-based one for the lobby and results
 * screens, plus a handle for the board. The board samples input, queues actions and pulls one
 * frame per animation frame. Frames never go through React state.
 */
import type {
  Phase,
  PlayerId,
  Session,
  SessionOptions,
  SessionPlayer,
  SessionSnapshot,
} from "@games/game";
import type { Json } from "@games/protocol";
import type { ReactNode } from "react";
import type { AnyHostTools, Muzzle, Point, RealtimeResult, RoundState } from "./types";
import type { CreateSimulation } from "./worker";

/** How a queued one-off action ended. */
export type ActionOutcome = "accepted" | "refused" | "cancelled";

export interface ActionAnswer {
  /** "cancelled": the round ended, was aborted or restored to before it, or the session closed. */
  outcome: ActionOutcome;
  /** Refusal message from the rules, for a toast. */
  message?: string;
}

/**
 * Shown over the frozen last frame while gameplay input is off. "waiting": nothing arrives from
 * the host. "switching-host": the relay named a new host, its full game has not arrived.
 * "reconnecting": our own link is down. Null: playing normally.
 */
export type ConnectionOverlay = "waiting" | "switching-host" | "reconnecting" | null;

/** A snapshot as received, with the local time it arrived. */
export interface ReceivedSnapshot<Snapshot> {
  tick: number;
  /** Local ms on the session's clock (same clock as `RealtimeFrame.now`). */
  at: number;
  /** Last handled control sequence per seat. */
  acks: number[];
  snapshot: Snapshot;
}

/** One event as applied to the page's copy of the round. */
export interface FrameEvent<Event> {
  tick: number;
  event: Event;
}

/** Everything the canvas needs for one animation frame. */
export interface RealtimeFrame<State, Snapshot, Event> {
  /** Local ms on the session's clock when the frame was built. */
  now: number;
  /** Newest snapshot received, or null before the first. */
  latest: ReceivedSnapshot<Snapshot> | null;
  /**
   * What to draw other players from: the two snapshots around `INTERPOLATION_DELAY_MS` behind the
   * newest, and how far between them (0..1). Lerp `from` -> `to` by `frac`. The runtime stamps the
   * same three values into shot timing, so what you draw is what the host rewinds to.
   */
  shown: {
    from: ReceivedSnapshot<Snapshot>;
    to: ReceivedSnapshot<Snapshot>;
    frac: number;
  } | null;
  /** Your own token: newest snapshot plus your unhandled samples, via `definition.predict`. */
  predicted: Point | null;
  /** Events applied since the previous frame, in order. Drained by `frame()`. */
  events: FrameEvent<Event>[];
  /**
   * True when the round copy was replaced since the previous frame (Start, host change, rejoin,
   * restore). Clear effects, smoothing and animations; do not replay anything older.
   */
  restored: boolean;
  /** The page's copy of the round (last full game plus applied batches). */
  game: RoundState<State> | null;
}

/** Spectating after a knock-out (C7). Null while you still play. */
export interface SpectateInfo {
  /** Who the camera follows now; null when nobody is left to follow. */
  following: PlayerId | null;
  /** Who you may follow, in switching order (from `definition.spectate`). */
  candidates: PlayerId[];
}

/**
 * The low-rate part, the session's `view` while a round runs. Changes on a full game, a batch,
 * an overlay or spectate change; never per frame.
 */
export interface RealtimeView<State> {
  round: number;
  /** Your seat index in the round, or null when you wait for the next lobby. */
  seat: number | null;
  /** The page's copy of the round. Null until the first full game. */
  game: RoundState<State> | null;
  /** Set once the round has a result. */
  result: RealtimeResult | null;
  overlay: ConnectionOverlay;
  /** False while frozen (overlay, no full game yet, not in the round, round over). */
  inputEnabled: boolean;
  spectate: SpectateInfo | null;
  /**
   * Fixed-owner rooms, owner only: the run's worker failed before its first full game. The shell
   * shows "The world could not be loaded." with Retry (`RealtimeSession.retryLoad`) and Leave.
   */
  loadFailed?: true;
  /**
   * `lateJoin` games, a joiner the owner has not let in yet: this device is in the room but not in
   * the round (no game data). The shell shows "Waiting for the owner to let you in." `why` is the
   * reason the game's `admit` gave the last time the owner tried, or null.
   */
  pending?: { why: string | null };
  /**
   * `lateJoin` games, the owner's page only: everyone in the room who waits to be let in (a roster
   * peer that is not in the head's seats). Present, possibly empty, while a round is playing.
   */
  joiners?: PendingJoiner[];
}

/** Someone who waits for the owner's tap (`RealtimeView.joiners`). */
export interface PendingJoiner {
  id: PlayerId;
  name: string;
  /** What `admit` answered on the last tap ("The world is full for this version."), else null. */
  why: string | null;
}

/** The board's handle. Owned by the session; `detach` ends one board's use of it. */
export interface RealtimeHandle<State, Controls, Action, Snapshot, Event> {
  /**
   * The current held controls, whenever input changes. The runtime samples the newest 30 times a
   * second. Pass `shot` (muzzle and aim as drawn) on firing samples; the runtime adds the snapshot
   * pair of the last `frame()` this handle returned, taken at the moment of this call, so the shot
   * describes the frame the player saw. Ignored while input is off.
   */
  setControls(controls: Controls, shot?: Muzzle): void;
  /**
   * Queues a one-off action. In order, one outstanding at a time, kept across a reload until
   * answered or the round ends. Pass `shot` for a melee swing.
   */
  act(action: Action, shot?: Muzzle): Promise<ActionAnswer>;
  /** Builds the frame for this animation frame. Call once per frame; it drains `events`. */
  frame(): RealtimeFrame<State, Snapshot, Event>;
  /** Spectate: follow this player, or the next candidate. */
  follow(target: PlayerId | "next"): void;
  /** Sends neutral controls and stops draining events for this board. Safe to call twice. */
  detach(): void;
}

/**
 * The owner's let-in controls (`lateJoin` games), for a board that shows them itself, e.g. in its
 * menu. The list is `RealtimeView.joiners`.
 */
export interface JoinActions {
  /** The definition's `approveJoiners`: with it a joiner can also be refused. */
  approve: boolean;
  /** Lets a pending joiner in; false when it cannot be done now. */
  letIn(id: PlayerId): boolean;
  /** Refuses a pending joiner: it is kicked. */
  refuse(id: PlayerId): boolean;
}

/** Props of a real-time game's Board (packages/react passes these). */
export interface RealtimeBoardProps<State, Controls, Action, Config, Snapshot, Event> {
  handle: RealtimeHandle<State, Controls, Action, Snapshot, Event>;
  view: RealtimeView<State>;
  me: PlayerId | null;
  players: SessionPlayer[];
  config: Config;
  phase: Exclude<Phase, "lobby">;
  isOwner: boolean;
  /** Owner only, at results; also aborts a running round. */
  backToLobby(): Promise<void>;
  /** Leave for good. Resolves once the relay removed the seat. */
  leave(): Promise<void>;
  serverNow(): number;
  /**
   * Shell-supplied chat for the board. `inline()` returns the chat filling the box it is placed
   * in (transcript and composer, no button). While mounted, the shell hides the floating chat.
   * Absent when the shell has no chat.
   */
  chat?: { inline(): ReactNode };
  /**
   * Host store reader (see `RealtimeContext.keep`). The host reads its own map; a guest asks the
   * host and the board re-renders when the answer arrives. `keys()` is null until known.
   */
  kept?: KeptReader;
  /**
   * Only on the owner's page of a `lateJoin` game: the let-in controls. The shell also shows its
   * own banner; a board may list the joiners in its menu with these. Absent for everyone else.
   */
  joinActions?: JoinActions;
}

/** Reads the host store (`RealtimeContext.keep`). Wherever the host is, the same calls work. */
export interface KeptReader {
  /** The host reads its map; a guest's first call for a key asks the host and returns "loading". */
  get(key: string): KeptEntry;
  /** The keys the host holds, or null until a guest's answer arrives. */
  keys(): string[] | null;
}

/** One host-store lookup. */
export type KeptEntry =
  | { state: "loading" }
  | { state: "ready"; value: Json }
  | { state: "missing" };

/**
 * The real-time session: the core session (lobby, ready, config, owner, start, results, back to
 * lobby) with the real-time driver in its slot. `getSnapshot().view` is the RealtimeView while a
 * round runs or has ended, null in the lobby, so packages/react's lobby works unchanged.
 * `act` is not used: actions go through the handle.
 */
export interface RealtimeSession<State, Controls, Action, Config, Snapshot, Event>
  extends Session<never, RealtimeView<State>, Config> {
  /** A handle for one mounted board. The same session serves every attach. */
  attach(): RealtimeHandle<State, Controls, Action, Snapshot, Event>;
  /**
   * Sends a host tool call (test tools): the action `{ type: "@tools", id, args }`, queued like
   * the board's own actions. Refused by a host without tool code, or in a round that is not a
   * tools round. Resolves "cancelled" outside a round you play.
   */
  tool(id: string, args?: unknown): Promise<ActionAnswer>;
  /**
   * The host store reader for `RealtimeBoardProps.kept`. A change (an answer, a new keep) makes
   * `getSnapshot()` return a new view, so a board that reads it re-renders.
   */
  readonly kept: KeptReader;
  /**
   * Owner, fixed-owner rooms, after `RealtimeView.loadFailed`: starts the run again from the same
   * head. Does nothing otherwise.
   */
  retryLoad(): void;
  /**
   * The definition's `approveJoiners` as last evaluated (the worker's while a run is active, the
   * page's otherwise). Meaningful on the host (the owner's page).
   */
  approveJoiners(): boolean;
  /**
   * `lateJoin` games, the owner's page: who waits to be let in, in join order (the same list as
   * `RealtimeView.joiners`; a change makes `getSnapshot()` return a new view). Empty elsewhere.
   */
  joiners(): PendingJoiner[];
  /**
   * The owner taps "Let in" for a pending seat. The worker admits it at its next tick boundary
   * (departures first); `admit` may refuse, which shows as `PendingJoiner.why`. False when this
   * page cannot do it (not the host, no run, the id is not pending). The owner's tap only: a
   * game never calls it on its own.
   */
  letIn(id: PlayerId): boolean;
  /** The owner refuses a pending seat: it is kicked and never gets game data. */
  refuse(id: PlayerId): boolean;
  /** Debug counters, or null when they are off (the default). */
  stats(): RealtimeStats | null;
}

/** What the lobby and results screens read; the same shape as the turn-based snapshot. */
export type RealtimeSessionSnapshot<State, Config> = SessionSnapshot<RealtimeView<State>, Config>;

/** Whether the tab is in front. Injected so tests can drive it; the default reads `document`. */
export interface Visibility {
  /** True while the tab is visible (also the "in front" flag sent with controls). */
  visible(): boolean;
  /** Calls `listener` on every change. Returns an unsubscribe function. */
  subscribe(listener: () => void): () => void;
}

/**
 * Debug counters for load and handover tests. Off by default (`session.stats()` is null). On when
 * `RealtimeSessionOptions.stats` is true or `globalThis.__RT_STATS__ === true` when the session is
 * made; then the session also publishes the object as `globalThis.__rtStats`. Times are wall ms
 * (`performance.timeOrigin + performance.now()`), the same scale as `Date.now()`.
 */
export interface RealtimeStats {
  /** Host: the simulation paused for a missing save confirmation (`waiting`). */
  pauses: number;
  /** Host: saves committed and their total encoded size (state plus commit envelope). */
  saves: number;
  saveBytes: number;
  maxSaveBytes: number;
  /** Host: ms from sending a commit to its `committed`, one entry per save (capped). */
  saveLatencies: number[];
  /** Host: `[tick, wall ms]` for each snapshot the simulation produced (capped, newest kept). */
  snapshots: [number, number][];
  /** Device: wall ms of each full game installed, and whether it was a restore. */
  fulls: { at: number; restore: boolean }[];
  /** Device: wall ms of each frame that was restored and accepted input (first frame after a full game). */
  restoredFrames: number[];
  /** Device: the newest frame's predicted position and newest snapshot tick, if any. */
  pose: { x: number; y: number; tick: number; at: number } | null;
}

export interface RealtimeSessionOptions extends SessionOptions {
  /** Count debug figures (see `RealtimeStats`). Default: on only when `globalThis.__RT_STATS__ === true`. */
  stats?: boolean;
  /** Makes the host's simulation. Default: in-process on `clock` (tests, local play). */
  createSimulation?: CreateSimulation;
  /**
   * Host tool code for the default in-process simulation (local play on a test build). Loaded
   * lazily; messages to the simulation wait for it. Ignored with `createSimulation` (a worker
   * loads its own tools, see `runRealtimeWorker`).
   */
  tools?: () => Promise<AnyHostTools>;
  /** Local ms for frames and receive times. Default: the clock's `now` when `clock` is given, else performance.now(). */
  now?: () => number;
  /** Default: `document.visibilityState` (always visible without a document). */
  visibility?: Visibility;
}

/** Opens rooms in "realtime" mode with MAX_SEATS seats. */
export { createRealtimeSession, roundViewOf } from "./session";

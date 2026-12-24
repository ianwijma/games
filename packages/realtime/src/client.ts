/**
 * What the page gets (plan R10, R11): a session like the turn-based one for the lobby and results
 * screens, plus a handle for the board. The board samples input, queues actions and pulls one
 * frame per animation frame. Frames never go through React state.
 */
import type {
  ChatChannel,
  Phase,
  PlayerId,
  SaveEnvelope,
  SaveKind,
  SaveRun,
  Session,
  SessionOptions,
  SessionPlayer,
  SessionSnapshot,
} from "@games/game";
import type { Json } from "@games/protocol";
import type { ReactNode } from "react";
import type { AreaStats } from "./area";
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

/** One `near` value of this seat (`WorldDef.near`), as it came with a snapshot. */
export interface FrameNear {
  /** Tick of the snapshot it came with. */
  tick: number;
  /** Local ms it arrived, on the same clock as `ReceivedSnapshot.at`. */
  at: number;
  /** What `near` returned for this seat. Any JSON: check it like everything from the wire. */
  d: Json;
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
   * `world` games with a `near`: every value that came for this seat since the previous frame, oldest
   * first. Drained by `frame()`. A board that is not drawing keeps the newest 2 s. Empty otherwise.
   */
  near: FrameNear[];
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
   * With `loadFailed`: why, for the owner. The shell's text of a load that settled as an error, or
   * that of the GameError the game threw while it made its world.
   */
  loadMessage?: string;
  /**
   * `world` games, owner only: the world's head leaves no room beside it for the pieces of the area
   * stream (the head takes the whole 64,000 bytes of a commit, counted packed), so the guests get no
   * more of the map until it gets smaller. The shell or the game may say so. The core logs it once.
   */
  areaStopped?: true;
  /**
   * `world` games, owner only: a reload found this world's save missing or damaged on this device
   * (2B's load settled "missing" or "invalid" on each of `WORLD_LOAD_TRIES` reads, a second apart).
   * Nothing was installed and the room is NOT closed: it stays, and the guests keep waiting, until
   * the owner taps Leave. The shell shows the load sheet with `loadMessage`
   * (`WORLD_SAVE_LOST_MESSAGE`: "This world's save is missing or damaged on this device."), Retry
   * (one more read) and Leave. The stored row, if any, is left as it is.
   */
  saveLost?: "missing" | "invalid";
  /**
   * Fixed-owner rooms, guests: the owner's wait or load is over, but the round's full game after
   * it has not come yet. The shell keeps the "loading the world" slip up until it does. The owner's
   * own page (2C): its world is still being read and installed after a reload; the shell shows
   * its own "loading the world" slip instead of the board.
   */
  ownerLoading?: true;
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
  /** 2B (d123): the device id the peer joined with (`PeerInfo.meta.device`, 1 to 64 characters), else absent. */
  device?: string;
}

// -- saves (2B) -----------------------------------------------------------------------------

/**
 * A copy of the owner's round taken inside one tick (`RealtimeSession.capture`, the teardown
 * capture). The shell turns it into a stored row: it knows the world id, name, revision and clock.
 */
export interface RealtimeCapture<State = unknown> {
  /** Why it was taken. The teardown capture decides this itself; `capture()` takes it from its options. */
  kind: SaveKind;
  /** The round's tick at the capture; two captures of one world at the same tick are one save. */
  tick: number;
  round: number;
  /** The game's own part of the round (a private copy). */
  state: State;
  /** What the runtime owns: `rng`, `tick`, `round` and the action marks. */
  run: SaveRun;
  /** The page's host store at the capture; absent while it is empty. */
  kept?: Record<string, Json>;
  /** `capture({ ended: true })`: the world is over (d31). */
  ended: boolean;
  /**
   * 2B: who the capture belongs to, from the session option `stampCapture`, read when the capture
   * was asked for (the trigger), never when the worker answered. Absent without that option.
   */
  stamp?: CaptureStamp | null;
  /**
   * The run ended with this capture (the teardown capture of a closing page or a lost link of a
   * game without `world`): it is the run's last state. Absent on every capture whose worker lives
   * on (`capture()`, a `world` page's link-loss save, a new world's first save).
   */
  teardown?: true;
  /**
   * Ms the capture kept the simulation from ticking, as the worker measured it (2C): its own work,
   * never the time a message waited in a queue. What the shell spaces its recovery copies by.
   */
  blockMs?: number;
  /**
   * The envelope to store: `data` from the definition's `toSave`, `meta` from its `meta`,
   * `gameVersion` from the build. Throws what the hooks throw (a Failed capture).
   */
  toEnvelope(world: {
    worldId: string;
    name: string;
    createdAt: number;
    savedAt: number;
    revision: number;
    generatorVersion?: number;
    /** What the world was made with (`SaveEnvelope.setup`). */
    setup?: Json;
  }): SaveEnvelope;
}

/**
 * The run a capture was taken from (2B run binding). `runId` counts the runs the owner's page has
 * seen, so an older run has a smaller one; `worldId` is the world that run saves under, or null
 * while it has none yet (a new world still opening, or none could be opened).
 */
export interface CaptureStamp {
  worldId: string | null;
  runId: number;
}

/** What `RealtimeSession.capture` takes. */
export interface CaptureOptions {
  /** The worker stays paused at the captured tick until `resume()` or the end. Default true. */
  pause?: boolean;
  /** Default "leave". */
  kind?: SaveKind;
  /** Default false. */
  ended?: boolean;
  /**
   * A recovery copy, not a save (2C, "Recovery copy"): the capture is not noted as the run's
   * newest, so a teardown or link capture at the same tick is still taken and written as a full
   * save. Use it with `pause: false`.
   */
  recovery?: boolean;
  /**
   * 2C, opt-in: how long to wait for the worker's answer, ms (default `CAPTURE_TIMEOUT_MS`, 1 s).
   * A capture nobody waits for (a recovery copy, an autosave) may wait longer on a slow device.
   */
  timeoutMs?: number;
  /**
   * 2C, opt-in: the request timed out (it resolved null), but the worker answered after all. The
   * capture of that answer is handed here, once, and nowhere else. It is a true picture of its own
   * tick, stamped at the request; whether it may still be written is the caller's to decide.
   */
  onLate?(capture: RealtimeCapture): void;
}

/**
 * The finalization fence (2B R3-M6): while it is held the owner's page keeps the room's
 * watchdog fed and starts no run, across term changes. Only an explicit step ends it.
 */
export interface FinalizationFence {
  /** The operation ended (`leaveConfirmed` or `finish` was sent, the move left the room): no restart. */
  release(): void;
  /** The operation was stopped (a Failed or Fenced write): the fence lifts and the run restarts. */
  cancel(): void;
  /**
   * The caller's save error shows (or no longer does): with it the fence commits `owner: "away"`, so
   * the relay's countdown bounds the hold. Without a fence on the way out it sends `ownerBack`.
   */
  setError(showing: boolean): void;
}

/** What the shell's one load of the world settled as (same-room recovery). */
export type RestoreOutcome =
  // "save": the stored row as read (the runtime validates and loads it).
  | { status: "save"; envelope: unknown }
  | { status: "missing" }
  // "invalid": the row was read and validated and is corrupt (the run goes on from the room's copy).
  | { status: "invalid" }
  // "error": the row could not be used (unreadable, newer than this page, a failed read, or damaged
  // so the shell will not replace it). The owner sees the load error (Retry, Leave); nothing is
  // installed from the checkpoint. `kind` is the shell's label, `message` its text.
  | { status: "error"; kind: string; message: string };

/**
 * Same-room recovery (d118): the owner's page restores its world from the save instead of the
 * checkpoint. The shell passes it only for a game with `saves` and a world bound to this room.
 */
export interface RealtimeRestore {
  /**
   * Called when this page first becomes host of a running round as the room's fixed owner, at most
   * once per page while it returns a promise (the runtime keeps it: a re-election never loads
   * twice). Null: this page has no world for this room, so nothing is held back.
   */
  load(): Promise<RestoreOutcome> | null;
  /**
   * Continue, reloaded in the lobby: the owner's page has no `fromSave` any more, but the room's
   * world is still on file. Asked in the lobby (and by Start) until it returns a promise, once. A
   * "save" outcome that loads (not ended) is what the next Start uses, like `fromSave`; anything
   * else leaves the next Start a fresh world. Null: this page has no world for this room.
   */
  loadForStart?(): Promise<RestoreOutcome> | null;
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
  /** Builds the frame for this animation frame. Call once per frame; it drains `events` and `near`. */
  frame(): RealtimeFrame<State, Snapshot, Event>;
  /** Spectate: follow this player, or the next candidate. */
  follow(target: PlayerId | "next"): void;
  /** Same as `RealtimeSession.capture`. */
  capture(options?: CaptureOptions): Promise<RealtimeCapture<State> | null>;
  /** Same as `RealtimeSession.resumeCapture`. */
  resumeCapture(): void;
  /** Same as `RealtimeSession.fence`. */
  fence(): FinalizationFence;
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

/**
 * `world` games: the page's area cache (the object `predict` gets) and a signal for its changes.
 * The cache is changed in place, so a reader watches `version()`: it moves when an item was
 * installed or dropped and when a new round made a new cache.
 */
export interface AreaCacheReader<Cache> {
  /** The cache of the installed round, or undefined before the first full game. */
  get(): Cache | undefined;
  /** Counts the changes; never goes back. */
  version(): number;
  /** Calls `listener` after every change. Returns an unsubscribe function. */
  subscribe(listener: () => void): () => void;
}

/** Props of a real-time game's Board (packages/react passes these). */
export interface RealtimeBoardProps<
  State,
  Controls,
  Action,
  Config,
  Snapshot,
  Event,
  Cache = unknown,
> {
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
  chat?: {
    inline(): ReactNode;
    /** The room's messages, to read (a sound for a new line): not to send with. */
    messages: Pick<ChatChannel, "subscribe" | "getSnapshot">;
  };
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
  /**
   * `world` games only: the page's area cache, the same object `predict` gets. Changed in place:
   * draw from it on every frame, and let `areaVersion` re-render the board when an item installs.
   * Undefined for a game without `world`, and before the first full game.
   */
  areaCache?: Cache;
  /** `world` games only: moves whenever `areaCache` changed (see `AreaCacheReader.version`). */
  areaVersion?: number;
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
export interface RealtimeSession<State, Controls, Action, Config, Snapshot, Event, Cache = unknown>
  extends Session<never, RealtimeView<State>, Config> {
  /** `world` games: the area cache and its change signal (see `AreaCacheReader`). Undefined otherwise. */
  readonly area: AreaCacheReader<Cache> | undefined;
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
   * The owner picks another world in the lobby: the next Start on this page begins from this stored
   * envelope, as with `fromSave`, or with null as a fresh world. It takes the place of whatever the
   * page was made with or was still reading. Also after Back to lobby. False, and nothing changes,
   * outside the lobby, on a guest's page and for a game without `saves`.
   */
  pickSave(envelope: unknown): boolean;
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
  /**
   * Owner's page, definitions with `saves` (2B). The worker copies the round at the next tick
   * boundary and the promise resolves with it; with `pause` (the default) the worker stays paused
   * at that tick, sends nothing and applies nothing until `resume()`, a restart or the end. Null
   * when this page has no run, the definition has no `saves`, or the worker does not answer within
   * `CAPTURE_TIMEOUT_MS` (1 s). Does not call `onCapture`.
   */
  capture(options?: CaptureOptions): Promise<RealtimeCapture<State> | null>;
  /** Lets a worker that `capture` paused go on, from this moment. Nothing else. */
  resumeCapture(): void;
  /**
   * Owner's page: holds the finalization fence until one of its steps ends it (see
   * `FinalizationFence`). While any fence is held, `holding()` is true, no run is started and the
   * fence's own 2 s timer re-commits the head. Several fences are counted.
   */
  fence(): FinalizationFence;
  /** Debug counters, or null when they are off (the default). */
  stats(): RealtimeStats | null;
  /**
   * `world` games, owner's page: why a reload found no usable save (see `RealtimeView.saveLost`),
   * or null. Set once the reads are used up, until Retry asks again.
   */
  saveLost(): "missing" | "invalid" | null;
  /**
   * True from `destroy` (or a close) until the teardown capture it asked for was handed to
   * `onCapture`: the page that is going has one last save on its way. A page that reloads
   * recovers only after it landed (`awaitLingering`).
   */
  teardownPending(): boolean;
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
  /** `world` games, owner's page: the area transport's counters (live object). */
  area?: AreaStats;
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
  /**
   * 2B, definitions with `saves`: the owner's page lost its link or is closing while it runs the
   * round. The runtime asks the worker for a capture first (kind `linkLost`, or `release` when a
   * relay drain time is known or the close says `why: "update"` or `outdated`) and hands it here,
   * once per loss and never twice for one tick. The writer lives in the shell and goes on after
   * the session is disposed.
   */
  onCapture?(capture: RealtimeCapture): void;
  /**
   * 2B run binding: read when a capture is asked for (a teardown's trigger, or `capture()`), and
   * put on the capture as `stamp`, so the shell's writer can refuse a capture of another run.
   */
  stampCapture?(): CaptureStamp | null;
  /**
   * 2C: the page still holds a run that a `capture({ pause: true })` paused (its save holds: a
   * hidden page, a save error sheet, a Leave under way). While it returns true the runtime never
   * resumes that worker on its own (a cancelled fence, a reconnect); the page calls
   * `resumeCapture` when its last hold ends. Absent: nothing holds it.
   */
  captureHeld?(): boolean;
  /** 2B, same-room recovery (d118). See `RealtimeRestore`. */
  restore?: RealtimeRestore;
  /**
   * 2B, Continue: the first round started on this page starts from this stored envelope
   * (`loadSave` with `refuseEnded`; `rejoin` maps the new seats; `rng` and `tick` come back; the
   * host store is filled from `kept`). A save that does not load refuses Start with its text.
   */
  fromSave?: unknown;
  /**
   * 2B: a round was started on this page. `usedSave`: it began from a stored save (`fromSave` or
   * the lobby load), so it is that world; false: a fresh world, which the shell binds to its own
   * new world identity unless it is the first run of a brand-new world. `round`: the round id
   * of the started run (its captures carry it).
   */
  onRunStart?(event: { usedSave: boolean; round: number }): void;
}

/** Opens rooms in "realtime" mode with MAX_SEATS seats. */
export { createRealtimeSession, roundViewOf } from "./session";

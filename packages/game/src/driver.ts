/**
 * The driver slot (plan task R2).
 *
 * One session owns the one `RoomClient`, the one commit sequence and everything around a round:
 * players, ready flags, config, owner, Start, End and back to lobby. It hands "play" to a driver.
 *
 * A driver has two parts:
 * - pure hooks the session runs on the host inside its own commit pipeline (`setup`, `act`,
 *   `deadline`/`onDeadline`, `isOver`, `view`). The turn-based rules use only these: every change
 *   is one commit, as today.
 * - an optional live part (`live`) for a driver that runs its own loop and sends its own
 *   messages. The real-time driver (`@games/realtime`) uses it; it commits through
 *   `DriverContext.commit` instead of through actions.
 *
 * The checkpoint stays `SessionState<P, C>` (engine.ts): the driver's play state sits in its
 * `game` field. For turn games `P` is the game's own state, so the saved shape does not change.
 */
import type { RoomStatus, TokenStorage, Transport } from "@games/net";
import type {
  Channel,
  Json,
  Outgoing,
  PeerEvent,
  PeerInfo,
  Recipient,
  RoomInfo,
  RoomMode,
} from "@games/protocol";
import type { Clock } from "@games/relay-core";
import type { Random } from "./random";
import type { LobbyPlayer, Phase, PlayerId } from "./types";

/** What the session needs to know about a game, whatever drives its play. */
export interface SessionGame<C> {
  /** Lowercase letters, digits and dashes. */
  id: string;
  /** Everyone in a room must match. */
  version: number;
  minPlayers: number;
  maxPlayers: number;
  defaultConfig: C;
  /** Normalise untrusted config from the owner; throw GameError if invalid. */
  validateConfig?(config: unknown): C;
}

/** Given to `setup` on the host when the owner starts a round. */
export interface DriverSetup<C> {
  /** The round's players in seat order. Fixed for the whole round. */
  players: LobbyPlayer[];
  config: C;
  /** The session's seeded generator; its state is saved as `SessionState.rng`. */
  random: Random;
  /** Relay clock, ms. */
  now: number;
  /**
   * Unique, growing id of this round within the room: the `seq` of the commit that starts it. A
   * relay restored from a file raises every seq by `RESTORE_SEQ_GAP`, so a later round never
   * reuses an id. Turn games ignore it.
   */
  round: number;
}

/** Given to `act` and `onDeadline`. */
export interface DriverStep {
  random: Random;
  /** Relay clock, ms. */
  now: number;
}

/**
 * Plugs a kind of play into the session. `P` is the play state (plain JSON, saved in the
 * checkpoint), `Slice` what the UI gets as `SessionSnapshot.view`, `C` the config.
 */
export interface PlayDriver<P, Slice, C> {
  /** Room mode the session opens rooms in. In "realtime" every session-made commit carries `realtimePhase`. */
  mode: RoomMode;
  /** Room size passed to the relay on create. Turn: maxPlayers + 8 (spectators). Real-time: maxPlayers. */
  maxPeers(game: SessionGame<C>): number;
  /**
   * Who plays when the owner starts. "all": every lobby seat (turn). "connected": only seats
   * connected when the host accepts Start (real-time, plan R11); the rest wait for the next lobby.
   * The Start button's player count must count the same way.
   */
  seatsAtStart: "all" | "connected";
  /** Host: builds the play state when the owner starts. Throw GameError to refuse Start. */
  setup(ctx: DriverSetup<C>): P;
  /**
   * Host, turn style: applies one numbered player action (types without "@"). `play` is a private
   * copy: mutate it or return a new one. Throw GameError to refuse. Absent: every game action is
   * refused (real-time games send their actions through their own channel).
   */
  act?(play: P, actor: PlayerId, action: { type: string }, ctx: DriverStep): P;
  /** Relay-clock time at which `onDeadline` must run, or null. The session keeps one alarm for it. */
  deadline?(play: P): number | null;
  /** Runs when the deadline passes; must move or clear it. Same copy rules as `act`. */
  onDeadline?(play: P, ctx: DriverStep): P;
  /** Checked after setup, act and onDeadline: true moves the session to "ended". */
  isOver(play: P): boolean;
  /**
   * What `viewer` gets inside the session's view messages (`null` viewer = spectator). Turn:
   * the game's `view`. Real-time: only the round's result (or null); its game data travels on the driver's own messages.
   */
  view(play: P, viewer: PlayerId | null): Json | null;
  /**
   * Optional: the id of the round `play` belongs to. It travels in every view message (`round`),
   * so a device that was away across back-to-lobby and a new Start sees a different round under
   * the same phase and calls `LiveDriver.phase` again. Turn games leave it out.
   */
  roundOf?(play: P): number | null;
  /** Creates the live part, once per session (also under React StrictMode). */
  live?(ctx: DriverContext<P>): LiveDriver<P, Slice>;
}

/** What the session gives a live driver. All getters read the current value. */
export interface DriverContext<P> {
  status(): RoomStatus;
  me(): PlayerId | null;
  room(): RoomInfo | null;
  /** True only while connected and named host by the relay, after the session took the role. */
  isHost(): boolean;
  epoch(): number;
  /**
   * Changes on every link loss, reconnect, host change and phase change. Capture it when work
   * starts (a worker, a queued send, a commit) and drop the work if it differs when it goes out.
   */
  term(): number;
  phase(): Phase | null;
  /** The round's players in seat order (the lobby list outside a round). */
  players(): LobbyPlayer[];
  /**
   * What `PlayDriver.view` last returned for this device, from the session's own view message (the
   * same for every room member, also one that is not in the round). Null before the first view.
   */
  shared(): Json | null;
  /**
   * The room owner: on the host the session's current state (in memory, so it can be ahead of the
   * last commit); on a guest the last view's owner. Null when none is known.
   */
  owner(): PlayerId | null;
  /** Round id (`PlayDriver.roundOf`) of the confirmed view the UI shows; null before one or outside a round. */
  round(): number | null;
  /** Relay clock estimate, ms. */
  serverNow(): number;
  /** Sends on the room. Messages must not use `k: "act"`, `k: "view"` or `k: "ack"` (the session's own). */
  send(to: Recipient, data: Json, channel?: Channel): boolean;
  /**
   * Host: a chat line the host makes itself about `about` (a test tool announcing what it did),
   * with no chat budget. False when not host or `about` is not in the room.
   */
  note(about: PlayerId, text: string): boolean;
  /**
   * Host, while "playing": saves `play` as the checkpoint, with the session's current lobby fields,
   * and delivers `out` atomically. No `realtimePhase` (no change). Returns the commit's seq, or
   * null when not host or not connected. The relay's confirmation arrives as `LiveDriver.committed`.
   */
  commit(play: P, out?: Outgoing[]): number | null;
  /**
   * Bytes of the whole encoded `commit` message that `commit(play, out)` would send, without the
   * play state itself (the session's lobby fields, the envelope and `out`). Add the encoded size
   * of `play` to get the total, so a driver that already holds the play state's JSON need not
   * encode it again. 0 when not host.
   */
  commitOverhead(out?: Outgoing[]): number;
  /**
   * Host, while "playing": the round is over. The session commits `play` once with phase "ended"
   * (and `realtimePhase: "ended"`), sends the view messages and tells the driver via `phase`.
   * Returns the seq or null.
   */
  end(play: P): number | null;
  /** Host: give up the role (hidden tab). */
  handoff(to?: PlayerId): boolean;
  /** The driver's `snapshot()` changed: rebuild the session snapshot and notify subscribers. */
  refresh(): void;
}

/** What a live driver gives the session. Every callback runs synchronously inside the session. */
export interface LiveDriver<P, Slice> {
  /**
   * The relay named a host (also on the first `host` event after a reconnect). When we became host
   * during "playing" or "ended", `play` is the play state restored from the checkpoint; otherwise
   * null. Runs before the session's own takeover commit, which then saves `save()`, so a driver
   * can settle seats that vanished (plan R9) before anything is sent. When the checkpoint is of
   * another phase or round than this page last knew (the relay was restored from an older save),
   * `phase` is called first, with `play` null, so the driver drops what belonged to the old one.
   */
  host(event: {
    isHost: boolean;
    hostId: PlayerId | null;
    epoch: number;
    phase: Phase | null;
    play: P | null;
  }): void;
  status(status: RoomStatus): void;
  /**
   * A peer joined, resumed, dropped, left or was kicked. While "playing" the session only updates
   * its lobby fields in memory (owner grace) and makes no commit of its own: they ride on the
   * driver's next `commit`.
   */
  peer(event: { ev: PeerEvent; peer: PeerInfo }): void;
  /**
   * Optional. Host only: the room owner changed (a leave, a kick, the owner grace running out, a
   * takeover). Called at the end of every `reconcileAndCommit` when the owner differs from the last
   * value given to this driver, and always once after a takeover commit. After `peer` for the
   * same event, so a driver orders `gone` before the new owner.
   */
  owner?(id: PlayerId | null): void;
  /** A room message whose `k` is not the session's own. */
  message(from: PlayerId, data: Json, channel: Channel): void;
  /** The relay stored the host's commit with this seq (any commit, also the session's own). */
  committed(seq: number): void;
  /**
   * The phase changed, on every device. Host: right after its commit was sent; `play` is the play
   * state of that commit (the fresh one from `setup` at Start). Guest: when the view message
   * arrives; `play` is null.
   */
  phase(event: { phase: Phase; play: P | null }): void;
  /** Host: the latest play state, for a commit the session makes itself. Null when it has none. */
  save(): P | null;
  /** The UI slice; becomes `SessionSnapshot.view`. Null in the lobby. */
  snapshot(): Slice | null;
  /** The session is destroyed or left: stop workers and timers, answer every waiting promise. */
  dispose(): void;
}

export interface SessionCoreOptions<P, Slice, C> {
  game: SessionGame<C>;
  driver: PlayDriver<P, Slice, C>;
  transport: Transport;
  storage?: TokenStorage;
  clock?: Clock;
  seed?: number;
  reconnect?: { minMs: number; maxMs: number };
  /** Join with `game.version + TEST_BUILD_VERSION` (see `SessionOptions.testBuild`). */
  testBuild?: boolean;
}

// The session with a driver slot (`createSession(game, options)` is
// `createSessionCore({ game, driver: turnDriver(game), ...options })`) lives in session.ts, the
// turn-based rules as the first driver in engine.ts. Re-exported here so this file stays the one
// place to import the driver contract from.
export { turnDriver } from "./engine";
export { createSessionCore } from "./session";

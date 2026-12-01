/**
 * Test table for real-time games (plan R6). Simulated players in one room, all in memory, on one
 * fake clock: ticks, timers and single deliveries happen in time order. Every simulation runs
 * in-process. Deterministic for a given seed.
 */
import type { PlayerId } from "@games/game";
import type { FakeClock, Hub, HubSnapshot } from "@games/relay-core";
import type { ActionAnswer, RealtimeSession } from "./client";
import type { Muzzle, RealtimeGameDefinition, RoundState } from "./types";

/** Which way a message travels, seen from one player. */
export type Direction = "up" | "down";

/** A message seen by a test filter: who sent it, to whom, on which channel, and its payload. */
export interface Traffic {
  from: PlayerId;
  to: PlayerId | "relay";
  channel: "reliable" | "volatile" | "commit";
  /** The `d` of a send, the `state` of a commit. */
  data: unknown;
}

export interface RealtimeTableOptions {
  /** Count or names. Default: the game's minPlayers. */
  players?: number | string[];
  seed?: number;
  /** "fast" (default): 1 ms reconnects. "real": the real reconnect and handshake timings. */
  profile?: "fast" | "real";
  /** One-way delay of every message, ms. Default 0. */
  latencyMs?: number;
}

export interface RealtimeTable<State, Controls, Action, Config, Snapshot, Event> {
  /** Index = seat order. All joined in one room, phase "lobby". Replaced on `reload`. */
  sessions: RealtimeSession<State, Controls, Action, Config, Snapshot, Event>[];
  /** The relay hub in use; a different object after `restart`. */
  readonly hub: Hub;
  clock: FakeClock;

  /** Delivers everything due now (and microtasks) without moving the clock. */
  settle(): Promise<void>;
  /** Settles while waiting for a session call. */
  run<T>(pending: Promise<T>): Promise<T>;
  /** Moves the clock, firing ticks, timers and deliveries in time order. */
  advance(ms: number): Promise<void>;
  /** `advance(n * TICK_MS)`. */
  ticks(n: number): Promise<void>;
  /** Everyone ready, the owner starts, until every player has the full game. */
  start(): Promise<void>;
  /** The owner goes back to the lobby. */
  backToLobby(): Promise<void>;

  /** Sets a player's held controls through its board handle. */
  setControls(player: number, controls: Controls, shot?: Muzzle): void;
  /** Queues an action through the board handle and settles until it is answered. */
  act(player: number, action: Action, shot?: Muzzle): Promise<ActionAnswer>;
  /** That player's copy of the round. */
  game(player: number): RoundState<State> | null;
  /** The host simulation's current round, or null. */
  hostGame(): RoundState<State> | null;
  /** The round in the relay's checkpoint (the last confirmed save), or null. */
  savedGame(): RoundState<State> | null;

  indexOf(playerId: PlayerId): number;
  /** Index of the session the relay treats as host, -1 if none. */
  hostIndex(): number;
  /** Hard-drops the host's socket, settles, returns the new host index. */
  killHost(): Promise<number>;
  /** Hard drop, no reconnect until `reconnect`. */
  disconnect(player: number): Promise<void>;
  reconnect(player: number): Promise<void>;
  /** Page reload: destroys the session and resumes the seat with a fresh one. */
  reload(player: number): Promise<void>;
  /** Page and worker stop processing anything; the socket stays alive. */
  freeze(player: number): void;
  wake(player: number): Promise<void>;
  /** Only the player's simulation stops; the page keeps running. */
  freezeSimulation(player: number): void;
  wakeSimulation(player: number): Promise<void>;
  /** Tab hidden or shown (drives the "in front" flag and the host's handoff). */
  setVisible(player: number, visible: boolean): Promise<void>;

  /** Adds `ms` to every message one player sends ("up") or receives ("down"). Returns an undo. */
  delay(player: number, direction: Direction, ms: number): () => void;
  /** Drops volatile messages to or from `player` that match. Returns an undo. */
  dropVolatile(player: number, match: (message: Traffic) => boolean): () => void;
  /** Loses the next message queued at the relay that matches. */
  loseQueued(match: (message: Traffic) => boolean): void;
  /** Holds the relay's `committed` answers to the host until the returned release is called. */
  holdConfirmations(): () => Promise<void>;

  /** The hub's snapshot now, deep-copied: the "file" for `restart`. */
  snapshot(): HubSnapshot;
  /**
   * The relay process dies and comes back. Default: from a snapshot taken now. A stale one is a
   * crash to an older file, `null` an empty relay. Returns when everyone reconnected or was told
   * their seat or room is gone.
   */
  restart(options?: { snapshot?: HubSnapshot | null; downMs?: number }): Promise<void>;
}

export function createRealtimeTable<
  State,
  Controls,
  Action extends { type: string },
  Config,
  Snapshot,
  Event,
  Scratch,
>(
  _definition: RealtimeGameDefinition<State, Controls, Action, Config, Snapshot, Event, Scratch>,
  _options: RealtimeTableOptions = {},
): Promise<RealtimeTable<State, Controls, Action, Config, Snapshot, Event>> {
  throw new Error("not implemented");
}

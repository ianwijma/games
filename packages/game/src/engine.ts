import type { Json, Outgoing, PeerId, PeerInfo } from "@games/protocol";
import type { PlayDriver, SessionGame } from "./driver";
import { createRandom } from "./random";
import {
  type GameDefinition,
  GameError,
  type LobbyPlayer,
  type Phase,
  type PlayerId,
} from "./types";

/** What the host checkpoints. `S` is the driver's play state (the game's own state for turn games). */
export interface SessionState<S, C> {
  phase: Phase;
  players: LobbyPlayer[];
  ownerId: PlayerId | null;
  /** Relay time at which the owner was first seen disconnected while others were present. */
  ownerAwaySince?: number | null;
  config: C;
  game: S | null;
  /** State of the seeded generator (see createRandom). */
  rng: number;
  /** Highest action number applied per peer; makes retries idempotent. */
  acks: Record<PlayerId, number>;
  /** The last few refused actions per peer, so a retry after a lost reply still learns the verdict. */
  rejects: Record<PlayerId, RejectedAction[]>;
  /**
   * Optional room metadata (2B, d253): set only by the host through `Session.setRoomMeta`, at most
   * `ROOM_META_MAX_BYTES`. In the checkpoint and in every view. Absent when never set, so the
   * commits and views of games that never set it are unchanged.
   */
  roomMeta?: Json;
}

/** The most bytes (UTF-8 of the JSON) the room metadata may take. */
export const ROOM_META_MAX_BYTES = 1024;

export interface RejectedAction {
  n: number;
  error: string;
}

export const MAX_REJECTS = 8;

/**
 * Refused actions kept per peer while a live driver plays. A checkpoint of the largest real-time
 * game has to stay under its size limit; during play the session's own actions are only the
 * lobby's, so one remembered refusal is enough.
 */
export const LIVE_MAX_REJECTS = 1;

/** Keeps only the newest `max` refusals of every peer. Mutates `state`. */
export function trimRejects<S, C>(state: Pick<SessionState<S, C>, "rejects">, max: number) {
  for (const id of Object.keys(state.rejects ?? {})) {
    const list = state.rejects[id];
    if (list && list.length > max) state.rejects[id] = list.slice(-max);
  }
}

/**
 * True when a command that was issued in round `issued` (`@lobby` carries it) would hit another
 * round now: a retry that arrives after the relay was restored to an older checkpoint must not
 * abort a round its sender never saw. `null`/absent `issued` means the sender knew no round.
 */
export function staleRoundCommand<S, Sl, C>(
  driver: PlayDriver<S, Sl, C>,
  state: SessionState<S, C>,
  action: { type: string },
  issued: number | null | undefined,
): boolean {
  if (action.type !== "@lobby" || issued === null || issued === undefined) return false;
  if (state.phase === "lobby" || state.game === null) return false;
  const current = driver.roundOf?.(state.game) ?? null;
  return current !== null && current !== issued;
}

export type BuiltInAction =
  | { type: "@ready"; ready: boolean }
  | { type: "@config"; config: unknown }
  | { type: "@start" }
  | { type: "@lobby" };

export interface ViewPayload<V, C> {
  phase: Phase;
  players: LobbyPlayer[];
  ownerId: PlayerId | null;
  config: C;
  game: V | null;
  /** Round id from `PlayDriver.roundOf`; absent for turn games and outside a round. */
  round?: number;
  /** `SessionState.roomMeta`; absent when never set. */
  roomMeta?: Json;
}

/** Host -> peer, inside a commit. */
export interface ViewMessage<V, C> {
  k: "view";
  seq: number;
  ack: number;
  /** Actions of this peer with number <= ack that were refused (the rest were applied). */
  rej: RejectedAction[];
  v: ViewPayload<V, C>;
}

type AnyGame<S, C> = GameDefinition<S, { type: string }, unknown, C>;

export function initialState<S, C>(game: SessionGame<C>, rng: number): SessionState<S, C> {
  return {
    phase: "lobby",
    players: [],
    ownerId: null,
    config: structuredClone(game.defaultConfig),
    game: null,
    rng,
    acks: {},
    rejects: {},
  };
}

/**
 * How long a disconnected owner keeps the role. A page reload is a disconnect of a second or two;
 * without this the owner would lose Start and the settings every time they refreshed.
 */
export const OWNER_GRACE_MS = 15_000;

/**
 * While a fixed-owner page loads (from `ownerBack` to its first `ready` commit) it repeats its
 * head this often, so the relay's watchdog (3 s) never removes a slow but live owner.
 */
export const OWNER_HEARTBEAT_MS = 2_000;
/** Forgets the action answers of seats the relay has removed, so a checkpoint cannot grow with turnover. */
export function pruneAnswers<S, C>(
  state: Pick<SessionState<S, C>, "acks" | "rejects">,
  peers: readonly PeerInfo[],
) {
  const ids = new Set(peers.map((p) => p.id));
  for (const id of Object.keys(state.acks ?? {})) if (!ids.has(id)) delete state.acks[id];
  for (const id of Object.keys(state.rejects ?? {})) if (!ids.has(id)) delete state.rejects[id];
}

/**
 * Brings the player list and owner in line with who is in the room. Mutates `state`.
 *
 * The owner is a player, or at the results screen any peer. An owner whose seat is gone (left or
 * kicked) loses the role at once; only a disconnected owner whose seat is kept gets the grace period.
 *
 * `fixedOwner` (the relay's `creator` of a fixed-owner room): that seat is the owner, whatever
 * its connection does. There is no grace period and the role never passes on.
 */
export function reconcile<S, C>(
  game: { maxPlayers: number },
  state: SessionState<S, C>,
  peers: readonly PeerInfo[],
  now: number,
  fixedOwner: PlayerId | null = null,
) {
  const byId = new Map(peers.map((p) => [p.id, p]));
  pruneAnswers(state, peers);
  if (state.phase === "lobby") {
    const before = new Map(state.players.map((p) => [p.id, p]));
    state.players = [...peers]
      .sort((a, b) => a.joinedAt - b.joinedAt)
      .slice(0, game.maxPlayers)
      .map((p) => ({ id: p.id, name: p.name, ready: before.get(p.id)?.ready ?? false }));
  }
  if (fixedOwner !== null && byId.has(fixedOwner)) {
    state.ownerId = fixedOwner;
    state.ownerAwaySince = null;
    return;
  }
  const connected = (id: PeerId) => byId.get(id)?.connected === true;
  const isPlayer = (id: PeerId) => state.players.some((p) => p.id === id);
  /** Who may hold the role, in order of preference. Seats whose peer is gone never can. */
  const eligible: PeerId[] = state.players.filter((p) => byId.has(p.id)).map((p) => p.id);
  if (state.phase === "ended") {
    const others = [...peers]
      .sort((a, b) => a.joinedAt - b.joinedAt)
      .filter((p) => !isPlayer(p.id));
    eligible.push(...others.map((p) => p.id));
  }
  const ownerId = state.ownerId;
  const kept = ownerId !== null && eligible.includes(ownerId);
  const away =
    kept && !connected(ownerId) && eligible.some((id) => id !== ownerId && connected(id));
  if (!away) state.ownerAwaySince = null;
  else state.ownerAwaySince ??= now;
  const expired = away && now - (state.ownerAwaySince as number) >= OWNER_GRACE_MS;
  if (!kept || expired) {
    state.ownerId = eligible.find(connected) ?? eligible[0] ?? null;
    state.ownerAwaySince = null;
  }
}

export interface StepEnv {
  /** Relay clock, ms. */
  now: number;
  /** Id of the round a Start would begin: the seq of the commit that applies it. */
  round: number;
  /** Peers connected right now; used when the driver starts with `seatsAtStart: "connected"`. */
  connected?: ReadonlySet<PeerId>;
  /** The relay's current seats; back to lobby rebuilds the roster from them. */
  peers?: readonly PeerInfo[];
  /** The fixed owner of the room (see `reconcile`), or null/absent. */
  fixedOwner?: PlayerId | null;
}

/**
 * Applies one action and returns the new state; `state` itself is never modified, so any throw
 * leaves everything (including the rng) untouched. Throws GameError for rejections.
 */
export function stepWith<S, Sl, C>(
  game: SessionGame<C>,
  driver: PlayDriver<S, Sl, C>,
  state: SessionState<S, C>,
  actor: PlayerId,
  action: { type: string },
  env: StepEnv,
): SessionState<S, C> {
  const next = structuredClone(state);
  const { now } = env;
  const player = next.players.find((p) => p.id === actor);
  // An owner who is not in the player list (a spectator at the results screen) may still act as owner.
  if (!player && next.ownerId !== actor) throw new GameError("You are not a player in this game");
  const requireOwner = () => {
    if (next.ownerId !== actor) throw new GameError("Only the room owner can do that");
  };
  const requirePhase = (phase: Phase) => {
    if (next.phase !== phase) throw new GameError("Not possible right now");
  };

  switch (action.type) {
    case "@ready":
      requirePhase("lobby");
      if (!player) throw new GameError("You are not a player in this game");
      player.ready = (action as { ready?: unknown }).ready === true;
      return next;
    case "@config":
      requireOwner();
      requirePhase("lobby");
      next.config = game.validateConfig
        ? game.validateConfig((action as { config?: unknown }).config)
        : ((action as { config?: unknown }).config as C);
      return next;
    case "@start": {
      requireOwner();
      requirePhase("lobby");
      const connected = env.connected;
      const seats =
        driver.seatsAtStart === "connected" && connected
          ? next.players.filter((p) => connected.has(p.id))
          : next.players;
      if (seats.length < game.minPlayers) {
        throw new GameError(`At least ${game.minPlayers} players are needed`);
      }
      const random = createRandom(next.rng);
      next.game = driver.setup({
        now,
        random,
        players: seats,
        config: next.config,
        ...(env.peers && { peers: env.peers }),
        ...(next.ownerId && { owner: next.ownerId }),
        round: env.round,
      });
      next.players = seats;
      next.rng = random.state;
      next.phase = driver.isOver(next.game) ? "ended" : "playing";
      return next;
    }
    case "@lobby":
      requireOwner();
      if (next.phase === "lobby") throw new GameError("Not possible right now");
      next.phase = "lobby";
      next.game = null;
      // The lobby is rebuilt from the relay's current seats, so a seat that was not in the round
      // (it was away at Start) is back for the next one. Ready flags are cleared either way.
      if (env.peers) reconcile(game, next, env.peers, now, env.fixedOwner ?? null);
      for (const p of next.players) p.ready = false;
      return next;
  }
  if (action.type.startsWith("@")) throw new GameError("Unknown action");
  requirePhase("playing");
  if (!driver.act) throw new GameError("Unknown action");
  const random = createRandom(next.rng);
  next.game = driver.act(next.game as S, actor, action, { now, random });
  next.rng = random.state;
  if (driver.isOver(next.game)) next.phase = "ended";
  return next;
}

/** `stepWith` for a plain game definition (turn rules). */
export function step<S, C>(
  game: AnyGame<S, C>,
  state: SessionState<S, C>,
  actor: PlayerId,
  action: { type: string },
  now: number,
): SessionState<S, C> {
  return stepWith(game, turnDriver(game), state, actor, action, { now, round: 0 });
}

/** Runs the driver's deadline handler. Returns null when there is nothing due. */
export function runDeadline<S, Sl, C>(
  driver: PlayDriver<S, Sl, C>,
  state: SessionState<S, C>,
  now: number,
): SessionState<S, C> | null {
  if (state.phase !== "playing" || !driver.deadline || !driver.onDeadline) return null;
  const due = driver.deadline(state.game as S);
  if (due === null) return null;
  const next = structuredClone(state);
  const random = createRandom(next.rng);
  next.game = driver.onDeadline(next.game as S, { now: Math.max(now, due), random });
  next.rng = random.state;
  if (driver.isOver(next.game)) next.phase = "ended";
  return next;
}

/**
 * Host -> peer: only what the peer's own actions have learned, for drivers that send the view body
 * once to everybody (`ViewMessage` with `ack` 0). Arrival order against the body does not matter.
 */
export interface AckMessage {
  k: "ack";
  seq: number;
  ack: number;
  rej: RejectedAction[];
}

/** The ack entry for `peer`, or null when it has nothing to learn (no action ever answered). */
export function ackMessage<S, C>(
  state: SessionState<S, C>,
  seq: number,
  peer: PeerId,
): AckMessage | null {
  const ack = state.acks[peer] ?? 0;
  const rej = state.rejects?.[peer] ?? [];
  return ack === 0 && rej.length === 0 ? null : { k: "ack", seq, ack, rej };
}

/**
 * The view messages of one commit, for every peer but `me`. Peers whose view is identical share one
 * Outgoing: a per-peer copy of the player list would make a commit grow with the square of the
 * player count. With `split` (a live driver) the body is the same for all and each peer's ack/rej
 * travel as separate small entries (only for peers that have something to learn); they go first,
 * so a recipient raises its action counter before the body flushes its queued actions. Turn games
 * keep one message per distinct view: their views can differ (hidden hands), and are never merged.
 */
export function viewOutgoing<S, Sl, C>(
  driver: PlayDriver<S, Sl, C>,
  next: SessionState<S, C>,
  seq: number,
  me: PeerId | null,
  peerIds: readonly PeerId[],
  split: boolean,
): Outgoing[] {
  const others = peerIds.filter((id) => id !== me);
  const groups = new Map<string, { to: string[]; d: Json }>();
  const acks: Outgoing[] = [];
  for (const id of others) {
    const full = viewMessage(driver, next, seq, id);
    const d = (split ? { ...full, ack: 0, rej: [] } : full) as unknown as Json;
    const key = JSON.stringify(d);
    const group = groups.get(key);
    if (group) group.to.push(id);
    else groups.set(key, { to: [id], d });
    const answer = split ? ackMessage(next, seq, id) : null;
    if (answer) acks.push({ to: id, d: answer as unknown as Json });
  }
  const out: Outgoing[] = [...groups.values()].map((g) => ({
    to:
      g.to.length === others.length && g.to.length > 1
        ? "all"
        : g.to.length === 1
          ? (g.to[0] as string)
          : g.to,
    d: g.d,
  }));
  return [...acks, ...out];
}

export function viewMessage<S, Sl, C>(
  driver: PlayDriver<S, Sl, C>,
  state: SessionState<S, C>,
  seq: number,
  peer: PeerId,
): ViewMessage<Json, C> {
  const isPlayer = state.players.some((p) => p.id === peer);
  const round = state.game === null ? null : (driver.roundOf?.(state.game) ?? null);
  return {
    k: "view",
    seq,
    ack: state.acks[peer] ?? 0,
    rej: state.rejects?.[peer] ?? [],
    v: {
      phase: state.phase,
      players: state.players,
      ownerId: state.ownerId,
      config: state.config,
      game: state.game === null ? null : driver.view(state.game, isPlayer ? peer : null),
      ...(round !== null && { round }),
      ...(state.roomMeta !== undefined && { roomMeta: state.roomMeta }),
    },
  };
}

/** The turn-based rules as the first driver: no live part, play state = the game's state. */
export function turnDriver<S, A extends { type: string }, V, C>(
  game: GameDefinition<S, A, V, C>,
): PlayDriver<S, V, C> {
  return {
    mode: "turn",
    maxPeers: (g) => g.maxPlayers + 8,
    seatsAtStart: "all",
    setup: ({ players, config, random, now }) =>
      game.setup({ players: players.map((p) => p.id), config, random, now }),
    act(play, actor, action, ctx) {
      return game.apply(play, action as A, { now: ctx.now, random: ctx.random, actor }) ?? play;
    },
    ...(game.deadline && {
      deadline: (play: S) => (game.deadline as (s: S) => number | null)(play),
    }),
    ...(game.onDeadline && {
      onDeadline: (play: S, ctx: { now: number; random: ReturnType<typeof createRandom> }) =>
        (game.onDeadline as NonNullable<typeof game.onDeadline>)(play, ctx) ?? play,
    }),
    isOver: (play) => game.isOver?.(play) ?? false,
    view: (play, viewer) => game.view(play, viewer) as unknown as Json,
    ...(game.ownerWaitMs && {
      ownerWaitMs: (config: C, play: S | null) =>
        (game.ownerWaitMs as NonNullable<typeof game.ownerWaitMs>)(config, play),
    }),
  };
}

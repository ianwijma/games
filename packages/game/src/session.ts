import {
  RoomClient,
  type RoomStatus,
  type SendOptions,
  type TokenStorage,
  type Transport,
} from "@games/net";
import type { ByeWhy, Checkpoint, Json, Outgoing, OwnerInfo, OwnerMark } from "@games/protocol";
import { LIMITS } from "@games/protocol";
import { type Clock, systemClock } from "@games/relay-core";
import {
  CHAT,
  type ChatChannel,
  type ChatMessage,
  chatNumber,
  cleanChatText,
  createChatBudget,
  mergeChat,
  parseChatMessage,
} from "./chat";
import type { DriverContext, SessionCoreOptions } from "./driver";
import {
  type AckMessage,
  initialState,
  LIVE_MAX_REJECTS,
  MAX_REJECTS,
  OWNER_GRACE_MS,
  OWNER_HEARTBEAT_MS,
  pruneAnswers,
  type RejectedAction,
  ROOM_META_MAX_BYTES,
  reconcile,
  runDeadline,
  type SessionState,
  staleRoundCommand,
  stepWith,
  trimRejects,
  turnDriver,
  type ViewMessage,
  viewMessage,
  viewOutgoing,
} from "./engine";
import {
  DEFAULT_OWNER_WAIT_MS,
  type GameDefinition,
  GameError,
  type LobbyPlayer,
  type Phase,
  type PlayerId,
  SessionClosedError,
} from "./types";

export interface SessionOptions {
  transport: Transport;
  /** Where the seat token is kept so a reload can `resume`. Default: memory. */
  storage?: TokenStorage;
  /** Time source. Default: system clock. */
  clock?: Clock;
  /** Seed for the game's random numbers (only used by whoever creates the room). Default: random. */
  seed?: number;
  /** Reconnect backoff. Default 500 / 8000 ms. */
  reconnect?: { minMs: number; maxMs: number };
  /**
   * A test build (dev server, preview): joins with `game.version + TEST_BUILD_VERSION`, so it can
   * never share a room with release pages.
   */
  testBuild?: boolean;
}

/** Added to the game version of a test build when it joins; a release page never matches it. */
export const TEST_BUILD_VERSION = 1_000_000;

export interface SessionPlayer extends LobbyPlayer {
  /** Whether the player's connection is up right now. */
  connected: boolean;
  isOwner: boolean;
  isYou: boolean;
  /** 2B (d123): the device id the player joined with (`PeerInfo.meta.device`), when it sent one. */
  device?: string;
}

export interface SessionSnapshot<V, C> {
  status: RoomStatus;
  /** The invite code, once joined. */
  code: string | null;
  me: PlayerId | null;
  /** Network role; UIs should not normally show it. */
  isHost: boolean;
  isOwner: boolean;
  /** False for spectators. */
  isPlayer: boolean;
  /** Null until the first view arrives. */
  phase: Phase | null;
  players: SessionPlayer[];
  config: C | null;
  /** This player's view of the game; null in the lobby. */
  view: V | null;
  /**
   * Set when the session ended for good (kicked, room closed, seat lost...).
   * `why: "update"`: the room was closed because a newer version replaces the relay.
   * `why: "owner-gone"` or `"owner-left"`: the owner of a fixed-owner room did not come back, or left.
   * `reason: "outdated"`: a reconnect was refused because this page is too old; reload it.
   */
  closed: { reason: string; message?: string; why?: ByeWhy; code?: string } | null;
  /**
   * Relay-clock ms (compare with `Session.serverNow()`) at which the relay will close this room
   * for an update; null when it is not draining, the drain was called off, or the session ended.
   */
  drainAt: number | null;
  /**
   * The relay's owner state of a fixed-owner room (`owner: "fixed"`), else null. `deadline`
   * (relay-clock ms, compare with `Session.serverNow()`) is not null while the owner is gone or
   * hidden: guests freeze and count down to it. `loading`: the owner is back and loads the
   * world (no countdown). `creator` is the owner's id; it never changes. Also null when the
   * relay's welcome had no `fixedOwner` (an old relay): the page then plays without the opt-in.
   */
  fixedOwner: OwnerInfo | null;
  /**
   * The room metadata of the last confirmed view (`Session.setRoomMeta`), or null when the host
   * never set one. The same for everyone in the room.
   */
  roomMeta: Json | null;
}

export interface Session<A, V, C> {
  /** Opens a room and returns its invite code. */
  create(options: { name: string; meta?: Json }): Promise<string>;
  /** `meta` is the peer's `PeerInfo.meta` (the shell sends `{ device }`, 2B d123). */
  join(code: string, options: { name: string; meta?: Json }): Promise<void>;
  /** Reclaims the seat stored for `code` (after a reload). */
  resume(code: string): Promise<void>;
  hasSeat(code: string): boolean;
  /** Gives up the seat for good. Does not wait for the relay; see `leaveConfirmed`. */
  leave(): void;
  /**
   * Gives up the seat on the live connection and resolves only when the relay confirmed it (then
   * the session is done, like after `leave`). Rejects when the link is lost or nothing answers; the
   * seat is then kept and the session still open, so the caller can `destroy` it and finish the
   * leave later from the stored seat token.
   */
  leaveConfirmed(): Promise<void>;
  /** Closes the connection but keeps the seat; stops all listeners and timers. */
  destroy(): void;
  /** Referentially stable between changes (suits React's useSyncExternalStore). */
  getSnapshot(): SessionSnapshot<V, C>;
  subscribe(listener: () => void): () => void;
  /** Resolves when the host applied the action; rejects with GameError if it was refused. */
  act(action: A): Promise<void>;
  setReady(ready: boolean): Promise<void>;
  /** Owner only, lobby only. */
  configure(config: C): Promise<void>;
  /** Owner only. */
  start(): Promise<void>;
  /** Owner only. */
  backToLobby(): Promise<void>;
  /**
   * Host only (the owner's page): sets the room metadata, at most `ROOM_META_MAX_BYTES` of JSON
   * (throws `GameError` over it). It is part of the checkpoint and of every view (`snapshot.roomMeta`),
   * and start, end and back to lobby keep it. In the lobby and at results it makes a session commit;
   * while playing it rides in the driver's next commit. Called while this page is not host, the
   * newest value is kept and set when it is host again; with the room gone it is dropped.
   */
  setRoomMeta(meta: Json): void;
  /** Relay clock estimate, ms. */
  serverNow(): number;
  /** Latest relay ping round trip in ms, or null before the first pong (`RoomClient.rtt`). */
  rtt(): number | null;
  /** Room chat, in every phase. Kept apart from the snapshot so a message never re-renders the game. */
  chat: ChatChannel;
}

interface Pending {
  action: { type: string };
  /** Assigned on first send, never changed, so retries are recognised as duplicates. */
  n?: number;
  /**
   * The round the sender was in when it issued a command that must not outlive it (`@lobby`).
   * Sent with every retry; the host refuses it when it now runs another round.
   */
  round?: number | null;
  resolve(): void;
  reject(error: Error): void;
}

interface HostState<P, C> {
  state: SessionState<P, C>;
  seq: number;
  /** Deadline last armed by this host instance; undefined = never (a new host always arms once). */
  alarm: number | null | undefined;
  /** Time of the owner-grace alarm last armed by this host instance. */
  ownerAlarm?: number | null;
  /** Our own views by seq. Applied only once the relay confirms the commit, so we never act on a state it did not store. */
  unconfirmed: [number, ViewMessage<Json, C>][];
  /** `viewKey` of the state the peers last received a view of. */
  viewKey?: string;
  /** The state of the newest commit that was sent or is queued and not known dropped (R4). */
  wire: SessionState<P, C>;
  /** Each size-limited commit's `wire` before it: the way back when frames are dropped. */
  wireBase: WeakMap<object, SessionState<P, C>>;
  /** Frames the size limit dropped. */
  wireDropped: WeakSet<object>;
}

const asJson = (value: unknown) => value as Json;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

export function createSession<S, A extends { type: string }, V, C>(
  game: GameDefinition<S, A, V, C>,
  options: SessionOptions,
): Session<A, V, C> {
  return createSessionCore<A, S, V, C>({ game, driver: turnDriver(game), ...options });
}

/**
 * The session with a driver slot: one connection, one commit sequence, for lobby, play and results.
 * Only the host commits. See driver.ts for what a driver may do.
 */
export function createSessionCore<A, P, Slice, C>(
  options: SessionCoreOptions<P, Slice, C>,
): Session<A, Slice, C> {
  type State = SessionState<P, C>;
  type View = ViewMessage<Json, C>;
  const { game, driver } = options;
  const roomVersion = game.version + (options.testBuild ? TEST_BUILD_VERSION : 0);

  const client = new RoomClient({
    transport: options.transport,
    game: game.id,
    gameVersion: roomVersion,
    mode: driver.mode,
    ...(options.storage && { storage: options.storage }),
    ...(options.clock && { clock: options.clock }),
    ...(options.reconnect && { reconnect: options.reconnect }),
  });

  const clock: Clock = options.clock ?? systemClock;

  // -- fixed owner (2A, d116) ----------------------------------------------

  const optedIn = game.owner === "fixed";
  let warnedOldRelay = false;
  /**
   * The relay's creator of a fixed-owner room: the owner, always. Null when the game did not opt
   * in, or the welcome had no `fixedOwner` (an old relay): the page then plays as a game without
   * the opt-in and says so once in the console.
   */
  const fixedCreator = (): PlayerId | null => {
    if (!optedIn) return null;
    const info = client.room?.fixedOwner;
    if (info) return info.creator;
    if (client.room && !warnedOldRelay) {
      warnedOldRelay = true;
      console.warn(
        `${game.id}: the relay did not bind the room to its owner (an old relay); playing without a fixed owner`,
      );
    }
    return null;
  };
  /** Guests wait while the owner is away or loading: their actions are held, not sent. */
  const ownerBlocked = (): boolean => {
    const info = fixedCreator() === null ? undefined : client.room?.fixedOwner;
    return (
      info !== undefined && client.me !== info.creator && (info.deadline !== null || info.loading)
    );
  };
  const clampWait = (ms: number) =>
    Math.min(LIMITS.ownerWaitMaxMs, Math.max(LIMITS.ownerWaitMinMs, Math.round(ms)));
  /** The hook's wait for a state (null = outside a round), clamped to the relay's range. */
  const waitFor = (config: C, play: P | null) => {
    let ms: number = DEFAULT_OWNER_WAIT_MS;
    try {
      const asked = driver.ownerWaitMs?.(config, play);
      if (asked !== undefined && Number.isFinite(asked)) ms = asked;
    } catch (error) {
      console.warn(`${game.id}: ownerWaitMs threw; using the default wait`, error);
    }
    return clampWait(ms);
  };
  /** What this host last asked the relay for, so a repeated value is not sent again. */
  let waitAsked: number | null = null;
  /** True once this term has sent a commit marked `ready` (reset by a host change and by `away`). */
  let readySent = false;
  /**
   * The seq of the commit that carried `ready`, until the relay confirmed it. It counts as sent
   * only on its `committed`: a refusal (an `error` naming the seq, or a `committed` for a later
   * seq) takes the mark back, so the next commit of the driver carries it again.
   */
  let readySeq: number | null = null;
  let heartbeat: unknown = null;

  const listeners = new Set<() => void>();
  let closedInfo: SessionSnapshot<Slice, C>["closed"] = null;
  let destroyed = false;
  /** Set when the room runs another game, mode or version: everything from it is ignored from then on. */
  let refused = false;
  /** True while the first `join` is in flight (a seat taken in the wrong room is given back). */
  let joining = false;
  /** The pending `leaveConfirmed`, shared by concurrent callers. */
  let leaving: Promise<void> | null = null;

  // -- replica -------------------------------------------------------------

  let view: View | null = null;
  /** Last action number used. Raised to the host's ack so a reloaded page does not reuse old numbers. */
  let counter = 0;
  let pending: Pending[] = [];
  let wasReconnecting = false;
  /**
   * Set when the link dropped or the host changed. The next view is then taken whatever its `seq`:
   * it comes from the current host, whose state can be older than what we saw (a relay restored
   * from a snapshot taken before our latest view). Within one link and one host, `seq` only grows.
   */
  let resync = false;
  /** Last phase reported to the driver. */
  let lastPhase: Phase | null = null;
  /** Round id reported with it (`PlayDriver.roundOf`); null for turn games and outside a round. */
  let lastRound: number | null = null;
  let termCounter = 0;

  const rejectAll = (message: string) => {
    const all = pending;
    pending = [];
    for (const p of all) p.reject(new SessionClosedError(message));
  };

  const submit = (action: { type: string }): Promise<void> => {
    if (client.status === "closed") return Promise.reject(new SessionClosedError("Not connected"));
    return new Promise<void>((resolve, reject) => {
      const entry: Pending = { action, resolve, reject };
      if (action.type === "@lobby") entry.round = currentRound();
      pending.push(entry);
      transmit(entry);
      // New settings show at once on this page (`sentConfig`).
      if (action.type === "@config") refresh();
    });
  };

  /** Sends one pending action if we can. Numbers are assigned here, after the first view. */
  const transmit = (entry: Pending) => {
    if (view === null || client.status !== "connected") return;
    if (host === null && client.isHost) return; // host event not processed yet; it flushes afterwards
    if (ownerBlocked()) return; // the owner is away: held until its `owner` message says it is back
    // During live play a guest has one session command outstanding: the checkpoint keeps only the
    // newest refusal per peer, so two outstanding ones could lose the older one's refusal.
    if (
      live !== undefined &&
      !host &&
      entry.action.type.startsWith("@") &&
      view?.v.phase === "playing"
    ) {
      const first = pending.find((p) => p.action.type.startsWith("@"));
      if (first !== entry) return;
    }
    entry.n ??= ++counter;
    if (host) handleAct(client.me as PlayerId, entry.n, entry.action, entry.round);
    else {
      client.send("host", {
        k: "act",
        n: entry.n,
        a: entry.action as unknown as Json,
        ...(typeof entry.round === "number" && { r: entry.round }),
      });
    }
  };

  /**
   * The round of the confirmed view the UI shows, or null. The host's own state is deliberately
   * not used: after a relay rollback it can run another round than the one the user is looking at.
   */
  const currentRound = (): number | null => view?.v.round ?? null;

  /** `all`: also re-send actions already sent (after a host change or reconnect). */
  const flush = (all: boolean) => {
    for (const entry of [...pending]) if (all || entry.n === undefined) transmit(entry);
  };

  /** Tells the driver about a phase change, once per change, wherever it was noticed first. */
  const notePhase = (phase: Phase, play: P | null, round: number | null = null) => {
    // A new round under the same phase (back to lobby and a new Start happened while we were away)
    // is a change too.
    if (phase === lastPhase && round === lastRound) return;
    lastPhase = phase;
    lastRound = round;
    termCounter++;
    live?.phase({ phase, play });
  };

  /** What the host says about our actions: everything up to `ack` is decided; `rej` lists the refusals. */
  const applyAck = (ack: number, rej: RejectedAction[] | undefined) => {
    counter = Math.max(counter, ack);
    const done = pending.filter((p) => p.n !== undefined && p.n <= ack);
    if (done.length === 0) return;
    pending = pending.filter((p) => !done.includes(p));
    for (const p of done) {
      const refusal = rej?.find((r) => r.n === p.n);
      if (refusal) p.reject(new GameError(refusal.error));
      else {
        // An answer can arrive before the view that holds its result: keep showing the settings.
        if (p.action.type === "@config" && view && view.ack < (p.n as number)) accepted = p;
        p.resolve();
      }
    }
  };
  /** The newest accepted settings change whose view has not arrived yet. */
  let accepted: Pending | null = null;

  /**
   * `own`: the host's own view, applied once the relay confirmed its commit. It updates the UI and
   * resolves actions, nothing more: a confirmation can be older than the commits after it, so the
   * driver's phase is driven from the host's own state (`commit`, `initHost`), never from here.
   */
  const onView = (message: View, own = false) => {
    if (view && message.seq < view.seq && !resync) return;
    resync = false;
    view = message;
    accepted = null;
    applyAck(message.ack, message.rej);
    if (!own) notePhase(message.v.phase, null, message.v.round ?? null);
    flush(false);
    refresh();
  };

  /** A per-recipient answer that travels apart from the shared view body. */
  const onAck = (message: AckMessage) => {
    applyAck(message.ack, message.rej);
    flush(false);
    refresh();
  };

  const onReject = (n: number, error: string) => {
    const entry = pending.find((p) => p.n === n);
    if (!entry) return;
    pending = pending.filter((p) => p !== entry);
    entry.reject(new GameError(error));
    refresh();
  };

  // -- host ----------------------------------------------------------------

  let host: HostState<P, C> | null = null;
  /** The newest `setRoomMeta` value this page could not apply yet (not host). Dropped with the room. */
  let pendingRoomMeta: Json | undefined;

  const randomSeed = () => globalThis.crypto.getRandomValues(new Uint32Array(1))[0] as number;

  const connectedIds = () =>
    new Set((client.room?.peers ?? []).filter((p) => p.connected).map((p) => p.id));

  /** The relay named us host: take over the checkpoint and commit once. */
  const initHost = (hostId: string | null, epoch: number, checkpoint: Checkpoint | null) => {
    const state: State = checkpoint
      ? structuredClone(checkpoint.state as unknown as State)
      : initialState<P, C>(game, options.seed ?? randomSeed());
    state.acks ??= {};
    state.rejects ??= {};
    // A value set while this page was not host (or before the first host event) wins over the checkpoint's.
    // Only the owner's page may set it: a guest that calls it and later becomes host drops it.
    if (pendingRoomMeta !== undefined) {
      // (A brand-new room has no owner yet: its creator is it.)
      const owner = fixedCreator() ?? state.ownerId ?? (checkpoint === null ? client.me : null);
      if (client.me !== null && client.me === owner) {
        state.roomMeta = pendingRoomMeta;
      }
      pendingRoomMeta = undefined;
    }
    host = {
      state,
      seq: checkpoint?.seq ?? 0,
      alarm: undefined,
      unconfirmed: [],
      wire: state,
      wireBase: new WeakMap(),
      wireDropped: new WeakSet(),
    };
    const round = state.game === null ? null : (driver.roundOf?.(state.game as P) ?? null);
    // A checkpoint of another phase or round than the one this page last knew (the relay was
    // restored from an older save): tell the driver first, so it drops what belonged to the old one.
    const changed = lastPhase !== null && (state.phase !== lastPhase || round !== lastRound);
    lastPhase = state.phase;
    lastRound = round;
    termCounter++;
    if (changed) live?.phase({ phase: state.phase, play: null });
    live?.host({
      isHost: true,
      hostId,
      epoch,
      phase: state.phase,
      play: state.phase === "lobby" ? null : (state.game as P | null),
    });
    reconcileAndCommit({ takeover: true });
  };

  /** True while a live driver runs the round: the session then commits only when the driver does. */
  const livePlaying = () => live !== undefined && host?.state.phase === "playing";

  const reconcileAndCommit = (opts: { takeover?: boolean; now?: number } = {}) => {
    const h = host;
    const room = client.room;
    if (!h || !room) return;
    const now = opts.now ?? Math.floor(client.serverNow());
    if (!opts.takeover && livePlaying()) {
      // Peer and owner changes wait in memory for the driver's next commit.
      reconcile(game, h.state, room.peers, now, fixedCreator());
      syncOwnerAlarm(h);
      giveOwner(false);
      return;
    }
    const next = structuredClone(h.state);
    reconcile(game, next, room.peers, now, fixedCreator());
    // Holding (2B, d249): the checkpoint's play state goes out unchanged, not the driver's.
    if (live && next.phase !== "lobby" && live.holding?.() !== true) {
      const saved = live.save();
      if (saved !== null) next.game = saved;
    }
    commit(next, { apart: opts.takeover === true && live !== undefined });
    giveOwner(opts.takeover === true);
  };

  // -- fixed owner: marks, wait, heartbeat ---------------------------------

  /**
   * The mark of the commit being made, or undefined for none. `explicit` is the driver's own
   * answer for a commit it makes (`DriverContext.commit`); else the live driver's `ownerMark`;
   * else (turn-based, or a live driver without one) `ready` on the first commit of a term. `ready`
   * is sent once per term: a duplicate would only be a plain commit.
   */
  const markFor = (phase: Phase, explicit?: OwnerMark | null): OwnerMark | undefined => {
    if (fixedCreator() === null || !client.isHost) return undefined;
    const mark =
      explicit !== undefined
        ? explicit
        : live?.ownerMark
          ? live.ownerMark(phase)
          : readySent
            ? null
            : "ready";
    if (mark === "ready") {
      // A holding driver's own commits are not a playable head (2B, d249); its explicit ones are.
      if (explicit === undefined && live?.holding?.() === true) return undefined;
      return readySent ? undefined : "ready";
    }
    return mark ?? undefined;
  };

  /** Call after a commit went out with `mark`. */
  const markSent = (mark: OwnerMark | undefined, seq: number) => {
    if (mark === "ready") {
      readySent = true;
      readySeq = seq;
      stopHeartbeat();
    } else if (mark === "away") {
      readySent = false;
      readySeq = null;
    }
  };

  /** Asks the relay for a new wait length when `ms` differs from what it has. Host only. */
  const askWait = (ms: number) => {
    const info = fixedCreator() === null ? undefined : client.room?.fixedOwner;
    if (!info || !client.isHost) return;
    const wait = clampWait(ms);
    if (wait === info.waitMs || wait === waitAsked) return;
    if (client.setRoom({ ownerWaitMs: wait })) waitAsked = wait;
  };

  /** The hook evaluated on a state the session itself committed (turn-based, lobby, results, takeover). */
  const syncWait = (state: State) => {
    if (driver.ownerWaitMs === undefined || fixedCreator() === null) return;
    askWait(waitFor(state.config, state.phase === "lobby" ? null : (state.game as P | null)));
  };

  const stopHeartbeat = () => {
    if (heartbeat !== null) clock.clearTimer(heartbeat);
    heartbeat = null;
  };

  /**
   * From `ownerBack` until the first `ready` commit of the term: the head again every
   * `OWNER_HEARTBEAT_MS`, unmarked while visible and `away` once hidden. It keeps the relay's
   * watchdog fed while a slow world loads.
   */
  const startHeartbeat = () => {
    if (heartbeat !== null || readySent) return;
    const beat = () => {
      heartbeat = null;
      if (destroyed || readySent || host === null || client.status !== "connected") return;
      recommit();
      heartbeat = clock.setTimer(beat, OWNER_HEARTBEAT_MS);
    };
    heartbeat = clock.setTimer(beat, OWNER_HEARTBEAT_MS);
  };

  /** The head we hold, committed again as seq + 1 with no `out` (the mark is the driver's). */
  const recommit = (opts?: { now?: boolean }): number | null => {
    const h = host;
    if (!h || !client.room || client.me === null) return null;
    const seq = h.seq + 1;
    const mark = markFor(h.state.phase);
    const sent = client.commit(
      seq,
      asJson(h.state),
      [],
      undefined,
      mark,
      opts?.now ? { now: true } : undefined,
    );
    if (!sent) return null;
    h.seq = seq;
    markSent(mark, seq);
    return seq;
  };

  /** The owner last given to the live driver; undefined before the first call. */
  let ownerGiven: PlayerId | null | undefined;

  /**
   * Tells the live driver the owner when it differs from the last value given, or always when
   * `force` (after a takeover commit). Reads the host's state, which `commit` has just replaced.
   */
  const giveOwner = (force: boolean) => {
    const owner = host?.state.ownerId ?? null;
    if (!force && owner === ownerGiven) return;
    ownerGiven = owner;
    live?.owner?.(owner);
  };

  /** What a peer's view shows of the session itself; a change during play needs a view of its own. */
  const viewKey = (state: State) =>
    JSON.stringify([state.ownerId, state.players, state.roomMeta ?? null]);

  /**
   * The view messages of one commit, for every peer but us. Peers whose view is identical share one
   * Outgoing: a per-peer copy of the player list would make a commit grow with the square of the
   * player count. A live driver's body is the same for all and its per-peer ack/rej travel as
   * separate tiny entries (only for peers that have something to learn), so peers with different
   * action histories still share the body. Turn games keep one message per distinct view: their
   * views can differ (hidden hands), and those are never merged.
   */
  const viewOut = (next: State, seq: number): Outgoing[] =>
    viewOutgoing(
      driver,
      next,
      seq,
      client.me,
      (client.room?.peers ?? []).map((p) => p.id),
      live !== undefined,
    );

  /** Stores `next` as the checkpoint, sends every peer its view, and applies our own locally. */
  const commit = (next: State, opts: { apart?: boolean } = {}): boolean => {
    const h = host;
    const room = client.room;
    const me = client.me;
    if (!h || !room || me === null) return false;
    const seq = h.seq + 1;
    const before = h.state.phase;
    pruneAnswers(next, room.peers);
    // `apart`: the views follow the commit as reliable messages instead of riding in it (a live
    // driver's takeover commit already holds the largest save, and the roster would be in it twice).
    const out = opts.apart ? [] : viewOut(next, seq);
    const realtimePhase =
      driver.mode === "realtime" && (next.phase !== before || next.phase === "lobby")
        ? next.phase
        : undefined;
    const mark = markFor(next.phase);
    if (!client.commit(seq, asJson(next), out, realtimePhase, mark)) return false;
    markSent(mark, seq);
    h.state = next;
    h.wire = next;
    h.seq = seq;
    h.viewKey = viewKey(next);
    syncWait(next);
    // A real-time room is locked by the relay itself, from `realtimePhase`.
    const locked = next.phase !== "lobby";
    if (driver.mode !== "realtime" && room.locked !== locked) client.setRoom({ locked });
    syncAlarm(h, next);
    syncOwnerAlarm(h);
    // Deep copy: the UI must never hold a reference into the authoritative state.
    h.unconfirmed.push([seq, structuredClone(viewMessage(driver, next, seq, me))]);
    // Same entries and order as inside a commit: acks first, then the body.
    if (opts.apart)
      for (const entry of viewOut(next, seq)) {
        client.send(entry.to, entry.d, "reliable", { pack: true });
      }
    if (next.phase !== before) {
      const round = next.game === null ? null : (driver.roundOf?.(next.game) ?? null);
      notePhase(next.phase, structuredClone(next.game), round);
    }
    return true;
  };

  /** The driver's own commit while "playing": its play state plus the session's lobby fields. */
  const driverCommit = (
    play: P,
    out: Outgoing[] = [],
    ownerMark?: OwnerMark,
    opts?: SendOptions,
  ): number | null => {
    const h = host;
    if (!h || !client.room || client.me === null || h.state.phase !== "playing") return null;
    const seq = h.seq + 1;
    const previous = h.state;
    const next: State = { ...h.state, game: play };
    pruneAnswers(next, client.room.peers);
    trimRejects(next, LIVE_MAX_REJECTS);
    // Owner or player changes noticed during play (they were only kept in memory so far) go out as
    // a view right after this commit, not inside it: the roster would otherwise be in the commit
    // twice (checkpoint and view body) and the largest game would not fit its size limit. A lost
    // view is repaired by the next host's takeover commit; a returning peer gets its own. Our own
    // copy is applied when the relay confirms the commit.
    const viewChanged = h.viewKey !== undefined && h.viewKey !== viewKey(next);
    // The run's own commit: it marks itself (`ready` once it holds a playable head, `away` hidden).
    const mark = markFor("playing", ownerMark ?? null);
    // A frame dropped for its size (`maxBytes`, after packing) never reached the relay: the head
    // goes back to what the relay holds, unless a later commit has moved on. The seq stays (gaps are fine).
    // "Back" is the newest commit that was sent or is still queued, not simply the one before this
    // (that may have been dropped too): walk the chain past every dropped state.
    h.wireBase.set(next, h.wire);
    const onWire = (bytes: number, sent: boolean) => {
      if (!sent) {
        h.wireDropped.add(next);
        if (h.wire === next) {
          let back: State | undefined = h.wireBase.get(next);
          while (back && h.wireDropped.has(back)) back = h.wireBase.get(back);
          h.wire = back ?? previous;
        }
        if (h.state === next) h.state = h.wire;
        // A `ready` that never reached the relay does not count: the term is still unready.
        if (mark === "ready" && host === h) {
          readySent = false;
          startHeartbeat();
        }
      }
      opts?.onWire?.(bytes, sent);
    };
    const wireOpts: SendOptions | undefined =
      opts?.maxBytes === undefined && !opts?.onWire ? opts : { ...opts, onWire };
    if (!client.commit(seq, asJson(next), out, undefined, mark, wireOpts)) return null;
    markSent(mark, seq);
    h.state = next;
    h.wire = next;
    h.seq = seq;
    if (viewChanged) {
      h.viewKey = viewKey(next);
      const me = client.me as PlayerId;
      h.unconfirmed.push([seq, structuredClone(viewMessage(driver, next, seq, me))]);
      for (const entry of viewOut(next, seq)) {
        if (isRecord(entry.d) && entry.d.k === "ack") continue; // peers learn answers on a retry
        client.send(entry.to, entry.d, "reliable", { pack: true });
      }
    }
    syncOwnerAlarm(h);
    return seq;
  };

  const driverEnd = (play: P): number | null => {
    const h = host;
    const room = client.room;
    if (!h || !room || client.me === null || h.state.phase !== "playing") return null;
    const next: State = { ...h.state, game: play, phase: "ended" };
    reconcile(game, next, room.peers, Math.floor(client.serverNow()), fixedCreator());
    return commit(next) ? h.seq : null;
  };

  const setRoomMeta = (meta: Json) => {
    const text = JSON.stringify(meta);
    if (text === undefined || new TextEncoder().encode(text).length > ROOM_META_MAX_BYTES) {
      throw new GameError(`Room metadata is at most ${ROOM_META_MAX_BYTES} bytes of JSON`);
    }
    if (destroyed || closedInfo !== null) return; // the room is gone: dropped
    const value = JSON.parse(text) as Json; // a private copy
    const h = host;
    if (!h || !client.isHost || client.status !== "connected") {
      pendingRoomMeta = value;
      return;
    }
    pendingRoomMeta = undefined;
    if (JSON.stringify(h.state.roomMeta) === text) return;
    if (livePlaying()) {
      // Rides in the driver's next commit, which sends the new view (`viewKey` changed).
      h.state.roomMeta = value;
      return;
    }
    const next = structuredClone(h.state);
    next.roomMeta = value;
    if (!commit(next)) pendingRoomMeta = value;
  };

  /** The relay stored every commit up to `seq`: only now may the host see (and resolve) its own view. */
  const onCommitted = (seq: number) => {
    if (readySeq !== null && seq >= readySeq) {
      // Its own `committed` counts the mark; a later seq proves the marked commit was refused.
      if (seq > readySeq) {
        readySent = false;
        // The mark went out and was taken back: the watchdog is fed by the heartbeat again.
        if (host !== null && client.status === "connected") startHeartbeat();
      }
      readySeq = null;
    }
    const h = host;
    if (h) {
      const ready = h.unconfirmed.filter(([s]) => s <= seq);
      if (ready.length > 0) {
        h.unconfirmed = h.unconfirmed.filter(([s]) => s > seq);
        onView((ready[ready.length - 1] as [number, View])[1], true);
      }
    }
    live?.committed(seq);
  };

  /** One alarm per deadline, named by it, so a stale or queued alarm can be recognised and ignored. */
  const syncAlarm = (h: HostState<P, C>, state: State) => {
    const due =
      state.phase === "playing" && driver.deadline ? driver.deadline(state.game as P) : null;
    if (h.alarm !== undefined && h.alarm === due) return;
    if (typeof h.alarm === "number") client.setAlarm(`deadline:${h.alarm}`, null);
    const ok = due === null ? true : client.setAlarm(`deadline:${due}`, due);
    if (ok) h.alarm = due;
  };

  /** Wakes the host when a disconnected owner's grace period ends, to pass the role on. Any phase. */
  const syncOwnerAlarm = (h: HostState<P, C>) => {
    const since = h.state.ownerAwaySince;
    const due = typeof since === "number" ? since + OWNER_GRACE_MS : null;
    if (h.ownerAlarm !== due && client.setAlarm("owner", due)) h.ownerAlarm = due;
  };

  const handleAct = (from: PlayerId, n: number, action: unknown, round?: number | null) => {
    const h = host;
    if (!h) return;
    if (n <= (h.state.acks[from] ?? 0)) return void sendView(from);
    try {
      if (!isRecord(action) || typeof action.type !== "string")
        throw new GameError("Invalid action");
      if (staleRoundCommand(driver, h.state, action as { type: string }, round)) {
        throw new GameError("That round is already over");
      }
      const next = stepWith(game, driver, h.state, from, action as { type: string }, {
        now: Math.floor(client.serverNow()),
        round: h.seq + 1,
        connected: connectedIds(),
        peers: client.room?.peers ?? [],
        fixedOwner: fixedCreator(),
      });
      next.acks[from] = n;
      commit(next); // if not connected the sender simply retries after the next host event
    } catch (error) {
      let message = "Something went wrong";
      if (error instanceof GameError) message = error.message;
      else console.error(error);
      // Remembered in memory and checkpointed with the next commit. If this host dies first, the
      // action is simply evaluated again by the next one.
      h.state.acks[from] = n;
      const list = [...(h.state.rejects[from] ?? []), { n, error: message }];
      h.state.rejects[from] = list.slice(-MAX_REJECTS);
      if (from === client.me) onReject(n, message);
      else sendView(from);
    }
  };

  /** Tells a peer where its actions stand, using the normal view message. */
  const sendView = (to: PlayerId) => {
    if (!host) return;
    if (to === client.me) {
      // Our own view waits for the relay's confirmation, which resolves our actions on its own.
      if (host.unconfirmed.length === 0) {
        onView(structuredClone(viewMessage(driver, host.state, host.seq, to)), true);
      }
      return;
    }
    client.send(to, asJson(viewMessage(driver, host.state, host.seq, to)), undefined, {
      pack: true,
    });
  };

  const onDeadlineAlarm = (at: number) => {
    const h = host;
    if (!h) return;
    if (h.state.phase !== "playing" || !driver.deadline) return;
    if (driver.deadline(h.state.game as P) !== at) return; // stale alarm for an older deadline
    try {
      const next = runDeadline(driver, h.state, Math.floor(client.serverNow()));
      if (next) commit(next);
    } catch (error) {
      console.error(error);
    }
  };

  // -- chat ----------------------------------------------------------------
  // Not game state: no commit, no checkpoint. The host stamps a message and sends it to everyone;
  // every device keeps the last ones, so whoever is host can hand them to a device that comes back.

  let chatLog: readonly ChatMessage[] = [];
  /** A guest's own messages the host has not passed on yet. A host that goes takes them along. */
  let chatWaiting: readonly ChatMessage[] = [];
  /** What the chat shows: the log, then what is still waiting. */
  let chatShown: readonly ChatMessage[] = chatLog;
  const chatListeners = new Set<() => void>();
  let chatCounter = 0;
  let chatNumbers = 0;
  /** The host's guard over every sender, and each device's guard over itself. */
  const chatBudget = createChatBudget();

  const chatChanged = () => {
    chatShown = chatWaiting.length === 0 ? chatLog : [...chatLog, ...chatWaiting];
    for (const listener of [...chatListeners]) listener();
  };

  const addChat = (incoming: readonly ChatMessage[]) => {
    const next = mergeChat(chatLog, incoming);
    const me = client.me;
    const arrived = new Set(incoming.flatMap((m) => (m.from === me && m.n ? m.n : [])));
    const waiting = chatWaiting.filter((w) => !arrived.has(w.n ?? ""));
    if (next === chatLog && waiting.length === chatWaiting.length) return;
    chatLog = next;
    chatWaiting = waiting;
    chatChanged();
  };

  /** Host only: stamps a message of `from` and passes it on to everyone. */
  const hostSay = (from: PlayerId, raw: unknown, n: string | null = null): boolean => {
    const peers = client.room?.peers ?? [];
    const peer = peers.find((p) => p.id === from);
    if (!host || !peer) return false;
    // Sent again because the host changed, but the host before us did pass it on.
    if (n !== null && chatLog.some((m) => m.from === from && m.n === n)) return true;
    const refuse = () => {
      if (n !== null && from !== client.me) client.send(from, { k: "nay", n });
      return false;
    };
    const text = cleanChatText(raw);
    if (text === null) return refuse();
    const now = Math.floor(client.serverNow());
    chatBudget.keep(peers.map((p) => p.id));
    if (!chatBudget.take(from, now)) return refuse();
    const message: ChatMessage = {
      // The epoch changes with every host, so two hosts never hand out the same id.
      id: `${client.epoch}-${++chatCounter}`,
      from,
      name: host.state.players.find((p) => p.id === from)?.name ?? peer.name,
      text,
      at: now,
      ...(n !== null && { n }),
    };
    client.send("all", { k: "say", m: asJson(message) });
    addChat([message]);
    return true;
  };

  /**
   * Host only: a line the host makes itself about `about` (such as "Bo gave themselves 50 iron
   * ore"). Stamped and sent like `hostSay`, but it has no chat budget.
   */
  const hostNote = (about: PlayerId, text: string): boolean => {
    const peers = client.room?.peers ?? [];
    const peer = peers.find((p) => p.id === about);
    const line = cleanChatText(text);
    if (!host || !peer || line === null) return false;
    const message: ChatMessage = {
      id: `${client.epoch}-${++chatCounter}`,
      from: about,
      name: host.state.players.find((p) => p.id === about)?.name ?? peer.name,
      text: line,
      at: Math.floor(client.serverNow()),
      note: true,
    };
    client.send("all", { k: "say", m: asJson(message) });
    addChat([message]);
    return true;
  };

  /** The host changed, or the link came back: what still waits goes to whoever is host now. */
  const resendChat = () => {
    const me = client.me;
    const waiting = chatWaiting.filter((w) => w.state === "sending");
    if (me === null || waiting.length === 0 || client.status !== "connected") return;
    if (!client.isHost) {
      for (const w of waiting) client.send("host", { k: "chat", t: w.text, n: w.n ?? "" });
      return;
    }
    if (!host) return;
    // We are host now: say them ourselves. What we may not say (too many at once) failed.
    for (const w of waiting) hostSay(me, w.text, w.n ?? null);
    if (chatWaiting.some((w) => w.state === "sending")) {
      chatWaiting = chatWaiting.map((w) => ({ ...w, state: "failed" }));
      chatChanged();
    }
  };

  const chat: ChatChannel = {
    send(raw) {
      const text = cleanChatText(raw);
      if (text === null) return "empty";
      const me = client.me;
      if (destroyed || me === null || client.status !== "connected") return "offline";
      if (client.isHost) {
        if (!host) return "offline"; // host event not processed yet
        return hostSay(me, text) ? "sent" : "slow";
      }
      if (client.room?.hostId == null) return "offline";
      const now = Math.floor(client.serverNow());
      if (!chatBudget.take(me, now)) return "slow";
      const n = `${now.toString(36)}-${++chatNumbers}`;
      if (!client.send("host", { k: "chat", t: text, n })) return "offline";
      const mine: ChatMessage = {
        id: `~${n}`,
        from: me,
        name: client.room.peers.find((p) => p.id === me)?.name ?? "",
        text,
        at: now,
        n,
        state: "sending",
      };
      // A new message clears the ones that failed: they had their moment.
      chatWaiting = [...chatWaiting.filter((w) => w.state === "sending"), mine].slice(
        -CHAT.waiting,
      );
      chatChanged();
      return "sent";
    },
    getSnapshot: () => chatShown,
    subscribe(listener) {
      chatListeners.add(listener);
      return () => void chatListeners.delete(listener);
    },
  };

  /** True for a message of the host the relay names, received by a device that is not host. */
  const fromHost = (from: PlayerId) =>
    !client.isHost && host === null && from === client.room?.hostId;

  /** Handles a chat message; false when `d` is something else. */
  const onChat = (from: PlayerId, d: Record<string, unknown>): boolean => {
    if (d.k === "chat") {
      hostSay(from, d.t, chatNumber(d.n));
    } else if (d.k === "nay") {
      // The host refused one of ours (too many at once on its count).
      const n = chatNumber(d.n);
      if (n !== null && fromHost(from) && chatWaiting.some((w) => w.n === n)) {
        chatWaiting = chatWaiting.map((w) => (w.n === n ? { ...w, state: "failed" } : w));
        chatChanged();
      }
    } else if (d.k === "say") {
      const message = parseChatMessage(d.m);
      if (message && fromHost(from)) addChat([message]);
    } else if (d.k === "says") {
      if (Array.isArray(d.l) && fromHost(from)) {
        addChat(d.l.slice(-CHAT.backlog).flatMap((m) => parseChatMessage(m) ?? []));
      }
    } else return false;
    return true;
  };

  // -- live driver ---------------------------------------------------------

  const ctx: DriverContext<P> = {
    status: () => client.status,
    me: () => client.me,
    room: () => client.room,
    isHost: () => client.isHost && client.status === "connected" && host !== null,
    epoch: () => client.epoch,
    term: () => termCounter,
    phase: () => host?.state.phase ?? view?.v.phase ?? null,
    players: () => host?.state.players ?? view?.v.players ?? [],
    shared: () => (view?.v.game ?? null) as Json | null,
    owner: () => (host ? host.state.ownerId : (view?.v.ownerId ?? null)),
    config: () => (host ? host.state.config : (view?.v.config ?? null)),
    round: () => view?.v.round ?? null,
    serverNow: () => client.serverNow(),
    drainAt: () => client.drainAt,
    closeInfo: () => client.closeInfo,
    send: (to, data, channel, opts) => client.send(to, data, channel, opts),
    note: (about, text) => hostNote(about, text),
    commit: driverCommit,
    recommit: (opts) => recommit(opts),
    ownerState: () => (fixedCreator() === null ? null : (client.room?.fixedOwner ?? null)),
    ownerBack() {
      if (fixedCreator() === null || !client.isHost || host === null) return false;
      if (!client.setRoom({ ownerBack: true })) return false;
      startHeartbeat();
      return true;
    },
    setOwnerWaitMs: (ms) => askWait(ms),
    commitOverhead(out = []) {
      const h = host;
      if (!h) return 0;
      const state = { ...h.state, game: null, rejects: { ...h.state.rejects } };
      trimRejects(state, LIVE_MAX_REJECTS);
      const message = { t: "commit", epoch: client.epoch, seq: h.seq + 1, state, out };
      return new TextEncoder().encode(JSON.stringify(message)).length - "null".length;
    },
    sentBytes: () => client.sentBytes(),
    queuedBytes: () => client.queuedBytes(),
    leaveRoom() {
      rejectAll("You left");
      client.leave();
    },
    end: driverEnd,
    handoff: (to) => client.handoff(to),
    addPlayer({ id, name }) {
      const h = host;
      if (!client.isHost || !h || h.state.phase === "lobby") return false;
      if (h.state.players.some((p) => p.id === id)) return false;
      // In memory: it rides on the driver's next commit, and its view reaches everyone then.
      h.state.players = [...h.state.players, { id, name, ready: true }];
      refresh();
      return true;
    },
    removePlayer(id) {
      const h = host;
      if (!client.isHost || !h || h.state.phase === "lobby") return false;
      if (!h.state.players.some((p) => p.id === id)) return false;
      h.state.players = h.state.players.filter((p) => p.id !== id);
      refresh();
      return true;
    },
    kick: (peer, reason) => (client.isHost ? client.kick(peer, reason) : false),
    refresh: () => refresh(),
  };
  const live = driver.live?.(ctx);
  let liveDisposed = false;
  const disposeLive = () => {
    if (liveDisposed) return;
    liveDisposed = true;
    live?.dispose();
  };

  // -- wiring --------------------------------------------------------------

  const MISMATCH_MESSAGE =
    "This room runs a different game or version than this page. Reload the page to update, then rejoin.";

  const mismatch = () => {
    const room = client.room;
    return (
      room !== null &&
      (room.game !== game.id || room.mode !== driver.mode || room.gameVersion !== roomVersion)
    );
  };

  /** Called from inside the client's welcome handling, so the actual close waits one microtask. */
  const refuse = () => {
    refused = true;
    host = null;
    const message = MISMATCH_MESSAGE;
    closedInfo = { reason: "game-mismatch", message };
    rejectAll(message);
    disposeLive();
    const giveBack = joining;
    queueMicrotask(() => {
      if (giveBack) client.leave();
      else client.close(); // keeps the seat for a rejoin after the update
      refresh();
    });
  };

  const unsubscribe = [
    client.on("status", (status) => {
      if (refused) return;
      if (status === "connected" && mismatch()) return refuse();
      termCounter++;
      if (status === "reconnecting") wasReconnecting = true;
      if (status !== "connected") resync = true;
      if (status === "connected" && wasReconnecting) {
        wasReconnecting = false;
        flush(true);
        resendChat();
      }
      // Without a link we cannot be sure we are still host; only a `host` event grants the role.
      if (status !== "connected") {
        host = null;
        readySent = false;
        readySeq = null;
        waitAsked = null;
        stopHeartbeat();
      }
      live?.status(status);
      refresh();
    }),
    client.on("room", () => {
      if (!refused) refresh();
    }),
    client.on("drain", () => {
      if (!refused) refresh();
    }),
    client.on("closed", ({ reason, message, why, code }) => {
      if (reason === "local" || refused) return;
      closedInfo =
        code === "game-mismatch"
          ? { reason: "game-mismatch", message: MISMATCH_MESSAGE }
          : {
              reason,
              ...(message !== undefined && { message }),
              ...(why !== undefined && { why }),
              ...(code !== undefined && { code }),
            };
      host = null;
      pendingRoomMeta = undefined;
      stopHeartbeat();
      rejectAll(message ?? "Disconnected");
      disposeLive();
      refresh();
    }),
    client.on("owner", () => {
      if (refused) return;
      // Guests held their actions while the owner was away: they go out now it is back.
      flush(false);
      live?.ownerChanged?.();
      refresh();
    }),
    client.on("host", (event) => {
      if (refused) return;
      resync = true;
      termCounter++;
      // A new term: the relay's Present/Waiting/Loading is decided afresh by this host's commits.
      readySent = false;
      readySeq = null;
      waitAsked = null;
      stopHeartbeat();
      if (event.isHost) {
        initHost(event.hostId, event.epoch, event.checkpoint);
      } else {
        host = null;
        live?.host({
          isHost: false,
          hostId: event.hostId,
          epoch: event.epoch,
          phase: view?.v.phase ?? null,
          play: null,
        });
      }
      flush(true);
      resendChat();
    }),
    client.on("peer", (event) => {
      if (refused) return;
      // While a live driver plays there is no commit for a returning device, and a reloaded page
      // has no view yet: give it one now, before the driver's own messages. At results the commit
      // that follows would come after the driver's full game for the device, which a page without
      // a view drops; the view goes first there too.
      if (
        live !== undefined &&
        (host?.state.phase === "playing" || host?.state.phase === "ended") &&
        (event.ev === "join" || event.ev === "resume") &&
        event.peer.id !== client.me
      ) {
        sendView(event.peer.id);
      }
      // A device that joins or comes back (a reload forgets everything) gets the recent chat.
      if (
        host !== null &&
        chatLog.length > 0 &&
        (event.ev === "join" || event.ev === "resume") &&
        event.peer.id !== client.me
      ) {
        client.send(event.peer.id, { k: "says", l: asJson(chatLog.slice(-CHAT.backlog)) });
      }
      live?.peer(event);
      reconcileAndCommit();
    }),
    client.on("alarm", (id) => {
      if (refused) return;
      if (id.startsWith("deadline:")) onDeadlineAlarm(Number(id.slice("deadline:".length)));
      else if (id === "owner") {
        // The relay's clock can be a moment ahead of our estimate: never act before the grace is over.
        const since = host?.state.ownerAwaySince;
        const now = Math.floor(client.serverNow());
        reconcileAndCommit({
          now: typeof since === "number" ? Math.max(now, since + OWNER_GRACE_MS) : now,
        });
      }
    }),
    client.on("committed", (seq) => {
      if (!refused) onCommitted(seq);
    }),
    client.on("error", ({ seq }) => {
      if (refused || seq === undefined) return;
      if (seq === readySeq) {
        readySent = false;
        readySeq = null;
        if (host !== null && client.status === "connected") startHeartbeat();
      }
      live?.commitRefused?.(seq);
    }),
    client.on("message", ({ from, ch, d }) => {
      if (refused) return;
      if (isRecord(d) && d.k === "act") {
        if (!Number.isInteger(d.n) || (d.n as number) < 1) return;
        handleAct(from, d.n as number, d.a, Number.isInteger(d.r) ? (d.r as number) : undefined);
      } else if (isRecord(d) && (d.k === "view" || d.k === "ack")) {
        // Only the host the relay names may speak for the room, and never to the host itself: its
        // own view comes through its confirmed commits.
        if (client.isHost || host !== null || from !== client.room?.hostId) return;
        if (d.k === "view") {
          if (isRecord(d.v)) onView(d as unknown as View);
        } else if (
          Number.isInteger(d.ack) &&
          Array.isArray(d.rej) &&
          d.rej.every((r) => isRecord(r) && Number.isInteger(r.n) && typeof r.error === "string")
        ) {
          onAck(d as unknown as AckMessage);
        }
      } else if (isRecord(d) && onChat(from, d)) {
        // chat: handled
      } else {
        live?.message(from, d, ch);
      }
    }),
  ];

  // -- snapshot ------------------------------------------------------------

  /**
   * The settings this page sent last and has no answer for yet. The view only shows what the relay
   * stored, so an owner who changes two things within one round trip would build the second on the
   * old settings and lose the first. Null when nothing is on its way; a refusal drops it.
   */
  const sentConfig = (v: View["v"] | undefined): C | null => {
    if (v?.phase !== "lobby" || v.ownerId !== client.me) return null;
    const sent = accepted ? [accepted, ...pending] : pending;
    for (let i = sent.length - 1; i >= 0; i--) {
      const action = sent[i]?.action as { type: string; config?: unknown };
      if (action.type !== "@config") continue;
      try {
        return (game.validateConfig ? game.validateConfig(action.config) : action.config) as C;
      } catch {
        // The host will refuse it: show what came before.
      }
    }
    return null;
  };

  const build = (): SessionSnapshot<Slice, C> => {
    const room = client.room;
    const me = client.me;
    const v = view?.v;
    const players: SessionPlayer[] = (v?.players ?? []).map((p) => {
      const peer = room?.peers.find((x) => x.id === p.id);
      // The device id the peer joined with (2B d123), when it is a sane string.
      const device = (peer?.meta as { device?: unknown } | null | undefined)?.device;
      return {
        ...p,
        connected: peer?.connected ?? false,
        isOwner: p.id === v?.ownerId,
        isYou: p.id === me,
        ...(typeof device === "string" && device.length >= 1 && device.length <= 64 && { device }),
      };
    });
    return {
      status: client.status,
      code: room?.code ?? null,
      me,
      isHost: client.isHost && client.status === "connected",
      isOwner: me !== null && v?.ownerId === me,
      isPlayer: players.some((p) => p.isYou),
      phase: v?.phase ?? null,
      players,
      config: sentConfig(v) ?? v?.config ?? null,
      view: live ? live.snapshot() : ((v?.game ?? null) as Slice | null),
      closed: closedInfo,
      drainAt: closedInfo === null ? client.drainAt : null,
      fixedOwner: fixedCreator() === null ? null : (room?.fixedOwner ?? null),
      roomMeta: v?.roomMeta ?? null,
    };
  };

  let snapshot = build();
  function refresh() {
    if (destroyed) return;
    snapshot = build();
    for (const listener of [...listeners]) listener();
  }

  const stop = () => {
    destroyed = true;
    for (const off of unsubscribe) off();
    host = null;
    pendingRoomMeta = undefined;
    stopHeartbeat();
  };

  /** A join or resume that the room's identity check refused must not look like success. */
  const afterConnect = () => {
    if (refused) throw new SessionClosedError(closedInfo?.message ?? "Room refused");
  };

  return {
    async create({ name, meta }) {
      const room = await client.create({
        name,
        ...(meta !== undefined && { meta }),
        maxPeers: Math.min(driver.maxPeers(game), LIMITS.maxPeersPerRoom),
        // One opt-in, both modes: the relay binds the room to this seat and times the owner's wait.
        ...(optedIn && { fixedOwner: { waitMs: waitFor(game.defaultConfig, null) } }),
        // Real-time only: the relay keeps the room open while a round runs.
        ...(game.lateJoin === true && { lateJoin: true as const }),
      });
      return room.code;
    },
    async join(code, { name, meta }) {
      joining = true;
      try {
        await client.join(code, { name, ...(meta !== undefined && { meta }) });
      } finally {
        joining = false;
      }
      afterConnect();
    },
    async resume(code) {
      await client.resume(code);
      afterConnect();
    },
    hasSeat: (code) => client.hasSeat(code),
    leave() {
      rejectAll("You left");
      client.leave();
      disposeLive();
      stop();
    },
    leaveConfirmed() {
      // A second call while the first is pending shares it instead of starting another leave.
      leaving ??= (async () => {
        try {
          await client.leaveConfirmed();
        } catch (error) {
          leaving = null;
          throw error;
        }
        rejectAll("You left");
        disposeLive();
        stop();
      })();
      return leaving;
    },
    destroy() {
      rejectAll("Session closed");
      client.close();
      disposeLive();
      stop();
    },
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    act: (action) => submit(action as unknown as { type: string }),
    setReady: (ready) => submit({ type: "@ready", ready } as { type: string }),
    configure: (config) => submit({ type: "@config", config } as { type: string }),
    start: () => submit({ type: "@start" }),
    backToLobby: () => submit({ type: "@lobby" }),
    setRoomMeta,
    serverNow: () => client.serverNow(),
    rtt: () => client.rtt(),
    chat,
  };
}

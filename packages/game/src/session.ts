import { RoomClient, type RoomStatus, type TokenStorage, type Transport } from "@games/net";
import type { Checkpoint, Json, Outgoing } from "@games/protocol";
import { LIMITS } from "@games/protocol";
import type { Clock } from "@games/relay-core";
import type { DriverContext, SessionCoreOptions } from "./driver";
import {
  initialState,
  MAX_REJECTS,
  OWNER_GRACE_MS,
  reconcile,
  runDeadline,
  type SessionState,
  stepWith,
  turnDriver,
  type ViewMessage,
  viewMessage,
} from "./engine";
import {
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
}

export interface SessionPlayer extends LobbyPlayer {
  /** Whether the player's connection is up right now. */
  connected: boolean;
  isOwner: boolean;
  isYou: boolean;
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
  /** Set when the session ended for good (kicked, room closed, seat lost...). */
  closed: { reason: string; message?: string } | null;
}

export interface Session<A, V, C> {
  /** Opens a room and returns its invite code. */
  create(options: { name: string }): Promise<string>;
  join(code: string, options: { name: string }): Promise<void>;
  /** Reclaims the seat stored for `code` (after a reload). */
  resume(code: string): Promise<void>;
  hasSeat(code: string): boolean;
  /** Gives up the seat for good. */
  leave(): void;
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
  /** Relay clock estimate, ms. */
  serverNow(): number;
}

interface Pending {
  action: { type: string };
  /** Assigned on first send, never changed, so retries are recognised as duplicates. */
  n?: number;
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

  const client = new RoomClient({
    transport: options.transport,
    game: game.id,
    gameVersion: game.version,
    mode: driver.mode,
    ...(options.storage && { storage: options.storage }),
    ...(options.clock && { clock: options.clock }),
    ...(options.reconnect && { reconnect: options.reconnect }),
  });

  const listeners = new Set<() => void>();
  let closedInfo: SessionSnapshot<Slice, C>["closed"] = null;
  let destroyed = false;
  /** Set when the room runs another game, mode or version: everything from it is ignored from then on. */
  let refused = false;
  /** True while the first `join` is in flight (a seat taken in the wrong room is given back). */
  let joining = false;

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
      pending.push(entry);
      transmit(entry);
    });
  };

  /** Sends one pending action if we can. Numbers are assigned here, after the first view. */
  const transmit = (entry: Pending) => {
    if (view === null || client.status !== "connected") return;
    if (host === null && client.isHost) return; // host event not processed yet; it flushes afterwards
    entry.n ??= ++counter;
    if (host) handleAct(client.me as PlayerId, entry.n, entry.action);
    else client.send("host", { k: "act", n: entry.n, a: entry.action as unknown as Json });
  };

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

  const onView = (message: View) => {
    if (view && message.seq < view.seq && !resync) return;
    resync = false;
    view = message;
    counter = Math.max(counter, message.ack);
    const done = pending.filter((p) => p.n !== undefined && p.n <= message.ack);
    if (done.length > 0) {
      pending = pending.filter((p) => !done.includes(p));
      for (const p of done) {
        const refusal = message.rej?.find((r) => r.n === p.n);
        if (refusal) p.reject(new GameError(refusal.error));
        else p.resolve();
      }
    }
    notePhase(message.v.phase, null, message.v.round ?? null);
    flush(false);
    refresh();
  };

  const onReject = (n: number, error: string) => {
    const entry = pending.find((p) => p.n === n);
    if (!entry) return;
    pending = pending.filter((p) => p !== entry);
    entry.reject(new GameError(error));
  };

  // -- host ----------------------------------------------------------------

  let host: HostState<P, C> | null = null;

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
    host = { state, seq: checkpoint?.seq ?? 0, alarm: undefined, unconfirmed: [] };
    lastPhase = state.phase;
    lastRound = state.game === null ? null : (driver.roundOf?.(state.game as P) ?? null);
    termCounter++;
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
      reconcile(game, h.state, room.peers, now);
      syncOwnerAlarm(h);
      return;
    }
    const next = structuredClone(h.state);
    reconcile(game, next, room.peers, now);
    if (live && next.phase !== "lobby") {
      const saved = live.save();
      if (saved !== null) next.game = saved;
    }
    commit(next);
  };

  /** Stores `next` as the checkpoint, sends every peer its view, and applies our own locally. */
  const commit = (next: State): boolean => {
    const h = host;
    const room = client.room;
    const me = client.me;
    if (!h || !room || me === null) return false;
    const seq = h.seq + 1;
    const before = h.state.phase;
    // Peers whose view message is identical share one Outgoing: a per-peer copy of the player list
    // would make a commit grow with the square of the player count.
    const others = room.peers.filter((p) => p.id !== me).map((p) => p.id);
    const groups = new Map<string, { to: string[]; d: Json }>();
    for (const id of others) {
      const d = asJson(viewMessage(driver, next, seq, id));
      const key = JSON.stringify(d);
      const group = groups.get(key);
      if (group) group.to.push(id);
      else groups.set(key, { to: [id], d });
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
    const realtimePhase =
      driver.mode === "realtime" && (next.phase !== before || next.phase === "lobby")
        ? next.phase
        : undefined;
    if (!client.commit(seq, asJson(next), out, realtimePhase)) return false;
    h.state = next;
    h.seq = seq;
    // A real-time room is locked by the relay itself, from `realtimePhase`.
    const locked = next.phase !== "lobby";
    if (driver.mode !== "realtime" && room.locked !== locked) client.setRoom({ locked });
    syncAlarm(h, next);
    syncOwnerAlarm(h);
    // Deep copy: the UI must never hold a reference into the authoritative state.
    h.unconfirmed.push([seq, structuredClone(viewMessage(driver, next, seq, me))]);
    if (next.phase !== before) {
      const round = next.game === null ? null : (driver.roundOf?.(next.game) ?? null);
      notePhase(next.phase, structuredClone(next.game), round);
    }
    return true;
  };

  /** The driver's own commit while "playing": its play state plus the session's lobby fields. */
  const driverCommit = (play: P, out: Outgoing[] = []): number | null => {
    const h = host;
    if (!h || !client.room || client.me === null || h.state.phase !== "playing") return null;
    const seq = h.seq + 1;
    const next: State = { ...h.state, game: play };
    if (!client.commit(seq, asJson(next), out)) return null;
    h.state = next;
    h.seq = seq;
    syncOwnerAlarm(h);
    return seq;
  };

  const driverEnd = (play: P): number | null => {
    const h = host;
    const room = client.room;
    if (!h || !room || client.me === null || h.state.phase !== "playing") return null;
    const next: State = { ...h.state, game: play, phase: "ended" };
    reconcile(game, next, room.peers, Math.floor(client.serverNow()));
    return commit(next) ? h.seq : null;
  };

  /** The relay stored every commit up to `seq`: only now may the host see (and resolve) its own view. */
  const onCommitted = (seq: number) => {
    const h = host;
    if (h) {
      const ready = h.unconfirmed.filter(([s]) => s <= seq);
      if (ready.length > 0) {
        h.unconfirmed = h.unconfirmed.filter(([s]) => s > seq);
        onView((ready[ready.length - 1] as [number, View])[1]);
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

  const handleAct = (from: PlayerId, n: number, action: unknown) => {
    const h = host;
    if (!h) return;
    if (n <= (h.state.acks[from] ?? 0)) return void sendView(from);
    try {
      if (!isRecord(action) || typeof action.type !== "string")
        throw new GameError("Invalid action");
      const next = stepWith(game, driver, h.state, from, action as { type: string }, {
        now: Math.floor(client.serverNow()),
        round: h.seq + 1,
        connected: connectedIds(),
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
        onView(structuredClone(viewMessage(driver, host.state, host.seq, to)));
      }
      return;
    }
    client.send(to, asJson(viewMessage(driver, host.state, host.seq, to)));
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
    serverNow: () => client.serverNow(),
    send: (to, data, channel) => client.send(to, data, channel),
    commit: driverCommit,
    commitOverhead(out = []) {
      const h = host;
      if (!h) return 0;
      const message = {
        t: "commit",
        epoch: client.epoch,
        seq: h.seq + 1,
        state: { ...h.state, game: null },
        out,
      };
      return new TextEncoder().encode(JSON.stringify(message)).length - "null".length;
    },
    end: driverEnd,
    handoff: (to) => client.handoff(to),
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

  const mismatch = () => {
    const room = client.room;
    return (
      room !== null &&
      (room.game !== game.id || room.mode !== driver.mode || room.gameVersion !== game.version)
    );
  };

  /** Called from inside the client's welcome handling, so the actual close waits one microtask. */
  const refuse = () => {
    refused = true;
    host = null;
    const message =
      "This room runs a different game or version than this page. Reload the page to update, then rejoin.";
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
      }
      // Without a link we cannot be sure we are still host; only a `host` event grants the role.
      if (status !== "connected") host = null;
      live?.status(status);
      refresh();
    }),
    client.on("room", () => {
      if (!refused) refresh();
    }),
    client.on("closed", ({ reason, message }) => {
      if (reason === "local" || refused) return;
      closedInfo = { reason, ...(message !== undefined && { message }) };
      host = null;
      rejectAll(message ?? "Disconnected");
      disposeLive();
      refresh();
    }),
    client.on("host", (event) => {
      if (refused) return;
      resync = true;
      termCounter++;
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
    }),
    client.on("peer", (event) => {
      if (refused) return;
      // While a live driver plays there is no commit for a returning device, and a reloaded page
      // has no view yet: give it one now, before the driver's own messages.
      if (
        livePlaying() &&
        (event.ev === "join" || event.ev === "resume") &&
        event.peer.id !== client.me
      ) {
        sendView(event.peer.id);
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
    client.on("message", ({ from, ch, d }) => {
      if (refused) return;
      if (isRecord(d) && d.k === "act") {
        if (!Number.isInteger(d.n) || (d.n as number) < 1) return;
        handleAct(from, d.n as number, d.a);
      } else if (isRecord(d) && d.k === "view") {
        if (isRecord(d.v)) onView(d as unknown as View);
      } else {
        live?.message(from, d, ch);
      }
    }),
  ];

  // -- snapshot ------------------------------------------------------------

  const build = (): SessionSnapshot<Slice, C> => {
    const room = client.room;
    const me = client.me;
    const v = view?.v;
    const players: SessionPlayer[] = (v?.players ?? []).map((p) => ({
      ...p,
      connected: room?.peers.find((peer) => peer.id === p.id)?.connected ?? false,
      isOwner: p.id === v?.ownerId,
      isYou: p.id === me,
    }));
    return {
      status: client.status,
      code: room?.code ?? null,
      me,
      isHost: client.isHost && client.status === "connected",
      isOwner: me !== null && v?.ownerId === me,
      isPlayer: players.some((p) => p.isYou),
      phase: v?.phase ?? null,
      players,
      config: v?.config ?? null,
      view: live ? live.snapshot() : ((v?.game ?? null) as Slice | null),
      closed: closedInfo,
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
  };

  /** A join or resume that the room's identity check refused must not look like success. */
  const afterConnect = () => {
    if (refused) throw new SessionClosedError(closedInfo?.message ?? "Room refused");
  };

  return {
    async create({ name }) {
      const room = await client.create({
        name,
        maxPeers: Math.min(driver.maxPeers(game), LIMITS.maxPeersPerRoom),
      });
      return room.code;
    },
    async join(code, { name }) {
      joining = true;
      try {
        await client.join(code, { name });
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
    serverNow: () => client.serverNow(),
  };
}

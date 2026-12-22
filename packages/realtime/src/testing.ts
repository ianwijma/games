/**
 * Test table for real-time games (plan R6). Simulated players in one room, all in memory, on one
 * fake clock: ticks, timers and single deliveries happen in time order. Every simulation runs
 * in-process. Deterministic for a given seed.
 *
 * Every delivery between a player and the relay is a timer on the same fake clock, so a message
 * with a delay lands between the right two ticks. `advance` moves the clock in 10 ms steps and
 * settles promises after each, so it never skips an interleaving.
 */

import {
  LIVE_MAX_REJECTS,
  MAX_REJECTS,
  type PlayerId,
  type SessionState,
  trimRejects,
} from "@games/game";
import { useFastPackCodec } from "@games/game/testing";
import {
  isPacked,
  localTransport,
  memoryStorage,
  packBusy,
  packFrame,
  packIdle,
  type TokenStorage,
  type Transport,
  type TransportLink,
  trackPack,
  unpack,
  wireBytes,
} from "@games/net";
import type { ClientMessage, Json, ServerMessage } from "@games/protocol";
import {
  type Clock,
  createFakeClock,
  type FakeClock,
  Hub,
  type HubSnapshot,
} from "@games/relay-core";
import type {
  ActionAnswer,
  RealtimeHandle,
  RealtimeSession,
  RealtimeSessionOptions,
} from "./client";
import { createRealtimeSession } from "./session";
import { RealtimeSimulation } from "./simulation";
import {
  type AnyHostTools,
  type Muzzle,
  type RealtimeGameDefinition,
  type RoundState,
  TICK_MS,
} from "./types";
import type { SimToPage, SimulationPort } from "./worker";

/** Which way a message travels, seen from one player. */
export type Direction = "up" | "down";

/** A message seen by a test filter: who sent it, to whom, on which channel, and its payload. */
export interface Traffic {
  from: PlayerId;
  to: PlayerId | "relay";
  channel: "reliable" | "volatile" | "commit";
  /** The `d` of a send, the `state` of a commit. */
  data: unknown;
  /** Commits only: the seq of the commit. */
  seq?: number;
  /** Commits only: the owner mark (`away` or `ready`) it carried, if any. */
  owner?: "away" | "ready";
}

export interface RealtimeTableOptions {
  /** Count or names. Default: the game's minPlayers. */
  players?: number | string[];
  seed?: number;
  /** "fast" (default): 1 ms reconnects. "real": the real reconnect and handshake timings. */
  profile?: "fast" | "real";
  /** One-way delay of every message, ms. Default 0. */
  latencyMs?: number;
  /**
   * One-way delay, ms, of every message between a page and its worker, in both directions, as a real
   * `Worker` delivers them (asynchronously). Default 0: a synchronous port, the answer lands inside
   * the call. A test that shows a race between the page and its worker sets this. Messages still
   * arrive in order, and a terminated worker drops what is on the way. Default: the environment's
   * `REALTIME_WORKER_DELAY_MS` (see `npm run test:async`), else 0.
   */
  workerDelayMs?: number;
  /** Host tool code for every in-process simulation (test tools); rounds started are tools rounds. */
  tools?: AnyHostTools;
  /**
   * Extra session options per player (2B: `restore`, `onCapture`, `fromSave`). Called every time a
   * session is made for that index, `reload` included, so a test can hand the fresh page a new load.
   */
  sessionOptions?: (player: number) => Partial<RealtimeSessionOptions>;
  /** The `PeerInfo.meta` each initial player joins with (2B: `{ device }`). */
  meta?: (player: number) => Json | undefined;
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

  /**
   * A new device joins the room now, whatever the phase (late join): its own session, socket and
   * storage. Resolves with its index once its `join` was answered (accepted or refused: a refusal
   * rejects, as `session.join` does).
   */
  /** `meta` is the peer's `PeerInfo.meta` (2B: `{ device }`). */
  addPlayer(name: string, meta?: Json): Promise<number>;
  /**
   * Puts a raw room message on the wire from `player` (to "host" or an id), as a hostile or
   * confused client would. Nothing checks it.
   */
  sendRaw(
    player: number,
    to: PlayerId | "host" | "all",
    data: Json,
    channel?: "reliable" | "volatile",
  ): void;

  /** Sets a player's held controls through its board handle. */
  setControls(player: number, controls: Controls, shot?: Muzzle): void;
  /** Queues an action through the board handle and settles until it is answered. */
  act(player: number, action: Action, shot?: Muzzle): Promise<ActionAnswer>;
  /** Sends a host tool call (`session.tool`) and settles until it is answered. */
  tool(player: number, id: string, args?: unknown): Promise<ActionAnswer>;
  /** That player's copy of the round. */
  game(player: number): RoundState<State> | null;
  /** The host simulation's current round, or null. */
  hostGame(): RoundState<State> | null;
  /** The round in the relay's checkpoint (the last confirmed save), or null. */
  savedGame(): RoundState<State> | null;
  /**
   * The relay's owner state of a fixed-owner room (`owner: "fixed"`): `deadline` (relay-clock ms,
   * the table's clock) is set while the owner is gone or hidden, `loading` while it is back and
   * has no playable head. Null in a room without the opt-in.
   */
  ownerState(): {
    creator: PlayerId;
    waitMs: number;
    deadline: number | null;
    loading: boolean;
  } | null;
  /** The relay's host epoch (it moves on every host change), or null without a room. */
  epoch(): number | null;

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

  /**
   * Calls `listener` for every send and commit a player makes ("up") and every message it is
   * delivered ("down"), when it is put on the wire. Read-only. Returns an undo.
   */
  observe(
    listener: (event: { direction: Direction; player: number; message: Traffic }) => void,
  ): () => void;
  /** Adds `ms` to every message one player sends ("up") or receives ("down"). Returns an undo. */
  delay(player: number, direction: Direction, ms: number): () => void;
  /** Drops volatile messages to or from `player` that match. Returns an undo. */
  dropVolatile(player: number, match: (message: Traffic) => boolean): () => void;
  /** Loses the next message queued at the relay that matches. Returns whether one was lost. */
  loseQueued(match: (message: Traffic) => boolean): boolean;
  /** Holds the relay's `committed` answers to the host until the returned release is called. */
  holdConfirmations(): () => Promise<void>;
  /** Delivers every `committed` answer to the host twice (a duplicate confirmation) until the returned undo. */
  duplicateConfirmations(): () => void;
  /**
   * Loses every message of any channel to or from `player` that matches (an ack suppressed, a
   * guest that never answers). The sender has already counted it. Returns an undo.
   */
  block(player: number, direction: Direction, match: (message: Traffic) => boolean): () => void;
  /**
   * Changes what `player`'s page puts on its socket: `change` gets each raw message and returns a
   * replacement, `null` to lose it, or `undefined` to leave it. The relay then answers the changed
   * message for real (a commit with a stale epoch is refused with its `seq`). Returns an undo.
   */
  rewriteUp(
    player: number,
    change: (message: ClientMessage) => ClientMessage | null | undefined,
  ): () => void;
  /** What `queuedBytes()` of `player`'s socket says (a backed-up socket). Default 0. */
  setQueuedBytes(player: number, bytes: number): void;
  /** Puts one raw client message on `player`'s socket (a refused kick, a bad alarm), as `sendRaw` does for a send. */
  sendUp(player: number, message: ClientMessage): void;

  /** Starts a relay drain closing at relay-clock time `at` (the table's clock); `null` calls it off. Settles. */
  drain(at: number | null): Promise<void>;
  /** The hub's snapshot now, deep-copied: the "file" for `restart`. */
  snapshot(): HubSnapshot;
  /**
   * The relay process dies and comes back. Default: from a snapshot taken now. A stale one is a
   * crash to an older file, `null` an empty relay. Returns when everyone reconnected or was told
   * their seat or room is gone.
   */
  restart(options?: { snapshot?: HubSnapshot | null; downMs?: number }): Promise<void>;
}

/** Held work of a frozen page or worker, in arrival order. A timer can still be cancelled. */
interface Held {
  key: unknown;
  fn: () => void;
}

interface Lane {
  upMs: number;
  downMs: number;
  /** Latest scheduled arrival per direction: keeps each direction in order when delays change. */
  lastUp: number;
  lastDown: number;
  drops: Set<(message: Traffic) => boolean>;
  /** Any-channel losses per direction (`block`). */
  blocks: { direction: Direction; match: (message: Traffic) => boolean }[];
  rewrites: Set<(message: ClientMessage) => ClientMessage | null | undefined>;
  queued: number;
  blocked: boolean;
  link: TransportLink | null;
  frozen: boolean;
  simFrozen: boolean;
  pending: Held[];
  simPending: Held[];
  visible: boolean;
  listeners: Set<() => void>;
}

const STEP_MS = 10;

/**
 * The default `workerDelayMs` of every table: `REALTIME_WORKER_DELAY_MS` in the environment (the
 * packages' `test:async` script sets it), so a whole suite runs again over a delayed worker port
 * without a second copy of its files.
 */
function envWorkerDelayMs(): number {
  const raw = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env?.REALTIME_WORKER_DELAY_MS;
  const n = raw === undefined ? 0 : Number(raw);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** True when this run's tables default to a delayed worker port (`npm run test:async`). */
export const delayedWorkerByDefault = envWorkerDelayMs() > 0;
const jsonCopy = <T>(value: T): T => JSON.parse(JSON.stringify(value));

export async function createRealtimeTable<
  State,
  Controls,
  Action extends { type: string },
  Config,
  Snapshot,
  Event,
  Scratch,
  World = unknown,
  Cache = unknown,
>(
  definition: RealtimeGameDefinition<
    State,
    Controls,
    Action,
    Config,
    Snapshot,
    Event,
    Scratch,
    World,
    Cache
  >,
  options: RealtimeTableOptions = {},
): Promise<RealtimeTable<State, Controls, Action, Config, Snapshot, Event>> {
  type Session = RealtimeSession<State, Controls, Action, Config, Snapshot, Event>;
  type Handle = RealtimeHandle<State, Controls, Action, Snapshot, Event>;

  useFastPackCodec();

  const count = options.players ?? definition.minPlayers;
  const names =
    typeof count === "number"
      ? Array.from({ length: count }, (_, i) => `Player ${i + 1}`)
      : [...count];
  const fast = (options.profile ?? "fast") === "fast";
  const latency = options.latencyMs ?? 0;
  const workerDelayMs = options.workerDelayMs ?? envWorkerDelayMs();
  const clock = createFakeClock();

  // -- deliveries: timers on the fake clock, remembered so a test can lose one -------------

  const flights = new Map<unknown, Traffic | null>();
  const schedule = (ms: number, traffic: Traffic | null, fn: () => void) => {
    const handle: unknown = clock.setTimer(() => {
      flights.delete(handle);
      fn();
    }, ms);
    flights.set(handle, traffic);
  };
  let relay = { hub: new Hub({ clock }), base: null as unknown as Transport };
  relay.base = localTransport(relay.hub, { defer: (fn) => schedule(0, null, fn) });
  let down = false;

  const newLane = (): Lane => ({
    upMs: 0,
    downMs: 0,
    lastUp: 0,
    lastDown: 0,
    drops: new Set(),
    blocks: [],
    rewrites: new Set(),
    queued: 0,
    blocked: false,
    link: null,
    frozen: false,
    simFrozen: false,
    pending: [],
    simPending: [],
    visible: true,
    listeners: new Set(),
  });
  const lanes: Lane[] = names.map(newLane);
  const storages: TokenStorage[] = names.map(() => memoryStorage());
  const sessions: Session[] = [];
  const handles: Handle[] = [];
  const sims: (RealtimeSimulation | null)[] = names.map(() => null);

  const idOf = (i: number): PlayerId => sessions[i]?.getSnapshot().me ?? `player-${i}`;

  const observers = new Set<
    (event: { direction: Direction; player: number; message: Traffic }) => void
  >();

  const deliver = (i: number, dir: Direction, traffic: Traffic | null, fn: () => void) => {
    const lane = lanes[i] as Lane;
    if (traffic) {
      const notify = (message: Traffic) => {
        for (const observer of [...observers]) observer({ direction: dir, player: i, message });
      };
      // Observers and `loseQueued` read the data as the game sent it: a packed value is inflated
      // first (async, counted as pack work so `settle` waits for it). The in-flight record (what
      // `loseQueued` matches) is a copy that gets the inflated data as soon as it is known.
      if (isPacked(traffic.data)) {
        const inflight: Traffic = { ...traffic };
        void trackPack(unpack(traffic.data)).then((data) => {
          inflight.data = data;
          notify(inflight);
        });
        traffic = inflight;
      } else notify(traffic);
    }
    const now = clock.now();
    const wanted = now + latency + (dir === "up" ? lane.upMs : lane.downMs);
    const at = Math.max(wanted, dir === "up" ? lane.lastUp : lane.lastDown);
    if (dir === "up") lane.lastUp = at;
    else lane.lastDown = at;
    schedule(at - now, traffic, () => {
      if (dir === "down" && lane.frozen) lane.pending.push({ key: null, fn });
      else fn();
    });
  };

  const upTraffic = (i: number, message: ClientMessage): Traffic | null => {
    if (message.t === "send") {
      return {
        from: idOf(i),
        to: message.to as PlayerId,
        channel: message.ch ?? "reliable",
        data: message.d,
      };
    }
    if (message.t === "commit") {
      return {
        from: idOf(i),
        to: "relay",
        channel: "commit",
        data: message.state,
        seq: message.seq,
        ...(message.owner !== undefined && { owner: message.owner }),
      };
    }
    return null;
  };
  const downTraffic = (i: number, message: ServerMessage): Traffic | null =>
    message.t === "msg"
      ? { from: message.from, to: idOf(i), channel: message.ch, data: message.d }
      : null;
  const dropped = (i: number, traffic: Traffic | null) =>
    traffic !== null &&
    traffic.channel === "volatile" &&
    [...(lanes[i] as Lane).drops].some((match) => match(traffic));
  const blockedOn = (i: number, dir: Direction, traffic: Traffic | null) =>
    traffic !== null &&
    (lanes[i] as Lane).blocks.some((b) => b.direction === dir && b.match(traffic));

  let holding = false;
  let duplicating = false;
  const held: (() => void)[] = [];

  const makeTransport = (i: number): Transport => {
    const lane = lanes[i] as Lane;
    return {
      open(handlers) {
        if (lane.blocked || down) {
          schedule(0, null, () => handlers.onClose());
          return { send() {}, close() {} };
        }
        const link = relay.base.open({
          onOpen: () => deliver(i, "down", null, () => handlers.onOpen()),
          onMessage(message) {
            if (message.t === "committed" && holding) {
              held.push(() => deliver(i, "down", null, () => handlers.onMessage(message)));
              return;
            }
            const traffic = downTraffic(i, message);
            if (dropped(i, traffic) || blockedOn(i, "down", traffic)) return;
            deliver(i, "down", traffic, () => handlers.onMessage(message));
            if (message.t === "committed" && duplicating) {
              deliver(i, "down", null, () => handlers.onMessage(message));
            }
          },
          onClose: () => deliver(i, "down", null, () => handlers.onClose()),
        });
        lane.link = link;
        return {
          send(original) {
            let message: ClientMessage = original;
            for (const change of lane.rewrites) {
              const changed = change(message);
              if (changed === null) return;
              if (changed !== undefined) message = changed;
            }
            const traffic = upTraffic(i, message);
            if (dropped(i, traffic) || blockedOn(i, "up", traffic)) return;
            deliver(i, "up", traffic, () => link.send(message));
          },
          // After what was sent before it, as a socket's close flushes its queue (a `leave` is read).
          close: () => deliver(i, "up", null, () => link.close()),
          queuedBytes: () => lane.queued,
        };
      },
    };
  };
  const transports: Transport[] = names.map((_, i) => makeTransport(i));

  // -- clocks: a frozen page or worker keeps its timers but runs them only on wake ---------

  const frozenClock = (isFrozen: () => boolean, pending: () => Held[]): Clock => ({
    now: () => clock.now(),
    setTimer(fn, ms) {
      const handle: unknown = clock.setTimer(() => {
        if (isFrozen()) pending().push({ key: handle, fn });
        else fn();
      }, ms);
      return handle;
    },
    clearTimer(handle) {
      clock.clearTimer(handle);
      const list = pending();
      const at = list.findIndex((h) => h.key === handle);
      if (at >= 0) list.splice(at, 1);
    },
  });
  const pageClock = (i: number) =>
    frozenClock(
      () => (lanes[i] as Lane).frozen,
      () => (lanes[i] as Lane).pending,
    );
  const simClock = (i: number) =>
    frozenClock(
      () => (lanes[i] as Lane).frozen || (lanes[i] as Lane).simFrozen,
      () => (lanes[i] as Lane).simPending,
    );

  const simFor = (i: number) => (): SimulationPort => {
    const lane = lanes[i] as Lane;
    const listeners = new Set<(message: SimToPage) => void>();
    let ended = false;
    const workerDelay = workerDelayMs;
    const toPage = (message: SimToPage) => {
      if (!ended) for (const listener of [...listeners]) listener(message);
    };
    const simulation = new RealtimeSimulation(
      definition,
      simClock(i),
      (message) => {
        if (ended) return;
        if (workerDelay > 0) clock.setTimer(() => toPage(message), workerDelay);
        else toPage(message);
      },
      options.tools ?? null,
    );
    sims[i] = simulation;
    const toWorker = (message: Parameters<RealtimeSimulation["handle"]>[0]) => {
      if (ended) return;
      if (lane.frozen || lane.simFrozen)
        lane.simPending.push({ key: null, fn: () => simulation.handle(message) });
      else simulation.handle(message);
    };
    return {
      post(message) {
        if (ended) return;
        if (workerDelay > 0) clock.setTimer(() => toWorker(message), workerDelay);
        else toWorker(message);
      },
      listen(listener) {
        listeners.add(listener);
        return () => void listeners.delete(listener);
      },
      terminate() {
        ended = true;
        listeners.clear();
        simulation.dispose();
        if (sims[i] === simulation) sims[i] = null;
      },
    };
  };

  // -- sessions -------------------------------------------------------------------------------

  const makeSession = (i: number): Session => {
    const lane = lanes[i] as Lane;
    return createRealtimeSession(definition, {
      ...options.sessionOptions?.(i),
      transport: transports[i] as Transport,
      storage: storages[i] as TokenStorage,
      clock: pageClock(i),
      now: () => clock.now(),
      seed: options.seed ?? 1,
      ...(fast && { reconnect: { minMs: 1, maxMs: 1 } }),
      createSimulation: simFor(i),
      visibility: {
        visible: () => lane.visible,
        subscribe(listener) {
          lane.listeners.add(listener);
          return () => void lane.listeners.delete(listener);
        },
      },
    });
  };
  for (let i = 0; i < names.length; i++) {
    sessions.push(makeSession(i));
    handles.push((sessions[i] as Session).attach());
  }

  // -- time ---------------------------------------------------------------------------------

  const ticks5 = async () => {
    for (let round = 0; round < 5; round++) {
      clock.advance(0);
      await Promise.resolve();
      await Promise.resolve();
    }
  };
  /**
   * The relay's checkpoint state, unpacked. A save is a packed string at the relay, and inflating
   * is async, so `settle` keeps this current and `savedGame` (sync) reads it.
   */
  let saved: { packed: Json; state: Json } | null = null;
  const refreshSaved = async () => {
    const state = relay.hub.snapshot().rooms[0]?.checkpoint?.state;
    if (state === undefined || !isPacked(state)) {
      saved = null;
      return;
    }
    if (saved?.packed === state) return;
    saved = { packed: state, state: await trackPack(unpack(state)) };
  };
  /** Also waits out pack and unpack work (real, async); the fake clock does not move meanwhile. */
  const settle = async () => {
    for (;;) {
      await ticks5();
      await packIdle();
      if (packBusy()) continue;
      await ticks5();
      if (packBusy()) continue;
      await refreshSaved();
      return;
    }
  };

  const advance = async (ms: number) => {
    for (let left = ms; left > 0; left -= STEP_MS) {
      clock.advance(Math.min(left, STEP_MS));
      await settle();
    }
  };

  const run = async <T>(call: Promise<T>): Promise<T> => {
    let done = false;
    let failure: { error: unknown } | null = null;
    call.then(
      () => {
        done = true;
      },
      (error) => {
        done = true;
        failure = { error };
      },
    );
    await settle();
    for (let spent = 0; !done && spent < 10_000; spent += STEP_MS) {
      clock.advance(STEP_MS);
      await settle();
    }
    if (failure) throw (failure as { error: unknown }).error;
    if (!done) throw new Error("the call did not finish within 10 s of fake time");
    return call;
  };

  const metaOf = (i: number) => {
    const meta = options.meta?.(i);
    return meta === undefined ? {} : { meta };
  };
  const code = (sessions[0] as Session).create({ name: names[0] as string, ...metaOf(0) });
  await settle();
  const roomCode = await run(code);
  for (let i = 1; i < sessions.length; i++) {
    await run((sessions[i] as Session).join(roomCode, { name: names[i] as string, ...metaOf(i) }));
  }

  /** The relay's own idea of the host, which a frozen page does not share. */
  const hostIndex = () => {
    const id = relay.hub.snapshot().rooms[0]?.hostId;
    return id ? sessions.findIndex((s) => s.getSnapshot().me === id) : -1;
  };

  const disconnect = async (player: number) => {
    const lane = lanes[player];
    if (!lane) throw new Error(`no player ${player}`);
    lane.blocked = true;
    lane.link?.close();
    await settle();
  };

  const connectedAll = () =>
    sessions.every((s, i) => {
      if ((lanes[i] as Lane).blocked) return true;
      const status = s.getSnapshot().status;
      return status === "connected" || status === "closed";
    });

  const runHeld = (list: Held[]) => {
    for (const entry of list.splice(0)) entry.fn();
  };

  return {
    sessions,
    get hub() {
      return relay.hub;
    },
    clock,
    settle,
    run,
    advance,
    ticks: (n) => advance(n * TICK_MS),

    async start() {
      const connected = sessions.filter((s) => {
        const snap = s.getSnapshot();
        return snap.status === "connected" && snap.isPlayer;
      });
      await run(Promise.all(connected.map((s) => s.setReady(true))));
      const owner = sessions.find((s) => s.getSnapshot().isOwner);
      if (!owner) throw new Error("no owner");
      await run(owner.start());
      for (let spent = 0; spent < 5_000; spent += STEP_MS) {
        const ready = sessions.every((s) => {
          const snap = s.getSnapshot();
          if (snap.status !== "connected") return true;
          const view = snap.view;
          return view !== null && (view.seat === null || view.game !== null);
        });
        if (ready) return;
        await advance(STEP_MS);
      }
      throw new Error("not every player got the full game within 5 s");
    },

    async backToLobby() {
      const owner = sessions.find((s) => s.getSnapshot().isOwner);
      if (!owner) throw new Error("no owner");
      await run(owner.backToLobby());
      await settle();
    },

    async addPlayer(name, meta) {
      const i = sessions.length;
      names.push(name);
      lanes.push(newLane());
      storages.push(memoryStorage());
      sims.push(null);
      transports.push(makeTransport(i));
      sessions.push(makeSession(i));
      handles.push((sessions[i] as Session).attach());
      await run(
        (sessions[i] as Session).join(roomCode, { name, ...(meta !== undefined && { meta }) }),
      );
      return i;
    },
    sendRaw(player, to, data, channel = "reliable") {
      const lane = lanes[player] as Lane;
      const message: ClientMessage = { t: "send", to, d: data, ch: channel };
      deliver(player, "up", upTraffic(player, message), () => lane.link?.send(message));
    },

    setControls: (player, controls, shot) =>
      (handles[player] as Handle).setControls(controls, shot),

    async act(player, action, shot) {
      const pending = (handles[player] as Handle).act(action, shot);
      let done = false;
      pending.then(() => {
        done = true;
      });
      for (let spent = 0; !done && spent < 5_000; spent += STEP_MS) await advance(STEP_MS);
      if (!done) throw new Error("the action was not answered within 5 s");
      return pending;
    },

    async tool(player, id, args) {
      const pending = (sessions[player] as Session).tool(id, args);
      let done = false;
      pending.then(() => {
        done = true;
      });
      for (let spent = 0; !done && spent < 5_000; spent += STEP_MS) await advance(STEP_MS);
      if (!done) throw new Error("the tool call was not answered within 5 s");
      return pending;
    },

    game: (player) =>
      ((sessions[player] as Session).getSnapshot().view?.game ?? null) as RoundState<State> | null,
    hostGame() {
      const current = sims[hostIndex()]?.current();
      return current ? (jsonCopy(current) as RoundState<State>) : null;
    },
    savedGame() {
      const stored = relay.hub.snapshot().rooms[0]?.checkpoint?.state;
      const state = (isPacked(stored) ? (saved?.packed === stored ? saved.state : null) : stored) as
        | { game?: RoundState<State> | null }
        | null
        | undefined;
      return state?.game ? jsonCopy(state.game) : null;
    },
    ownerState() {
      const fixed = relay.hub.snapshot().rooms[0]?.fixedOwner;
      return fixed ? { ...fixed } : null;
    },
    epoch: () => relay.hub.snapshot().rooms[0]?.epoch ?? null,

    indexOf: (playerId) => sessions.findIndex((s) => s.getSnapshot().me === playerId),
    hostIndex,
    async killHost() {
      await disconnect(hostIndex());
      return hostIndex();
    },
    disconnect,
    async reconnect(player) {
      const lane = lanes[player];
      if (!lane) throw new Error(`no player ${player}`);
      lane.blocked = false;
      for (let spent = 0; spent < 30_000; spent += fast ? 1 : STEP_MS) {
        await advance(fast ? 1 : STEP_MS);
        const status = (sessions[player] as Session).getSnapshot().status;
        if (status === "connected" || status === "closed") return;
      }
    },
    async reload(player) {
      const old = sessions[player];
      const lane = lanes[player];
      if (!old || !lane) throw new Error(`no player ${player}`);
      const room = old.getSnapshot().code as string;
      old.destroy();
      lane.frozen = false;
      lane.simFrozen = false;
      lane.pending.length = 0;
      lane.simPending.length = 0;
      await settle();
      const fresh = makeSession(player);
      sessions[player] = fresh;
      handles[player] = fresh.attach();
      await run(fresh.resume(room));
    },

    freeze(player) {
      (lanes[player] as Lane).frozen = true;
    },
    async wake(player) {
      const lane = lanes[player] as Lane;
      lane.frozen = false;
      runHeld(lane.pending);
      if (!lane.simFrozen) runHeld(lane.simPending);
      await settle();
    },
    freezeSimulation(player) {
      (lanes[player] as Lane).simFrozen = true;
    },
    async wakeSimulation(player) {
      const lane = lanes[player] as Lane;
      lane.simFrozen = false;
      if (!lane.frozen) runHeld(lane.simPending);
      await settle();
    },
    async setVisible(player, visible) {
      const lane = lanes[player] as Lane;
      lane.visible = visible;
      for (const listener of [...lane.listeners]) listener();
      await settle();
    },

    observe(listener) {
      observers.add(listener);
      return () => void observers.delete(listener);
    },
    delay(player, direction, ms) {
      const lane = lanes[player] as Lane;
      const key = direction === "up" ? "upMs" : "downMs";
      lane[key] += ms;
      return () => {
        lane[key] -= ms;
      };
    },
    dropVolatile(player, match) {
      const lane = lanes[player] as Lane;
      lane.drops.add(match);
      return () => void lane.drops.delete(match);
    },
    loseQueued(match) {
      for (const [handle, traffic] of flights) {
        if (traffic && match(traffic)) {
          clock.clearTimer(handle);
          flights.delete(handle);
          return true;
        }
      }
      return false;
    },
    holdConfirmations() {
      holding = true;
      return async () => {
        holding = false;
        for (const release of held.splice(0)) release();
        await settle();
      };
    },

    duplicateConfirmations() {
      duplicating = true;
      return () => {
        duplicating = false;
      };
    },

    block(player, direction, match) {
      const entry = { direction, match };
      (lanes[player] as Lane).blocks.push(entry);
      return () => {
        const list = (lanes[player] as Lane).blocks;
        const at = list.indexOf(entry);
        if (at >= 0) list.splice(at, 1);
      };
    },
    rewriteUp(player, change) {
      const lane = lanes[player] as Lane;
      lane.rewrites.add(change);
      return () => void lane.rewrites.delete(change);
    },
    setQueuedBytes(player, bytes) {
      (lanes[player] as Lane).queued = bytes;
    },
    sendUp(player, message) {
      const lane = lanes[player] as Lane;
      deliver(player, "up", upTraffic(player, message), () => lane.link?.send(message));
    },

    async drain(at) {
      relay.hub.drain(at);
      await settle();
    },
    snapshot: () => jsonCopy(relay.hub.snapshot()),
    async restart(restartOptions = {}) {
      const taken =
        restartOptions.snapshot !== undefined
          ? restartOptions.snapshot
          : jsonCopy(relay.hub.snapshot());
      for (const handle of flights.keys()) clock.clearTimer(handle); // in-flight messages die
      flights.clear();
      held.length = 0;
      for (const lane of lanes) lane.link?.close();
      relay.hub.close();
      down = true;
      await settle();
      await advance(restartOptions.downMs ?? 1000);
      const hub = new Hub({ clock });
      if (taken !== null) {
        const result = hub.restore(taken);
        if (!result.ok) throw new Error(`restore failed: ${result.reason}`);
      }
      relay = { hub, base: localTransport(hub, { defer: (fn) => schedule(0, null, fn) }) };
      down = false;
      for (let spent = 0; spent < 60_000 && !connectedAll(); spent += STEP_MS) {
        await advance(STEP_MS);
      }
      await settle();
    },
  };
}

/**
 * The real `commit` message a host sends for `round` while playing: the whole session envelope
 * (player names, owner, config, every peer's action answers), not just the round. A driver commit
 * carries no view entries (a changed roster is sent apart), so `out` is empty. For size checks of
 * the largest allowed game. `players` are the round's seats in order (the host first).
 */
export function realtimeCommitMessage<State, Config>(
  _definition: Pick<
    RealtimeGameDefinition<State, never, never, Config, never, never, never>,
    "result"
  >,
  round: RoundState<State>,
  options: {
    players: { id: PlayerId; name: string }[];
    config: Config;
    epoch: number;
    seq: number;
    /**
     * Refused session actions kept per peer (at most `MAX_REJECTS`; default 0: during play the
     * session's own actions are only the lobby's and rarely refused).
     */
    rejects?: number;
    /** Text of each refusal. Default 22 characters. */
    rejectText?: string;
  },
): ClientMessage {
  const { players, config } = options;
  const text = options.rejectText ?? "Not possible right now";
  const kept = Math.min(MAX_REJECTS, options.rejects ?? 0);
  const state: SessionState<RoundState<State>, Config> = {
    phase: "playing",
    players: players.map((p) => ({ id: p.id, name: p.name, ready: true })),
    ownerId: players[0]?.id ?? null,
    ownerAwaySince: 1_700_000_000_000,
    config,
    game: round,
    rng: 4_000_000_000,
    acks: Object.fromEntries(players.map((p, i) => [p.id, 999_990 + i])),
    rejects: Object.fromEntries(
      players.map((p) => [
        p.id,
        Array.from({ length: kept }, (_, k) => ({ n: 999_900 + k, error: text })),
      ]),
    ),
  };
  // What the session does to a commit of the driver's own: it keeps `LIVE_MAX_REJECTS` refusals per
  // seat, and sends a changed roster as separate views, not inside the commit.
  trimRejects(state, LIVE_MAX_REJECTS);
  return {
    t: "commit",
    epoch: options.epoch,
    seq: options.seq,
    state: state as unknown as Json,
    out: [],
  };
}

/**
 * Bytes of that commit as it goes on the wire: the state packed (deflate and base64 when big),
 * UTF-8 length of the whole message. This is what `MAX_SAVE_BYTES` limits.
 */
export async function realtimeWireBytes<State, Config>(
  definition: Parameters<typeof realtimeCommitMessage<State, Config>>[0],
  round: RoundState<State>,
  options: Parameters<typeof realtimeCommitMessage<State, Config>>[2],
): Promise<number> {
  return wireBytes(await packFrame(realtimeCommitMessage(definition, round, options), false));
}

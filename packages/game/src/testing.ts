import {
  localTransport,
  memoryStorage,
  type PackCodec,
  packBusy,
  packIdle,
  setPackCodec,
  type TokenStorage,
  type Transport,
  type TransportLink,
} from "@games/net";
import { MAX_UNPACKED_BYTES, PACK_ESCAPE, PACK_PREFIX } from "@games/protocol";
import { createFakeClock, type FakeClock, Hub, type HubSnapshot } from "@games/relay-core";
import { createSession, type Session } from "./session";
import type { GameDefinition } from "./types";

/** The part of `node:zlib` the test codec uses. */
interface NodeZlib {
  deflateRawSync(bytes: Uint8Array): Uint8Array;
  inflateRawSync(bytes: Uint8Array, options: { maxOutputLength: number }): Uint8Array;
}

/**
 * A pack codec on Node's synchronous zlib: the same deflate-raw format as the platform streams, a
 * fraction of the cost (a stream job is a thread-pool round trip). Test harnesses only. Null when
 * Node's zlib is not there. Found without an import, so no package needs Node types or a bundler rule.
 */
export function nodeZlibCodec(): PackCodec | null {
  const proc = (globalThis as { process?: { getBuiltinModule?: (id: string) => unknown } }).process;
  const zlib = proc?.getBuiltinModule?.("node:zlib") as NodeZlib | undefined;
  if (!zlib?.deflateRawSync || !zlib.inflateRawSync) return null;
  return {
    deflate: (bytes) => zlib.deflateRawSync(bytes),
    inflate: (bytes, cap) => {
      try {
        return zlib.inflateRawSync(bytes, { maxOutputLength: cap });
      } catch {
        return null;
      }
    },
  };
}

/**
 * A value of a client frame read at once, as the host's code made it: a commit's `state` and
 * `out[].d` go on the wire packed when worth it (`"~z1:"` + base64 of deflate-raw), or escaped
 * (`"~z0:"` + a raw string that starts with `~z`). For tests that look at the frames a page puts on
 * its socket (`rewriteUp`), which carry the packed form. Throws when it cannot read the value.
 */
export function unpackNow<T = unknown>(value: T | string): unknown {
  if (typeof value !== "string") return value;
  if (value.startsWith(PACK_ESCAPE)) return value.slice(PACK_ESCAPE.length);
  if (!value.startsWith(PACK_PREFIX)) return value;
  const codec = nodeZlibCodec();
  if (!codec) throw new Error("unpackNow needs Node's zlib");
  const binary = atob(value.slice(PACK_PREFIX.length));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const inflated = codec.inflate(bytes, MAX_UNPACKED_BYTES);
  if (!(inflated instanceof Uint8Array)) throw new Error("a packed value would not inflate");
  return JSON.parse(new TextDecoder().decode(inflated));
}

/** Makes every table in this process use the fast codec, when there is one. */
export function useFastPackCodec(): void {
  const codec = nodeZlibCodec();
  if (codec) setPackCodec(codec);
}

export interface Table<A, V, C> {
  /** Index = seat order. All are already joined in one room, phase "lobby". */
  sessions: Session<A, V, C>[];
  /** The relay hub currently in use. A different object after `restart`. */
  readonly hub: Hub;
  clock: FakeClock;
  /** Delivers everything queued (and microtasks) until nothing is left to do. */
  settle(): Promise<void>;
  /** Everyone ready, the owner starts, settle. */
  start(): Promise<void>;
  /**
   * Settles while waiting for a session call, e.g. `table.run(table.sessions[0].configure(c))`.
   * A bare `await session.configure(c)` never finishes: nothing is delivered until `settle`.
   */
  run<T>(pending: Promise<T>): Promise<T>;
  /** `act` + settle. Rejects if the action is rejected. */
  act(player: number, action: A): Promise<void>;
  view(player: number): V;
  /** Seat index of a player id, -1 if unknown. */
  indexOf(playerId: string): number;
  /** Index of the session the relay currently treats as host. */
  hostIndex(): number;
  /** Hard-drops the host's connection without `leave`, settles, returns the new host index. */
  killHost(): Promise<number>;
  /** Hard drop, no auto-reconnect until `reconnect`. */
  disconnect(player: number): Promise<void>;
  /** Lets a disconnected player resume its seat. */
  reconnect(player: number): Promise<void>;
  /** Simulates a page reload: destroys the player's session and replaces `sessions[player]` with one that resumes the seat. */
  reload(player: number): Promise<void>;
  /** Moves the fake clock forward and settles. */
  advance(ms: number): Promise<void>;
  /**
   * Starts a relay drain closing at relay-clock time `at` (`clock.now()` is the relay clock here);
   * `null` calls it off. Settles. `drain(clock.now() + 3_600_000)` is the one-hour release drain.
   * The drain is not carried over a `restart`.
   */
  drain(at: number | null): Promise<void>;
  /** The hub's snapshot right now, passed through JSON (a deep copy). */
  snapshot(): HubSnapshot;
  /** Delivers exactly one queued delivery, then flushes microtasks. False if the queue was empty. */
  step(): Promise<boolean>;
  /**
   * Simulates the relay process dying and a new one starting. The hub is snapshotted right now
   * (without settling) unless `snapshot` is given: a stale one models a crash, `null` an empty
   * hub, i.e. persistence lost. Everything still in flight is lost, every client sees its
   * connection close, and connection attempts fail for `downMs` (default 1000) before the new hub
   * restores the snapshot. Returns once every player that is not `disconnect`ed has reconnected
   * (or been told its room is gone).
   */
  restart(options?: { snapshot?: HubSnapshot | null; downMs?: number }): Promise<void>;
}

/**
 * Builds simulated players in one room on a fake clock, all in memory. Deterministic for a given seed.
 * Nothing is delivered until `settle` (or a helper that settles): messages sit in a queue, so a test
 * can interleave `step()` or `restart()` with a call that is still in flight.
 */
export async function createTable<S, A extends { type: string }, V, C>(
  game: GameDefinition<S, A, V, C>,
  options: { players?: number | string[]; seed?: number } = {},
): Promise<Table<A, V, C>> {
  useFastPackCodec();
  const count = options.players ?? game.minPlayers;
  const names =
    typeof count === "number" ? Array.from({ length: count }, (_, i) => `Player ${i + 1}`) : count;
  const clock = createFakeClock();
  const queue: (() => void)[] = [];
  const defer = (deliver: () => void) => void queue.push(deliver);
  /** The relay "process" new connections reach. Replaced by `restart`. */
  let relay = { hub: new Hub({ clock }), base: null as unknown as Transport };
  relay.base = localTransport(relay.hub, { defer });
  let down = false;

  const drain = async () => {
    for (let idle = 0; idle < 3; ) {
      if (queue.length > 0) {
        idle = 0;
        while (queue.length > 0) queue.shift()?.();
      } else idle++;
      await Promise.resolve();
    }
  };
  /** Delivers until the queue is empty and no pack or unpack work (real, async) is in flight. */
  const settle = async () => {
    for (;;) {
      await drain();
      await packIdle();
      if (queue.length > 0 || packBusy()) continue;
      await drain();
      if (queue.length === 0 && !packBusy()) return;
    }
  };

  /** While blocked, new connections fail at once, so a dropped player stays dropped. */
  const gates = names.map(() => ({ blocked: false, link: null as TransportLink | null }));
  const transports: Transport[] = gates.map((gate) => ({
    open(handlers) {
      if (gate.blocked || down) {
        queue.push(() => handlers.onClose());
        return { send() {}, close() {} };
      }
      gate.link = relay.base.open(handlers);
      return gate.link;
    },
  }));

  const storages = names.map(() => memoryStorage());
  const makeSession = (i: number) =>
    createSession(game, {
      transport: transports[i] as Transport,
      storage: storages[i] as TokenStorage,
      clock,
      seed: options.seed ?? 1,
      reconnect: { minMs: 1, maxMs: 1 },
    });
  const sessions = names.map((_, i) => makeSession(i));

  /** Runs a promise-returning call, settles, and throws if it was rejected. */
  const run = async <T>(call: Promise<T>): Promise<T> => {
    let failure: { error: unknown } | null = null;
    call.catch((error) => {
      failure = { error };
    });
    await settle();
    if (failure) throw (failure as { error: unknown }).error;
    return call;
  };

  const code = sessions[0]?.create({ name: names[0] as string }) as Promise<string>;
  await settle();
  const roomCode = await code;
  for (let i = 1; i < sessions.length; i++) {
    await run((sessions[i] as Session<A, V, C>).join(roomCode, { name: names[i] as string }));
  }

  const hostIndex = () =>
    sessions.findIndex((s) => {
      const snap = s.getSnapshot();
      return snap.isHost && snap.status === "connected";
    });

  const disconnect = async (player: number) => {
    const gate = gates[player];
    if (!gate) throw new Error(`no player ${player}`);
    gate.blocked = true;
    gate.link?.close();
    await settle();
  };

  const jsonCopy = (snapshot: HubSnapshot): HubSnapshot => JSON.parse(JSON.stringify(snapshot));

  return {
    sessions,
    get hub() {
      return relay.hub;
    },
    clock,
    settle,
    async start() {
      const players = sessions.filter((s) => s.getSnapshot().isPlayer);
      await run(Promise.all(players.map((s) => s.setReady(true))));
      const owner = sessions.find((s) => s.getSnapshot().isOwner);
      if (!owner) throw new Error("no owner");
      await run(owner.start());
    },
    run,
    act: (player, action) => run((sessions[player] as Session<A, V, C>).act(action)),
    view: (player) => (sessions[player] as Session<A, V, C>).getSnapshot().view as V,
    hostIndex,
    indexOf: (playerId) => sessions.findIndex((s) => s.getSnapshot().me === playerId),
    async killHost() {
      await disconnect(hostIndex());
      return hostIndex();
    },
    disconnect,
    async reload(player) {
      const old = sessions[player];
      if (!old) throw new Error(`no player ${player}`);
      const code = old.getSnapshot().code as string;
      old.destroy();
      await settle();
      const fresh = makeSession(player);
      sessions[player] = fresh;
      await run(fresh.resume(code));
    },
    async reconnect(player) {
      const gate = gates[player];
      if (!gate) throw new Error(`no player ${player}`);
      gate.blocked = false;
      clock.advance(1); // fires the client's pending retry timer
      await settle();
    },
    async advance(ms) {
      clock.advance(ms);
      await settle();
    },
    async drain(at) {
      relay.hub.drain(at);
      await settle();
    },
    snapshot: () => jsonCopy(relay.hub.snapshot()),
    async step() {
      const next = queue.shift();
      if (!next) return false;
      next();
      for (let i = 0; i < 3; i++) await Promise.resolve();
      await packIdle();
      for (let i = 0; i < 3; i++) await Promise.resolve();
      return true;
    },
    async restart(options = {}) {
      const taken =
        options.snapshot !== undefined ? options.snapshot : jsonCopy(relay.hub.snapshot());
      queue.length = 0; // in-flight messages die with the process
      for (const gate of gates) gate.link?.close();
      relay.hub.close();
      down = true;
      await settle();
      clock.advance(options.downMs ?? 1000);
      await settle();
      const hub = new Hub({ clock });
      if (taken !== null) {
        const result = hub.restore(taken);
        if (!result.ok) throw new Error(`restore failed: ${result.reason}`);
      }
      relay = { hub, base: localTransport(hub, { defer }) };
      down = false;
      const settled = () =>
        sessions.every((s, i) => {
          if (gates[i]?.blocked) return true;
          const status = s.getSnapshot().status;
          return status === "connected" || status === "closed";
        });
      for (let i = 0; i < 50 && !settled(); i++) {
        clock.advance(1); // fires the clients' retry timers
        await settle();
      }
      await settle();
    },
  };
}

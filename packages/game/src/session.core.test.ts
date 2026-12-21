import { localTransport, memoryStorage } from "@games/net";
import type { Json, PeerInfo } from "@games/protocol";
import { createFakeClock, Hub } from "@games/relay-core";
import { describe, expect, it } from "vitest";
import { createSessionCore, type DriverContext, type PlayDriver } from "./driver";
import { reconcile, type SessionState } from "./engine";
import { createTable, type Table } from "./testing";
import { defineGame } from "./types";

// -- a tiny game and table helpers -------------------------------------------------

const counter = defineGame<{ n: number }, { type: "inc" }, { n: number }, Record<string, never>>({
  id: "counter",
  version: 1,
  minPlayers: 2,
  maxPlayers: 3,
  defaultConfig: {},
  setup: () => ({ n: 0 }),
  apply(state) {
    state.n++;
  },
  view: (state) => ({ n: state.n }),
  isOver: (state) => state.n >= 3,
});

type CounterTable = Table<{ type: "inc" }, { n: number }, Record<string, never>>;
const snap = (table: CounterTable, i: number) => table.sessions[i]?.getSnapshot();

/** Owner = session 0, host = someone else: the owner drops once and comes back. */
async function ownerNotHost(table: CounterTable) {
  await table.disconnect(0);
  await table.reconnect(0);
  expect(table.hostIndex()).not.toBe(0);
  expect(snap(table, 0)?.isOwner).toBe(true);
}

const finish = async (table: CounterTable) => {
  for (let i = 0; i < 3; i++) await table.act(1, { type: "inc" });
  expect(snap(table, 1)?.phase).toBe("ended");
};

// -- a fake live driver ---------------------------------------------------------------

interface Play {
  n: number;
  seats: string[];
  round: number;
}

function fakeLive() {
  const log: string[] = [];
  const messages: Json[] = [];
  const phases: string[] = [];
  let state: Play = { n: 0, seats: [], round: 0 };
  let ctx: DriverContext<Play> | null = null;
  const driver: PlayDriver<Play, Play, Record<string, never>> = {
    mode: "realtime",
    maxPeers: (g) => g.maxPlayers,
    seatsAtStart: "connected",
    setup: ({ players, round }) => (state = { n: 0, seats: players.map((p) => p.id), round }),
    isOver: () => false,
    view: () => null,
    live(c) {
      ctx = c;
      return {
        host: (e) => log.push(`host:${e.isHost}:${e.play ? "play" : "null"}`),
        status: () => {},
        peer: (e) => log.push(`peer:${e.ev}`),
        message: (_from, d) => void messages.push(d),
        committed: () => {},
        phase: (e) => void phases.push(e.phase),
        save: () => state,
        snapshot: () => state,
        dispose: () => {},
      };
    },
  };
  return {
    driver,
    log,
    messages,
    phases,
    set(next: Play) {
      state = next;
    },
    ctx: () => ctx as DriverContext<Play>,
  };
}

describe("session core with a live driver", () => {
  it("routes messages, commits only through the driver while playing, and saves live.save() on takeover", async () => {
    const clock = createFakeClock();
    const queue: (() => void)[] = [];
    const hub = new Hub({ clock });
    const transport = localTransport(hub, { defer: (f) => void queue.push(f) });
    const settle = async () => {
      for (let idle = 0; idle < 3; ) {
        if (queue.length > 0) {
          idle = 0;
          while (queue.length > 0) queue.shift()?.();
        } else idle++;
        await Promise.resolve();
      }
    };
    const game = { id: "fake", version: 1, minPlayers: 2, maxPlayers: 3, defaultConfig: {} };
    const storages = [memoryStorage(), memoryStorage(), memoryStorage()];
    const drivers = [fakeLive(), fakeLive(), fakeLive()];
    const make = (i: number) =>
      createSessionCore<{ type: string }, Play, Play, Record<string, never>>({
        game,
        driver: (drivers[i] as ReturnType<typeof fakeLive>).driver,
        transport,
        storage: storages[i],
        clock,
        seed: 1,
        reconnect: { minMs: 1, maxMs: 1 },
      });
    const run = async <T>(p: Promise<T>) => {
      await settle();
      return p;
    };
    const [s0, s1, s2] = [make(0), make(1), make(2)] as [
      ReturnType<typeof make>,
      ReturnType<typeof make>,
      ReturnType<typeof make>,
    ];
    const code = await run(s0.create({ name: "A" }));
    await run(s1.join(code, { name: "B" }));
    await run(s2.join(code, { name: "C" }));
    s2.destroy(); // seat kept, connection gone
    await settle();
    const room = () => hub.snapshot().rooms[0];

    await run(s1.setReady(true));
    await run(s0.start());
    // Only the two connected seats play; the relay was told "playing".
    expect(s1.getSnapshot().phase).toBe("playing");
    expect(s1.getSnapshot().players.map((p) => p.name)).toEqual(["A", "B"]);
    expect(room()?.realtimePhase).toBe("playing");
    const startSeq = room()?.checkpoint?.seq as number;
    const saved = () => (room()?.checkpoint?.state as unknown as { game: Play } | undefined)?.game;
    expect(saved()?.round).toBe(startSeq);
    expect(drivers[0]?.phases).toEqual(["playing"]);
    // The snapshot's view is the driver's `snapshot()`, not the (null) view message.
    expect(s1.getSnapshot().view).toEqual({ n: 0, seats: [], round: 0 });

    // `k` other than act/view goes to live.message, on the host only.
    drivers[1]?.ctx().send("host", { k: "hello" });
    await settle();
    expect(drivers[0]?.messages).toEqual([{ k: "hello" }]);

    // A peer coming back mid-round makes no core commit.
    const resumed = make(2);
    await run(resumed.resume(code));
    expect(drivers[0]?.log).toContain("peer:resume");
    expect(room()?.checkpoint?.seq).toBe(startSeq);
    // The fresh page still learns the phase and the players, without any commit.
    expect(resumed.getSnapshot().phase).toBe("playing");
    expect(resumed.getSnapshot().players.map((p) => p.name)).toEqual(["A", "B"]);

    // The driver's own commit goes out as the next seq.
    drivers[0]?.set({ n: 5, seats: [], round: startSeq });
    const seq = drivers[0]?.ctx().commit({ n: 5, seats: [], round: startSeq });
    await settle();
    expect(seq).toBe(startSeq + 1);
    expect(saved()?.n).toBe(5);

    // Host dies: the new host hears `live.host` with the play state, then commits live.save().
    drivers[1]?.set({ n: 42, seats: [], round: startSeq });
    s0.destroy();
    await settle();
    expect(drivers[1]?.log.filter((l) => l.startsWith("host:true"))).toEqual(["host:true:play"]);
    expect(saved()?.n).toBe(42);
    expect(room()?.realtimePhase).toBe("playing");
  });
});

/** A room of live-driver sessions on a manual queue. */
function liveRoom(count: number) {
  const clock = createFakeClock();
  const queue: (() => void)[] = [];
  const hub = new Hub({ clock });
  const transport = localTransport(hub, { defer: (f) => void queue.push(f) });
  const settle = async () => {
    for (let idle = 0; idle < 3; ) {
      if (queue.length > 0) {
        idle = 0;
        while (queue.length > 0) queue.shift()?.();
      } else idle++;
      await Promise.resolve();
    }
  };
  const game = { id: "fake", version: 1, minPlayers: 2, maxPlayers: 20, defaultConfig: {} };
  const storages = Array.from({ length: count }, () => memoryStorage());
  const make = (i: number) =>
    createSessionCore<{ type: string }, Play, Play, Record<string, never>>({
      game,
      driver: fakeLive().driver,
      transport,
      storage: storages[i],
      clock,
      seed: 1,
      reconnect: { minMs: 1, maxMs: 1 },
    });
  const run = async <T>(p: Promise<T>) => {
    await settle();
    return p;
  };
  return { hub, settle, make, run, clock };
}

describe("session core: answers of a live driver", () => {
  it("a reloaded guest's queued action gets a fresh number, not the old one", async () => {
    const r = liveRoom(2);
    const a = r.make(0);
    const code = await r.run(a.create({ name: "A" }));
    const b = r.make(1);
    await r.run(b.join(code, { name: "B" }));
    await r.run(b.setReady(true)); // host acks action 1 for B
    b.destroy();
    await r.settle();
    const b2 = r.make(1);
    const resumed = b2.resume(code);
    const undo = b2.setReady(false); // queued before the first view
    await r.run(resumed);
    await r.run(undo);
    expect(a.getSnapshot().players.find((p) => p.name === "B")?.ready).toBe(false);
  });

  it("forgets the answers of a seat that left, in every later checkpoint", async () => {
    const r = liveRoom(3);
    const a = r.make(0);
    const code = await r.run(a.create({ name: "A" }));
    const b = r.make(1);
    await r.run(b.join(code, { name: "B" }));
    const c = r.make(2);
    await r.run(c.join(code, { name: "C" }));
    await r.run(b.setReady(true));
    await r.run(c.setReady(true));
    const state = () =>
      r.hub.snapshot().rooms[0]?.checkpoint?.state as unknown as SessionState<unknown, unknown>;
    expect(Object.keys(state().acks)).toHaveLength(2);
    b.leave();
    await r.settle();
    await r.run(c.setReady(false));
    expect(Object.keys(state().acks)).toHaveLength(1);
    expect(Object.keys(state().rejects)).toHaveLength(0);
  });

  it("leaveConfirmed twice shares one pending promise", async () => {
    const r = liveRoom(2);
    const a = r.make(0);
    const code = await r.run(a.create({ name: "A" }));
    const b = r.make(1);
    await r.run(b.join(code, { name: "B" }));
    const first = b.leaveConfirmed();
    const second = b.leaveConfirmed();
    expect(second).toBe(first);
    await r.run(first);
  });
});

// -- R2: old checkpoints ---------------------------------------------------------------

describe("checkpoints", () => {
  it("loads a checkpoint written before ownerAwaySince and rejects existed", async () => {
    const table = await createTable(counter, { players: 2, seed: 3 });
    await table.start();
    await table.act(1, { type: "inc" });
    const old = table.snapshot();
    const state = old.rooms[0]?.checkpoint?.state as unknown as Record<string, unknown>;
    delete state.ownerAwaySince;
    delete state.rejects;
    await table.restart({ snapshot: old });
    expect(table.view(0)).toEqual({ n: 1 });
    await table.act(0, { type: "inc" });
    expect(table.view(1)).toEqual({ n: 2 });
  });
});

// -- R3: rejoin checks -------------------------------------------------------------------

describe("rejoin", () => {
  it("is refused after a game version change, keeps the seat and does not leave", async () => {
    const table = await createTable(counter, { players: 2, seed: 3 });
    const code = snap(table, 0)?.code as string;
    const old = table.snapshot();
    (old.rooms[0] as { gameVersion: number }).gameVersion = 2;
    await table.restart({ snapshot: old });
    for (const i of [0, 1]) {
      expect(snap(table, i)?.closed?.reason).toBe("game-mismatch");
      expect(snap(table, i)?.status).toBe("closed");
      expect(table.sessions[i]?.hasSeat(code)).toBe(true);
    }
    expect(table.hub.snapshot().rooms[0]?.seats).toHaveLength(2);
  });
});

// -- 2A design repro -----------------------------------------------------------------------

describe("2A design repro", () => {
  it("a takeover after the game ended commits in phase ended, and every session stays ended", async () => {
    const table = await createTable(counter, { players: 3, seed: 1 });
    await table.start();
    await finish(table);
    const before = table.snapshot().rooms[0]?.checkpoint?.seq as number;
    const next = await table.killHost();
    expect(next).toBeGreaterThanOrEqual(0);
    const after = table.snapshot().rooms[0]?.checkpoint;
    expect((after?.seq as number) > before).toBe(true);
    expect(after?.state).toMatchObject({ phase: "ended" });
    for (const i of [0, 1, 2]) {
      if (i === 0 && table.sessions[i]?.getSnapshot().status !== "connected") continue;
      expect(snap(table, i)?.phase).toBe("ended");
    }
  });
});

// -- R3: owner role ------------------------------------------------------------------------

describe("owner who is not the host", () => {
  it("passes the role on after 15 s when the owner drops", async () => {
    const table = await createTable(counter, { players: 3, seed: 1 });
    await ownerNotHost(table);
    await table.disconnect(0);
    await table.advance(14_000);
    expect(snap(table, 1)?.isOwner).toBe(false);
    await table.advance(1_000);
    expect(snap(table, 1)?.isOwner).toBe(true);
  });

  it("passes the role on at once when the owner leaves", async () => {
    const table = await createTable(counter, { players: 3, seed: 1 });
    await ownerNotHost(table);
    table.sessions[0]?.leave();
    await table.settle();
    expect(snap(table, 1)?.isOwner || snap(table, 2)?.isOwner).toBe(true);
    expect(snap(table, 1)?.players).toHaveLength(2);
  });

  it("does the same at the results screen, and during play", async () => {
    // results: drop (after 15 s) ...
    const a = await createTable(counter, { players: 3, seed: 1 });
    await ownerNotHost(a);
    await a.start();
    await finish(a);
    await a.disconnect(0);
    await a.advance(14_000);
    expect(snap(a, 1)?.isOwner).toBe(false);
    await a.advance(1_000);
    expect(snap(a, 1)?.isOwner).toBe(true);
    // ... leave (at once) ...
    const b = await createTable(counter, { players: 3, seed: 1 });
    await ownerNotHost(b);
    await b.start();
    await finish(b);
    b.sessions[0]?.leave();
    await b.settle();
    expect(snap(b, 1)?.isOwner || snap(b, 2)?.isOwner).toBe(true);
    // ... and leave while playing.
    const c = await createTable(counter, { players: 3, seed: 1 });
    await ownerNotHost(c);
    await c.start();
    c.sessions[0]?.leave();
    await c.settle();
    expect(snap(c, 1)?.isOwner || snap(c, 2)?.isOwner).toBe(true);
  });

  it("passes the role on at once when the seat is removed (kick), also to a connected spectator at results", () => {
    const peer = (id: string, connected: boolean, joinedAt: number): PeerInfo => ({
      id,
      name: id,
      connected,
      canHost: true,
      joinedAt,
    });
    const base = (phase: "playing" | "ended"): SessionState<null, Record<string, never>> => ({
      phase,
      players: [
        { id: "a", name: "a", ready: true },
        { id: "b", name: "b", ready: true },
      ],
      ownerId: "a",
      config: {},
      game: null,
      rng: 1,
      acks: {},
      rejects: {},
    });
    // "a" is gone from the peer list, "b" is away, "c" (a spectator) is connected.
    const peers = [peer("b", false, 2), peer("c", true, 3)];
    const playing = base("playing");
    reconcile({ maxPlayers: 2 }, playing, peers, 0);
    expect(playing.ownerId).toBe("b"); // spectators cannot own a round in progress
    const ended = base("ended");
    reconcile({ maxPlayers: 2 }, ended, peers, 0);
    expect(ended.ownerId).toBe("c");
    // A disconnected owner whose seat is kept still gets the grace period.
    const kept = base("ended");
    reconcile({ maxPlayers: 2 }, kept, [peer("a", false, 1), peer("b", true, 2)], 100);
    expect([kept.ownerId, kept.ownerAwaySince]).toEqual(["a", 100]);
  });
});

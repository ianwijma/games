/**
 * 2B (d253, d249): room metadata (`setRoomMeta`) and `LiveDriver.holding` (same-room recovery's
 * takeover commit). Both are opt-in: games that use neither see no change.
 */
import { localTransport, memoryStorage, type Transport } from "@games/net";
import type { ClientMessage } from "@games/protocol";
import { createFakeClock, Hub } from "@games/relay-core";
import { describe, expect, it } from "vitest";
import { createSessionCore, type DriverContext, type PlayDriver } from "./driver";
import { ROOM_META_MAX_BYTES, type SessionState, turnDriver, viewMessage } from "./engine";
import { createTable } from "./testing";
import { defineGame } from "./types";

// -- turn-based -------------------------------------------------------------------------

interface Counter {
  count: number;
}
type Act = { type: "inc" };

const counter = (extra: { owner?: "fixed" } = {}) =>
  defineGame<Counter, Act, { count: number }, Record<string, never>>({
    id: "meta-counter",
    version: 1,
    minPlayers: 2,
    maxPlayers: 4,
    defaultConfig: {},
    setup: () => ({ count: 0 }),
    apply(state) {
      state.count++;
    },
    view: (state) => ({ count: state.count }),
    isOver: (state) => state.count >= 2,
    ...extra,
  });

const checkpointState = (table: Awaited<ReturnType<typeof createTable>>) =>
  table.snapshot().rooms[0]?.checkpoint?.state as unknown as Record<string, unknown>;

describe("room metadata (d253)", () => {
  it("a game that never sets it: no key in the checkpoint, the view or the snapshot", async () => {
    const game = counter();
    const table = await createTable(game, { players: 2 });
    await table.start();
    expect("roomMeta" in checkpointState(table)).toBe(false);
    expect(table.sessions[1]?.getSnapshot().roomMeta).toBeNull();
    const state = checkpointState(table) as unknown as SessionState<Counter, never>;
    const message = viewMessage(turnDriver(game), state, 1, "x");
    expect("roomMeta" in message.v).toBe(false);
  });

  it("the owner sets it in the lobby: every device sees the same value and the checkpoint holds it", async () => {
    const table = await createTable(counter(), { players: 3 });
    table.sessions[0]?.setRoomMeta({ saveBytes: null });
    await table.settle();
    for (const i of [0, 1, 2]) {
      expect(table.sessions[i]?.getSnapshot().roomMeta).toEqual({ saveBytes: null });
    }
    expect(checkpointState(table).roomMeta).toEqual({ saveBytes: null });
    table.sessions[0]?.setRoomMeta({ saveBytes: 1234 });
    await table.settle();
    expect(table.sessions[2]?.getSnapshot().roomMeta).toEqual({ saveBytes: 1234 });
  });

  it("start, the end of the round and back to the lobby keep it", async () => {
    const table = await createTable(counter(), { players: 2 });
    table.sessions[0]?.setRoomMeta({ saveBytes: 10 });
    await table.settle();
    await table.start();
    expect(table.sessions[1]?.getSnapshot().phase).toBe("playing");
    expect(table.sessions[1]?.getSnapshot().roomMeta).toEqual({ saveBytes: 10 });
    await table.act(0, { type: "inc" });
    await table.act(1, { type: "inc" });
    expect(table.sessions[1]?.getSnapshot().phase).toBe("ended");
    expect(table.sessions[1]?.getSnapshot().roomMeta).toEqual({ saveBytes: 10 });
    // At results it is a session commit again.
    table.sessions[0]?.setRoomMeta({ saveBytes: 20 });
    await table.settle();
    expect(table.sessions[1]?.getSnapshot().roomMeta).toEqual({ saveBytes: 20 });
    await table.run(table.sessions[0]?.backToLobby() as Promise<void>);
    expect(table.sessions[1]?.getSnapshot().phase).toBe("lobby");
    expect(table.sessions[1]?.getSnapshot().roomMeta).toEqual({ saveBytes: 20 });
  });

  it("an unchanged value makes no commit", async () => {
    const table = await createTable(counter(), { players: 2 });
    table.sessions[0]?.setRoomMeta({ a: 1 });
    await table.settle();
    const seq = table.snapshot().rooms[0]?.checkpoint?.seq;
    table.sessions[0]?.setRoomMeta({ a: 1 });
    await table.settle();
    expect(table.snapshot().rooms[0]?.checkpoint?.seq).toBe(seq);
  });

  it("is at most 1 KB of JSON: more throws and changes nothing", async () => {
    const table = await createTable(counter(), { players: 2 });
    const fits = { s: "x".repeat(ROOM_META_MAX_BYTES - 8) }; // {"s":""} is 8 bytes
    expect(() => table.sessions[0]?.setRoomMeta(fits)).not.toThrow();
    expect(() =>
      table.sessions[0]?.setRoomMeta({ s: "x".repeat(ROOM_META_MAX_BYTES - 7) }),
    ).toThrow(/at most 1024 bytes/);
    await table.settle();
    expect(table.sessions[1]?.getSnapshot().roomMeta).toEqual(fits);
    // Bytes, not characters.
    expect(() => table.sessions[0]?.setRoomMeta({ s: "é".repeat(600) })).toThrow();
  });

  it("a guest cannot set it: nothing changes for anyone, not even after it becomes host", async () => {
    const table = await createTable(counter(), { players: 3 });
    table.sessions[1]?.setRoomMeta({ saveBytes: 666 });
    await table.settle();
    expect(table.sessions[0]?.getSnapshot().roomMeta).toBeNull();
    // The owner's page dies and the grace runs out: the guest becomes host and owner.
    table.sessions[0]?.destroy();
    await table.advance(20_000);
    expect(table.hostIndex()).toBeGreaterThan(0);
    for (const i of [1, 2]) expect(table.sessions[i]?.getSnapshot().roomMeta).toBeNull();
  });

  it("set while the owner's page is not host: kept, set when it is host again; a gone room drops it", async () => {
    const table = await createTable(counter({ owner: "fixed" }), { players: 3 });
    table.sessions[0]?.setRoomMeta({ saveBytes: 1 });
    await table.settle();
    await table.disconnect(0);
    table.sessions[0]?.setRoomMeta({ saveBytes: 2 });
    table.sessions[0]?.setRoomMeta({ saveBytes: 3 }); // the newest wins
    await table.settle();
    expect(table.sessions[1]?.getSnapshot().roomMeta).toEqual({ saveBytes: 1 });
    await table.reconnect(0);
    for (const i of [0, 1, 2]) {
      expect(table.sessions[i]?.getSnapshot().roomMeta).toEqual({ saveBytes: 3 });
    }
    expect(checkpointState(table).roomMeta).toEqual({ saveBytes: 3 });

    // The room closes (the owner leaves): a later call does nothing and nothing is kept.
    await table.run(table.sessions[0]?.leaveConfirmed() as Promise<void>);
    expect(() => table.sessions[0]?.setRoomMeta({ saveBytes: 9 })).not.toThrow();
  });

  it("set before the room's first host event (right after create) is applied by the takeover commit", async () => {
    const table = await createTable(counter({ owner: "fixed" }), { players: 2 });
    // Reload the owner: its new page resumes, and sets the value before the host event arrives.
    await table.reload(0);
    table.sessions[0]?.setRoomMeta({ saveBytes: 77 });
    await table.settle();
    expect(table.sessions[1]?.getSnapshot().roomMeta).toEqual({ saveBytes: 77 });
  });
});

// -- live driver: while playing, and holding -------------------------------------------------

interface Play {
  n: number;
}

interface Bits {
  holding: boolean;
  hidden: boolean;
  saved: Play;
  ctx: DriverContext<Play> | null;
  hosted: number;
  /** The seqs `LiveDriver.commitRefused` heard of (a test sets the array). */
  refused?: number[];
}

function liveDriver(bits: Bits) {
  const driver: PlayDriver<Play, Play, Record<string, never>> = {
    mode: "realtime",
    maxPeers: (g) => g.maxPlayers,
    seatsAtStart: "connected",
    setup: () => ({ n: 1 }),
    isOver: () => false,
    view: () => null,
    live(ctx) {
      bits.ctx = ctx;
      return {
        host(event) {
          if (!event.isHost) return;
          bits.hosted++;
          // A visible owner page that holds sends `ownerBack` at once (2A).
          if (bits.holding && !bits.hidden) ctx.ownerBack();
        },
        status: () => {},
        peer: () => {},
        message: () => {},
        committed: () => {},
        phase: () => {},
        save: () => bits.saved,
        snapshot: () => bits.saved,
        ownerMark: () => (bits.hidden ? "away" : "ready"),
        holding: () => bits.holding,
        commitRefused: (seq) => void bits.refused?.push(seq),
        dispose: () => {},
      };
    },
  };
  return driver;
}

function liveRoom(count: number) {
  const clock = createFakeClock();
  const queue: (() => void)[] = [];
  const hub = new Hub({ clock });
  const inner = localTransport(hub, { defer: (f) => void queue.push(f) });
  /** A test changes (or, with `null`, loses) what a page puts on its socket. */
  const rewrite: { up: ((message: ClientMessage) => ClientMessage | null | undefined) | null } = {
    up: null,
  };
  const transport: Transport = {
    open(handlers) {
      const link = inner.open(handlers);
      return {
        send(message) {
          const changed = rewrite.up?.(message);
          if (changed === null) return 0;
          return link.send(changed ?? message);
        },
        close: () => link.close(),
      };
    },
  };
  const settle = async () => {
    for (let idle = 0; idle < 3; ) {
      if (queue.length > 0) {
        idle = 0;
        while (queue.length > 0) queue.shift()?.();
      } else idle++;
      await Promise.resolve();
    }
  };
  const game = {
    id: "fake-meta",
    version: 1,
    minPlayers: 2,
    maxPlayers: 4,
    defaultConfig: {},
    owner: "fixed" as const,
  };
  const storages = Array.from({ length: count }, () => memoryStorage());
  const bits: Bits[] = Array.from({ length: count }, () => ({
    holding: false,
    hidden: false,
    saved: { n: 1 },
    ctx: null,
    hosted: 0,
  }));
  const make = (i: number) =>
    createSessionCore<{ type: string }, Play, Play, Record<string, never>>({
      game,
      driver: liveDriver(bits[i] as Bits),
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
  const room = () => hub.snapshot().rooms[0];
  const checkpointGame = () =>
    (room()?.checkpoint?.state as unknown as { game: Play } | undefined)?.game;
  return { clock, settle, make, run, bits, hub, room, checkpointGame, rewrite };
}

async function startedRoom() {
  const r = liveRoom(3);
  const [a, b, c] = [r.make(0), r.make(1), r.make(2)];
  const code = await r.run(a.create({ name: "A" }));
  await r.run(b.join(code, { name: "B" }));
  await r.run(c.join(code, { name: "C" }));
  await r.run(b.setReady(true));
  await r.run(c.setReady(true));
  await r.run(a.start());
  return { r, a, b, c, code };
}

describe("room metadata while a live driver plays", () => {
  it("rides in the driver's next commit; every peer gets one shared view", async () => {
    const { r, a, b, c } = await startedRoom();
    const before = r.room()?.checkpoint?.seq as number;
    a.setRoomMeta({ saveBytes: 500 });
    await r.settle();
    // No commit of its own while playing.
    expect(r.room()?.checkpoint?.seq).toBe(before);
    expect(b.getSnapshot().roomMeta).toBeNull();
    r.bits[0]?.ctx?.commit({ n: 2 });
    await r.settle();
    expect(r.room()?.checkpoint?.seq).toBe(before + 1);
    for (const s of [a, b, c]) expect(s.getSnapshot().roomMeta).toEqual({ saveBytes: 500 });
    const state = r.room()?.checkpoint?.state as unknown as SessionState<Play, never> | undefined;
    expect(state?.roomMeta).toEqual({ saveBytes: 500 });
  });
});

describe("DriverContext: commitRefused and leaveRoom", () => {
  it("an `error` that names a commit reaches the driver with its seq; one without a seq does not", async () => {
    const { r } = await startedRoom();
    const bits = r.bits[0] as Bits;
    bits.refused = [];
    let once = true;
    r.rewrite.up = (m) => {
      if (m.t !== "commit" || !once) return undefined;
      once = false;
      return { ...m, epoch: m.epoch - 1 }; // stale: refused, and the relay names the seq
    };
    bits.ctx?.commit({ n: 8 });
    await r.settle();
    expect(bits.refused).toHaveLength(1);
    const seq = r.room()?.checkpoint?.seq as number;
    expect((bits.refused as number[])[0]).toBeGreaterThan(seq);
    // A refusal that names no commit (a malformed message) is not a commit's.
    r.rewrite.up = (m) => (m.t === "commit" ? ({ t: "commit", epoch: "x" } as never) : undefined);
    bits.ctx?.commit({ n: 9 });
    await r.settle();
    expect(bits.refused).toHaveLength(1);
    r.rewrite.up = null;
  });

  it("the owner's leaveRoom gives up the seat and closes the room; no session is destroyed", async () => {
    const { r, a, b } = await startedRoom();
    r.bits[0]?.ctx?.leaveRoom();
    await r.settle();
    expect(r.room()).toBeUndefined();
    expect(b.getSnapshot().closed).toBeTruthy();
    expect(a.getSnapshot()).toBeDefined(); // the UI can still say why
  });
});

describe("LiveDriver.holding (d249)", () => {
  /** The owner's page reloads: its old page is gone, a new one resumes the seat and holds. */
  async function reloadedHolding() {
    const { r, a, b, c, code } = await startedRoom();
    r.bits[0]?.ctx?.commit({ n: 5 }, [], "ready");
    await r.settle();
    expect(r.checkpointGame()).toEqual({ n: 5 });
    a.destroy();
    await r.settle();
    expect(r.room()?.fixedOwner?.deadline).not.toBeNull();
    // The new page: same seat token (a reload), a new driver that holds.
    r.bits[0] = { holding: true, hidden: false, saved: { n: 999 }, ctx: null, hosted: 0 };
    const again = r.make(0);
    await r.run(again.resume(code));
    return { r, again, b, c };
  }

  it("the takeover commit carries the checkpoint unchanged and no ready mark: the relay stays in Loading", async () => {
    const { r, again, b } = await reloadedHolding();
    expect(r.bits[0]?.hosted).toBe(1);
    // `save()` (n: 999) was not used; the checkpoint's play state is what the relay holds.
    expect(r.checkpointGame()).toEqual({ n: 5 });
    expect(r.room()?.fixedOwner).toMatchObject({ deadline: null, loading: true });
    expect(b.getSnapshot().fixedOwner).toMatchObject({ deadline: null, loading: true });
    expect(again.getSnapshot().isHost).toBe(true);
  });

  it("the loading heartbeat repeats the same head without a mark: no watchdog removal, still Loading", async () => {
    const { r, again } = await reloadedHolding();
    const seq = r.room()?.checkpoint?.seq as number;
    for (let t = 0; t < 12_000; t += 500) {
      r.clock.advance(500);
      await r.settle();
    }
    expect(r.room()?.checkpoint?.seq).toBeGreaterThan(seq);
    expect(r.checkpointGame()).toEqual({ n: 5 });
    expect(r.room()?.fixedOwner).toMatchObject({ deadline: null, loading: true });
    expect(r.room()?.hostId).toBe(again.getSnapshot().me);
    expect(r.bits[0]?.hosted).toBe(1); // never re-elected
  });

  it("the driver's own commit with an explicit ready mark is the playable head and ends Loading", async () => {
    const { r } = await reloadedHolding();
    r.bits[0]?.ctx?.commit({ n: 6 }, [], "ready");
    await r.settle();
    expect(r.checkpointGame()).toEqual({ n: 6 });
    expect(r.room()?.fixedOwner).toMatchObject({ deadline: null, loading: false });
    // No more heartbeat once ready went out.
    const seq = r.room()?.checkpoint?.seq;
    r.clock.advance(5_000);
    await r.settle();
    expect(r.room()?.checkpoint?.seq).toBe(seq);
  });

  /** Ready went out and is taken back: the loading heartbeat must run again, or the watchdog fires. */
  const beatsAgain = async (r: Awaited<ReturnType<typeof reloadedHolding>>["r"]) => {
    const seq = r.room()?.checkpoint?.seq as number;
    for (let t = 0; t < 8_000; t += 500) {
      r.clock.advance(500);
      await r.settle();
    }
    expect(r.room()?.checkpoint?.seq).toBeGreaterThan(seq);
    expect(r.room()?.fixedOwner).toMatchObject({ deadline: null, loading: true });
    expect(r.bits[0]?.hosted).toBe(1); // never re-elected
  };

  it("a refused ready (an `error` that names it) is taken back and the heartbeat starts again", async () => {
    const { r } = await reloadedHolding();
    let once = true;
    r.rewrite.up = (m) => {
      if (m.t !== "commit" || !once) return undefined;
      once = false;
      return { ...m, epoch: m.epoch - 1 };
    };
    r.bits[0]?.ctx?.commit({ n: 6 }, [], "ready");
    await r.settle();
    expect(once).toBe(false);
    expect(r.checkpointGame()).toEqual({ n: 5 }); // refused
    await beatsAgain(r);
  });

  it("a ready that never got its `committed`, proven refused by a later one, restarts the heartbeat", async () => {
    const { r } = await reloadedHolding();
    let once = true;
    r.rewrite.up = (m) => {
      if (m.t !== "commit" || !once) return undefined;
      once = false;
      return null; // lost
    };
    r.bits[0]?.ctx?.commit({ n: 6 }, [], "ready");
    await r.settle();
    r.bits[0]?.ctx?.commit({ n: 7 }); // a later commit: its `committed` proves the lost one refused
    await r.settle();
    await beatsAgain(r);
  });

  it("hidden while holding: the next holding commit carries away and a countdown starts", async () => {
    const { r } = await reloadedHolding();
    expect(r.room()?.fixedOwner?.deadline).toBeNull();
    const bits = r.bits[0] as Bits;
    bits.hidden = true;
    bits.ctx?.recommit();
    await r.settle();
    expect(r.room()?.fixedOwner?.deadline).not.toBeNull();
    expect(r.checkpointGame()).toEqual({ n: 5 });
  });

  it("without holding the takeover is as before: save() is the head and ready ends the wait", async () => {
    const { r, a, code } = await startedRoom();
    a.destroy();
    await r.settle();
    r.bits[0] = { holding: false, hidden: false, saved: { n: 42 }, ctx: null, hosted: 0 };
    const again = r.make(0);
    await r.run(again.resume(code));
    expect(r.checkpointGame()).toEqual({ n: 42 });
    expect(r.room()?.fixedOwner).toMatchObject({ deadline: null, loading: false });
  });
});

import { localTransport, memoryStorage, packBusy, packIdle, unpack } from "@games/net";
import { createFakeClock, Hub } from "@games/relay-core";
import { describe, expect, it } from "vitest";
import { createSessionCore, type DriverContext, type PlayDriver } from "./driver";
import { OWNER_HEARTBEAT_MS } from "./engine";

interface Play {
  seats: string[];
  round: number;
  pad: string;
}

/** Text that deflate cannot shrink: a fixed pseudo-random walk over letters. */
function noise(length: number): string {
  let x = 12345;
  let out = "";
  for (let i = 0; i < length; i++) {
    x = (x * 16807) % 2147483647; // Park-Miller: the product stays exact in a double
    out += String.fromCharCode(97 + (x % 26));
  }
  return out;
}

/** A live driver that hands its context to the test. */
function holder() {
  let ctx: DriverContext<Play> | null = null;
  let state: Play = { seats: [], round: 0, pad: "" };
  const driver: PlayDriver<Play, Play, Record<string, never>> = {
    mode: "realtime",
    maxPeers: (g) => g.maxPlayers,
    seatsAtStart: "connected",
    setup: ({ players, round }) => (state = { seats: players.map((p) => p.id), round, pad: "" }),
    isOver: () => false,
    view: () => null,
    live(c) {
      ctx = c;
      return {
        host: () => {},
        status: () => {},
        peer: () => {},
        message: () => {},
        committed: () => {},
        phase: () => {},
        save: () => state,
        snapshot: () => state,
        dispose: () => {},
      };
    },
  };
  return { driver, ctx: () => ctx as DriverContext<Play> };
}

async function playing(fixedOwner = false) {
  const clock = createFakeClock();
  const queue: (() => void)[] = [];
  const hub = new Hub({ clock });
  const transport = localTransport(hub, { defer: (f) => void queue.push(f) });
  const drain = async () => {
    for (let idle = 0; idle < 3; ) {
      if (queue.length > 0) {
        idle = 0;
        while (queue.length > 0) queue.shift()?.();
      } else idle++;
      await Promise.resolve();
    }
  };
  const settle = async () => {
    for (;;) {
      await drain();
      await packIdle();
      if (queue.length > 0 || packBusy()) continue;
      await drain();
      if (queue.length === 0 && !packBusy()) return;
    }
  };
  const game = {
    id: "opts",
    version: 1,
    minPlayers: 2,
    maxPlayers: 3,
    defaultConfig: {},
    ...(fixedOwner && { owner: "fixed" as const }),
  };
  const holders = [holder(), holder()];
  const sessions = holders.map((h) =>
    createSessionCore<{ type: string }, Play, Play, Record<string, never>>({
      game,
      driver: h.driver,
      transport,
      storage: memoryStorage(),
      clock,
      seed: 1,
      reconnect: { minMs: 1, maxMs: 1 },
    }),
  );
  const code = sessions[0]?.create({ name: "A" }) as Promise<string>;
  await settle();
  const roomCode = await code;
  const joined = sessions[1]?.join(roomCode, { name: "B" }) as Promise<void>;
  await settle();
  await joined;
  const ready = sessions[1]?.setReady(true) as Promise<void>;
  await settle();
  await ready;
  const started = sessions[0]?.start() as Promise<void>;
  await settle();
  await started;
  const ctx = (holders[0] as ReturnType<typeof holder>).ctx();
  const checkpoint = () => hub.snapshot().rooms[0]?.checkpoint;
  return { ctx, settle, checkpoint, sessions, clock };
}

describe("driver commit options", () => {
  it("maxBytes counts the packed frame: a compressible save over the limit raw still goes", async () => {
    const t = await playing();
    const play: Play = { seats: [], round: 0, pad: "abc".repeat(7000) };
    const wire: [number, boolean][] = [];
    const seq = t.ctx.commit(play, undefined, undefined, {
      maxBytes: 3000,
      onWire: (bytes, sent) => wire.push([bytes, sent]),
    });
    expect(seq).not.toBeNull();
    expect(wire).toEqual([]); // never inside the call
    await t.settle();
    expect(wire).toHaveLength(1);
    expect(wire[0]?.[1]).toBe(true);
    expect(wire[0]?.[0]).toBeLessThan(3000);
    const stored = t.checkpoint();
    expect(stored?.seq).toBe(seq);
    const state = (await unpack(stored?.state as string)) as unknown as { game: Play };
    expect(state.game.pad).toHaveLength(21000);
    t.sessions.forEach((s) => void s.destroy());
  });

  it("a frame over maxBytes is dropped: onWire says so and the relay keeps the older save", async () => {
    const t = await playing();
    const before = t.checkpoint();
    const wire: [number, boolean][] = [];
    const seq = t.ctx.commit({ seats: [], round: 0, pad: noise(6000) }, undefined, undefined, {
      maxBytes: 2000,
      onWire: (bytes, sent) => wire.push([bytes, sent]),
    });
    expect(seq).not.toBeNull();
    await t.settle();
    expect(wire).toHaveLength(1);
    expect(wire[0]?.[1]).toBe(false);
    expect(wire[0]?.[0]).toBeGreaterThan(2000);
    expect(t.checkpoint()?.seq).toBe(before?.seq);
    // The next, smaller commit still goes (a gap in the seqs is fine).
    const next = t.ctx.commit({ seats: [], round: 0, pad: "small" });
    expect(next).toBeGreaterThan(seq as number);
    await t.settle();
    expect(t.checkpoint()?.seq).toBe(next);
    t.sessions.forEach((s) => void s.destroy());
  });

  it("the head goes back to what the relay holds: a recommit after a drop stores that state", async () => {
    const t = await playing();
    const first = t.ctx.commit({ seats: [], round: 0, pad: "first" });
    await t.settle();
    t.ctx.commit({ seats: [], round: 0, pad: noise(6000) }, undefined, undefined, {
      maxBytes: 2000,
    });
    await t.settle();
    const hide = t.ctx.recommit();
    await t.settle();
    expect(t.checkpoint()?.seq).toBe(hide);
    expect(hide).toBeGreaterThan(first as number);
    const state = (await unpack(t.checkpoint()?.state as string)) as unknown as { game: Play };
    expect(state.game.pad).toBe("first");
    t.sessions.forEach((s) => void s.destroy());
  });

  it("two dropped saves in a row: the head goes back to the last good one, not the dropped one", async () => {
    const t = await playing();
    t.ctx.commit({ seats: [], round: 0, pad: "good" });
    await t.settle();
    const wire: boolean[] = [];
    const opts = { maxBytes: 2000, onWire: (_: number, sent: boolean) => wire.push(sent) };
    t.ctx.commit({ seats: [], round: 0, pad: noise(6000) }, undefined, undefined, opts);
    t.ctx.commit({ seats: [], round: 0, pad: noise(7000) }, undefined, undefined, opts);
    await t.settle();
    expect(wire).toEqual([false, false]);
    const hide = t.ctx.recommit();
    await t.settle();
    expect(t.checkpoint()?.seq).toBe(hide);
    const state = (await unpack(t.checkpoint()?.state as string)) as unknown as { game: Play };
    expect(state.game.pad).toBe("good");
    t.sessions.forEach((s) => void s.destroy());
  });

  it("a ready commit dropped for its size leaves the term unready: the heartbeat repeats the head", async () => {
    const t = await playing(true);
    // `away` resets the term, then the `ready` that is dropped.
    t.ctx.commit({ seats: [], round: 0, pad: "small" }, undefined, "away");
    await t.settle();
    t.ctx.commit({ seats: [], round: 0, pad: noise(6000) }, undefined, "ready", {
      maxBytes: 2000,
    });
    await t.settle();
    const seq = t.checkpoint()?.seq as number;
    t.clock.advance(OWNER_HEARTBEAT_MS + 1);
    await t.settle();
    expect(t.checkpoint()?.seq).toBeGreaterThan(seq);
    t.sessions.forEach((s) => void s.destroy());
  });

  it("recommit now goes out at once and drops a save still waiting to be packed", async () => {
    const t = await playing();
    const wire: boolean[] = [];
    const big = t.ctx.commit(
      { seats: [], round: 0, pad: "xyz".repeat(5000) },
      undefined,
      undefined,
      { onWire: (_, sent) => wire.push(sent) },
    );
    // Queued behind nothing but needing a deflate: it waits. A `now` recommit must not be refused.
    const hide = t.ctx.recommit({ now: true });
    expect(hide).not.toBeNull();
    expect(hide).toBeGreaterThan(big as number);
    await t.settle();
    expect(t.checkpoint()?.seq).toBe(hide);
    expect(wire).toEqual([]); // the dropped save is never reported
    t.sessions.forEach((s) => void s.destroy());
  });
});

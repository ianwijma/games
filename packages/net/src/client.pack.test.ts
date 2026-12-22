import type { ClientMessage, Json, ServerMessage } from "@games/protocol";
import { MAX_UNPACKED_BYTES, PACK_PREFIX } from "@games/protocol";
import { createFakeClock, Hub } from "@games/relay-core";
import { describe, expect, it, vi } from "vitest";
import { RoomClient, type RoomEvents } from "./client";
import { isPacked, pack, packBusy, packIdle, setPackCodec, unpack } from "./pack";
import { memoryStorage } from "./storage";
import { localTransport, type Transport, type TransportLink } from "./transport";

/** Compressible state of about `chars` JSON characters. */
const big = (chars: number, tag = 0): Json => ({
  tag,
  rows: Array.from({ length: Math.ceil(chars / 40) }, (_, i) => ({
    id: i % 7,
    name: "player-name-that-repeats",
    on: true,
  })),
});

/** Runs bytes through a platform stream (a second, independent route to the platform's own format). */
async function through(
  bytes: Uint8Array,
  stream: { readable: ReadableStream<Uint8Array>; writable: WritableStream<BufferSource> },
): Promise<Uint8Array> {
  const source = new Blob([bytes as BlobPart]).stream();
  const out = await new Response(source.pipeThrough(stream)).arrayBuffer();
  return new Uint8Array(out);
}

function setup() {
  const clock = createFakeClock();
  const hub = new Hub({ clock });
  const queue: (() => void)[] = [];
  const base = localTransport(hub, { defer: (f) => void queue.push(f) });
  const flush = async () => {
    do {
      while (queue.length) queue.shift()?.();
      await Promise.resolve();
      await packIdle();
      await Promise.resolve();
    } while (queue.length > 0 || packBusy());
  };
  function client() {
    let link: TransportLink | null = null;
    const sent: ClientMessage[] = [];
    const transport: Transport & { kill(): void } = {
      open: (handlers) => {
        const inner = base.open(handlers);
        link = inner;
        return {
          send: (message) => {
            sent.push(message);
            inner.send(message);
          },
          close: () => inner.close(),
        };
      },
      kill: () => link?.close(),
    };
    const c = new RoomClient({
      transport,
      game: "toy",
      gameVersion: 1,
      clock,
      storage: memoryStorage(),
      reconnect: { minMs: 100, maxMs: 100 },
    });
    return { c, transport, sent };
  }
  const checkpoint = () => hub.snapshot().rooms[0]?.checkpoint ?? null;
  return { clock, hub, flush, client, checkpoint, queue };
}

function record<K extends keyof RoomEvents>(c: RoomClient, event: K) {
  const seen: RoomEvents[K][] = [];
  c.on(event, (p) => seen.push(p));
  return seen;
}

async function pair() {
  const t = setup();
  const a = t.client();
  const b = t.client();
  const created = a.c.create({ name: "Ann" });
  await t.flush();
  const room = await created;
  const joined = b.c.join(room.code, { name: "Bob" });
  await t.flush();
  await joined;
  return { ...t, a, b };
}

describe("RoomClient packing", () => {
  it("stores a large commit packed at the relay and delivers it unpacked to a guest", async () => {
    const { a, b, flush, checkpoint } = await pair();
    const state = big(20_000);
    const view = big(6_000, 1);
    const messages = record(b.c, "message");
    const committed = record(a.c, "committed");
    expect(a.c.commit(1, state, [{ to: "all", d: view }])).toBe(true);
    await flush();
    const stored = checkpoint();
    expect(stored?.seq).toBe(1);
    expect(isPacked(stored?.state)).toBe(true);
    expect(String(stored?.state).startsWith(PACK_PREFIX)).toBe(true);
    expect(committed).toEqual([1]);
    expect(messages).toHaveLength(1);
    expect(messages[0]?.d).toEqual(view);
    // What went over the socket was the small, packed form.
    const frame = a.sent.find((m) => m.t === "commit") as ClientMessage & { t: "commit" };
    expect(isPacked(frame.state)).toBe(true);
    expect(isPacked(frame.out[0]?.d)).toBe(true);
    expect(JSON.stringify(frame).length).toBeLessThan(JSON.stringify({ state, view }).length / 4);
  });

  it("sends a small commit synchronously and untouched", async () => {
    const { a, flush } = await pair();
    const before = a.sent.length;
    a.c.commit(1, { n: 1 }, [{ to: "all", d: "hi" }]);
    // No await: the frame is already on the link.
    expect(a.sent.length).toBe(before + 1);
    expect(a.sent.at(-1)).toMatchObject({ t: "commit", state: { n: 1 } });
    await flush();
  });

  it("packs a send only when asked and delivers it unpacked", async () => {
    const { a, b, flush } = await pair();
    const got = record(b.c, "message");
    const d = big(9_000, 2);
    a.c.send("all", d, "reliable", { pack: true });
    a.c.send("all", d);
    await flush();
    expect(got.map((m) => m.d)).toEqual([d, d]);
    const sends = a.sent.filter((m) => m.t === "send") as (ClientMessage & { t: "send" })[];
    expect(isPacked(sends[0]?.d)).toBe(true);
    expect(isPacked(sends[1]?.d)).toBe(false);
  });

  it("keeps order: a packed message followed by small ones arrives in order on both sides", async () => {
    const { a, b, flush } = await pair();
    const atGuest = record(b.c, "message");
    const atHost = record(a.c, "message");
    const large = big(30_000, 3);
    a.c.send("all", large, "reliable", { pack: true });
    a.c.send("all", "after-1");
    a.c.send("all", { n: 2 });
    b.c.send("host", large, "reliable", { pack: true });
    b.c.send("host", "after-1");
    b.c.send("host", { n: 2 });
    await flush();
    expect(atGuest.map((m) => m.d)).toEqual([large, "after-1", { n: 2 }]);
    // A packed value comes from the host alone: from a guest it arrives as the packed string.
    expect(isPacked(atHost[0]?.d)).toBe(true);
    expect(atHost.slice(1).map((m) => m.d)).toEqual(["after-1", { n: 2 }]);
  });

  it("drops a frame over maxBytes after packing, calls onWire(_, false) and the relay never sees it", async () => {
    const { a, b, flush, checkpoint } = await pair();
    const got = record(b.c, "message");
    const wire: [number, boolean][] = [];
    let inside = true;
    a.c.commit(1, big(20_000), [{ to: "all", d: "view" }], undefined, undefined, {
      maxBytes: 100,
      onWire: (bytes, sent) => {
        expect(inside).toBe(false);
        wire.push([bytes, sent]);
      },
    });
    inside = false;
    await flush();
    expect(wire).toHaveLength(1);
    expect(wire[0]?.[1]).toBe(false);
    expect(wire[0]?.[0]).toBeGreaterThan(100);
    expect(a.sent.some((m) => m.t === "commit")).toBe(false);
    expect(checkpoint()).toBeNull();
    expect(got).toEqual([]);
    // The same state fits when packed small enough: the limit counts the packed frame.
    a.c.commit(2, big(20_000), [], undefined, undefined, {
      maxBytes: 2_000,
      onWire: (bytes, sent) => wire.push([bytes, sent]),
    });
    await flush();
    expect(wire[1]?.[1]).toBe(true);
    expect(wire[1]?.[0]).toBeLessThanOrEqual(2_000);
    expect(checkpoint()?.seq).toBe(2);
  });

  it("calls onWire later even for a frame that went out synchronously", async () => {
    const { a, flush } = await pair();
    const wire: [number, boolean][] = [];
    a.c.commit(1, { n: 1 }, [], undefined, undefined, {
      onWire: (bytes, sent) => wire.push([bytes, sent]),
    });
    expect(wire).toEqual([]);
    await flush();
    expect(wire).toHaveLength(1);
    expect(wire[0]?.[1]).toBe(true);
  });

  it("takeover: the new host's host event carries the unpacked state", async () => {
    const { a, b, flush } = await pair();
    const hosts = record(b.c, "host");
    const state = big(25_000, 4);
    a.c.commit(7, state, [{ to: "all", d: "x" }]);
    await flush();
    a.transport.kill();
    await flush();
    const mine = hosts.find((h) => h.isHost);
    expect(mine?.checkpoint?.seq).toBe(7);
    expect(mine?.checkpoint?.state).toEqual(state);
    expect(b.c.isHost).toBe(true);
  });

  it("a frame behind an unpack waits: a guest handles a packed view and a small one in order", async () => {
    const { a, b, flush } = await pair();
    const events: string[] = [];
    b.c.on("message", (m) => events.push(typeof m.d === "string" ? m.d : "view"));
    b.c.on("room", () => events.push("room"));
    a.c.commit(1, big(12_000), [{ to: "all", d: big(12_000, 5) }]);
    a.c.setRoom({ locked: true });
    a.c.send("all", "last");
    await flush();
    expect(events.indexOf("view")).toBeLessThan(events.indexOf("room"));
    expect(events.at(-1)).toBe("last");
    expect(b.c.room?.locked).toBe(true);
  });

  it("a newer save replaces a waiting one and keeps its owner mark and phase", async () => {
    const { a, flush, checkpoint } = await pair();
    const committed = record(a.c, "committed");
    const wire: boolean[] = [];
    const watch = { onWire: (_: number, sent: boolean) => wire.push(sent) };
    a.c.commit(1, big(20_000, 1), [], "playing", "away", watch); // starts packing
    a.c.commit(2, big(20_000, 2), [], "playing", "away", watch); // waits
    a.c.commit(3, big(20_000, 3), [], undefined, undefined, watch); // replaces seq 2
    await flush();
    const commits = a.sent.filter((m) => m.t === "commit") as (ClientMessage & { t: "commit" })[];
    expect(commits.map((m) => m.seq)).toEqual([1, 3]);
    expect(commits[1]).toMatchObject({ realtimePhase: "playing", owner: "away" });
    expect(committed).toEqual([1, 3]);
    expect(wire).toEqual([true, true]);
    expect(checkpoint()?.seq).toBe(3);
  });

  it("a commit with out is never replaced", async () => {
    const { a, flush } = await pair();
    a.c.commit(1, big(20_000, 1), []);
    a.c.commit(2, big(20_000, 2), [{ to: "all", d: "x" }]);
    a.c.commit(3, big(20_000, 3), []);
    await flush();
    const commits = a.sent.filter((m) => m.t === "commit") as (ClientMessage & { t: "commit" })[];
    expect(commits.map((m) => m.seq)).toEqual([1, 2, 3]);
  });

  it("commit with now sends at once, raw, and drops the saves still waiting", async () => {
    const { a, flush, checkpoint } = await pair();
    const wire: boolean[] = [];
    a.c.commit(1, big(20_000, 1), []); // packing
    a.c.commit(2, big(20_000, 2), [], undefined, undefined, {
      onWire: (_, sent) => wire.push(sent),
    }); // waiting
    const now = big(20_000, 9);
    a.c.commit(3, now, [], undefined, "away", { now: true });
    const sentNow = a.sent.at(-1) as ClientMessage & { t: "commit" };
    expect(sentNow.seq).toBe(3); // on the link before any await
    expect(sentNow.state).toEqual(now); // raw
    await flush();
    const seqs = (a.sent.filter((m) => m.t === "commit") as { seq: number }[]).map((m) => m.seq);
    expect(seqs).toEqual([3]);
    expect(wire).toEqual([]);
    expect(checkpoint()?.seq).toBe(3);
    expect(packBusy()).toBe(false);
  });

  it("commit with now sends a waiting commit that carries out at once too, raw, in seq order", async () => {
    const { a, b, flush, checkpoint } = await pair();
    const got = record(b.c, "message");
    let finish: (bytes: Uint8Array) => void = () => undefined;
    setPackCodec({
      deflate: () => new Promise<Uint8Array>((resolve) => (finish = resolve)), // never answers by itself
      inflate: () => null,
    });
    try {
      const view = big(6_000, 8);
      a.c.commit(1, big(20_000, 1), [{ to: "all", d: view }]); // a view: packing, stuck
      a.c.commit(2, big(20_000, 2), []); // a save: dropped
      const now = big(20_000, 9);
      a.c.commit(3, now, [], undefined, "away", { now: true });
      // Both are on the link before any await, in seq order, unpacked.
      const commits = a.sent.filter((m) => m.t === "commit") as (ClientMessage & {
        t: "commit";
      })[];
      expect(commits.map((m) => m.seq)).toEqual([1, 3]);
      expect(commits[0]?.out[0]?.d).toEqual(view);
      expect(isPacked(commits[0]?.state)).toBe(false);
      expect(commits[1]?.state).toEqual(now);
      expect(commits[1]?.owner).toBe("away");
      finish(new Uint8Array(0)); // the stuck packing ends: its result must not be sent again
    } finally {
      setPackCodec(null);
    }
    await flush();
    const seqs = (a.sent.filter((m) => m.t === "commit") as { seq: number }[]).map((m) => m.seq);
    expect(seqs).toEqual([1, 3]);
    expect(got.map((m) => m.d)).toEqual([big(6_000, 8)]);
    expect(checkpoint()?.seq).toBe(3);
    expect(packBusy()).toBe(false);
  });

  it("commit with now drops a waiting entry over its maxBytes and reports it", async () => {
    const { a, flush } = await pair();
    const wire: [number, boolean][] = [];
    a.c.commit(1, big(20_000, 1), [{ to: "all", d: "x" }], undefined, undefined, {
      maxBytes: 100,
      onWire: (bytes, sent) => wire.push([bytes, sent]),
    });
    a.c.commit(2, { n: 2 }, [], undefined, "away", { now: true });
    await flush();
    const seqs = (a.sent.filter((m) => m.t === "commit") as { seq: number }[]).map((m) => m.seq);
    expect(seqs).toEqual([2]);
    expect(wire).toHaveLength(1);
    expect(wire[0]?.[1]).toBe(false);
    expect(wire[0]?.[0]).toBeGreaterThan(100);
  });

  it("a msg from the new host, queued behind the host frame, is still unpacked", async () => {
    const value = big(20_000, 6);
    const state = big(20_000, 7);
    const packedValue = await pack(value);
    const packedState = await pack(state);
    expect(isPacked(packedValue) && isPacked(packedState)).toBe(true);
    let handlers: Parameters<Transport["open"]>[0] | null = null;
    const transport: Transport = {
      open(h) {
        handlers = h;
        queueMicrotask(() => h.onOpen());
        return {
          send(m) {
            if (m.t !== "create") return;
            const room = {
              code: "ABC234",
              game: "toy",
              gameVersion: 1,
              mode: "turn",
              hostId: "me",
              epoch: 1,
              locked: false,
              maxPeers: 4,
              peers: [{ id: "me", name: "A", connected: true, canHost: true, joinedAt: 1 }],
            };
            const welcome = { t: "welcome", you: "me", token: "tok", room, now: 1000 };
            queueMicrotask(() => h.onMessage(welcome as unknown as ServerMessage));
          },
          close() {},
        };
      },
    };
    const c = new RoomClient({
      transport,
      game: "toy",
      gameVersion: 1,
      clock: createFakeClock(),
      storage: memoryStorage(),
    });
    await c.create({ name: "A" });
    let open: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (open = resolve));
    let first = true;
    setPackCodec({
      deflate: () => new Uint8Array(0),
      inflate: async (bytes, cap) => {
        if (first) {
          first = false;
          await gate; // the host frame's checkpoint keeps the inbox busy
        }
        const out = await through(bytes, new DecompressionStream("deflate-raw"));
        return out.length > cap ? null : out;
      },
    });
    try {
      const seen = record(c, "message");
      const push = (m: unknown) => handlers?.onMessage(m as ServerMessage);
      push({ t: "host", hostId: "h2", epoch: 2, checkpoint: { seq: 1, state: packedState } });
      push({ t: "msg", from: "h2", ch: "game", d: packedValue }); // queued behind the host frame
      expect(seen).toEqual([]);
      open();
      await packIdle();
      await Promise.resolve();
      expect(c.room?.hostId).toBe("h2");
      expect(seen.map((m) => m.d)).toEqual([value]);
    } finally {
      open();
      setPackCodec(null);
      await packIdle();
    }
  });

  it("drops pending frames when the link is lost and does not call their onWire", async () => {
    const { a, flush } = await pair();
    const wire: boolean[] = [];
    a.c.commit(1, big(20_000, 1), [], undefined, undefined, { onWire: (_, s) => wire.push(s) });
    a.c.commit(2, big(20_000, 2), [{ to: "all", d: "x" }], undefined, undefined, {
      onWire: (_, s) => wire.push(s),
    });
    a.transport.kill();
    await flush();
    expect(wire).toEqual([]);
    expect(a.sent.filter((m) => m.t === "commit")).toEqual([]);
    expect(packBusy()).toBe(false);
  });

  it("leave with an empty outbox goes out at once", async () => {
    const { a, flush } = await pair();
    a.c.leave();
    expect(a.sent.at(-1)).toEqual({ t: "leave" });
    await flush();
    expect(packBusy()).toBe(false);
  });

  it("leave closes at once but lets a queued commit go out first, then sends leave", async () => {
    const { a, b, flush, checkpoint } = await pair();
    const events = record(a.c, "closed");
    const peers = record(b.c, "peer");
    a.c.commit(1, big(20_000, 1), [{ to: "all", d: "x" }]);
    a.c.leave();
    expect(a.c.status).toBe("closed"); // the caller sees it closed now
    expect(events).toEqual([{ reason: "local" }]);
    expect(a.sent.some((m) => m.t === "leave")).toBe(false);
    await flush();
    const kinds = a.sent.map((m) => m.t).filter((t) => t === "commit" || t === "leave");
    expect(kinds).toEqual(["commit", "leave"]);
    expect(checkpoint()?.seq).toBe(1);
    expect(peers.some((p) => p.ev === "leave")).toBe(true);
    expect(packBusy()).toBe(false);
  });

  it("leave goes out after 1000 ms even when the codec never answers", async () => {
    const { a, clock } = await pair();
    let release: (bytes: Uint8Array) => void = () => undefined;
    setPackCodec({
      deflate: () => new Promise<Uint8Array>((resolve) => (release = resolve)),
      inflate: () => null,
    });
    try {
      a.c.commit(1, big(20_000, 1), []);
      a.c.leave();
      await Promise.resolve();
      clock.advance(999);
      expect(a.sent.some((m) => m.t === "leave")).toBe(false);
      clock.advance(1);
      expect(a.sent.at(-1)).toEqual({ t: "leave" });
      expect(a.sent.some((m) => m.t === "commit")).toBe(false);
    } finally {
      release(new Uint8Array(0)); // lets the stuck job end so later tests are not blocked
      setPackCodec(null);
      await packIdle();
    }
  });

  it("a codec set with setPackCodec writes the same wire string and round-trips", async () => {
    const value = big(20_000, 4);
    const platform = await pack(value);
    expect(isPacked(platform)).toBe(true);
    const calls: string[] = [];
    setPackCodec({
      deflate: async (bytes) => {
        calls.push("deflate");
        return through(bytes, new CompressionStream("deflate-raw"));
      },
      inflate: async (bytes, cap) => {
        calls.push("inflate");
        const out = await through(bytes, new DecompressionStream("deflate-raw"));
        return out.length > cap ? null : out;
      },
    });
    try {
      expect(await pack(value)).toBe(platform);
      expect(await unpack(platform)).toEqual(value);
      expect(calls).toEqual(["deflate", "inflate"]);
    } finally {
      setPackCodec(null);
    }
  });

  it("a packed msg from a guest is delivered as the raw string and never inflated", async () => {
    const { a, b, flush } = await pair();
    const value = big(20_000, 5);
    const packed = await pack(value);
    expect(isPacked(packed)).toBe(true);
    let inflates = 0;
    setPackCodec({
      deflate: () => new Uint8Array(0),
      inflate: () => {
        inflates++;
        return null;
      },
    });
    try {
      const atHost = record(a.c, "message");
      const atGuest = record(b.c, "message");
      b.c.send("host", packed); // guest to host
      a.c.send("all", "~z0:plain"); // the escape is still removed for everyone
      await flush();
      expect(atHost.map((m) => m.d)).toEqual([packed]);
      expect(atGuest.map((m) => m.d)).toEqual(["~z0:plain"]); // one escape level removed
      expect(inflates).toBe(0);
    } finally {
      setPackCodec(null);
    }
  });

  it("a packed value that inflates past the cap is delivered unchanged", async () => {
    const huge = { rows: "x".repeat(MAX_UNPACKED_BYTES + 100) };
    // `pack` itself never makes one (see below): build the packed form by hand, as a bad peer could.
    const deflated = await through(
      new TextEncoder().encode(JSON.stringify(huge)),
      new CompressionStream("deflate-raw"),
    );
    const packed = PACK_PREFIX + btoa(String.fromCharCode(...deflated));
    expect(isPacked(packed)).toBe(true);
    expect(await unpack(packed)).toBe(packed);
  });

  it("a value whose JSON is over the unpack cap is never packed", async () => {
    const huge = { rows: "x".repeat(MAX_UNPACKED_BYTES + 100) }; // 1.1 MiB, compresses well
    const packed = await pack(huge);
    expect(isPacked(packed)).toBe(false);
    expect(packed).toBe(huge);
    // Multi-byte text counts in UTF-8 bytes, not characters: 400k chars of 3 bytes each.
    const wide = { rows: "€".repeat(400_000) };
    expect(await pack(wide)).toBe(wide);
    // Just under the cap still packs.
    const fits = { rows: "x".repeat(MAX_UNPACKED_BYTES - 100) };
    expect(isPacked(await pack(fits))).toBe(true);
  });

  it("an old browser: create, join and resume are refused at once and nothing is sent", async () => {
    const { client } = setup();
    const platform = globalThis as unknown as Record<string, unknown>;
    const saved = { c: platform.CompressionStream, d: platform.DecompressionStream };
    class broken {
      constructor(format: string) {
        throw new TypeError(`unsupported format ${format}`);
      }
    }
    platform.CompressionStream = broken;
    platform.DecompressionStream = broken;
    try {
      const x = client();
      const refused = [
        x.c.create({ name: "Ann" }),
        x.c.join("ABC234", { name: "Bob" }),
        x.c.resume("ABC234"),
      ];
      for (const p of refused) await expect(p).rejects.toMatchObject({ code: "old-browser" });
      expect(x.sent).toEqual([]);
      expect(x.c.status).toBe("idle");
    } finally {
      platform.CompressionStream = saved.c;
      platform.DecompressionStream = saved.d;
    }
  });

  it("an old browser: local play (no network) still starts, over the network it is refused", async () => {
    const platform = globalThis as unknown as Record<string, unknown>;
    const saved = { c: platform.CompressionStream, d: platform.DecompressionStream };
    class broken {
      constructor(format: string) {
        throw new TypeError(`unsupported format ${format}`);
      }
    }
    platform.CompressionStream = broken;
    platform.DecompressionStream = broken;
    try {
      const clock = createFakeClock();
      const queue: (() => void)[] = [];
      const hub = new Hub({ clock });
      const make = (transport: Transport) =>
        new RoomClient({
          transport,
          game: "toy",
          gameVersion: 1,
          clock,
          storage: memoryStorage(),
        });
      const local = make(localTransport(hub, { defer: (f) => void queue.push(f) }));
      const started = local.create({ name: "Ann" });
      while (queue.length) queue.shift()?.();
      await expect(started).resolves.toMatchObject({ game: "toy" });
      expect(local.status).toBe("connected");
      // The same page over a transport that is not local is refused.
      const remote = make({ open: localTransport(hub).open });
      for (const p of [
        remote.create({ name: "Bob" }),
        remote.join("ABC234", { name: "Bob" }),
        remote.resume("ABC234"),
      ]) {
        await expect(p).rejects.toMatchObject({ code: "old-browser" });
      }
    } finally {
      platform.CompressionStream = saved.c;
      platform.DecompressionStream = saved.d;
    }
  });

  it("no commit onto a link the transport closed, even while an unpack is pending", async () => {
    const { a, flush, queue } = await pair();
    const events: string[] = [];
    a.c.on("status", (s) => events.push(s));
    // The host sends itself a packed message: its own inbox is busy unpacking when the link closes.
    a.c.send(a.c.me as string, big(30_000, 1), "reliable", { pack: true });
    await packIdle();
    while (queue.length) queue.shift()?.();
    expect(packBusy()).toBe(true);
    a.transport.kill();
    while (queue.length) queue.shift()?.();
    expect(events).toEqual([]); // the close event waits behind the unpack
    expect(a.c.status).toBe("connected");
    expect(a.c.isHost).toBe(true);
    const before = a.sent.length;
    expect(a.c.commit(1, big(20_000, 2), [])).toBe(false);
    expect(a.c.commit(2, { n: 1 }, [])).toBe(false);
    expect(a.c.send("all", "late")).toBe(false);
    expect(a.sent.length).toBe(before);
    await flush();
    expect(events[0]).toBe("reconnecting");
  });

  it("a frame that cannot be packed is dropped alone: the next one still goes and packIdle resolves", async () => {
    const { a, b, flush } = await pair();
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const got = record(b.c, "message");
    const wire: [number, boolean][] = [];
    const poison = {
      toJSON() {
        throw new Error("cannot stringify");
      },
    } as unknown as Json;
    a.c.send("all", big(20_000, 1), "reliable", { pack: true }); // packing: the next ones wait
    a.c.send("all", poison, "reliable", { pack: true, onWire: (n, s) => wire.push([n, s]) });
    a.c.send("all", "after");
    await flush();
    await packIdle();
    expect(wire).toEqual([[0, false]]);
    expect(got.map((m) => (typeof m.d === "string" ? m.d : "big"))).toEqual(["big", "after"]);
    expect(packBusy()).toBe(false);
    // The outbox still works afterwards.
    a.c.send("all", big(20_000, 2), "reliable", { pack: true });
    a.c.send("all", "again");
    await flush();
    expect(got.at(-1)?.d).toBe("again");
    errors.mockRestore();
  });

  it("a now commit too big for one message goes the packed way instead", async () => {
    const { a, flush, checkpoint } = await pair();
    const huge = big(400_000, 7); // far over maxMessageBytes raw, small once packed
    a.c.commit(1, huge, [], undefined, "away", { now: true });
    expect(a.sent.filter((m) => m.t === "commit")).toEqual([]); // not raw, not at once
    await flush();
    const commits = a.sent.filter((m) => m.t === "commit") as (ClientMessage & { t: "commit" })[];
    expect(commits).toHaveLength(1);
    expect(isPacked(commits[0]?.state)).toBe(true);
    expect(commits[0]?.owner).toBe("away");
    expect(checkpoint()?.seq).toBe(1);
  });

  it("the close of a link waits behind a pending unpack: frames, then the close", async () => {
    const { a, b, flush, queue } = await pair();
    const events: string[] = [];
    b.c.on("message", () => events.push("message"));
    b.c.on("status", (s) => events.push(`status:${s}`));
    a.c.send("all", big(30_000, 1), "reliable", { pack: true });
    await packIdle(); // the packed frame is on its way
    while (queue.length) queue.shift()?.(); // delivered to b: its unpack is now pending
    expect(packBusy()).toBe(true);
    b.transport.kill();
    while (queue.length) queue.shift()?.();
    expect(events).toEqual([]); // nothing handled before the unpack is done
    await flush();
    expect(events[0]).toBe("message");
    expect(events.indexOf("status:reconnecting")).toBeGreaterThan(0);
  });

  it("a string that starts with ~z survives a send and a commit", async () => {
    const { a, b, flush, checkpoint } = await pair();
    const got = record(b.c, "message");
    a.c.send("all", "~z1:not really packed");
    a.c.commit(1, "~z0:state", [{ to: "all", d: "~zview" }]);
    await flush();
    expect(got.map((m) => m.d)).toEqual(["~z1:not really packed", "~zview"]);
    expect(checkpoint()?.state).toBe("~z0:~z0:state");
  });
});

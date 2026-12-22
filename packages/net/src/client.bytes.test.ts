import type { ClientMessage } from "@games/protocol";
import { encode } from "@games/protocol";
import { createFakeClock, Hub } from "@games/relay-core";
import { describe, expect, it } from "vitest";
import { commitHeadBytes, RoomClient } from "./client";
import { packBusy, packIdle } from "./pack";
import { memoryStorage } from "./storage";
import {
  localTransport,
  type Transport,
  type TransportLink,
  utf8Length,
  webSocketTransport,
} from "./transport";

const bytesOf = (text: string) => new TextEncoder().encode(text).length;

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
  /** Links report real UTF-8 bytes and a settable queue, like the WebSocket link does. */
  const state = { queued: 0, links: [] as TransportLink[], frames: [] as ClientMessage[] };
  const transport: Transport = {
    open: (handlers) => {
      const link = base.open(handlers);
      const wrapped: TransportLink = {
        send: (message) => {
          state.frames.push(message);
          link.send(message);
          return bytesOf(encode(message));
        },
        close: () => link.close(),
        queuedBytes: () => state.queued,
      };
      state.links.push(wrapped);
      return wrapped;
    },
  };
  const client = () =>
    new RoomClient({
      transport,
      game: "toy",
      gameVersion: 1,
      clock,
      storage: memoryStorage(),
      reconnect: { minMs: 100, maxMs: 100 },
    });
  return { clock, flush, state, client };
}

describe("RoomClient upload counters", () => {
  it("counts the UTF-8 bytes of every message, ASCII and multibyte", async () => {
    const { flush, client } = setup();
    const c = client();
    expect(c.sentBytes()).toBe(0);
    const created = c.create({ name: "Ann" });
    await flush();
    await created;
    const afterCreate = c.sentBytes();
    expect(afterCreate).toBeGreaterThan(0);

    c.send("host", { text: "hello" });
    const ascii = bytesOf(encode({ t: "send", to: "host", d: { text: "hello" } }));
    expect(c.sentBytes() - afterCreate).toBe(ascii);

    const before = c.sentBytes();
    const text = "héllo € 😀 日本語";
    c.send("host", { text });
    const multi = bytesOf(encode({ t: "send", to: "host", d: { text } }));
    expect(multi).toBeGreaterThan(encode({ t: "send", to: "host", d: { text } }).length);
    expect(c.sentBytes() - before).toBe(multi);
  });

  it("counts by encoding when the link reports no size", async () => {
    const clock = createFakeClock();
    const hub = new Hub({ clock });
    const queue: (() => void)[] = [];
    const c = new RoomClient({
      transport: localTransport(hub, { defer: (f) => void queue.push(f) }),
      game: "toy",
      gameVersion: 1,
      clock,
      storage: memoryStorage(),
    });
    const created = c.create({ name: "Ann" });
    do {
      while (queue.length) queue.shift()?.();
      await Promise.resolve();
    } while (queue.length);
    await created;
    const before = c.sentBytes();
    c.send("host", { text: "€" });
    expect(c.sentBytes() - before).toBe(
      bytesOf(encode({ t: "send", to: "host", d: { text: "€" } })),
    );
    expect(c.queuedBytes()).toBe(0);
  });

  it("never goes down across a reconnect", async () => {
    const { clock, flush, state, client } = setup();
    const c = client();
    const created = c.create({ name: "Ann" });
    await flush();
    await created;
    c.send("host", { n: 1 });
    const beforeDrop = c.sentBytes();
    state.links.at(-1)?.close();
    await flush();
    expect(c.status).toBe("reconnecting");
    expect(c.sentBytes()).toBe(beforeDrop);
    clock.advance(100);
    await flush();
    expect(c.status).toBe("connected");
    // The resume message went out on the new socket and was added on top.
    expect(c.sentBytes()).toBeGreaterThan(beforeDrop);
    const afterResume = c.sentBytes();
    c.send("host", { n: 2 });
    expect(c.sentBytes()).toBeGreaterThan(afterResume);
  });

  it("counts a packed commit packed, and not a frame dropped for maxBytes", async () => {
    const { flush, state, client } = setup();
    const c = client();
    const created = c.create({ name: "Ann" });
    await flush();
    await created;
    const rows = Array.from({ length: 800 }, (_, i) => ({ id: i % 7, name: "repeats-a-lot" }));
    const before = c.sentBytes();
    const seen: [number, boolean][] = [];
    c.commit(1, { rows }, [], undefined, undefined, {
      onWire: (bytes, sent) => seen.push([bytes, sent]),
    });
    await flush();
    const frame = state.frames.at(-1) as ClientMessage;
    expect(frame.t).toBe("commit");
    const packed = bytesOf(encode(frame));
    expect(packed).toBeLessThan(bytesOf(JSON.stringify({ rows })) / 4);
    expect(c.sentBytes() - before).toBe(packed);
    await Promise.resolve();
    expect(seen).toEqual([[packed, true]]);

    // Over its own limit: nothing is written, nothing is counted.
    const mid = c.sentBytes();
    const frames = state.frames.length;
    c.commit(2, { rows }, [], undefined, undefined, {
      maxBytes: 10,
      onWire: (bytes, sent) => seen.push([bytes, sent]),
    });
    await flush();
    await Promise.resolve();
    expect(state.frames).toHaveLength(frames);
    expect(c.sentBytes()).toBe(mid);
    expect(seen.at(-1)).toEqual([expect.any(Number), false]);
  });

  it("headMaxBytes limits the commit without its out, on the packed frame; maxBytes the whole", async () => {
    const { flush, state, client } = setup();
    const c = client();
    const created = c.create({ name: "Ann" });
    await flush();
    await created;
    const rows = Array.from({ length: 800 }, (_, i) => ({ id: i % 7, name: "repeats-a-lot" }));
    const out = [{ to: "all" as const, d: { text: "y".repeat(5_000) + Math.random() } }];
    const seen: [number, boolean][] = [];
    const onWire = (bytes: number, sent: boolean) => seen.push([bytes, sent]);
    const head = (frames: ClientMessage[]) => {
      const frame = frames.at(-1) as Extract<ClientMessage, { t: "commit" }>;
      return bytesOf(encode({ ...frame, out: [] }));
    };

    // The head (packed) fits, the whole fits: sent.
    c.commit(1, { rows }, out, undefined, undefined, {
      headMaxBytes: 1_000,
      maxBytes: 20_000,
      onWire,
    });
    await flush();
    await Promise.resolve();
    expect(seen).toHaveLength(1);
    expect(seen[0]?.[1]).toBe(true);
    expect(head(state.frames)).toBeLessThanOrEqual(1_000);
    // The raw head would not have fit: the limit is on the packed one.
    expect(bytesOf(JSON.stringify({ rows }))).toBeGreaterThan(1_000);

    // The head is over its limit though the whole is under its own: dropped, nothing written.
    const frames = state.frames.length;
    const mid = c.sentBytes();
    c.commit(2, { rows }, out, undefined, undefined, {
      headMaxBytes: 50,
      maxBytes: 20_000,
      onWire,
    });
    await flush();
    await Promise.resolve();
    expect(state.frames).toHaveLength(frames);
    expect(c.sentBytes()).toBe(mid);
    expect(seen.at(-1)?.[1]).toBe(false);

    // The whole is over `maxBytes`: dropped.
    c.commit(3, { rows }, out, undefined, undefined, {
      headMaxBytes: 1_000,
      maxBytes: 100,
      onWire,
    });
    await flush();
    await Promise.resolve();
    expect(state.frames).toHaveLength(frames);
    expect(seen.at(-1)?.[1]).toBe(false);
  });

  it("commitHeadBytes is the exact size of the commit without its out", () => {
    const outs = [
      [{ to: "all" as const, d: { text: 'héllo € 😀 "quoted" \\ 日本語' } }],
      [
        { to: "all" as const, d: { n: 1 } },
        { to: ["a", "b"], d: [1, 2, 3] },
      ],
    ];
    for (const out of outs) {
      const frame = {
        t: "commit",
        seq: 7,
        state: { rows: [1, 2, 3], s: "é€" },
        out,
      } as unknown as ClientMessage;
      const whole = bytesOf(JSON.stringify(frame));
      const direct = bytesOf(JSON.stringify({ ...frame, out: [] }));
      expect(commitHeadBytes(frame, whole)).toBe(direct);
    }
    const bare = { t: "commit", seq: 1, state: {}, out: [] } as unknown as ClientMessage;
    expect(commitHeadBytes(bare, 99)).toBe(99);
  });

  it("a now commit is measured raw: headMaxBytes applies to the raw head that goes out", async () => {
    const { flush, state, client } = setup();
    const c = client();
    const created = c.create({ name: "Ann" });
    await flush();
    await created;
    const rows = Array.from({ length: 800 }, (_, i) => ({ id: i % 7, name: "repeats-a-lot" }));
    const out = [{ to: "all" as const, d: { text: "y" } }];
    const seen: [number, boolean][] = [];
    const onWire = (bytes: number, sent: boolean) => seen.push([bytes, sent]);
    const rawHead = bytesOf(JSON.stringify({ rows }));
    // Fits packed (see the test above) but not raw: a `now` commit goes raw, so it is dropped.
    const frames = state.frames.length;
    c.commit(1, { rows }, out, undefined, undefined, {
      now: true,
      headMaxBytes: rawHead - 1,
      onWire,
    });
    await flush();
    await Promise.resolve();
    expect(state.frames).toHaveLength(frames);
    expect(seen.at(-1)?.[1]).toBe(false);
    // The raw head within the limit: sent, raw.
    c.commit(2, { rows }, out, undefined, undefined, {
      now: true,
      headMaxBytes: rawHead + 200,
      onWire,
    });
    await flush();
    await Promise.resolve();
    expect(state.frames).toHaveLength(frames + 1);
    expect(seen.at(-1)?.[1]).toBe(true);
  });

  it("counts the leave frame too", async () => {
    const { flush, client } = setup();
    const c = client();
    const created = c.create({ name: "Ann" });
    await flush();
    await created;
    const before = c.sentBytes();
    c.leave();
    expect(c.sentBytes() - before).toBe(bytesOf(encode({ t: "leave" })));
  });

  it("queuedBytes reads the current link, and is 0 without one", async () => {
    const { flush, state, client } = setup();
    const c = client();
    expect(c.queuedBytes()).toBe(0);
    const created = c.create({ name: "Ann" });
    await flush();
    await created;
    state.queued = 70_000;
    expect(c.queuedBytes()).toBe(70_000);
    state.queued = 0;
    expect(c.queuedBytes()).toBe(0);
    state.queued = 5;
    c.close();
    await flush();
    expect(c.queuedBytes()).toBe(0);
  });
});

describe("webSocketTransport upload counters", () => {
  class FakeSocket {
    static last: FakeSocket | undefined;
    readyState = 0;
    bufferedAmount = 0;
    sent: string[] = [];
    onopen: (() => void) | null = null;
    onmessage: ((event: { data: unknown }) => void) | null = null;
    onerror: (() => void) | null = null;
    onclose: (() => void) | null = null;
    constructor() {
      FakeSocket.last = this;
    }
    send(text: string) {
      this.sent.push(text);
    }
    close() {}
  }

  const open = () => {
    const link = webSocketTransport(
      "ws://relay.test/ws",
      FakeSocket as unknown as typeof WebSocket,
    ).open({
      onOpen() {},
      onMessage() {},
      onClose() {},
    });
    return { link, socket: FakeSocket.last as FakeSocket };
  };

  it("send returns the UTF-8 bytes written, 0 when the socket is not open", () => {
    const { link, socket } = open();
    expect(link.send({ t: "ping", n: 1 })).toBe(0);
    expect(socket.sent).toEqual([]);
    socket.readyState = 1;
    const message = { t: "send", to: "host", d: { text: "né€😀" } } as const;
    const written = link.send(message);
    expect(socket.sent).toHaveLength(1);
    expect(written).toBe(bytesOf(socket.sent[0] ?? ""));
    expect(written).toBeGreaterThan(socket.sent[0]?.length ?? 0);
  });

  it("queuedBytes is the socket's bufferedAmount while open", () => {
    const { link, socket } = open();
    expect(link.queuedBytes?.()).toBe(0);
    socket.readyState = 1;
    socket.bufferedAmount = 123_456;
    expect(link.queuedBytes?.()).toBe(123_456);
    socket.readyState = 3;
    expect(link.queuedBytes?.()).toBe(0);
  });
});

describe("utf8Length", () => {
  it("matches TextEncoder", () => {
    for (const s of ["", "abc", "é", "€", "😀", "a😀b", "日本語", "\ud800", "x\udc00y", "\ud83d"]) {
      expect(utf8Length(s)).toBe(bytesOf(s));
    }
  });
});

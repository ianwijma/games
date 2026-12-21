import type { ClientMessage, ServerMessage } from "@games/protocol";
import { createFakeClock, Hub } from "@games/relay-core";
import { describe, expect, it } from "vitest";
import { RoomClient, type RoomEvents } from "./client";
import { memoryStorage } from "./storage";
import { localTransport, type Transport } from "./transport";

const WAIT = 60_000;

function record<K extends keyof RoomEvents>(c: RoomClient, event: K) {
  const seen: RoomEvents[K][] = [];
  c.on(event, (p) => seen.push(p));
  return seen;
}

/** Real hub, in-process transport, fake clock. */
function setup() {
  const clock = createFakeClock();
  const hub = new Hub({ clock });
  const queue: (() => void)[] = [];
  const base = localTransport(hub, { defer: (f) => void queue.push(f) });
  const flush = async () => {
    do {
      while (queue.length) queue.shift()?.();
      await Promise.resolve();
    } while (queue.length);
  };
  function client(mode: "turn" | "realtime" = "realtime") {
    const storage = memoryStorage();
    const c = new RoomClient({
      transport: base,
      mode,
      game: "toy",
      gameVersion: 1,
      clock,
      storage,
      reconnect: { minMs: 100, maxMs: 100 },
    });
    return { c, storage };
  }
  /** An owner (host) and one guest in a fixed-owner real-time room. */
  async function fixedRoom(extra: { lateJoin?: true } = {}) {
    const owner = client();
    const created = owner.c.create({ name: "Ann", fixedOwner: { waitMs: WAIT }, ...extra });
    await flush();
    const info = await created;
    const guest = client();
    await Promise.all([guest.c.join(info.code, { name: "Bob" }), flush()]);
    return { owner, guest, info };
  }
  return { clock, hub, flush, client, fixedRoom };
}

describe("fixed owner in RoomClient", () => {
  it("create sends fixedOwner and lateJoin; the welcome and room.fixedOwner carry them", async () => {
    const { fixedRoom } = setup();
    const { owner, guest, info } = await fixedRoom({ lateJoin: true });
    const expected = { creator: owner.c.me, waitMs: WAIT, deadline: null, loading: false };
    expect(info.fixedOwner).toEqual(expected);
    expect(info.lateJoin).toBe(true);
    expect(guest.c.room?.fixedOwner).toEqual(expected);
    expect(guest.c.room?.lateJoin).toBe(true);
    expect(guest.c.room?.peers.find((p) => p.id === guest.c.me)?.canHost).toBe(false);
  });

  it("a room without the opt-ins has neither field", async () => {
    const { client, flush } = setup();
    const a = client();
    const created = a.c.create({ name: "A" });
    await flush();
    const info = await created;
    expect(info).not.toHaveProperty("fixedOwner");
    expect(info).not.toHaveProperty("lateJoin");
  });

  it("parses and forwards the owner message: room.fixedOwner stays current and an owner event fires", async () => {
    const { clock, flush, fixedRoom } = setup();
    const { owner, guest } = await fixedRoom();
    const events = record(guest.c, "owner");
    const rooms = record(guest.c, "room");
    const t0 = clock.now();
    owner.c.commit(1, { s: 1 }, [], "playing", "away");
    await flush();
    expect(events).toEqual([{ deadline: t0 + WAIT, loading: false, waitMs: WAIT }]);
    expect(guest.c.room?.fixedOwner).toEqual({
      creator: owner.c.me,
      waitMs: WAIT,
      deadline: t0 + WAIT,
      loading: false,
    });
    expect(rooms.length).toBeGreaterThan(0);
    // The room object is replaced, never changed in place.
    const before = guest.c.room;
    owner.c.setRoom({ ownerBack: true });
    await flush();
    expect(events.at(-1)).toEqual({ deadline: null, loading: true, waitMs: WAIT });
    expect(guest.c.room).not.toBe(before);
    expect(before?.fixedOwner?.loading).toBe(false);
    owner.c.commit(2, { s: 2 }, [], undefined, "ready");
    await flush();
    expect(events.at(-1)).toEqual({ deadline: null, loading: false, waitMs: WAIT });
    expect(guest.c.room?.fixedOwner).toMatchObject({ deadline: null, loading: false });
  });

  it("commit passes the owner mark and setRoom the wait and ownerBack to the relay", async () => {
    const { flush, fixedRoom } = setup();
    const { owner, guest } = await fixedRoom();
    const events = record(guest.c, "owner");
    expect(owner.c.setRoom({ ownerWaitMs: 20_000 })).toBe(true);
    await flush();
    expect(events.at(-1)).toEqual({ deadline: null, loading: false, waitMs: 20_000 });
    expect(guest.c.room?.fixedOwner?.waitMs).toBe(20_000);
    // Host only, like every room field.
    expect(guest.c.setRoom({ ownerBack: true })).toBe(false);
    expect(guest.c.commit(5, null, [], undefined, "ready")).toBe(false);
  });

  it("closed carries why owner-gone and owner-left, and the seat is forgotten", async () => {
    const { clock, flush, fixedRoom } = setup();
    const gone = await fixedRoom();
    const closedGone = record(gone.guest.c, "closed");
    gone.owner.c.commit(1, { s: 1 }, [], "playing", "away");
    await flush();
    clock.advance(WAIT);
    await flush();
    expect(closedGone).toEqual([
      { reason: "room-closed", message: expect.any(String), why: "owner-gone" },
    ]);
    expect(gone.guest.c.hasSeat(gone.info.code)).toBe(false);
  });

  it("the guest sees owner-left when the owner leaves", async () => {
    const { flush, fixedRoom } = setup();
    const { owner, guest, info } = await fixedRoom();
    const closed = record(guest.c, "closed");
    owner.c.leave();
    await flush();
    expect(closed).toEqual([
      { reason: "room-closed", message: expect.any(String), why: "owner-left" },
    ]);
    expect(guest.c.hasSeat(info.code)).toBe(false);
  });
});

/** A relay that answers `create` with a welcome you wrote, and lets the test push any message. */
function scripted(room: Record<string, unknown>) {
  let handlers: Parameters<Transport["open"]>[0] | null = null;
  const sent: ClientMessage[] = [];
  const transport: Transport = {
    open(h) {
      handlers = h;
      queueMicrotask(() => h.onOpen());
      return {
        send(m) {
          sent.push(m);
          if (m.t === "create") {
            const welcome = { t: "welcome", you: "me", token: "tok", room, now: 1000 };
            queueMicrotask(() => h.onMessage(welcome as unknown as ServerMessage));
          }
        },
        close() {},
      };
    },
  };
  return { transport, sent, push: (m: unknown) => handlers?.onMessage(m as ServerMessage) };
}

describe("wrong types from the relay are ignored", () => {
  const info = (extra: Record<string, unknown> = {}) => ({
    code: "ABC234",
    game: "toy",
    gameVersion: 1,
    mode: "realtime",
    hostId: "me",
    epoch: 1,
    locked: false,
    maxPeers: 4,
    peers: [{ id: "me", name: "A", connected: true, canHost: true, joinedAt: 1 }],
    ...extra,
  });
  const fixed = { creator: "me", waitMs: WAIT, deadline: null, loading: false };
  async function open(room: Record<string, unknown>) {
    const s = scripted(room);
    const c = new RoomClient({
      transport: s.transport,
      mode: "realtime",
      game: "toy",
      gameVersion: 1,
      clock: createFakeClock(),
      storage: memoryStorage(),
    });
    await c.create({ name: "A" });
    return { c, ...s };
  }

  it("an owner message with a wrong type changes nothing and fires no event", async () => {
    const { c, push } = await open(info({ fixedOwner: fixed }));
    const events = record(c, "owner");
    const rooms = record(c, "room");
    const before = c.room;
    const bad: unknown[] = [
      { t: "owner", deadline: "soon", loading: false, waitMs: WAIT },
      { t: "owner", deadline: null, loading: "yes", waitMs: WAIT },
      { t: "owner", deadline: null, loading: false, waitMs: "60000" },
      { t: "owner", deadline: null, loading: false, waitMs: Number.NaN },
      { t: "owner", deadline: Number.NaN, loading: false, waitMs: WAIT },
      { t: "owner", deadline: undefined, loading: false, waitMs: WAIT },
      { t: "owner", loading: false },
      { t: "owner" },
      { t: "owner", deadline: 5, loading: true, waitMs: WAIT }, // loading with a deadline
    ];
    for (const m of bad) push(m);
    expect(events).toEqual([]);
    expect(rooms).toEqual([]);
    expect(c.room).toBe(before);
    push({ t: "owner", deadline: 5000, loading: false, waitMs: WAIT });
    expect(events).toEqual([{ deadline: 5000, loading: false, waitMs: WAIT }]);
    expect(c.room?.fixedOwner).toEqual({ ...fixed, deadline: 5000 });
  });

  it("an owner message in a room that is not fixed-owner is ignored", async () => {
    const { c, push } = await open(info());
    const events = record(c, "owner");
    push({ t: "owner", deadline: 5000, loading: false, waitMs: WAIT });
    expect(events).toEqual([]);
    expect(c.room).not.toHaveProperty("fixedOwner");
  });

  it("a welcome with a wrong-typed fixedOwner or lateJoin loses those fields", async () => {
    const wrong: Record<string, unknown>[] = [
      { fixedOwner: "yes" },
      { fixedOwner: { creator: 1, waitMs: WAIT, deadline: null, loading: false } },
      { fixedOwner: { creator: "me", waitMs: "x", deadline: null, loading: false } },
      { fixedOwner: { creator: "me", waitMs: WAIT, deadline: "x", loading: false } },
      { fixedOwner: { creator: "me", waitMs: WAIT, deadline: null, loading: 0 } },
      { lateJoin: "yes" },
      { lateJoin: false },
    ];
    for (const extra of wrong) {
      const { c } = await open(info(extra));
      expect(c.room, JSON.stringify(extra)).not.toHaveProperty("fixedOwner");
      expect(c.room, JSON.stringify(extra)).not.toHaveProperty("lateJoin");
    }
    const { c } = await open(info({ fixedOwner: fixed, lateJoin: true }));
    expect(c.room?.fixedOwner).toEqual(fixed);
    expect(c.room?.lateJoin).toBe(true);
  });

  it("sends the new fields on the wire as the relay expects them", async () => {
    const s = scripted(info());
    const c = new RoomClient({
      transport: s.transport,
      mode: "realtime",
      game: "toy",
      gameVersion: 1,
      clock: createFakeClock(),
      storage: memoryStorage(),
    });
    await c.create({ name: "A", fixedOwner: { waitMs: WAIT }, lateJoin: true });
    expect(s.sent[0]).toMatchObject({ t: "create", fixedOwner: { waitMs: WAIT }, lateJoin: true });
    s.push({ t: "host", hostId: "me", epoch: 2, checkpoint: null });
    c.commit(1, 1, [], "playing", "away");
    c.commit(2, 1, []);
    c.setRoom({ ownerWaitMs: 30_000, ownerBack: true });
    expect(s.sent.slice(1).filter((m) => m.t !== "ping")).toEqual([
      { t: "commit", epoch: 2, seq: 1, state: 1, out: [], realtimePhase: "playing", owner: "away" },
      { t: "commit", epoch: 2, seq: 2, state: 1, out: [] },
      { t: "room", epoch: 2, ownerWaitMs: 30_000, ownerBack: true },
    ]);
  });
});

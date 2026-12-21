import type { ErrorCode, ServerMessage } from "@games/protocol";
import { createFakeClock, Hub } from "@games/relay-core";
import { describe, expect, it } from "vitest";
import { RoomClient, type RoomEvents } from "./client";
import { memoryStorage, type TokenStorage } from "./storage";
import { localTransport, type Transport, type TransportLink } from "./transport";

const HOUR = 3_600_000;

function setup() {
  const clock = createFakeClock();
  const hub = new Hub({ clock });
  const queue: (() => void)[] = [];
  const defer = (f: () => void) => void queue.push(f);
  const base = localTransport(hub, { defer });
  /** Another relay that knows no room, for a resume that must fail. */
  const empty = localTransport(new Hub({ clock }), { defer });
  /** When set, every new connection is answered with this error instead of reaching a hub. */
  const refuse = { code: null as ErrorCode | null };
  /** When set, no connection can be made at all (the old relay is gone). */
  const down = { value: false };
  const flush = async () => {
    do {
      while (queue.length) queue.shift()?.();
      await Promise.resolve();
    } while (queue.length);
  };
  function client(storage: TokenStorage = memoryStorage(), relay: "hub" | "empty" = "hub") {
    let link: TransportLink | null = null;
    const transport: Transport & { kill(): void } = {
      open(handlers) {
        if (down.value) {
          queue.push(() => handlers.onClose());
          return { send() {}, close() {} };
        }
        if (refuse.code !== null) {
          const code = refuse.code;
          queue.push(() => handlers.onOpen());
          return {
            send() {
              const error: ServerMessage = { t: "error", code, message: `refused: ${code}` };
              queue.push(() => handlers.onMessage(error));
              queue.push(() => handlers.onClose());
            },
            close() {},
          };
        }
        link = (relay === "hub" ? base : empty).open(handlers);
        return link;
      },
      kill: () => link?.close(),
    };
    const c = new RoomClient({
      transport,
      game: "toy",
      gameVersion: 1,
      clock,
      storage,
      reconnect: { minMs: 100, maxMs: 100 },
    });
    return { c, transport, storage };
  }
  /** A room with a host and one guest; locked (in progress) unless `lobby`. */
  async function room(options: { lobby?: boolean } = {}) {
    const host = client();
    const created = host.c.create({ name: "Ann" });
    await flush();
    const info = await created;
    const guest = client();
    await Promise.all([guest.c.join(info.code, { name: "Bob" }), flush()]);
    if (!options.lobby) {
      host.c.setRoom({ locked: true });
      await flush();
    }
    return { host, guest, code: info.code };
  }
  return { clock, hub, flush, client, room, refuse, down };
}

function record<K extends keyof RoomEvents>(c: RoomClient, event: K) {
  const seen: RoomEvents[K][] = [];
  c.on(event, (p) => seen.push(p));
  return seen;
}

describe("RoomClient drain", () => {
  it("tracks the drain time a relay announces and calls off", async () => {
    const t = setup();
    const { host, guest } = await t.room();
    expect(host.c.drainAt).toBeNull();
    const hostSeen = record(host.c, "drain");
    const guestSeen = record(guest.c, "drain");
    const at = t.clock.now() + HOUR;
    t.hub.drain(at);
    await t.flush();
    for (const c of [host.c, guest.c]) expect(c.drainAt).toBe(at);
    expect(hostSeen).toEqual([at]);
    expect(guestSeen).toEqual([at]);
    // The same time again is not news.
    t.hub.drain(at + HOUR);
    await t.flush();
    expect(guest.c.drainAt).toBe(at + HOUR);
    t.hub.drain(null);
    await t.flush();
    expect(guest.c.drainAt).toBeNull();
    expect(guestSeen).toEqual([at, at + HOUR, null]);
    expect(guest.c.status).toBe("connected");
  });

  it("learns the drain time from the welcome of a resume, and forgets it on the next one", async () => {
    const t = setup();
    const { guest } = await t.room();
    const seen = record(guest.c, "drain");
    const at = t.clock.now() + HOUR;
    t.hub.drain(at);
    await t.flush();
    guest.transport.kill();
    await t.flush();
    expect(guest.c.status).toBe("reconnecting");
    t.clock.advance(100);
    await t.flush();
    expect(guest.c.status).toBe("connected");
    expect(guest.c.drainAt).toBe(at); // the welcome carried it again
    expect(seen).toEqual([at]); // unchanged, so no second event

    // Called off while the guest is away: it cannot hear it, the next welcome says so.
    guest.transport.kill();
    await t.flush();
    t.hub.drain(null);
    t.clock.advance(100);
    await t.flush();
    expect(guest.c.status).toBe("connected");
    expect(guest.c.drainAt).toBeNull();
    expect(seen).toEqual([at, null]);
  });

  it("shows no drain time to a client of an old relay (welcome without drainAt)", async () => {
    const t = setup();
    const { guest } = await t.room();
    expect(guest.c.drainAt).toBeNull();
  });

  it("closes a lobby room with reason room-closed and why update, and forgets the seat", async () => {
    const t = setup();
    const { host, guest, code } = await t.room({ lobby: true });
    const hostClosed = record(host.c, "closed");
    const guestClosed = record(guest.c, "closed");
    t.hub.drain(t.clock.now() + HOUR);
    await t.flush();
    for (const [c, closed, storage] of [
      [host.c, hostClosed, host.storage],
      [guest.c, guestClosed, guest.storage],
    ] as const) {
      expect(closed).toHaveLength(1);
      expect(closed[0]).toMatchObject({ reason: "room-closed", why: "update" });
      expect(closed[0]?.message).toMatch(/new version/i);
      expect(c.status).toBe("closed");
      expect(storage.get(`games:seat:toy:${code}`)).toBeNull();
    }
  });

  it("closes a room in progress at the deadline with why update", async () => {
    const t = setup();
    const { guest } = await t.room();
    const closed = record(guest.c, "closed");
    t.hub.drain(t.clock.now() + HOUR);
    await t.flush();
    expect(closed).toEqual([]);
    t.clock.advance(HOUR);
    await t.flush();
    expect(closed).toHaveLength(1);
    expect(closed[0]).toMatchObject({ reason: "room-closed", why: "update" });
  });

  it("gives no why for a close that is not an update", async () => {
    const t = setup();
    const { host, guest } = await t.room();
    const closed = record(guest.c, "closed");
    host.c.kick(guest.c.me as string);
    await t.flush();
    expect(closed).toEqual([{ reason: "kicked" }]);
  });

  for (const code of ["unsupported-version", "draining"] as const) {
    it(`stops reconnecting for good when a resume is refused with ${code}`, async () => {
      const t = setup();
      const { guest, code: roomCode } = await t.room();
      const closed = record(guest.c, "closed");
      guest.transport.kill();
      await t.flush();
      expect(guest.c.status).toBe("reconnecting");
      t.refuse.code = code;
      t.clock.advance(100);
      await t.flush();
      expect(guest.c.status).toBe("closed");
      expect(closed).toEqual([{ reason: "outdated", message: `refused: ${code}` }]);
      // No retry is left behind.
      t.refuse.code = null;
      t.clock.advance(10_000);
      await t.flush();
      expect(guest.c.status).toBe("closed");
      // The seat stays for the reloaded page.
      expect(guest.storage.get(`games:seat:toy:${roomCode}`)).toBeTypeOf("string");
    });
  }

  it("still retries after other refusals while reconnecting", async () => {
    const t = setup();
    const { guest } = await t.room();
    guest.transport.kill();
    await t.flush();
    t.refuse.code = "rate-limited";
    t.clock.advance(100);
    await t.flush();
    expect(guest.c.status).toBe("reconnecting");
    t.refuse.code = null;
    t.clock.advance(100);
    await t.flush();
    expect(guest.c.status).toBe("connected");
  });

  describe("after the drain time", () => {
    /** Guest hears the drain time, then loses its link. */
    async function awayDuringDrain() {
      const t = setup();
      const room = await t.room();
      const at = t.clock.now() + HOUR;
      t.hub.drain(at);
      await t.flush();
      expect(room.guest.c.drainAt).toBe(at);
      const closed = record(room.guest.c, "closed");
      room.guest.transport.kill();
      await t.flush();
      expect(room.guest.c.status).toBe("reconnecting");
      return { t, ...room, at, closed };
    }

    it("ends as outdated when the room was closed while the peer was away (room-not-found)", async () => {
      const { t, guest, code, closed } = await awayDuringDrain();
      // Offline at the deadline: the room is closed without this peer hearing a bye.
      t.down.value = true;
      t.clock.advance(HOUR - 100);
      await t.flush();
      expect(guest.c.status).toBe("reconnecting");
      t.down.value = false;
      t.refuse.code = "room-not-found";
      t.clock.advance(200);
      await t.flush();
      expect(guest.c.status).toBe("closed");
      expect(closed).toEqual([{ reason: "outdated", message: "refused: room-not-found" }]);
      expect(guest.storage.get(`games:seat:toy:${code}`)).toBeNull();
    });

    it("ends as outdated on bad-token too", async () => {
      const { t, guest, closed } = await awayDuringDrain();
      t.down.value = true;
      t.clock.advance(HOUR);
      await t.flush();
      t.down.value = false;
      t.refuse.code = "bad-token";
      t.clock.advance(200);
      await t.flush();
      expect(guest.c.status).toBe("closed");
      expect(closed[0]?.reason).toBe("outdated");
    });

    it("ends as outdated when no connection can be made any more (old relay removed)", async () => {
      const { t, guest, closed } = await awayDuringDrain();
      t.down.value = true;
      t.clock.advance(HOUR - 100);
      await t.flush();
      expect(guest.c.status).toBe("reconnecting");
      t.clock.advance(300);
      await t.flush();
      expect(guest.c.status).toBe("closed");
      expect(closed).toHaveLength(1);
      expect(closed[0]?.reason).toBe("outdated");
      // No retry is left behind.
      t.down.value = false;
      t.clock.advance(10_000);
      await t.flush();
      expect(guest.c.status).toBe("closed");
    });

    it("keeps retrying before the deadline, and resume-failed still applies there", async () => {
      const { t, guest, closed } = await awayDuringDrain();
      t.down.value = true;
      t.clock.advance(HOUR / 2);
      await t.flush();
      expect(guest.c.status).toBe("reconnecting");
      t.down.value = false;
      t.refuse.code = "room-not-found";
      t.clock.advance(100);
      await t.flush();
      expect(closed).toEqual([
        { reason: "resume-failed", message: "refused: room-not-found", code: "room-not-found" },
      ]);
    });

    it("changes nothing without a known drain time", async () => {
      const t = setup();
      const { guest } = await t.room();
      guest.transport.kill();
      await t.flush();
      t.down.value = true;
      t.clock.advance(2 * HOUR);
      await t.flush();
      expect(guest.c.status).toBe("reconnecting");
    });
  });

  it("forgets a stale seat when the first resume is refused with room-not-found", async () => {
    const t = setup();
    const { guest, code } = await t.room();
    const key = `games:seat:toy:${code}`;
    const stored = guest.storage.get(key) as string;
    const storage = memoryStorage();
    storage.set(key, stored);
    const again = t.client(storage, "empty");
    const resumed = again.c.resume(code);
    const rejection = expect(resumed).rejects.toMatchObject({ code: "room-not-found" });
    await t.flush();
    await rejection;
    expect(storage.get(key)).toBeNull();
    expect(again.c.hasSeat(code)).toBe(false);
  });

  it("forgets a stale seat when the first resume is refused with bad-token", async () => {
    const t = setup();
    const { code } = await t.room();
    const key = `games:seat:toy:${code}`;
    const storage = memoryStorage();
    storage.set(key, "not-the-token");
    const again = t.client(storage);
    const resumed = again.c.resume(code);
    const rejection = expect(resumed).rejects.toMatchObject({ code: "bad-token" });
    await t.flush();
    await rejection;
    expect(storage.get(key)).toBeNull();
  });

  it("keeps the seat when a first resume fails for a reason that may pass", async () => {
    const t = setup();
    const { guest, code } = await t.room();
    const key = `games:seat:toy:${code}`;
    const storage = memoryStorage();
    storage.set(key, guest.storage.get(key) as string);
    const again = t.client(storage);
    t.refuse.code = "rate-limited";
    const resumed = again.c.resume(code);
    const rejection = expect(resumed).rejects.toMatchObject({ code: "rate-limited" });
    await t.flush();
    await rejection;
    expect(storage.get(key)).toBeTypeOf("string");
  });
});

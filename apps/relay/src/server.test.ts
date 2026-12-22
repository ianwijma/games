import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  memoryStorage,
  RoomClient,
  type RoomEvents,
  type Transport,
  webSocketTransport,
} from "@games/net";
import type { ServerMessage } from "@games/protocol";
import { PACK_PREFIX, PROTOCOL_VERSION } from "@games/protocol";
import { createFakeClock } from "@games/relay-core";
import { afterEach, describe, expect, it } from "vitest";
import { WebSocket } from "ws";
import { type RunningRelay, startRelay } from "./server";
import { waitFor } from "./test-helpers";

let relay: RunningRelay | undefined;
const sockets: WebSocket[] = [];

afterEach(async () => {
  for (const s of sockets.splice(0)) s.terminate();
  await relay?.close();
  relay = undefined;
});

class TestClient {
  messages: ServerMessage[] = [];
  private waiters: (() => void)[] = [];
  constructor(readonly ws: WebSocket) {
    sockets.push(ws);
    ws.on("message", (data) => {
      this.messages.push(JSON.parse(data.toString()));
      for (const w of this.waiters.splice(0)) w();
    });
  }
  static async open(port: number): Promise<TestClient> {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    await new Promise((resolve, reject) => {
      ws.once("open", resolve);
      ws.once("error", reject);
    });
    return new TestClient(ws);
  }
  send(m: unknown) {
    this.ws.send(JSON.stringify(m));
  }
  async next<T extends ServerMessage["t"]>(t: T): Promise<Extract<ServerMessage, { t: T }>> {
    const deadline = Date.now() + 3000;
    for (;;) {
      const i = this.messages.findIndex((m) => m.t === t);
      if (i >= 0) return this.messages.splice(i, 1)[0] as Extract<ServerMessage, { t: T }>;
      if (Date.now() > deadline) throw new Error(`timed out waiting for ${t}`);
      await new Promise<void>((resolve) => {
        this.waiters.push(resolve);
        setTimeout(resolve, 100);
      });
    }
  }
}

/** Opens a socket with extra request headers; resolves "open" or the HTTP status it was refused with. */
function connectWith(port: number, headers: Record<string, string>): Promise<"open" | number> {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers });
  sockets.push(ws);
  return new Promise((resolve) => {
    ws.once("open", () => resolve("open"));
    ws.on("unexpected-response", (_req, res) => resolve(res.statusCode ?? 0));
    ws.on("error", () => {});
  });
}

const base = { v: PROTOCOL_VERSION, game: "test", gameVersion: 1 };

describe("relay server", () => {
  it("migrates the host over real sockets with the committed checkpoint", async () => {
    relay = await startRelay({ port: 0, host: "127.0.0.1" });
    const a = await TestClient.open(relay.port);
    a.send({ t: "create", ...base, mode: "turn", name: "A" });
    const welcomeA = await a.next("welcome");
    expect((await a.next("host")).hostId).toBe(welcomeA.you);

    const b = await TestClient.open(relay.port);
    b.send({ t: "join", ...base, code: welcomeA.room.code, name: "B" });
    const welcomeB = await b.next("welcome");
    expect(welcomeB.room.hostId).toBe(welcomeA.you);

    a.send({ t: "commit", epoch: 1, seq: 1, state: { n: 1 }, out: [{ to: "all", d: "hi" }] });
    expect((await b.next("msg")).d).toBe("hi");

    a.ws.terminate();
    const host = await b.next("host");
    expect(host).toMatchObject({
      hostId: welcomeB.you,
      epoch: 2,
      checkpoint: { seq: 1, state: { n: 1 } },
    });
  });

  it("answers bad frames with bad-message", async () => {
    relay = await startRelay({ port: 0, host: "127.0.0.1" });
    const a = await TestClient.open(relay.port);
    a.ws.send("not json");
    expect((await a.next("error")).code).toBe("bad-message");
    a.ws.send(Buffer.from([1, 2, 3]));
    expect((await a.next("error")).code).toBe("bad-message");
  });

  it("refuses a client that speaks protocol v1 on create, join and resume", async () => {
    relay = await startRelay({ port: 0, host: "127.0.0.1" });
    expect(PROTOCOL_VERSION).toBeGreaterThan(1);
    const host = await TestClient.open(relay.port);
    host.send({ t: "create", ...base, mode: "turn", name: "A" });
    const welcome = await host.next("welcome");
    const old = { ...base, v: 1 };

    const creator = await TestClient.open(relay.port);
    creator.send({ t: "create", ...old, mode: "turn", name: "B" });
    expect((await creator.next("error")).code).toBe("unsupported-version");

    const joiner = await TestClient.open(relay.port);
    joiner.send({ t: "join", ...old, code: welcome.room.code, name: "C" });
    expect((await joiner.next("error")).code).toBe("unsupported-version");

    const resumer = await TestClient.open(relay.port);
    resumer.send({ t: "resume", v: 1, code: welcome.room.code, token: welcome.token });
    expect((await resumer.next("error")).code).toBe("unsupported-version");
  });

  it("writes a packed checkpoint string to the state file and restores it as is", async () => {
    const dir = mkdtempSync(join(tmpdir(), "relay-packed-"));
    const stateFile = join(dir, "state.json");
    try {
      // The relay never looks inside: any string with the prefix is stored and restored untouched.
      const packed = `${PACK_PREFIX}${"QUJD".repeat(60)}==`;
      relay = await startRelay({
        port: 0,
        host: "127.0.0.1",
        stateFile,
        snapshotIntervalMs: 600_000,
      });
      const a = await TestClient.open(relay.port);
      a.send({ t: "create", ...base, mode: "turn", name: "A" });
      const welcome = await a.next("welcome");
      a.send({
        t: "commit",
        epoch: 1,
        seq: 1,
        state: packed,
        out: [{ to: "all", d: packed }],
      });
      expect((await a.next("committed")).seq).toBe(1);
      await relay.close();

      const onDisk = JSON.parse(readFileSync(stateFile, "utf8"));
      expect(onDisk.protocol).toBe(PROTOCOL_VERSION);
      expect(onDisk.rooms[0].checkpoint).toEqual({ seq: 1, state: packed });

      relay = await startRelay({
        port: 0,
        host: "127.0.0.1",
        stateFile,
        snapshotIntervalMs: 600_000,
      });
      // (A restored relay moves the seq up, so a host that missed commits can still commit.)
      expect(relay.hub.snapshot().rooms[0]?.checkpoint?.state).toBe(packed);
      const b = await TestClient.open(relay.port);
      b.send({ t: "resume", v: PROTOCOL_VERSION, code: welcome.room.code, token: welcome.token });
      await b.next("welcome");
      expect((await b.next("host")).checkpoint?.state).toBe(packed);
    } finally {
      await relay?.close({ skipSnapshot: true });
      relay = undefined;
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("rejects disallowed origins, allows listed and missing ones", async () => {
    relay = await startRelay({
      port: 0,
      host: "127.0.0.1",
      allowedOrigins: ["https://games.example"],
    });
    const url = `ws://127.0.0.1:${relay.port}/ws`;
    const bad = new WebSocket(url, { origin: "https://evil.example" });
    sockets.push(bad);
    const status = await new Promise<number>((resolve) => {
      bad.on("unexpected-response", (_req, res) => resolve(res.statusCode ?? 0));
      bad.on("error", () => {});
    });
    expect(status).toBe(403);
    const good = new WebSocket(url, { origin: "https://games.example" });
    sockets.push(good);
    await new Promise((resolve, reject) => {
      good.once("open", resolve);
      good.once("error", reject);
    });
    await TestClient.open(relay.port);
  });

  it("only upgrades on /ws", async () => {
    relay = await startRelay({ port: 0, host: "127.0.0.1" });
    const ws = new WebSocket(`ws://127.0.0.1:${relay.port}/other`);
    sockets.push(ws);
    const status = await new Promise<number>((resolve) => {
      ws.on("unexpected-response", (_req, res) => resolve(res.statusCode ?? 0));
      ws.on("error", () => {});
    });
    expect(status).toBe(404);
  });

  it("caps concurrent connections per IP", async () => {
    relay = await startRelay({ port: 0, host: "127.0.0.1", maxConnectionsPerIp: 1 });
    await TestClient.open(relay.port);
    const second = new WebSocket(`ws://127.0.0.1:${relay.port}/ws`);
    sockets.push(second);
    const status = await new Promise<number>((resolve) => {
      second.on("unexpected-response", (_req, res) => resolve(res.statusCode ?? 0));
      second.on("error", () => {});
    });
    expect(status).toBe(429);
  });

  it("counts the per-IP cap by clientIpHeader when set", async () => {
    relay = await startRelay({
      port: 0,
      host: "127.0.0.1",
      maxConnectionsPerIp: 1,
      clientIpHeader: "CF-Connecting-IP",
      trustProxy: 1,
    });
    // Behind the tunnel every request has the same last X-Forwarded-For entry (cloudflared).
    const via = (ip: string) => ({
      "cf-connecting-ip": ip,
      "x-forwarded-for": `${ip}, 10.42.0.40`,
    });
    expect(await connectWith(relay.port, via("203.0.113.1"))).toBe("open");
    expect(await connectWith(relay.port, via("203.0.113.2"))).toBe("open");
    expect(await connectWith(relay.port, via("203.0.113.1"))).toBe(429);
    // Without the header it falls back to X-Forwarded-For (here: one proxy, the last entry).
    expect(await connectWith(relay.port, { "x-forwarded-for": "10.42.0.41" })).toBe("open");
    expect(await connectWith(relay.port, { "x-forwarded-for": "x, 10.42.0.41" })).toBe(429);
  });

  it("takes the trustProxy-th X-Forwarded-For entry from the right", async () => {
    relay = await startRelay({ port: 0, host: "127.0.0.1", maxConnectionsPerIp: 1, trustProxy: 2 });
    const xff = (value: string) => ({ "x-forwarded-for": value });
    expect(await connectWith(relay.port, xff("203.0.113.1, 10.42.0.40"))).toBe("open");
    expect(await connectWith(relay.port, xff("203.0.113.2, 10.42.0.40"))).toBe("open");
    // A client-supplied entry on the left does not change who it is.
    expect(await connectWith(relay.port, xff("1.2.3.4, 203.0.113.1, 10.42.0.40"))).toBe(429);
    // Fewer entries than proxies: none are trusted, the socket address (127.0.0.1) counts.
    expect(await connectWith(relay.port, xff("10.42.0.40"))).toBe("open");
    expect(await connectWith(relay.port, {})).toBe(429);
  });

  it("uses the socket address by default, ignoring X-Forwarded-For", async () => {
    relay = await startRelay({ port: 0, host: "127.0.0.1", maxConnectionsPerIp: 1 });
    expect(await connectWith(relay.port, { "x-forwarded-for": "203.0.113.1" })).toBe("open");
    expect(await connectWith(relay.port, { "x-forwarded-for": "203.0.113.2" })).toBe(429);
  });

  it("serves /healthz", async () => {
    relay = await startRelay({ port: 0, host: "127.0.0.1" });
    const res = await fetch(`http://127.0.0.1:${relay.port}/healthz`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      rooms: 0,
      peers: 0,
      connected: 0,
      version: null,
      draining: null,
    });
    expect((await fetch(`http://127.0.0.1:${relay.port}/nope`)).status).toBe(404);
  });
});

describe("fixed-owner rooms over real sockets", () => {
  const WAIT = 20_000;
  const clients: RoomClient[] = [];
  afterEach(() => {
    for (const c of clients.splice(0)) c.close();
  });

  const url = (r: RunningRelay) => `ws://127.0.0.1:${r.port}/ws`;
  const rc = (u: string, transport?: Transport, storage = memoryStorage()) => {
    const c = new RoomClient({
      transport: transport ?? webSocketTransport(u),
      mode: "realtime",
      game: "test",
      gameVersion: 1,
      storage,
      reconnect: { minMs: 20, maxMs: 100 },
    });
    clients.push(c);
    return c;
  };
  /** What a client from before the owner fields did: it never saw an `owner` message or the new welcome fields. */
  const legacy = (u: string): Transport => {
    const inner = webSocketTransport(u);
    return {
      open: (h) =>
        inner.open({
          ...h,
          onMessage: (m) => {
            if (m.t === "owner") return;
            if (m.t === "welcome") {
              const { fixedOwner: _f, lateJoin: _l, ...room } = m.room;
              return h.onMessage({ ...m, room });
            }
            h.onMessage(m);
          },
        }),
    };
  };
  const roster = (c: RoomClient) =>
    c.room?.peers.map((p) => ({ id: p.id, name: p.name, canHost: p.canHost }));

  it("create, join, resume, a drop, ownerBack, Loading, ready, and closure with owner-gone", async () => {
    const clock = createFakeClock();
    relay = await startRelay({ port: 0, host: "127.0.0.1", hub: { clock } });
    const u = url(relay);
    const storage = memoryStorage();
    const owner = rc(u, undefined, storage);
    const info = await owner.create({ name: "Ann", fixedOwner: { waitMs: WAIT } });
    const guest = rc(u);
    await guest.join(info.code, { name: "Bob" });
    expect(guest.room?.fixedOwner).toEqual({
      creator: owner.me,
      waitMs: WAIT,
      deadline: null,
      loading: false,
    });
    const events: RoomEvents["owner"][] = [];
    const closed: RoomEvents["closed"][] = [];
    guest.on("owner", (e) => void events.push(e));
    guest.on("closed", (e) => void closed.push(e));
    await waitFor("owner is host", () => owner.isHost);
    owner.commit(1, { n: 1 }, [], "playing");
    owner.close(); // the owner's socket drops, its seat stays
    const deadline = clock.now() + WAIT;
    await waitFor("owner event", () => events.length === 1);
    expect(events[0]).toEqual({ deadline, loading: false, waitMs: WAIT });
    await waitFor("no host", () => guest.room?.hostId === null);

    const back = rc(u, undefined, storage);
    await back.resume(info.code);
    expect(back.room?.fixedOwner?.deadline).toBe(deadline);
    await waitFor("host again", () => back.isHost);
    back.setRoom({ ownerBack: true });
    await waitFor("loading", () => events.length === 2);
    expect(events[1]).toEqual({ deadline: null, loading: true, waitMs: WAIT });
    expect(guest.room?.fixedOwner).toMatchObject({ deadline: null, loading: true });
    back.commit(2, { n: 2 }, [], undefined, "ready");
    await waitFor("ready", () => events.length === 3);
    expect(events[2]).toEqual({ deadline: null, loading: false, waitMs: WAIT });

    back.commit(3, { n: 3 }, [], undefined, "away");
    await waitFor("away", () => events.length === 4);
    clock.advance(WAIT);
    await waitFor("closed", () => closed.length === 1);
    expect(closed[0]).toMatchObject({ reason: "room-closed", why: "owner-gone" });
    expect(guest.hasSeat(info.code)).toBe(false);
    await waitFor("room gone", () => relay?.hub.stats().rooms === 0);
  });

  it("a legacy guest: same roster, no owner events, forgets its token on room-closed", async () => {
    const clock = createFakeClock();
    relay = await startRelay({ port: 0, host: "127.0.0.1", hub: { clock } });
    const u = url(relay);
    const owner = rc(u);
    const info = await owner.create({ name: "Ann", fixedOwner: { waitMs: WAIT } });
    const modern = rc(u);
    await modern.join(info.code, { name: "Bob" });
    const old = rc(u, legacy(u));
    await old.join(info.code, { name: "Cy", canHost: true });
    await waitFor("rosters agree", () => modern.room?.peers.length === 3);
    expect(old.room).not.toHaveProperty("fixedOwner");
    expect(roster(old)).toEqual(roster(modern));
    expect(roster(old)?.map((p) => p.canHost)).toEqual([true, false, false]);
    const closed: RoomEvents["closed"][] = [];
    old.on("closed", (e) => void closed.push(e));

    await waitFor("owner is host", () => owner.isHost);
    owner.commit(1, { n: 1 }, [], "playing", "away");
    await waitFor("modern sees the wait", () => modern.room?.fixedOwner?.deadline != null);
    expect(old.room).not.toHaveProperty("fixedOwner");
    clock.advance(WAIT);
    await waitFor("legacy closed", () => closed.length === 1);
    expect(closed[0]).toMatchObject({ reason: "room-closed", why: "owner-gone" });
    expect(old.hasSeat(info.code)).toBe(false);
  });

  it("a legacy guest sees room-closed when the owner leaves, and its own leave resolves", async () => {
    relay = await startRelay({ port: 0, host: "127.0.0.1" });
    const u = url(relay);
    const owner = rc(u);
    const info = await owner.create({ name: "Ann", fixedOwner: { waitMs: WAIT } });
    const watcher = rc(u, legacy(u));
    await watcher.join(info.code, { name: "W" });
    const leaver = rc(u, legacy(u));
    await leaver.join(info.code, { name: "L" });
    const closed: RoomEvents["closed"][] = [];
    watcher.on("closed", (e) => void closed.push(e));
    const confirmed = leaver.leaveConfirmed();
    owner.leave();
    await confirmed;
    await waitFor("watcher closed", () => closed.length === 1);
    expect(closed[0]).toMatchObject({ reason: "room-closed" });
    expect(watcher.hasSeat(info.code)).toBe(false);
    await waitFor("room gone", () => relay?.hub.stats().rooms === 0);
  });

  it("a room without the opt-ins ignores the owner fields over a socket", async () => {
    relay = await startRelay({ port: 0, host: "127.0.0.1" });
    const u = url(relay);
    const a = rc(u);
    const info = await a.create({ name: "A" });
    const b = rc(u);
    await b.join(info.code, { name: "B" });
    const owners: unknown[] = [];
    const errors: unknown[] = [];
    b.on("owner", (e) => void owners.push(e));
    a.on("error", (e) => void errors.push(e));
    await waitFor("host", () => a.isHost);
    a.commit(1, { n: 1 }, [], "playing", "away");
    a.setRoom({ ownerBack: true, ownerWaitMs: WAIT });
    a.commit(2, { n: 2 }, [], undefined, "ready");
    await waitFor(
      "both commits stored",
      () => relay?.hub.snapshot().rooms[0]?.checkpoint?.seq === 2,
    );
    expect(owners).toEqual([]);
    expect(errors).toEqual([]);
    expect(a.room).not.toHaveProperty("fixedOwner");
    expect(relay.hub.snapshot().rooms[0]).not.toHaveProperty("fixedOwner");
  });
});

describe("relay hardening", () => {
  it("survives deeply nested JSON", async () => {
    relay = await startRelay({ port: 0 });
    const c = await TestClient.open(relay.port);
    const deep = `${"[".repeat(50_000)}${"]".repeat(50_000)}`;
    c.ws.send(
      `{"t":"create","v":${PROTOCOL_VERSION},"game":"x","gameVersion":1,"mode":"turn","name":"a","meta":${deep}}`,
    );
    expect((await c.next("error")).code).toBe("bad-message");
    const res = await fetch(`http://127.0.0.1:${relay.port}/healthz`);
    expect(res.status).toBe(200);
  });

  it("releases the per-IP slot when a handshake is aborted", async () => {
    relay = await startRelay({ port: 0, maxConnectionsPerIp: 1 });
    const { connect } = await import("node:net");
    for (let i = 0; i < 3; i++) {
      await new Promise<void>((resolve) => {
        const raw = connect(relay?.port ?? 0, "127.0.0.1", () => {
          // No Sec-WebSocket-Key: `ws` aborts this without calling the upgrade callback.
          raw.write(
            "GET /ws HTTP/1.1\r\nHost: x\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n",
          );
        });
        raw.on("close", () => resolve());
        raw.on("data", () => raw.destroy());
      });
    }
    await new Promise((r) => setTimeout(r, 20));
    const c = await TestClient.open(relay.port);
    c.send({ t: "ping", n: 1 });
    expect((await c.next("error")).code).toBe("bad-message");
  });
});

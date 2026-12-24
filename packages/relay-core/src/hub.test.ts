import type { ClientMessage, ServerMessage } from "@games/protocol";
import { CODE_ALPHABET, CODE_LENGTH, LIMITS, PROTOCOL_VERSION } from "@games/protocol";
import { describe, expect, it } from "vitest";
import { type Clock, createFakeClock } from "./clock";
import { type Connection, Hub, type HubOptions, type Session, WATCHDOG_MS } from "./hub";

class FakeConn implements Connection {
  sent: ServerMessage[] = [];
  closed = false;
  bufferedAmount = 0;
  send(m: ServerMessage) {
    this.sent.push(structuredClone(m));
  }
  close() {
    this.closed = true;
  }
  of<T extends ServerMessage["t"]>(t: T) {
    return this.sent.filter((m): m is Extract<ServerMessage, { t: T }> => m.t === t);
  }
  last() {
    return this.sent[this.sent.length - 1];
  }
  clear() {
    this.sent = [];
  }
}

function setup(options: HubOptions = {}) {
  const clock = createFakeClock();
  // Deterministic but varied bytes.
  let counter = 1;
  const randomBytes = (n: number) => {
    const out = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      counter = (counter * 1103515245 + 12345) >>> 0;
      out[i] = (counter >>> 16) & 0xff;
    }
    return out;
  };
  const hub = new Hub({ clock, randomBytes, ...options });
  return { clock, hub };
}

interface Client {
  conn: FakeConn;
  session: Session;
  id: string;
  token: string;
  code: string;
  send(m: unknown): void;
}

function client(hub: Hub): Client {
  const conn = new FakeConn();
  const session = hub.connect(conn);
  const c: Client = {
    conn,
    session,
    id: "",
    token: "",
    code: "",
    send: (m) => session.receive(m),
  };
  return c;
}

const base = { v: PROTOCOL_VERSION, game: "ono", gameVersion: 1 };

function learn(c: Client) {
  const w = c.conn.of("welcome").at(-1);
  if (w) {
    c.id = w.you;
    c.token = w.token;
    c.code = w.room.code;
  }
}

function create(hub: Hub, extra: Record<string, unknown> = {}, name = "host"): Client {
  const c = client(hub);
  c.send({ t: "create", ...base, mode: "turn", name, ...extra });
  learn(c);
  return c;
}

function join(hub: Hub, code: string, name = "p", extra: Record<string, unknown> = {}): Client {
  const c = client(hub);
  c.send({ t: "join", ...base, code, name, ...extra });
  learn(c);
  return c;
}

const err = (c: Client) => c.conn.of("error").at(-1)?.code;
const epochOf = (c: Client) => c.conn.of("host").at(-1)?.epoch ?? 0;

describe("1. intake and validation", () => {
  it("bad message before join errors and closes", () => {
    const { hub } = setup();
    const c = client(hub);
    c.send({ t: "ping", n: 1 });
    expect(err(c)).toBe("bad-message");
    expect(c.conn.closed).toBe(true);
  });

  it("garbage before join closes; failed create/join/resume also closes", () => {
    const { hub } = setup();
    const a = client(hub);
    a.send("nope");
    expect(a.conn.closed).toBe(true);
    const b = client(hub);
    b.send({ t: "join", ...base, code: "ABCDEF", name: "x" });
    expect(err(b)).toBe("room-not-found");
    expect(b.conn.closed).toBe(true);
    const c = client(hub);
    c.send({ t: "resume", v: PROTOCOL_VERSION, code: "ABCDEF", token: "x" });
    expect(err(c)).toBe("room-not-found");
    expect(c.conn.closed).toBe(true);
  });

  it("after join errors keep the connection open; second create/join/resume is bad-message", () => {
    const { hub } = setup();
    const h = create(hub);
    h.send({ t: "nonsense" });
    expect(err(h)).toBe("bad-message");
    h.send({ t: "create", ...base, mode: "turn", name: "x" });
    expect(err(h)).toBe("bad-message");
    h.send({ t: "join", ...base, code: h.code, name: "x" });
    h.send({ t: "resume", v: PROTOCOL_VERSION, code: h.code, token: h.token });
    expect(h.conn.of("error")).toHaveLength(4);
    expect(h.conn.closed).toBe(false);
    expect(hub.stats().peers).toBe(1);
  });
});

describe("2. version", () => {
  it("rejects a different protocol version on create, join and resume", () => {
    const { hub } = setup();
    const h = create(hub);
    const a = client(hub);
    const old = PROTOCOL_VERSION - 1;
    a.send({ t: "create", ...base, v: old, mode: "turn", name: "x" });
    expect(err(a)).toBe("unsupported-version");
    const b = client(hub);
    b.send({ t: "join", ...base, v: old, code: h.code, name: "x" });
    expect(err(b)).toBe("unsupported-version");
    const c = client(hub);
    c.send({ t: "resume", v: old, code: h.code, token: h.token });
    expect(err(c)).toBe("unsupported-version");
  });
});

describe("3. create", () => {
  it("welcomes then elects the creator with epoch 1 and null checkpoint", () => {
    const { hub, clock } = setup();
    const h = create(hub, { maxPeers: 4, meta: { a: 1 } });
    const [welcome, host] = h.conn.sent;
    expect(welcome).toMatchObject({ t: "welcome", you: h.id, now: clock.now() });
    if (welcome?.t !== "welcome") throw new Error();
    expect(welcome.room).toMatchObject({
      hostId: null,
      epoch: 0,
      maxPeers: 4,
      mode: "turn",
      locked: false,
    });
    expect(welcome.room.peers).toHaveLength(1);
    expect(welcome.room.peers[0]?.meta).toEqual({ a: 1 });
    expect(welcome.token).toMatch(/^[0-9a-f]{64}$/);
    expect(h.id).toMatch(/^p[0-9a-z]{10}$/);
    expect(h.code).toHaveLength(CODE_LENGTH);
    for (const ch of h.code) expect(CODE_ALPHABET).toContain(ch);
    expect(host).toEqual({ t: "host", hostId: h.id, epoch: 1, checkpoint: null });
  });

  it("enforces allowedGames and maxRooms", () => {
    const { hub } = setup({ allowedGames: ["chess"], maxRooms: 1 });
    const a = client(hub);
    a.send({ t: "create", ...base, mode: "turn", name: "x" });
    expect(err(a)).toBe("game-mismatch");
    expect(a.conn.closed).toBe(true);
    const b = client(hub);
    b.send({ t: "create", ...base, game: "chess", mode: "turn", name: "x" });
    expect(b.conn.of("welcome")).toHaveLength(1);
    const c = client(hub);
    c.send({ t: "create", ...base, game: "chess", mode: "turn", name: "x" });
    expect(err(c)).toBe("server-full");
  });

  it("clamps maxPeers and defaults it", () => {
    const { hub } = setup({ defaultMaxPeers: 5 });
    const a = create(hub, { maxPeers: 1000 });
    const b = create(hub, { maxPeers: 0 });
    const c = create(hub);
    expect(a.conn.of("welcome")[0]?.room.maxPeers).toBe(LIMITS.maxPeersPerRoom);
    expect(b.conn.of("welcome")[0]?.room.maxPeers).toBe(1);
    expect(c.conn.of("welcome")[0]?.room.maxPeers).toBe(5);
  });

  it("generates unique codes and skips colliding ones", () => {
    // randomBytes that first yields a code already in use, then different ones.
    const clock = createFakeClock();
    const seq: number[][] = [];
    let call = 0;
    const randomBytes = (n: number) => {
      call++;
      const out = new Uint8Array(n);
      // Calls: room1 code, room1 peer id, room1 token, room2 code (collides), ...
      out.fill(call <= 4 ? 0 : call);
      seq.push([call]);
      return out;
    };
    const hub = new Hub({ clock, randomBytes });
    const a = create(hub);
    const b = create(hub);
    expect(a.code).not.toBe(b.code);
    expect(hub.stats().rooms).toBe(2);
  });

  it("rejection-samples: bytes at or above the bias limit are skipped", () => {
    const clock = createFakeClock();
    let call = 0;
    const hub = new Hub({
      clock,
      randomBytes: (n) => {
        call++;
        const out = new Uint8Array(n);
        // First call is the code: 255 (rejected) except the final two bytes of each pair are 1.
        for (let i = 0; i < n; i++) out[i] = call === 1 ? (i % 2 === 0 ? 255 : 1) : 7;
        return out;
      },
    });
    const h = create(hub);
    expect(h.code).toBe(CODE_ALPHABET[1]?.repeat(CODE_LENGTH));
  });
});

describe("4. join", () => {
  it("welcomes the joiner and notifies others, no election change", () => {
    const { hub } = setup();
    const h = create(hub);
    h.conn.clear();
    const p = join(hub, `${h.code.slice(0, 3)}-${h.code.slice(3).toLowerCase()}`, "pat");
    const w = p.conn.of("welcome")[0];
    expect(w?.room.peers.map((x) => x.id)).toEqual([h.id, p.id]);
    expect(w?.room.hostId).toBe(h.id);
    expect(h.conn.sent).toHaveLength(1);
    expect(h.conn.sent[0]).toMatchObject({
      t: "peer",
      ev: "join",
      peer: { id: p.id, name: "pat", connected: true },
    });
    expect(p.conn.of("peer")).toHaveLength(0);
    expect(p.conn.of("host")).toHaveLength(0);
  });

  it("rejects unknown room, mismatches, locked and full", () => {
    const { hub } = setup();
    const h = create(hub, { maxPeers: 2 });
    const tryJoin = (m: Record<string, unknown>) => {
      const c = client(hub);
      c.send({ t: "join", ...base, code: h.code, name: "x", ...m });
      return c;
    };
    expect(err(tryJoin({ code: "zzzzzz" }))).toBe("room-not-found");
    expect(err(tryJoin({ code: "bad" }))).toBe("room-not-found");
    expect(err(tryJoin({ game: "other" }))).toBe("game-mismatch");
    expect(err(tryJoin({ gameVersion: 2 }))).toBe("game-mismatch");
    h.send({ t: "room", epoch: 1, locked: true });
    const locked = tryJoin({});
    expect(err(locked)).toBe("room-locked");
    expect(locked.conn.closed).toBe(true);
    h.send({ t: "room", epoch: 1, locked: false });
    expect(tryJoin({}).conn.of("welcome")).toHaveLength(1);
    expect(err(tryJoin({}))).toBe("room-full");
  });

  it("counts disconnected seats toward capacity", () => {
    const { hub } = setup();
    const h = create(hub, { maxPeers: 2 });
    const p = join(hub, h.code);
    p.session.disconnected();
    const c = client(hub);
    c.send({ t: "join", ...base, code: h.code, name: "x" });
    expect(err(c)).toBe("room-full");
  });

  it("elects a host if the room has none", () => {
    const { hub, clock } = setup();
    const h = create(hub);
    h.session.disconnected();
    expect(hub.stats().connected).toBe(0);
    clock.advance(10);
    const p = join(hub, h.code);
    expect(p.conn.of("host").at(-1)).toMatchObject({ hostId: p.id, epoch: 3, checkpoint: null });
  });
});

describe("5. resume", () => {
  it("unknown room and bad token", () => {
    const { hub } = setup();
    const h = create(hub);
    const a = client(hub);
    a.send({ t: "resume", v: PROTOCOL_VERSION, code: "ABCDEF", token: h.token });
    expect(err(a)).toBe("room-not-found");
    const b = client(hub);
    b.send({ t: "resume", v: PROTOCOL_VERSION, code: h.code, token: "nope" });
    expect(err(b)).toBe("bad-token");
    expect(b.conn.closed).toBe(true);
  });

  it("restores a dropped seat with the same id and token", () => {
    const { hub } = setup();
    const h = create(hub);
    const p = join(hub, h.code);
    p.session.disconnected();
    h.conn.clear();
    const p2 = client(hub);
    p2.send({ t: "resume", v: PROTOCOL_VERSION, code: h.code, token: p.token });
    const w = p2.conn.of("welcome")[0];
    expect(w).toMatchObject({ you: p.id, token: p.token });
    expect(w?.room.peers.find((x) => x.id === p.id)?.connected).toBe(true);
    expect(h.conn.sent[0]).toMatchObject({
      t: "peer",
      ev: "resume",
      peer: { id: p.id, connected: true },
    });
    // Resuming does not displace the connected host.
    expect(p2.conn.of("host")).toHaveLength(0);
  });

  it("replaces a live connection; the old one's disconnected() is a no-op", () => {
    const { hub } = setup();
    const h = create(hub);
    const p = join(hub, h.code);
    h.conn.clear();
    const p2 = client(hub);
    p2.send({ t: "resume", v: PROTOCOL_VERSION, code: h.code, token: p.token });
    expect(p.conn.of("bye")[0]).toEqual({ t: "bye", reason: "replaced" });
    expect(p.conn.closed).toBe(true);
    h.conn.clear();
    p.session.disconnected();
    expect(h.conn.sent).toHaveLength(0);
    expect(hub.stats().connected).toBe(2);
  });

  it("elects when the room has no host", () => {
    const { hub } = setup();
    const h = create(hub);
    h.session.disconnected();
    const h2 = client(hub);
    h2.send({ t: "resume", v: PROTOCOL_VERSION, code: h.code, token: h.token });
    expect(h2.conn.of("host").at(-1)).toMatchObject({ hostId: h.id, epoch: 3 });
  });
});

describe("6. disconnect and empty rooms", () => {
  it("marks dropped, notifies others, migrates the host, keeps seat", () => {
    const { hub } = setup();
    const h = create(hub);
    const p = join(hub, h.code);
    p.conn.clear();
    h.session.disconnected();
    expect(p.conn.sent[0]).toMatchObject({
      t: "peer",
      ev: "drop",
      peer: { id: h.id, connected: false },
    });
    expect(p.conn.sent[1]).toMatchObject({ t: "host", hostId: p.id, epoch: 2, checkpoint: null });
    expect(hub.stats()).toEqual({ rooms: 1, peers: 2, connected: 1, draining: null });
    h.session.disconnected();
    expect(p.conn.sent).toHaveLength(2);
  });

  it("deletes the room after the ttl, with alarms; cancelled on resume", () => {
    const { hub, clock } = setup({ emptyRoomTtlMs: 1000 });
    const h = create(hub);
    h.send({ t: "alarm", epoch: 1, id: "a", at: clock.now() + 10_000 });
    h.session.disconnected();
    clock.advance(999);
    expect(hub.stats().rooms).toBe(1);
    const h2 = client(hub);
    h2.send({ t: "resume", v: PROTOCOL_VERSION, code: h.code, token: h.token });
    clock.advance(5000);
    expect(hub.stats().rooms).toBe(1);
    h2.session.disconnected();
    clock.advance(1000);
    expect(hub.stats().rooms).toBe(0);
    expect(clock.pendingTimers()).toBe(0);
    const c = client(hub);
    c.send({ t: "resume", v: PROTOCOL_VERSION, code: h.code, token: h.token });
    expect(err(c)).toBe("room-not-found");
  });
});

describe("7. leave", () => {
  it("removes the seat, says bye, notifies others, migrates", () => {
    const { hub } = setup();
    const h = create(hub);
    const p = join(hub, h.code);
    p.conn.clear();
    h.send({ t: "leave" });
    expect(h.conn.of("bye")[0]).toEqual({ t: "bye", reason: "left" });
    expect(h.conn.closed).toBe(true);
    expect(p.conn.sent[0]).toMatchObject({ t: "peer", ev: "leave", peer: { id: h.id } });
    expect(p.conn.sent[1]).toMatchObject({ t: "host", hostId: p.id });
    expect(hub.stats().peers).toBe(1);
    // Token is dead.
    const c = client(hub);
    c.send({ t: "resume", v: PROTOCOL_VERSION, code: h.code, token: h.token });
    expect(err(c)).toBe("bad-token");
    h.session.disconnected();
    expect(p.conn.sent).toHaveLength(2);
  });

  it("deletes a room with zero seats immediately", () => {
    const { hub, clock } = setup();
    const h = create(hub);
    h.send({ t: "alarm", epoch: 1, id: "a", at: clock.now() + 1000 });
    h.send({ t: "leave" });
    expect(hub.stats().rooms).toBe(0);
    expect(clock.pendingTimers()).toBe(0);
  });

  it("starts the empty timer when only disconnected seats remain", () => {
    const { hub, clock } = setup({ emptyRoomTtlMs: 100 });
    const h = create(hub);
    const p = join(hub, h.code);
    p.session.disconnected();
    h.send({ t: "leave" });
    expect(hub.stats().rooms).toBe(1);
    clock.advance(100);
    expect(hub.stats().rooms).toBe(0);
  });
});

describe("8. host election", () => {
  it("orders by joinedAt then insertion, and skips canHost=false", () => {
    const { hub, clock } = setup();
    const h = create(hub);
    const phone = join(hub, h.code, "phone", { canHost: false });
    const a = join(hub, h.code, "a");
    clock.advance(5);
    const b = join(hub, h.code, "b");
    h.session.disconnected();
    expect(a.conn.of("host").at(-1)).toMatchObject({ hostId: a.id, epoch: 2 });
    expect(phone.conn.of("host").at(-1)).toEqual({ t: "host", hostId: a.id, epoch: 2 });
    expect(b.conn.of("host").at(-1)?.checkpoint).toBeUndefined();
  });

  it("insertion order breaks joinedAt ties", () => {
    const { hub } = setup();
    const h = create(hub);
    const a = join(hub, h.code);
    join(hub, h.code);
    h.session.disconnected();
    expect(a.conn.of("host").at(-1)?.hostId).toBe(a.id);
  });

  it("with no candidates the host becomes null and epoch still increments", () => {
    const { hub } = setup();
    const h = create(hub);
    const phone = join(hub, h.code, "phone", { canHost: false });
    h.session.disconnected();
    expect(phone.conn.of("host").at(-1)).toEqual({ t: "host", hostId: null, epoch: 2 });
  });

  it("a connected host is never displaced by an earlier-joined peer returning", () => {
    const { hub } = setup();
    const h = create(hub);
    const p = join(hub, h.code);
    h.session.disconnected();
    const h2 = client(hub);
    h2.send({ t: "resume", v: PROTOCOL_VERSION, code: h.code, token: h.token });
    expect(h2.conn.of("host")).toHaveLength(0);
    expect(epochOf(p)).toBe(2);
    expect(hub.stats().connected).toBe(2);
    // p is still host: its commit works at epoch 2.
    p.send({ t: "commit", epoch: 2, seq: 0, state: 1, out: [] });
    expect(p.conn.of("error")).toHaveLength(0);
  });
});

describe("9. send", () => {
  function trio() {
    const s = setup();
    const h = create(s.hub);
    const a = join(s.hub, h.code, "a");
    const b = join(s.hub, h.code, "b");
    for (const c of [h, a, b]) c.conn.clear();
    return { ...s, h, a, b };
  }

  it("non-host may only send to host", () => {
    const { a, h, b } = trio();
    a.send({ t: "send", to: "host", d: { x: 1 } });
    expect(h.conn.sent).toEqual([{ t: "msg", from: a.id, ch: "reliable", d: { x: 1 } }]);
    a.send({ t: "send", to: "all", d: 1 });
    a.send({ t: "send", to: b.id, d: 1 });
    a.send({ t: "send", to: [b.id], d: 1 });
    expect(a.conn.of("error").map((e) => e.code)).toEqual(["not-host", "not-host", "not-host"]);
    expect(b.conn.sent).toHaveLength(0);
  });

  it("drops silently when there is no host", () => {
    const { hub } = setup();
    const h = create(hub);
    const phone = join(hub, h.code, "phone", { canHost: false });
    h.session.disconnected();
    phone.conn.clear();
    phone.send({ t: "send", to: "host", d: 1 });
    expect(phone.conn.sent).toHaveLength(0);
  });

  it("host: all excludes self, ids, lists, host-to-self, unknown skipped", () => {
    const { h, a, b } = trio();
    h.send({ t: "send", to: "all", d: "x" });
    expect(a.conn.sent).toEqual([{ t: "msg", from: h.id, ch: "reliable", d: "x" }]);
    expect(b.conn.sent).toHaveLength(1);
    expect(h.conn.sent).toHaveLength(0);
    h.send({ t: "send", to: a.id, d: "y" });
    expect(a.conn.sent).toHaveLength(2);
    expect(b.conn.sent).toHaveLength(1);
    h.send({ t: "send", to: [a.id, b.id, "pnone", a.id], d: "z" });
    expect(a.conn.sent).toHaveLength(3);
    expect(b.conn.sent).toHaveLength(2);
    h.send({ t: "send", to: "host", d: "me" });
    expect(h.conn.sent).toEqual([{ t: "msg", from: h.id, ch: "reliable", d: "me" }]);
    expect(h.conn.of("error")).toHaveLength(0);
  });

  it("skips disconnected recipients", () => {
    const { h, a } = trio();
    a.session.disconnected();
    h.conn.clear();
    h.send({ t: "send", to: a.id, d: 1 });
    expect(a.conn.sent).toHaveLength(0);
    expect(h.conn.of("error")).toHaveLength(0);
  });

  it("volatile skips backed-up recipients; reliable does not", () => {
    const { h, a, b } = trio();
    a.conn.bufferedAmount = 64 * 1024 + 1;
    h.send({ t: "send", to: "all", ch: "volatile", d: 1 });
    expect(a.conn.sent).toHaveLength(0);
    expect(b.conn.sent).toEqual([{ t: "msg", from: h.id, ch: "volatile", d: 1 }]);
    h.send({ t: "send", to: "all", ch: "reliable", d: 2 });
    expect(a.conn.sent).toHaveLength(1);
    a.conn.bufferedAmount = 64 * 1024;
    h.send({ t: "send", to: "all", ch: "volatile", d: 3 });
    expect(a.conn.sent).toHaveLength(2);
  });
});

describe("10. host-only guards", () => {
  const msgs: ClientMessage[] = [
    { t: "commit", epoch: 1, seq: 0, state: 1, out: [] },
    { t: "alarm", epoch: 1, id: "a", at: null },
    { t: "room", epoch: 1, locked: true },
    { t: "kick", epoch: 1, peer: "x" },
    { t: "handoff", epoch: 1 },
  ];

  it("non-host gets not-host, wrong epoch gets stale-epoch", () => {
    const { hub } = setup();
    const h = create(hub);
    const a = join(hub, h.code);
    for (const m of msgs) {
      a.send(m);
      expect(err(a)).toBe("not-host");
      h.send({ ...m, epoch: 99 });
      expect(err(h)).toBe("stale-epoch");
    }
    expect(a.conn.of("error")).toHaveLength(msgs.length);
    expect(h.conn.of("error")).toHaveLength(msgs.length);
  });

  it("zombie ex-host cannot commit after migration, even after resuming elsewhere", () => {
    const { hub } = setup();
    const h = create(hub);
    const a = join(hub, h.code);
    h.send({ t: "commit", epoch: 1, seq: 1, state: "good", out: [] });
    h.session.disconnected();
    h.conn.clear();
    h.send({ t: "commit", epoch: 1, seq: 2, state: "evil", out: [{ to: "all", d: "evil" }] });
    expect(err(h)).toBe("not-host");
    a.conn.clear();
    // Checkpoint unchanged: hand over to a third peer and look at it.
    const c = join(hub, h.code, "c");
    a.send({ t: "handoff", epoch: 2, to: c.id });
    expect(c.conn.of("host").at(-1)?.checkpoint).toEqual({ seq: 1, state: "good" });
    expect(a.conn.of("msg")).toHaveLength(0);
    // Ex-host resumes on a new socket and becomes the host again; the zombie stays dead.
    const h2 = client(hub);
    h2.send({ t: "resume", v: PROTOCOL_VERSION, code: h.code, token: h.token });
    c.send({ t: "handoff", epoch: 3, to: h.id });
    expect(h2.conn.of("host").at(-1)?.hostId).toBe(h.id);
    h.conn.clear();
    h.send({ t: "commit", epoch: 4, seq: 5, state: "zombie", out: [] });
    expect(err(h)).toBe("not-host");
  });
});

describe("11. commit", () => {
  it("stores the checkpoint then delivers out; all excludes host", () => {
    const { hub } = setup();
    const h = create(hub);
    const a = join(hub, h.code);
    const b = join(hub, h.code);
    for (const c of [h, a, b]) c.conn.clear();
    h.send({
      t: "commit",
      epoch: 1,
      seq: 3,
      state: { s: 1 },
      out: [
        { to: "all", d: "A" },
        { to: [a.id, h.id], d: "B" },
        { to: b.id, d: "C" },
      ],
    });
    expect(a.conn.of("msg").map((m) => m.d)).toEqual(["A", "B"]);
    expect(b.conn.of("msg").map((m) => m.d)).toEqual(["A", "C"]);
    expect(h.conn.of("msg").map((m) => m.d)).toEqual(["B"]);
    expect(a.conn.of("msg")[0]).toMatchObject({ from: h.id, ch: "reliable" });
    h.session.disconnected();
    expect(a.conn.of("host").at(-1)?.checkpoint).toEqual({ seq: 3, state: { s: 1 } });
  });

  it("requires increasing seq (>= 0 for the first)", () => {
    const { hub } = setup();
    const h = create(hub);
    h.send({ t: "commit", epoch: 1, seq: -1, state: 1, out: [] });
    expect(err(h)).toBe("bad-message");
    h.send({ t: "commit", epoch: 1, seq: 0, state: 1, out: [] });
    h.send({ t: "commit", epoch: 1, seq: 0, state: 2, out: [{ to: "all", d: 1 }] });
    expect(h.conn.of("error").map((e) => e.code)).toEqual(["bad-message", "bad-message"]);
    h.send({ t: "commit", epoch: 1, seq: 1, state: 3, out: [] });
    expect(h.conn.of("error")).toHaveLength(2);
  });

  it("a malformed commit that still has a number `seq` is refused with that seq; other bad messages name none", () => {
    const { hub } = setup();
    const h = create(hub);
    h.send({ t: "commit", epoch: "one", seq: 4, state: 1, out: [] });
    expect(h.conn.of("error").at(-1)).toMatchObject({ code: "bad-message", seq: 4 });
    h.send({ t: "commit", epoch: 1, seq: "x", state: 1, out: [] });
    expect(h.conn.of("error").at(-1)?.code).toBe("bad-message");
    expect(h.conn.of("error").at(-1)).not.toHaveProperty("seq");
    h.send({ t: "ping" });
    expect(h.conn.of("error").at(-1)).not.toHaveProperty("seq");
    h.send({ t: "alarm", epoch: "one", seq: 9 });
    expect(h.conn.of("error").at(-1)).not.toHaveProperty("seq");
  });

  it("a rejected commit delivers nothing and leaves the checkpoint alone", () => {
    const { hub } = setup();
    const h = create(hub);
    const a = join(hub, h.code);
    h.send({ t: "commit", epoch: 1, seq: 5, state: "keep", out: [] });
    a.conn.clear();
    h.send({ t: "commit", epoch: 1, seq: 4, state: "bad", out: [{ to: "all", d: 1 }] });
    expect(a.conn.sent).toHaveLength(0);
    h.session.disconnected();
    expect(a.conn.of("host").at(-1)?.checkpoint).toEqual({ seq: 5, state: "keep" });
  });
});

describe("12. alarms", () => {
  it("fires to the host once, cancel and replace work", () => {
    const { hub, clock } = setup();
    const h = create(hub);
    const now = clock.now();
    h.conn.clear();
    h.send({ t: "alarm", epoch: 1, id: "a", at: now + 100 });
    h.send({ t: "alarm", epoch: 1, id: "b", at: now + 100 });
    h.send({ t: "alarm", epoch: 1, id: "c", at: now + 100 });
    h.send({ t: "alarm", epoch: 1, id: "b", at: null });
    h.send({ t: "alarm", epoch: 1, id: "c", at: now + 500 });
    clock.advance(100);
    expect(h.conn.of("alarm")).toEqual([{ t: "alarm", id: "a" }]);
    clock.advance(1000);
    expect(h.conn.of("alarm").map((m) => m.id)).toEqual(["a", "c"]);
  });

  it("past times fire immediately on the next tick", () => {
    const { hub, clock } = setup();
    const h = create(hub);
    h.send({ t: "alarm", epoch: 1, id: "a", at: 0 });
    clock.advance(0);
    expect(h.conn.of("alarm")).toHaveLength(1);
  });

  it("limits distinct ids but allows replacing", () => {
    const { hub, clock } = setup();
    const h = create(hub);
    for (let i = 0; i < LIMITS.maxAlarmsPerRoom; i++) {
      h.send({ t: "alarm", epoch: 1, id: `a${i}`, at: clock.now() + 1000 });
    }
    expect(h.conn.of("error")).toHaveLength(0);
    h.send({ t: "alarm", epoch: 1, id: "a0", at: clock.now() + 2000 });
    expect(h.conn.of("error")).toHaveLength(0);
    h.send({ t: "alarm", epoch: 1, id: "extra", at: clock.now() + 1000 });
    expect(err(h)).toBe("bad-message");
  });

  it("goes to the new host after migration", () => {
    const { hub, clock } = setup();
    const h = create(hub);
    const a = join(hub, h.code);
    h.send({ t: "alarm", epoch: 1, id: "x", at: clock.now() + 100 });
    h.session.disconnected();
    a.conn.clear();
    clock.advance(100);
    expect(a.conn.sent).toEqual([{ t: "alarm", id: "x" }]);
  });

  it("is held while there is no host and delivered after the next host message", () => {
    const { hub, clock } = setup();
    const h = create(hub);
    h.send({ t: "alarm", epoch: 1, id: "x", at: clock.now() + 100 });
    h.session.disconnected();
    clock.advance(200);
    const p = join(hub, h.code);
    const kinds = p.conn.sent.map((m) => m.t);
    expect(kinds).toEqual(["welcome", "host", "alarm"]);
  });

  it("a cancelled due alarm is not delivered later", () => {
    const { hub, clock } = setup();
    const h = create(hub);
    h.send({ t: "alarm", epoch: 1, id: "x", at: clock.now() + 100 });
    h.session.disconnected();
    clock.advance(200);
    const h2 = client(hub);
    h2.send({ t: "resume", v: PROTOCOL_VERSION, code: h.code, token: h.token });
    expect(h2.conn.of("alarm")).toEqual([{ t: "alarm", id: "x" }]);
  });
});

describe("13. room settings", () => {
  it("updates and broadcasts to everyone including host; clamps maxPeers", () => {
    const { hub } = setup();
    const h = create(hub);
    const a = join(hub, h.code);
    join(hub, h.code);
    h.conn.clear();
    a.conn.clear();
    h.send({ t: "room", epoch: 1, locked: true, maxPeers: 1 });
    expect(h.conn.sent).toEqual([{ t: "room", locked: true, maxPeers: 3 }]);
    expect(a.conn.sent).toEqual([{ t: "room", locked: true, maxPeers: 3 }]);
    h.send({ t: "room", epoch: 1, maxPeers: 500 });
    expect(h.conn.last()).toEqual({ t: "room", locked: true, maxPeers: LIMITS.maxPeersPerRoom });
    h.send({ t: "room", epoch: 1, locked: false });
    expect(h.conn.last()).toEqual({ t: "room", locked: false, maxPeers: LIMITS.maxPeersPerRoom });
  });

  it("resuming peers can still enter a locked room", () => {
    const { hub } = setup();
    const h = create(hub);
    const a = join(hub, h.code);
    h.send({ t: "room", epoch: 1, locked: true });
    a.session.disconnected();
    const a2 = client(hub);
    a2.send({ t: "resume", v: PROTOCOL_VERSION, code: h.code, token: a.token });
    expect(a2.conn.of("welcome")).toHaveLength(1);
  });
});

describe("14. kick", () => {
  it("removes the seat, byes the target, tells others, invalidates token", () => {
    const { hub } = setup();
    const h = create(hub);
    const a = join(hub, h.code);
    const b = join(hub, h.code);
    for (const c of [h, a, b]) c.conn.clear();
    h.send({ t: "kick", epoch: 1, peer: a.id, reason: "afk" });
    expect(a.conn.of("bye")).toEqual([{ t: "bye", reason: "kicked", message: "afk" }]);
    expect(a.conn.closed).toBe(true);
    expect(b.conn.sent[0]).toMatchObject({ t: "peer", ev: "kick", peer: { id: a.id } });
    expect(h.conn.sent[0]).toMatchObject({ t: "peer", ev: "kick" });
    expect(hub.stats().peers).toBe(2);
    const c = client(hub);
    c.send({ t: "resume", v: PROTOCOL_VERSION, code: h.code, token: a.token });
    expect(err(c)).toBe("bad-token");
    a.session.disconnected();
    expect(b.conn.sent).toHaveLength(1);
  });

  it("kicks a disconnected peer without bye, and rejects unknown/self", () => {
    const { hub } = setup();
    const h = create(hub);
    const a = join(hub, h.code);
    a.session.disconnected();
    a.conn.clear();
    h.send({ t: "kick", epoch: 1, peer: a.id });
    expect(a.conn.sent).toHaveLength(0);
    h.send({ t: "kick", epoch: 1, peer: "pnone" });
    h.send({ t: "kick", epoch: 1, peer: h.id });
    expect(h.conn.of("error").map((e) => e.code)).toEqual(["bad-message", "bad-message"]);
  });
});

describe("15. handoff", () => {
  it("to a specific peer", () => {
    const { hub } = setup();
    const h = create(hub);
    const a = join(hub, h.code);
    const b = join(hub, h.code);
    h.send({ t: "commit", epoch: 1, seq: 7, state: "s", out: [] });
    for (const c of [h, a, b]) c.conn.clear();
    h.send({ t: "handoff", epoch: 1, to: b.id });
    expect(b.conn.sent).toEqual([
      { t: "host", hostId: b.id, epoch: 2, checkpoint: { seq: 7, state: "s" } },
    ]);
    expect(a.conn.sent).toEqual([{ t: "host", hostId: b.id, epoch: 2 }]);
    expect(h.conn.sent).toEqual([{ t: "host", hostId: b.id, epoch: 2 }]);
    // Old host is now a normal peer.
    h.send({ t: "commit", epoch: 2, seq: 8, state: 1, out: [] });
    expect(err(h)).toBe("not-host");
  });

  it("rejects self, unknown, disconnected, and non-canHost targets", () => {
    const { hub } = setup();
    const h = create(hub);
    const a = join(hub, h.code);
    const phone = join(hub, h.code, "phone", { canHost: false });
    a.session.disconnected();
    for (const to of [h.id, "pnone", a.id, phone.id]) h.send({ t: "handoff", epoch: 1, to });
    expect(h.conn.of("error").map((e) => e.code)).toEqual(Array(4).fill("bad-message"));
    expect(epochOf(h)).toBe(1);
  });

  it("without `to` picks the next candidate, or does nothing", () => {
    const { hub } = setup();
    const h = create(hub);
    h.send({ t: "handoff", epoch: 1 });
    expect(h.conn.of("host")).toHaveLength(1);
    expect(h.conn.of("error")).toHaveLength(0);
    const a = join(hub, h.code);
    h.send({ t: "handoff", epoch: 1 });
    expect(a.conn.of("host").at(-1)).toMatchObject({ hostId: a.id, epoch: 2 });
  });
});

describe("16. ping", () => {
  it("answers with pong and relay time", () => {
    const { hub, clock } = setup();
    const h = create(hub);
    h.send({ t: "ping", n: 42 });
    expect(h.conn.last()).toEqual({ t: "pong", n: 42, now: clock.now() });
  });
});

describe("17. rate limit", () => {
  it("drops over-budget messages with rate-limited and refills over time", () => {
    const { hub, clock } = setup({ rateLimit: { burst: 3, perSecond: 2 } });
    const h = create(hub); // 1 token used
    h.send({ t: "ping", n: 1 });
    h.send({ t: "ping", n: 2 });
    h.send({ t: "ping", n: 3 });
    expect(h.conn.of("pong")).toHaveLength(2);
    expect(err(h)).toBe("rate-limited");
    expect(h.conn.closed).toBe(false);
    clock.advance(500);
    h.send({ t: "ping", n: 4 });
    expect(h.conn.of("pong")).toHaveLength(3);
    h.send({ t: "ping", n: 5 });
    expect(h.conn.of("pong")).toHaveLength(3);
  });

  it("buckets are per connection", () => {
    const { hub } = setup({ rateLimit: { burst: 2, perSecond: 1 } });
    const h = create(hub);
    const a = join(hub, h.code);
    h.send({ t: "ping", n: 1 });
    h.send({ t: "ping", n: 2 });
    a.send({ t: "ping", n: 1 });
    expect(a.conn.of("pong")).toHaveLength(1);
  });

  it("a host may send 300 a second on and on, and no more", () => {
    const { hub, clock } = setup();
    const h = create(hub);
    /** So many a second for 20 seconds. Gives back how many were refused. */
    const send = (perSecond: number) => {
      const before = h.conn.of("error").length;
      for (let k = 0; k < 20 * 10; k++) {
        clock.advance(100);
        for (let n = 0; n < perSecond / 10; n++) h.send({ t: "ping", n });
      }
      return h.conn.of("error").length - before;
    };
    expect(send(290)).toBe(0);
    expect(send(400)).toBeGreaterThan(1000);
    expect(err(h)).toBe("rate-limited");
  });
});

describe("18. snapshots and secrecy", () => {
  it("never leaks tokens to others and sends copies", () => {
    const { hub } = setup();
    const h = create(hub);
    const a = join(hub, h.code);
    const welcome = a.conn.of("welcome")[0];
    expect(JSON.stringify(welcome?.room)).not.toContain(h.token);
    expect(JSON.stringify(h.conn.sent.slice(1))).not.toContain(a.token);
    expect(JSON.stringify(h.conn.sent)).not.toContain(a.token);
    expect(JSON.stringify(a.conn.sent.filter((m) => m.t !== "welcome"))).not.toContain("token");
  });

  it("does not hand out live references", () => {
    const { hub } = setup();
    const objects: ServerMessage[] = [];
    const conn: Connection = {
      send: (m) => objects.push(m),
      close() {},
    };
    const s = hub.connect(conn);
    s.receive({ t: "create", ...base, mode: "turn", name: "x" });
    const welcome = objects[0];
    if (welcome?.t !== "welcome") throw new Error();
    const info = welcome.room.peers[0];
    if (!info) throw new Error();
    info.name = "mutated";
    info.connected = false;
    const b = client(hub);
    b.send({ t: "join", ...base, code: welcome.room.code, name: "b" });
    expect(b.conn.of("welcome")[0]?.room.peers[0]).toMatchObject({ name: "x", connected: true });
  });
});

describe("scenario: migration", () => {
  it("host commits twice, drops, second becomes host with latest checkpoint, zombie rejected, ex-host resumes, alarm reaches new host", () => {
    const { hub, clock } = setup();
    const p1 = create(hub, {}, "one");
    const p2 = join(hub, p1.code, "two");
    const p3 = join(hub, p1.code, "three");

    p1.send({ t: "commit", epoch: 1, seq: 1, state: { turn: 1 }, out: [{ to: "all", d: "t1" }] });
    p1.send({ t: "commit", epoch: 1, seq: 2, state: { turn: 2 }, out: [{ to: "all", d: "t2" }] });
    p1.send({ t: "alarm", epoch: 1, id: "timeout", at: clock.now() + 5000 });
    expect(p2.conn.of("msg").map((m) => m.d)).toEqual(["t1", "t2"]);

    for (const c of [p1, p2, p3]) c.conn.clear();
    p1.session.disconnected();

    expect(p2.conn.of("host")).toEqual([
      { t: "host", hostId: p2.id, epoch: 2, checkpoint: { seq: 2, state: { turn: 2 } } },
    ]);
    expect(p3.conn.of("host")).toEqual([{ t: "host", hostId: p2.id, epoch: 2 }]);

    // Zombie socket of the old host.
    p1.send({
      t: "commit",
      epoch: 1,
      seq: 3,
      state: { turn: "evil" },
      out: [{ to: "all", d: "evil" }],
    });
    expect(err(p1)).toBe("not-host");
    expect(p2.conn.of("msg")).toHaveLength(0);
    expect(p3.conn.of("msg")).toHaveLength(0);

    // Old host comes back on a fresh socket as a normal peer.
    const back = client(hub);
    back.send({ t: "resume", v: PROTOCOL_VERSION, code: p1.code, token: p1.token });
    expect(back.conn.of("welcome")[0]).toMatchObject({ you: p1.id });
    expect(back.conn.of("welcome")[0]?.room).toMatchObject({ hostId: p2.id, epoch: 2 });
    expect(back.conn.of("host")).toHaveLength(0);
    back.send({ t: "commit", epoch: 2, seq: 9, state: 1, out: [] });
    expect(err(back)).toBe("not-host");
    back.send({ t: "send", to: "host", d: "hello" });
    expect(p2.conn.of("msg").at(-1)).toMatchObject({ from: p1.id, d: "hello" });

    // The alarm set by the old host reaches the new one.
    p2.conn.clear();
    clock.advance(5000);
    expect(p2.conn.of("alarm")).toEqual([{ t: "alarm", id: "timeout" }]);
    expect(p3.conn.of("alarm")).toHaveLength(0);
    expect(back.conn.of("alarm")).toHaveLength(0);
  });
});

describe("host reload", () => {
  it("re-announces a host that resumes over its own live socket, with the checkpoint", () => {
    const { hub } = setup();
    const host = create(hub);
    const other = join(hub, host.code);
    host.send({ t: "commit", epoch: 1, seq: 1, state: { n: 1 }, out: [] });

    const reloaded = client(hub);
    reloaded.send({ t: "resume", v: PROTOCOL_VERSION, code: host.code, token: host.token });

    expect(reloaded.conn.of("host").at(-1)).toEqual({
      t: "host",
      hostId: host.id,
      epoch: 2,
      checkpoint: { seq: 1, state: { n: 1 } },
    });
    expect(other.conn.of("host").at(-1)).toEqual({ t: "host", hostId: host.id, epoch: 2 });
  });
});

describe("commit acknowledgement", () => {
  it("tells the host when a commit was stored, and not when it was refused", () => {
    const { hub } = setup();
    const host = create(hub);
    host.send({ t: "commit", epoch: 1, seq: 1, state: 1, out: [] });
    expect(host.conn.of("committed")).toEqual([{ t: "committed", seq: 1 }]);
    host.send({ t: "commit", epoch: 9, seq: 2, state: 2, out: [] });
    expect(host.conn.of("committed")).toHaveLength(1);
  });
});

describe("round phase and watchdog", () => {
  const rt = { mode: "realtime" };
  const epoch = (c: Client) => c.conn.of("host").at(-1)?.epoch ?? 0;
  const seqs = new WeakMap<Client, number>();
  const commit = (c: Client, realtimePhase?: string) => {
    const seq = (seqs.get(c) ?? 0) + 1;
    seqs.set(c, seq);
    c.send({
      t: "commit",
      epoch: epoch(c),
      seq,
      state: seq,
      out: [],
      ...(realtimePhase && { realtimePhase }),
    });
  };
  const hostOf = (c: Client) => {
    for (const m of [...c.conn.sent].reverse()) {
      if (m.t === "host") return m.hostId;
      if (m.t === "welcome") return m.room.hostId;
    }
    return undefined;
  };
  /** A real-time room in the "playing" phase: host plus the given number of others. */
  function playing(others: number) {
    const { hub, clock } = setup();
    const host = create(hub, rt);
    const rest: Client[] = [];
    for (let i = 0; i < others; i++) {
      clock.advance(10);
      rest.push(join(hub, host.code, `p${i}`));
    }
    commit(host, "playing");
    return { hub, clock, host, rest };
  }

  it("locks the room and keeps an idle lobby host forever", () => {
    const { hub, clock } = setup();
    const host = create(hub, rt);
    const other = join(hub, host.code);
    commit(host, "lobby");
    clock.advance(60_000);
    expect(hostOf(other)).toBe(host.id);
    expect(clock.pendingTimers()).toBe(0);
    commit(host, "playing");
    expect(other.conn.of("room").at(-1)).toMatchObject({ locked: true });
    expect(join(hub, host.code, "late").conn.of("error").at(-1)?.code).toBe("room-locked");
    commit(host, "lobby");
    expect(other.conn.of("room").at(-1)).toMatchObject({ locked: false });
  });

  it("ignores an invalid or absent phase and replaces nothing in a turn room", () => {
    const { hub, clock } = setup();
    const host = create(hub, rt);
    const other = join(hub, host.code);
    host.send({ t: "commit", epoch: epoch(host), seq: 1, state: 1, out: [], realtimePhase: "x" });
    expect(host.conn.of("error").at(-1)?.code).toBe("bad-message");
    expect(host.conn.of("committed")).toHaveLength(0);
    commit(host, "playing");
    commit(host); // no field: no change
    expect(other.conn.of("room").at(-1)).toMatchObject({ locked: true });

    const t = create(hub, { mode: "turn" });
    const tp = join(hub, t.code);
    t.send({ t: "commit", epoch: 1, seq: 1, state: 1, out: [], realtimePhase: "playing" });
    clock.advance(10_000);
    expect(hostOf(tp)).toBe(t.id);
    expect(tp.conn.of("room")).toHaveLength(0);
  });

  it("replaces a frozen host with a live socket after 3 s, and commits keep it alive", () => {
    const { clock, host, rest } = playing(1);
    clock.advance(WATCHDOG_MS - 100);
    commit(host);
    clock.advance(WATCHDOG_MS - 100);
    expect(hostOf(rest[0] as Client)).toBe(host.id);
    clock.advance(100);
    expect(hostOf(rest[0] as Client)).toBe(rest[0]?.id);
    expect(rest[0]?.conn.of("host").at(-1)?.checkpoint).toMatchObject({ state: 2 });
  });

  it("moves on through frozen successors to a live player, then restarts for the new host", () => {
    const { clock, host, rest } = playing(2);
    const [p1, p2] = rest as [Client, Client];
    clock.advance(WATCHDOG_MS);
    expect(hostOf(p2)).toBe(p1.id);
    clock.advance(WATCHDOG_MS - 1);
    expect(hostOf(p2)).toBe(p1.id);
    clock.advance(1);
    expect(hostOf(p2)).toBe(p2.id);
    commit(p2);
    clock.advance(WATCHDOG_MS - 1);
    expect(hostOf(p2)).toBe(p2.id);
    expect(hostOf(host)).toBe(p2.id);
  });

  it("two stuck hosts whose pages answer do not ping-pong: the untried third player gets the role", () => {
    const { clock, host, rest } = playing(2);
    const [p1, p2] = rest as [Client, Client];
    clock.advance(WATCHDOG_MS);
    expect(hostOf(p2)).toBe(p1.id);
    commit(p1); // the page's takeover commit; its worker is stuck, so nothing else follows
    host.send({ t: "send", to: "host", d: "here" }); // the first host's page is alive and says so
    clock.advance(WATCHDOG_MS);
    expect(hostOf(p2)).toBe(p2.id); // not back to the first host, which joined earlier
    // Once every candidate was tried, it goes back to one that woke up.
    p1.send({ t: "send", to: "host", d: "here" });
    clock.advance(WATCHDOG_MS);
    expect([host.id, p1.id]).toContain(hostOf(p2));
  });

  it("with everyone frozen, the room has no host until one wakes with a game message", () => {
    const { clock, host, rest } = playing(1);
    const p1 = rest[0] as Client;
    clock.advance(WATCHDOG_MS * 2);
    expect(hostOf(p1)).toBeNull();
    p1.send({ t: "ping", n: 1 });
    expect(hostOf(p1)).toBeNull();
    p1.send({ t: "send", to: "host", d: "here" });
    expect(hostOf(p1)).toBe(p1.id);
    expect(epoch(host)).toBe(epoch(p1));
  });

  it("keeps the phase in a snapshot, and reads old files as a lobby", () => {
    const { hub, host } = playing(1);
    const snap = hub.snapshot();
    expect(snap.rooms[0]?.realtimePhase).toBe("playing");
    const clock = createFakeClock();
    const next = new Hub({ clock });
    expect(next.restore(JSON.parse(JSON.stringify(snap))).ok).toBe(true);
    const back = client(next);
    back.send({ t: "resume", v: PROTOCOL_VERSION, code: host.code, token: host.token });
    clock.advance(WATCHDOG_MS);
    expect(back.conn.of("host").at(-1)?.hostId).toBeNull();

    const old = JSON.parse(JSON.stringify(snap));
    old.rooms[0].realtimePhase = undefined;
    const third = new Hub({ clock: createFakeClock() });
    expect(third.restore(old).ok).toBe(true);
    expect(third.snapshot().rooms[0]?.realtimePhase).toBe("lobby");
  });
});

describe("close", () => {
  it("leaves no timers behind, even when sockets report their close afterwards", () => {
    const { hub, clock } = setup();
    const host = create(hub);
    const other = join(hub, host.code);
    host.send({ t: "alarm", epoch: 1, id: "a", at: clock.now() + 1000 });
    hub.close();
    host.session.disconnected();
    other.session.disconnected();
    expect(clock.pendingTimers()).toBe(0);
    expect(hub.stats().rooms).toBe(0);
  });
});

describe("19. drain", () => {
  const HOUR = 3_600_000;
  const UPDATE_BYE = {
    t: "bye",
    reason: "room-closed",
    why: "update",
    message: "A new version is out. This room was closed.",
  };
  const drains = (c: Client) => c.conn.of("drain");
  let seq = 0;
  const commit = (c: Client, realtimePhase?: string) => {
    seq += 1;
    c.send({
      t: "commit",
      epoch: epochOf(c),
      seq,
      state: seq,
      out: [],
      ...(realtimePhase && { realtimePhase }),
    });
  };
  /** A locked turn-based room with a host and one peer. */
  function locked(hub: Hub) {
    const host = create(hub);
    const other = join(hub, host.code);
    host.send({ t: "room", epoch: epochOf(host), locked: true });
    return { host, other };
  }

  it("refuses create and join with draining", () => {
    const { hub, clock } = setup();
    const open = create(hub);
    hub.drain(clock.now() + HOUR);
    const c = client(hub);
    c.send({ t: "create", ...base, mode: "turn", name: "x" });
    expect(err(c)).toBe("draining");
    expect(c.conn.of("error")[0]?.message).toBe("a new version is out: reload the page");
    expect(c.conn.closed).toBe(true);
    const j = join(hub, open.code);
    expect(err(j)).toBe("draining");
    expect(hub.stats().rooms).toBe(0);
  });

  it("never lets a join succeed into a room in progress", () => {
    const { hub, clock } = setup();
    const { host } = locked(hub);
    hub.drain(clock.now() + HOUR);
    const j = join(hub, host.code);
    expect(j.conn.of("welcome")).toHaveLength(0);
    expect(err(j)).toBe("draining");
  });

  it("closes lobby rooms at once with the update reason", () => {
    const { hub, clock } = setup();
    const host = create(hub);
    const other = join(hub, host.code);
    hub.drain(clock.now() + HOUR);
    for (const c of [host, other]) {
      expect(c.conn.last()).toEqual(UPDATE_BYE);
      expect(c.conn.closed).toBe(true);
    }
    expect(hub.stats().rooms).toBe(0);
    expect(clock.pendingTimers()).toBe(1); // only the drain deadline
  });

  it("warns a locked turn-based room and lets it live", () => {
    const { hub, clock } = setup();
    const { host, other } = locked(hub);
    const at = clock.now() + HOUR;
    hub.drain(at);
    for (const c of [host, other]) {
      expect(drains(c)).toEqual([{ t: "drain", at }]);
      expect(c.conn.closed).toBe(false);
    }
    expect(hub.stats()).toMatchObject({ rooms: 1, draining: at });
  });

  it("warns a real-time room that is playing, closes one in the lobby", () => {
    const { hub, clock } = setup();
    const playing = create(hub, { mode: "realtime" });
    commit(playing, "playing");
    const lobby = create(hub, { mode: "realtime" });
    const at = clock.now() + HOUR;
    hub.drain(at);
    expect(drains(playing)).toEqual([{ t: "drain", at }]);
    expect(playing.conn.closed).toBe(false);
    expect(lobby.conn.last()).toEqual(UPDATE_BYE);
    expect(hub.stats().rooms).toBe(1);
  });

  it("closes a locked room that unlocks during the drain", () => {
    const { hub, clock } = setup();
    const { host, other } = locked(hub);
    hub.drain(clock.now() + HOUR);
    host.send({ t: "room", epoch: epochOf(host), locked: false });
    for (const c of [host, other]) {
      expect(c.conn.last()).toEqual(UPDATE_BYE);
      expect(c.conn.closed).toBe(true);
    }
    expect(hub.stats().rooms).toBe(0);
  });

  it("closes a real-time room that returns to the lobby during the drain", () => {
    const { hub, clock } = setup();
    const host = create(hub, { mode: "realtime" });
    commit(host, "playing");
    hub.drain(clock.now() + HOUR);
    commit(host, "lobby");
    expect(host.conn.last()).toEqual(UPDATE_BYE);
    expect(hub.stats().rooms).toBe(0);
    expect(clock.pendingTimers()).toBe(1);
  });

  it("lets a peer resume during the drain and tells it the deadline", () => {
    const { hub, clock } = setup();
    const { host, other } = locked(hub);
    const at = clock.now() + HOUR;
    hub.drain(at);
    other.session.disconnected();
    const back = client(hub);
    back.send({ t: "resume", v: PROTOCOL_VERSION, code: host.code, token: other.token });
    expect(back.conn.of("welcome").at(-1)?.drainAt).toBe(at);
    expect(back.conn.closed).toBe(false);
  });

  it("closes every room left at the deadline and leaves no timers", () => {
    const { hub, clock } = setup();
    const { host, other } = locked(hub);
    const rt = create(hub, { mode: "realtime" });
    commit(rt, "playing");
    host.send({ t: "alarm", epoch: epochOf(host), id: "a", at: clock.now() + 2 * HOUR });
    hub.drain(clock.now() + HOUR);
    clock.advance(HOUR - 1);
    expect(hub.stats().rooms).toBe(2);
    clock.advance(1);
    for (const c of [host, other, rt]) {
      expect(c.conn.last()).toEqual(UPDATE_BYE);
      expect(c.conn.closed).toBe(true);
    }
    expect(hub.stats().rooms).toBe(0);
    expect(clock.pendingTimers()).toBe(0);
  });

  it("closes rooms with no connected peers at the deadline too", () => {
    const { hub, clock } = setup();
    const { host, other } = locked(hub);
    host.session.disconnected();
    other.session.disconnected();
    hub.drain(clock.now() + HOUR);
    expect(hub.stats().rooms).toBe(1);
    clock.advance(HOUR);
    expect(hub.stats().rooms).toBe(0);
    expect(clock.pendingTimers()).toBe(0);
  });

  it("closes everything at once when the deadline is already past", () => {
    const { hub, clock } = setup();
    const { host } = locked(hub);
    hub.drain(clock.now() - 1);
    expect(host.conn.last()).toEqual(UPDATE_BYE);
    expect(hub.stats()).toMatchObject({ rooms: 0 });
    expect(clock.pendingTimers()).toBe(0);
    expect(err(join(hub, host.code))).toBe("draining");
  });

  it("calling it off tells the rooms and accepts creates and joins again", () => {
    const { hub, clock } = setup();
    const { host, other } = locked(hub);
    const gone = create(hub);
    hub.drain(clock.now() + HOUR);
    hub.drain(null);
    for (const c of [host, other]) expect(drains(c).at(-1)).toEqual({ t: "drain", at: null });
    expect(gone.conn.closed).toBe(true); // already closed stays closed
    expect(hub.stats()).toMatchObject({ rooms: 1, draining: null });
    expect(clock.pendingTimers()).toBe(0);
    clock.advance(2 * HOUR);
    expect(hub.stats().rooms).toBe(1);
    const fresh = create(hub);
    expect(fresh.conn.of("welcome")).toHaveLength(1);
    host.send({ t: "room", epoch: epochOf(host), locked: false });
    expect(host.conn.closed).toBe(false);
  });

  it("re-arms the timer when the time changes and tells rooms in progress", () => {
    const { hub, clock } = setup();
    const { host } = locked(hub);
    const t0 = clock.now();
    hub.drain(t0 + HOUR);
    hub.drain(t0 + 2 * HOUR);
    expect(drains(host)).toEqual([
      { t: "drain", at: t0 + HOUR },
      { t: "drain", at: t0 + 2 * HOUR },
    ]);
    expect(clock.pendingTimers()).toBe(1);
    clock.advance(HOUR);
    expect(hub.stats().rooms).toBe(1);
    clock.advance(HOUR);
    expect(hub.stats().rooms).toBe(0);
  });

  it("sends nothing again for the same value", () => {
    const { hub, clock } = setup();
    const { host } = locked(hub);
    const at = clock.now() + HOUR;
    hub.drain(at);
    hub.drain(at);
    expect(drains(host)).toHaveLength(1);
    hub.drain(null);
    hub.drain(null);
    expect(drains(host)).toHaveLength(2);
    expect(clock.pendingTimers()).toBe(0);
  });

  it("close() clears the deadline timer", () => {
    const { hub, clock } = setup();
    locked(hub);
    hub.drain(clock.now() + HOUR);
    hub.close();
    expect(clock.pendingTimers()).toBe(0);
  });
});

describe("2A design repro", () => {
  it("head stored before ack: a host that closes right after commit still leaves its head to the next host", () => {
    const { hub } = setup();
    const h = create(hub);
    const g = join(hub, h.code, "guest");
    g.conn.clear();
    h.send({ t: "commit", epoch: 1, seq: 7, state: { n: 7 }, out: [] });
    h.session.disconnected(); // closes before it could process `committed`
    expect(g.conn.of("host").at(-1)).toEqual({
      t: "host",
      hostId: g.id,
      epoch: 2,
      checkpoint: { seq: 7, state: { n: 7 } },
    });
  });

  it("empty TTL is 30 min: a room with every socket dropped is gone after 30 min, not before", () => {
    const { hub, clock } = setup();
    const h = create(hub);
    const g = join(hub, h.code, "guest");
    h.session.disconnected();
    g.session.disconnected();
    clock.advance(30 * 60_000 - 1);
    expect(hub.stats().rooms).toBe(1);
    clock.advance(1);
    expect(hub.stats().rooms).toBe(0);
  });

  // 1c is covered: snapshot.test.ts, "drops rooms that expired during downtime and counts them".
});

describe("2B design repro", () => {
  it("resume carries no game or version and replaces the old socket before any check", () => {
    // R3-M7: the relay cannot refuse a resume by version, so a page of another build takes the
    // seat from the matching page before it can reject the welcome.
    const { hub } = setup();
    const owner = create(hub, { gameVersion: 5 }, "owner");
    const guest = client(hub);
    guest.send({ t: "join", ...base, gameVersion: 5, code: owner.code, name: "g" });
    learn(guest);
    expect(guest.conn.of("welcome")[0]?.room.gameVersion).toBe(5);
    const wrong = client(hub);
    wrong.send({ t: "join", ...base, gameVersion: 4, code: owner.code, name: "x" });
    expect(err(wrong)).toBe("game-mismatch"); // a join is checked against the room's version

    // An untagged resume (an older page) cannot be checked; the old socket goes at once.
    // (A tagged resume of another version is refused: see "tagged resume" below.)
    const resumed = client(hub);
    resumed.send({
      t: "resume",
      v: PROTOCOL_VERSION,
      code: owner.code,
      token: owner.token,
    });
    expect(owner.conn.of("bye")).toEqual([{ t: "bye", reason: "replaced" }]);
    expect(owner.conn.closed).toBe(true);
    expect(err(resumed)).toBeUndefined();
    const welcome = resumed.conn.of("welcome")[0];
    expect(welcome).toMatchObject({ you: owner.id, token: owner.token });
    expect(welcome?.room.gameVersion).toBe(5); // the room's own; nothing was compared
  });

  describe("tagged resume", () => {
    const tagged = (hub: Hub, owner: Client, extra: Record<string, unknown>) => {
      const r = client(hub);
      r.send({ t: "resume", v: PROTOCOL_VERSION, code: owner.code, token: owner.token, ...extra });
      return r;
    };

    it("another version: game-mismatch, the owner's socket and the room stay untouched", () => {
      const { hub } = setup();
      const owner = create(hub, { gameVersion: 5 }, "owner");
      owner.conn.clear();
      const r = tagged(hub, owner, { game: "ono", gameVersion: 4 });
      expect(err(r)).toBe("game-mismatch");
      expect(owner.conn.of("bye")).toEqual([]);
      expect(owner.conn.closed).toBe(false);
      expect(owner.conn.sent).toEqual([]); // no peer event, no new epoch
      expect(r.conn.of("welcome")).toEqual([]);
    });

    it("another game: game-mismatch", () => {
      const { hub } = setup();
      const owner = create(hub, { gameVersion: 5 }, "owner");
      const r = tagged(hub, owner, { game: "other", gameVersion: 5 });
      expect(err(r)).toBe("game-mismatch");
      expect(owner.conn.closed).toBe(false);
    });

    it("the matching tag resumes as before", () => {
      const { hub } = setup();
      const owner = create(hub, { gameVersion: 5 }, "owner");
      const r = tagged(hub, owner, { game: "ono", gameVersion: 5 });
      expect(err(r)).toBeUndefined();
      expect(owner.conn.of("bye")).toEqual([{ t: "bye", reason: "replaced" }]);
      expect(r.conn.of("welcome")[0]).toMatchObject({ you: owner.id, token: owner.token });
    });

    it("the mismatch comes before the token check, so it never reveals a seat", () => {
      const { hub } = setup();
      const owner = create(hub, { gameVersion: 5 }, "owner");
      const r = client(hub);
      r.send({
        t: "resume",
        v: PROTOCOL_VERSION,
        code: owner.code,
        token: "nope",
        game: "ono",
        gameVersion: 4,
      });
      expect(err(r)).toBe("game-mismatch");
    });
  });
});

describe("2A fixed owner", () => {
  const WAIT = 60_000;
  const MIN = 60_000;
  const fx = { mode: "realtime", fixedOwner: { waitMs: WAIT } };
  let nextSeq = 1;

  const commit = (c: Client, extra: Record<string, unknown> = {}) =>
    c.send({ t: "commit", epoch: epochOf(c), seq: nextSeq++, state: nextSeq, out: [], ...extra });
  const roomMsg = (c: Client, extra: Record<string, unknown>) =>
    c.send({ t: "room", epoch: epochOf(c), ...extra });
  /** The owner's page comes back on a new socket (the old one may still be attached). */
  const back = (hub: Hub, c: Client) => {
    const r = client(hub);
    r.send({ t: "resume", v: PROTOCOL_VERSION, code: c.code, token: c.token });
    learn(r);
    return r;
  };
  const owners = (c: Client) => c.conn.of("owner");
  const lastOwner = (c: Client) => owners(c).at(-1);
  const byeOf = (c: Client) => c.conn.of("bye").at(-1);
  const kinds = (c: Client) => c.conn.sent.map((m) => m.t);
  const away = (deadline: number, waitMs = WAIT) => ({
    t: "owner",
    deadline,
    loading: false,
    waitMs,
  });
  const loadingMsg = { t: "owner", deadline: null, loading: true, waitMs: WAIT };
  const presentMsg = { t: "owner", deadline: null, loading: false, waitMs: WAIT };

  /** A fixed-owner real-time room: the owner, `guests` guests, optionally already playing. */
  function scene(guests = 1, play = false, extra: Record<string, unknown> = {}) {
    const { hub, clock } = setup();
    const owner = create(hub, { ...fx, ...extra }, "owner");
    const gs: Client[] = [];
    for (let i = 0; i < guests; i++) {
      clock.advance(10);
      gs.push(join(hub, owner.code, `g${i}`));
    }
    if (play) commit(owner, { realtimePhase: "playing" });
    return { hub, clock, owner, gs, g: gs[0] as Client };
  }

  /** Playing; the owner dropped, came back at +5 s and sent `ownerBack`: Loading. */
  function loading() {
    const s = scene(1, true);
    s.owner.session.disconnected();
    s.clock.advance(5000);
    const o2 = back(s.hub, s.owner);
    roomMsg(o2, { ownerBack: true });
    return { ...s, o2 };
  }

  /** A hub whose clock can jump past a deadline without running any timer. */
  function skewed() {
    const fake = createFakeClock();
    let skew = 0;
    const clock: Clock = {
      now: () => fake.now() + skew,
      setTimer: (fn, ms) => fake.setTimer(fn, ms),
      clearTimer: (handle) => fake.clearTimer(handle),
    };
    const hub = new Hub({ clock });
    const owner = create(hub, fx, "owner");
    const g = join(hub, owner.code, "g");
    commit(owner, { realtimePhase: "playing" });
    const jump = (ms: number) => {
      skew += ms;
    };
    return { hub, clock, owner, g, jump };
  }

  describe("creator binding and create validation", () => {
    it("the welcome carries the owner state; only the creator can be host", () => {
      const { hub } = setup();
      const owner = create(hub, { ...fx, canHost: false }, "owner");
      const g = join(hub, owner.code, "guest", { canHost: true });
      const state = { creator: owner.id, waitMs: WAIT, deadline: null, loading: false };
      expect(owner.conn.of("welcome")[0]?.room.fixedOwner).toEqual(state);
      const gw = g.conn.of("welcome")[0];
      expect(gw?.room.fixedOwner).toEqual(state);
      expect(gw?.room.peers.map((p) => [p.id, p.canHost])).toEqual([
        [owner.id, true],
        [g.id, false],
      ]);
      expect(owner.conn.of("host")[0]).toMatchObject({ hostId: owner.id, epoch: 1 });
      expect(owners(owner)).toHaveLength(0);
      expect(hub.snapshot().rooms[0]?.seats.map((s) => s.info.canHost)).toEqual([true, false]);
    });

    it("refuses a bad fixedOwner, and lateJoin on a turn room, at create", () => {
      const { hub } = setup();
      const bad = [
        { fixedOwner: { waitMs: 9_999 } },
        { fixedOwner: { waitMs: 3_600_001 } },
        { fixedOwner: { waitMs: "x" } },
        { fixedOwner: 5 },
        { mode: "turn", lateJoin: true },
      ];
      for (const extra of bad) {
        const c = create(hub, extra);
        expect(err(c)).toBe("bad-message");
        expect(c.conn.closed).toBe(true);
      }
      expect(hub.stats().rooms).toBe(0);
    });

    it("a room without fixedOwner ignores the owner fields and still hands over", () => {
      const { hub, clock } = setup();
      const h = create(hub, { mode: "realtime" });
      const g = join(hub, h.code, "g");
      expect(h.conn.of("welcome")[0]?.room).not.toHaveProperty("fixedOwner");
      expect(h.conn.of("welcome")[0]?.room).not.toHaveProperty("lateJoin");
      commit(h, { realtimePhase: "playing", owner: "away" });
      roomMsg(h, { ownerBack: true, ownerWaitMs: 20_000 });
      commit(h, { owner: "ready" });
      clock.advance(WATCHDOG_MS - 1);
      expect(h.conn.of("error")).toHaveLength(0);
      expect(owners(g)).toHaveLength(0);
      expect(hub.snapshot().rooms[0]).not.toHaveProperty("fixedOwner");
      h.send({ t: "handoff", epoch: epochOf(h), to: g.id });
      expect(g.conn.of("host").at(-1)?.hostId).toBe(g.id);
      expect(g.conn.of("peer")).toHaveLength(0);
    });
  });

  describe("the wait", () => {
    it("drop then expire: a solo owner drops, the room closes at D with owner-gone, pending guests too", () => {
      const { hub, clock, owner, gs } = scene(2);
      const t0 = clock.now();
      owner.session.disconnected();
      for (const g of gs) {
        expect(lastOwner(g)).toEqual(away(t0 + WAIT));
        // the owner message comes before the host message of the same change
        const order = kinds(g);
        expect(order.indexOf("owner")).toBeLessThan(order.lastIndexOf("host"));
        expect(g.conn.of("host").at(-1)?.hostId).toBeNull();
      }
      clock.advance(WAIT - 1);
      expect(hub.stats().rooms).toBe(1);
      expect(gs.every((g) => byeOf(g) === undefined)).toBe(true);
      clock.advance(1);
      for (const g of gs) {
        expect(byeOf(g)).toMatchObject({ reason: "room-closed", why: "owner-gone" });
        expect(g.conn.closed).toBe(true);
      }
      expect(hub.stats().rooms).toBe(0);
      expect(clock.pendingTimers()).toBe(0);
    });

    it("frozen tab: the watchdog removes the owner and starts D; no guest is elected; the room closes at D", () => {
      const { hub, clock, owner, g } = scene(1, true);
      clock.advance(WATCHDOG_MS);
      const t1 = clock.now();
      expect(lastOwner(g)).toEqual(away(t1 + WAIT));
      expect(g.conn.of("host").at(-1)?.hostId).toBeNull();
      // The frozen page's next game message makes it host again; D stays and the watchdog is off.
      owner.send({ t: "send", to: "host", d: "alive" });
      expect(owner.conn.of("host").at(-1)?.hostId).toBe(owner.id);
      clock.advance(WATCHDOG_MS * 5);
      expect(g.conn.of("host").at(-1)?.hostId).toBe(owner.id);
      expect(owners(g)).toHaveLength(1);
      clock.advance(WAIT - WATCHDOG_MS * 5 - 1);
      expect(hub.stats().rooms).toBe(1);
      clock.advance(1);
      expect(byeOf(g)).toMatchObject({ reason: "room-closed", why: "owner-gone" });
      expect(byeOf(owner)).toMatchObject({ reason: "room-closed", why: "owner-gone" });
      expect(hub.stats().rooms).toBe(0);
    });

    it("an away commit starts the wait and the watchdog stays off until ready", () => {
      const { hub, clock, owner, g } = scene(1, true);
      commit(owner, { owner: "away" });
      expect(lastOwner(g)).toEqual(away(clock.now() + WAIT));
      commit(owner, { owner: "away" }); // in Waiting: nothing
      expect(owners(g)).toHaveLength(1);
      clock.advance(WATCHDOG_MS * 3);
      expect(g.conn.of("host")).toHaveLength(0); // still the owner: no host change
      roomMsg(owner, { ownerBack: true });
      expect(lastOwner(g)).toEqual(loadingMsg);
      commit(owner, { owner: "ready" });
      expect(lastOwner(g)).toEqual(presentMsg);
      // Present: the watchdog is on again.
      clock.advance(WATCHDOG_MS);
      expect(lastOwner(g)).toEqual(away(clock.now() + WAIT));
      expect(hub.stats().rooms).toBe(1);
    });

    it("resume and ready 1 ms before D: the room is kept and the deadline cleared", () => {
      const { hub, clock, owner, g } = scene(1, true);
      const t0 = clock.now();
      owner.session.disconnected();
      clock.advance(WAIT - 1);
      const o2 = back(hub, owner);
      expect(o2.conn.of("welcome")[0]?.room.fixedOwner).toEqual({
        creator: owner.id,
        waitMs: WAIT,
        deadline: t0 + WAIT,
        loading: false,
      });
      commit(o2, { owner: "ready", out: [{ to: "all", d: "x" }] });
      expect(lastOwner(g)).toEqual(presentMsg);
      // the owner message goes out before the commit's own delivery
      const order = kinds(g);
      expect(order.lastIndexOf("owner")).toBeLessThan(order.lastIndexOf("msg"));
      clock.advance(2000);
      expect(hub.stats().rooms).toBe(1);
      expect(byeOf(g)).toBeUndefined();
      expect(g.conn.of("host").at(-1)?.hostId).toBe(owner.id);
    });

    it("back at D - 1 s, slow load: Loading has no countdown and the heartbeat keeps the term", () => {
      const { hub, clock, owner, g } = scene(1, true);
      const t0 = clock.now();
      owner.session.disconnected();
      clock.advance(WAIT - 1000);
      const o2 = back(hub, owner);
      const epoch = epochOf(g);
      roomMsg(o2, { ownerBack: true });
      expect(lastOwner(g)).toEqual(loadingMsg);
      for (let i = 0; i < 30; i++) {
        clock.advance(2000);
        commit(o2);
      }
      expect(clock.now()).toBeGreaterThan(t0 + WAIT);
      expect(hub.stats().rooms).toBe(1);
      expect(epochOf(g)).toBe(epoch);
      expect(owners(g)).toHaveLength(2);
      commit(o2, { owner: "ready" });
      expect(lastOwner(g)).toEqual(presentMsg);
      expect(hub.stats().rooms).toBe(1);
    });

    it("ownerBack after D, before the timer runs: the room is found closed", () => {
      const { hub, owner, g, jump } = skewed();
      owner.session.disconnected();
      jump(WAIT - 1000);
      const o2 = back(hub, owner);
      jump(2000); // past D, and no timer has run
      expect(hub.stats().rooms).toBe(1);
      roomMsg(o2, { ownerBack: true });
      for (const c of [g, o2]) {
        expect(byeOf(c)).toMatchObject({ reason: "room-closed", why: "owner-gone" });
      }
      expect(owners(g)).toHaveLength(1);
      expect(hub.stats().rooms).toBe(0);
      expect(err(back(hub, owner))).toBe("room-not-found");
    });

    it("ready after D, before the timer runs: the commit finds the room closed, resume gets room-not-found", () => {
      const { hub, owner, g, jump } = skewed();
      owner.session.disconnected();
      jump(WAIT - 1000);
      const o2 = back(hub, owner);
      jump(2000);
      commit(o2, { owner: "ready" });
      expect(o2.conn.of("committed")).toHaveLength(0);
      for (const c of [g, o2]) {
        expect(byeOf(c)).toMatchObject({ reason: "room-closed", why: "owner-gone" });
      }
      expect(owners(g)).toHaveLength(1);
      expect(err(back(hub, owner))).toBe("room-not-found");
    });

    it("a join, a resume and a snapshot after D close the room too", () => {
      const a = skewed();
      a.owner.session.disconnected();
      a.jump(WAIT + 1);
      const late = join(a.hub, a.owner.code, "late");
      expect(err(late)).toBe("room-not-found");
      expect(byeOf(a.g)).toMatchObject({ why: "owner-gone" });
      expect(a.hub.stats().rooms).toBe(0);

      const b = skewed();
      b.owner.session.disconnected();
      b.jump(WAIT + 1);
      expect(err(back(b.hub, b.owner))).toBe("room-not-found");

      const c = skewed();
      c.owner.session.disconnected();
      c.jump(WAIT + 1);
      expect(c.hub.snapshot().rooms).toHaveLength(0);
      expect(byeOf(c.g)).toMatchObject({ why: "owner-gone" });
    });

    it("resume while hidden: the owner commits away, sends no ownerBack; the room closes at the first D", () => {
      const { hub, clock, owner, g } = scene(1, true);
      const t0 = clock.now();
      owner.session.disconnected();
      clock.advance(10_000);
      const o2 = back(hub, owner);
      commit(o2, { owner: "away" });
      clock.advance(WAIT - 10_000 - 1);
      expect(hub.stats().rooms).toBe(1);
      expect(owners(g)).toHaveLength(1);
      expect(lastOwner(g)).toEqual(away(t0 + WAIT));
      clock.advance(1);
      for (const c of [g, o2]) {
        expect(byeOf(c)).toMatchObject({ reason: "room-closed", why: "owner-gone" });
      }
    });

    it("drop while loading: a fresh full wait from the drop", () => {
      const { hub, clock, g, o2 } = loading();
      for (let i = 0; i < 3; i++) {
        clock.advance(2000);
        commit(o2); // the loading heartbeat
      }
      const t1 = clock.now();
      o2.session.disconnected();
      expect(lastOwner(g)).toEqual(away(t1 + WAIT));
      clock.advance(WAIT - 1);
      expect(hub.stats().rooms).toBe(1);
      clock.advance(1);
      expect(byeOf(g)).toMatchObject({ reason: "room-closed", why: "owner-gone" });
    });

    it("drop while loading: a resume and ownerBack before that D is Loading again", () => {
      const { hub, clock, owner, g, o2 } = loading();
      o2.session.disconnected();
      clock.advance(WAIT - 1000);
      const o3 = back(hub, owner);
      roomMsg(o3, { ownerBack: true });
      expect(lastOwner(g)).toEqual(loadingMsg);
      clock.advance(2000);
      commit(o3);
      expect(hub.stats().rooms).toBe(1);
    });

    it("hidden while loading: a fresh D; the room closes at it unless ownerBack comes first", () => {
      const a = loading();
      a.clock.advance(1000);
      commit(a.o2, { owner: "away" });
      const t1 = a.clock.now();
      expect(lastOwner(a.g)).toEqual(away(t1 + WAIT));
      a.clock.advance(WAIT - 1);
      expect(a.hub.stats().rooms).toBe(1);
      a.clock.advance(1);
      expect(byeOf(a.g)).toMatchObject({ why: "owner-gone" });

      const b = loading();
      commit(b.o2, { owner: "away" });
      b.clock.advance(WAIT - 1000);
      roomMsg(b.o2, { ownerBack: true });
      expect(lastOwner(b.g)).toEqual(loadingMsg);
      b.clock.advance(2000);
      commit(b.o2);
      expect(b.hub.stats().rooms).toBe(1);
    });

    it("hung page while loading: the watchdog removes it, a fresh D starts; its next message and ownerBack return to Loading", () => {
      const { hub, clock, owner, g, o2 } = loading();
      const before = epochOf(g);
      clock.advance(WATCHDOG_MS); // no commit at all
      expect(lastOwner(g)).toEqual(away(clock.now() + WAIT));
      expect(g.conn.of("host").at(-1)?.hostId).toBeNull();
      o2.send({ t: "send", to: "host", d: "x" });
      expect(o2.conn.of("host").at(-1)?.hostId).toBe(owner.id);
      expect(epochOf(o2)).toBeGreaterThan(before);
      roomMsg(o2, { ownerBack: true });
      expect(lastOwner(g)).toEqual(loadingMsg);
      expect(hub.stats().rooms).toBe(1);
    });

    it("load failure keeps Loading: heartbeats for 30 minutes, no bye; the owner's leave then closes it", () => {
      const { hub, clock, g, o2 } = loading();
      for (let i = 0; i < 900; i++) {
        clock.advance(2000);
        commit(o2);
      }
      expect(hub.stats().rooms).toBe(1);
      expect(byeOf(g)).toBeUndefined();
      expect(byeOf(o2)).toBeUndefined();
      expect(owners(g)).toHaveLength(2);
      o2.send({ t: "leave" });
      expect(byeOf(o2)).toMatchObject({ reason: "left" });
      expect(byeOf(g)).toMatchObject({ reason: "room-closed", why: "owner-left" });
      expect(hub.stats().rooms).toBe(0);
    });

    it("re-election keeps D: drops, resumes and a silent host never move it", () => {
      const { hub, clock, owner, g } = scene(1, true);
      const t0 = clock.now();
      owner.session.disconnected();
      clock.advance(5000);
      const o2 = back(hub, owner); // hidden: no ownerBack
      o2.session.disconnected();
      clock.advance(5000);
      back(hub, owner);
      clock.advance(WATCHDOG_MS * 5); // a silent host: no watchdog runs in Waiting
      expect(g.conn.of("host").at(-1)?.hostId).toBe(owner.id);
      expect(owners(g)).toHaveLength(1);
      expect(lastOwner(g)).toEqual(away(t0 + WAIT));
      expect(clock.pendingTimers()).toBe(1); // only the deadline
      clock.advance(t0 + WAIT - clock.now() - 1);
      expect(hub.stats().rooms).toBe(1);
      clock.advance(1);
      expect(byeOf(g)).toMatchObject({ why: "owner-gone" });
    });

    it("a fixed-owner turn room waits and recovers the same way", () => {
      const { hub, clock } = setup();
      const o = create(hub, { fixedOwner: { waitMs: WAIT } });
      const g = join(hub, o.code);
      o.session.disconnected();
      expect(lastOwner(g)).toEqual(away(clock.now() + WAIT));
      clock.advance(5000);
      const o2 = back(hub, o);
      commit(o2, { owner: "ready" });
      expect(lastOwner(g)).toEqual(presentMsg);
      clock.advance(WAIT * 2);
      expect(hub.stats().rooms).toBe(1);
      o2.session.disconnected();
      clock.advance(WAIT);
      expect(byeOf(g)).toMatchObject({ reason: "room-closed", why: "owner-gone" });
    });
  });

  describe("stale and duplicate messages", () => {
    it("duplicate ownerBack and duplicate ready change nothing", () => {
      const { o2, g } = loading();
      const n = owners(g).length;
      roomMsg(o2, { ownerBack: true }); // Loading
      expect(owners(g)).toHaveLength(n);
      commit(o2, { owner: "ready" }); // Present
      expect(owners(g)).toHaveLength(n + 1);
      roomMsg(o2, { ownerBack: true });
      commit(o2, { owner: "ready" }); // a plain commit
      expect(owners(g)).toHaveLength(n + 1);
      expect(o2.conn.of("error")).toHaveLength(0);
    });

    it("ownerBack and ready from a replaced socket are refused; an old epoch gets stale-epoch", () => {
      const { hub, clock, owner, g } = scene(1, true);
      const o2 = back(hub, owner); // replaces the first socket: a host change, so Waiting
      const D = clock.now() + WAIT;
      expect(lastOwner(g)).toEqual(away(D));
      const n = owners(g).length;
      owner.send({ t: "room", epoch: epochOf(owner), ownerBack: true });
      expect(err(owner)).toBe("not-host");
      owner.send({
        t: "commit",
        epoch: epochOf(owner),
        seq: nextSeq++,
        state: 1,
        out: [],
        owner: "ready",
      });
      expect(owner.conn.of("error")).toHaveLength(2);
      roomMsg(o2, { ownerBack: true, epoch: epochOf(o2) - 1 });
      expect(err(o2)).toBe("stale-epoch");
      commit(o2, { owner: "ready", epoch: epochOf(o2) - 1 });
      expect(o2.conn.of("error")).toHaveLength(2);
      expect(owners(g)).toHaveLength(n);
      expect(lastOwner(g)).toEqual(away(D));
      expect(o2.conn.of("committed")).toHaveLength(0);
      commit(o2, { owner: "ready" }); // the current one works
      expect(lastOwner(g)).toEqual(presentMsg);
    });

    it("ownerBack is ignored in Present, with no error", () => {
      const { owner, g } = scene(1, true);
      roomMsg(owner, { ownerBack: true });
      expect(owners(g)).toHaveLength(0);
      expect(owner.conn.of("error")).toHaveLength(0);
    });
  });

  describe("guests and leaving", () => {
    it("guest says canHost: no guest becomes host, a handoff is refused", () => {
      const { hub } = setup();
      const owner = create(hub, fx, "owner");
      const g = join(hub, owner.code, "g", { canHost: true });
      commit(owner, { realtimePhase: "playing" });
      owner.send({ t: "handoff", epoch: epochOf(owner), to: g.id });
      owner.send({ t: "handoff", epoch: epochOf(owner) });
      expect(owner.conn.of("error").map((e) => e.code)).toEqual(["bad-message", "bad-message"]);
      expect(g.conn.of("host")).toHaveLength(0);
      owner.session.disconnected();
      expect(g.conn.of("host").at(-1)?.hostId).toBeNull();
      g.send({ t: "commit", epoch: epochOf(g), seq: nextSeq++, state: 1, out: [] });
      g.send({ t: "room", epoch: epochOf(g), locked: true });
      g.send({ t: "kick", epoch: epochOf(g), peer: owner.id });
      expect(g.conn.of("error").map((e) => e.code)).toEqual(["not-host", "not-host", "not-host"]);
    });

    it("owner leaves: the owner gets left, everyone else room-closed with owner-left; the room is gone", () => {
      const { hub, clock, owner, gs } = scene(3);
      owner.send({ t: "leave" });
      expect(byeOf(owner)).toEqual({ t: "bye", reason: "left" });
      for (const g of gs) {
        expect(byeOf(g)).toMatchObject({ reason: "room-closed", why: "owner-left" });
        expect(g.conn.closed).toBe(true);
      }
      expect(hub.stats().rooms).toBe(0);
      expect(clock.pendingTimers()).toBe(0);
      expect(err(back(hub, owner))).toBe("room-not-found");
    });

    it("a guest leaving does not close the room", () => {
      const { hub, owner, gs } = scene(2);
      gs[0]?.send({ t: "leave" });
      expect(byeOf(owner)).toBeUndefined();
      expect(hub.stats().rooms).toBe(1);
    });
  });

  describe("owner wait length", () => {
    it("wait changed in a countdown: D keeps its old length, the next wait uses the new one", () => {
      const { hub, clock, owner, g } = scene(1, true);
      const t0 = clock.now();
      owner.session.disconnected();
      clock.advance(5000);
      const o2 = back(hub, owner);
      roomMsg(o2, { ownerWaitMs: 20_000 });
      expect(lastOwner(g)).toEqual(away(t0 + WAIT, 20_000));
      roomMsg(o2, { ownerBack: true });
      commit(o2, { owner: "ready" });
      expect(lastOwner(g)).toEqual({ ...presentMsg, waitMs: 20_000 });
      const t1 = clock.now();
      o2.session.disconnected();
      expect(lastOwner(g)).toEqual(away(t1 + 20_000, 20_000));
      clock.advance(20_000 - 1);
      expect(hub.stats().rooms).toBe(1);
      clock.advance(1);
      expect(byeOf(g)).toMatchObject({ why: "owner-gone" });
    });

    it("a shorter wait set during the countdown does not shorten it", () => {
      const { hub, clock, owner, g } = scene(1, true);
      const t0 = clock.now();
      owner.session.disconnected();
      const o2 = back(hub, owner);
      roomMsg(o2, { ownerWaitMs: 10_000 });
      clock.advance(WAIT - 1);
      expect(hub.stats().rooms).toBe(1);
      clock.advance(1);
      expect(clock.now()).toBe(t0 + WAIT);
      expect(byeOf(g)).toMatchObject({ why: "owner-gone" });
    });
  });

  describe("no empty-room expiry", () => {
    it("long wait across the old TTL: the room lives to D, not 30 minutes", () => {
      const { hub, clock } = setup();
      const owner = create(hub, { mode: "realtime", fixedOwner: { waitMs: 60 * MIN } });
      const gs = [join(hub, owner.code, "a"), join(hub, owner.code, "b")];
      owner.session.disconnected();
      for (const g of gs) g.session.disconnected();
      clock.advance(31 * MIN);
      expect(hub.stats().rooms).toBe(1);
      clock.advance(28 * MIN); // 59
      expect(hub.stats().rooms).toBe(1);
      clock.advance(MIN - 1);
      expect(hub.stats().rooms).toBe(1);
      clock.advance(1);
      expect(hub.stats().rooms).toBe(0);
      expect(clock.pendingTimers()).toBe(0);
    });
  });

  describe("lateJoin lock", () => {
    it("the Start commit leaves the room open, phase ended locks it, room { locked } is refused", () => {
      const { hub } = setup();
      const h = create(hub, { mode: "realtime", lateJoin: true });
      expect(h.conn.of("welcome")[0]?.room.lateJoin).toBe(true);
      const g1 = join(hub, h.code, "g1");
      expect(g1.conn.of("welcome")[0]?.room.lateJoin).toBe(true);
      commit(h, { realtimePhase: "playing" });
      expect(h.conn.of("room")).toHaveLength(0);
      const late = join(hub, h.code, "late");
      expect(late.conn.of("welcome")).toHaveLength(1);
      expect(late.conn.of("welcome")[0]?.room.locked).toBe(false);

      roomMsg(h, { locked: true });
      roomMsg(h, { locked: false });
      expect(h.conn.of("error").map((e) => e.code)).toEqual(["bad-message", "bad-message"]);
      expect(h.conn.of("room")).toHaveLength(0);
      roomMsg(h, { maxPeers: 5 });
      expect(h.conn.of("room").at(-1)).toEqual({ t: "room", locked: false, maxPeers: 5 });

      commit(h, { realtimePhase: "ended" });
      expect(g1.conn.of("room").at(-1)).toMatchObject({ locked: true });
      expect(err(join(hub, h.code, "after"))).toBe("room-locked");
      const snap = hub.snapshot().rooms[0];
      expect(snap).toMatchObject({ lateJoin: true, locked: true });
      commit(h, { realtimePhase: "lobby" });
      expect(g1.conn.of("room").at(-1)).toMatchObject({ locked: false });
    });

    it("a room without lateJoin still locks at the start", () => {
      const { hub } = setup();
      const h = create(hub, { mode: "realtime" });
      commit(h, { realtimePhase: "playing" });
      expect(h.conn.of("room").at(-1)).toMatchObject({ locked: true });
      expect(h.conn.of("welcome")[0]?.room).not.toHaveProperty("lateJoin");
    });
  });
});

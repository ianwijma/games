/**
 * Reproductions for the open design findings of slice 2C (docs/mine-or-die/specs/2c-stream-scale.md).
 * They PASS on today's code and document today's hazardous behaviour; each is meant to be flipped
 * into a regression test once the finding is fixed.
 */
import type { ServerMessage } from "@games/protocol";
import { PROTOCOL_VERSION } from "@games/protocol";
import { describe, expect, it } from "vitest";
import { createFakeClock } from "./clock";
import { type Connection, Hub, type HubOptions, type Session } from "./hub";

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
}

interface Client {
  conn: FakeConn;
  session: Session;
  id: string;
  code: string;
  send(m: unknown): void;
}

function setup(options: HubOptions = {}) {
  const clock = createFakeClock();
  let counter = 1;
  const randomBytes = (n: number) => {
    const out = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      counter = (counter * 1103515245 + 12345) >>> 0;
      out[i] = (counter >>> 16) & 0xff;
    }
    return out;
  };
  return { clock, hub: new Hub({ clock, randomBytes, ...options }) };
}

const base = { v: PROTOCOL_VERSION, game: "repro", gameVersion: 1 };

function open(hub: Hub, first: Record<string, unknown>): Client {
  const conn = new FakeConn();
  const session = hub.connect(conn);
  const c: Client = { conn, session, id: "", code: "", send: (m) => session.receive(m) };
  c.send(first);
  const w = conn.of("welcome").at(-1);
  if (w) {
    c.id = w.you;
    c.code = w.room.code;
  }
  return c;
}

const create = (hub: Hub) => open(hub, { t: "create", ...base, mode: "turn", name: "host" });
const join = (hub: Hub, code: string, name: string) =>
  open(hub, { t: "join", ...base, code, name });

describe("2C reproductions: relay", () => {
  it("R3-B4b / R3-B5: a rate-limited commit on an open socket gets an error naming its seq, never a committed, and its out is lost", () => {
    const { hub, clock } = setup({ rateLimit: { burst: 2, perSecond: 1 } });
    const h = create(hub); // 1 token used, 1 left
    const guest = join(hub, h.code, "guest");
    h.send({ t: "commit", epoch: 1, seq: 0, state: "a", out: [] }); // last token
    expect(h.conn.of("committed").map((m) => m.seq)).toEqual([0]);
    guest.conn.sent = [];

    h.send({ t: "commit", epoch: 1, seq: 1, state: "b", out: [{ to: guest.id, d: "piece-1" }] });
    // An error that names seq 1; no committed for seq 1; the socket stays open; the guest hears nothing.
    expect(h.conn.of("error").at(-1)).toMatchObject({ code: "rate-limited", seq: 1 });
    expect(h.conn.of("committed").map((m) => m.seq)).toEqual([0]);
    expect(h.conn.closed).toBe(false);
    expect(guest.conn.of("msg")).toHaveLength(0);

    // A later commit with a higher seq (seq 1 is simply skipped) is accepted; committed echoes
    // exactly that seq, not a cumulative one.
    clock.advance(1000);
    h.send({ t: "commit", epoch: 1, seq: 2, state: "c", out: [{ to: guest.id, d: "piece-2" }] });
    expect(h.conn.of("committed").map((m) => m.seq)).toEqual([0, 2]);
    expect(guest.conn.of("msg").map((m) => m.d)).toEqual(["piece-2"]);
  });

  it("R3-B4b: a stale-epoch commit on an open socket is answered with an error that names its seq (no committed, no out)", () => {
    const { hub } = setup();
    const h = create(hub);
    const guest = join(hub, h.code, "guest");
    guest.conn.sent = [];
    h.send({ t: "commit", epoch: 99, seq: 0, state: "x", out: [{ to: guest.id, d: "lost" }] });
    expect(h.conn.of("error").at(-1)).toMatchObject({ code: "stale-epoch", seq: 0 });
    expect(h.conn.of("committed")).toHaveLength(0);
    expect(h.conn.closed).toBe(false);
    expect(guest.conn.of("msg")).toHaveLength(0);
    h.send({ t: "commit", epoch: 1, seq: 5, state: "y", out: [] });
    expect(h.conn.of("committed").map((m) => m.seq)).toEqual([5]);
    // seq must increase, and a guest's commit (not-host), also name their seq.
    h.send({ t: "commit", epoch: 1, seq: 3, state: "z", out: [] });
    expect(h.conn.of("error").at(-1)).toMatchObject({ code: "bad-message", seq: 3 });
    guest.send({ t: "commit", epoch: 1, seq: 9, state: "z", out: [] });
    expect(guest.conn.of("error").at(-1)).toMatchObject({ code: "not-host", seq: 9 });
  });

  it("R3-B5: a rate-limited message that is not a commit carries no seq", () => {
    const { hub } = setup({ rateLimit: { burst: 2, perSecond: 1 } });
    const h = create(hub);
    h.send({ t: "ping", n: 1 });
    h.send({ t: "ping", n: 2, seq: 4 });
    const err = h.conn.of("error").at(-1);
    expect(err).toMatchObject({ code: "rate-limited" });
    expect(err).not.toHaveProperty("seq");
  });

  it("host rate: the host sustains 100 msgs/s, a guest at 100/s is refused, and the old host drops back to 60/s after a handoff", () => {
    const { hub, clock } = setup();
    const h = create(hub);
    const guest = join(hub, h.code, "guest");
    const run = (c: Client, perSec: number, seconds: number) => {
      for (let s = 0; s < seconds; s++) {
        for (let i = 0; i < perSec; i++) {
          clock.advance(1000 / perSec);
          c.send({ t: "ping", n: i });
        }
      }
    };
    run(h, 100, 10);
    expect(h.conn.of("error")).toHaveLength(0);
    run(guest, 100, 10);
    expect(guest.conn.of("error").length).toBeGreaterThan(0);

    h.send({ t: "handoff", epoch: 1, to: guest.id });
    expect(h.conn.of("bye")).toHaveLength(0);
    h.conn.sent = [];
    guest.conn.sent = [];
    clock.advance(10_000);
    run(guest, 100, 10);
    expect(guest.conn.of("error")).toHaveLength(0);
    run(h, 100, 10);
    expect(h.conn.of("error").length).toBeGreaterThan(0);
  });

  it("repro R3-M4: a volatile message skips a target over volatileDropBytes while a small-buffer target still gets it", () => {
    const { hub } = setup({ volatileDropBytes: 1000 });
    const h = create(hub);
    const slow = join(hub, h.code, "slow");
    const fast = join(hub, h.code, "fast");
    slow.conn.bufferedAmount = 1001;
    fast.conn.bufferedAmount = 10;
    slow.conn.sent = [];
    fast.conn.sent = [];

    h.send({ t: "send", to: [slow.id, fast.id], ch: "volatile", d: "snap" });
    expect(slow.conn.of("msg")).toHaveLength(0);
    expect(fast.conn.of("msg").map((m) => m.d)).toEqual(["snap"]);

    // Reliable traffic is not dropped by the same buffer, and exactly at the limit still sends.
    h.send({ t: "send", to: [slow.id], ch: "reliable", d: "keep" });
    expect(slow.conn.of("msg").map((m) => m.d)).toEqual(["keep"]);
    slow.conn.bufferedAmount = 1000;
    h.send({ t: "send", to: [slow.id], ch: "volatile", d: "edge" });
    expect(slow.conn.of("msg").map((m) => m.d)).toEqual(["keep", "edge"]);
  });
});

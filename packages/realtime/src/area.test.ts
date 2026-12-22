/**
 * The rows of the 2C area tables, one by one, with no relay: the owner's streams, window, bucket and
 * refusal handling (`AreaOwner`), the guest's table and ack timing (`AreaGuest`). The table-level
 * tests that run the whole path are in `world.test.ts`.
 */
import type { Json } from "@games/protocol";
import { describe, expect, it, vi } from "vitest";
import { AreaGuest, AreaOwner, relayMessageBytes } from "./area";
import {
  AREA_ACKS_PER_SECOND,
  AREA_COMMIT_ALLOWANCE_BYTES,
  AREA_PIECE_BYTES,
  AREA_SEAT_COMMIT_BYTES,
  AREA_WINDOW_BYTES,
  OWNER_UPLOAD_BURST_BYTES,
  OWNER_UPLOAD_BYTES_PER_S,
  type WorldCache,
} from "./types";
import type { PageToSim } from "./worker";

const HOST = "host-1";
const ROUND = 7;

function setup() {
  const posted: PageToSim[] = [];
  const reports: string[] = [];
  const clock = { now: 0, sent: 0, queued: 0 };
  const owner = new AreaOwner({
    now: () => clock.now,
    sentBytes: () => clock.sent,
    queuedBytes: () => clock.queued,
    post: (message) => posted.push(message),
    report: (what) => reports.push(what),
  });
  const seats = ["a", "b", "c"];
  const all = () => true;
  /** Asks for `seat`, answers with `pieces`, returns the stream number. */
  const feed = (seat: string, pieces: Json[]) => {
    const asks = owner.wants([seat], all);
    const s = asks[0]?.s as number;
    owner.enqueue(seat, s, pieces);
    return s;
  };
  const plan = (order: string[] = seats, maxBytes = 64_000) =>
    owner.plan({ host: HOST, round: ROUND, worldEpoch: 1, order, eligible: all, maxBytes });
  return { owner, posted, reports, clock, feed, plan };
}

/** A piece whose whole relay message is `bytes` long, as the first piece (s 1, q 1) of the round. */
function pieceOf(bytes: number, s = 1, q = 1): Json {
  const base = relayMessageBytes(HOST, { k: "ar", r: ROUND, we: 1, s, q, d: { pad: "" } });
  return { pad: "x".repeat(bytes - base) };
}

const piece = (n: number): Json => ({ pad: "y".repeat(n) });

describe("a piece's size is the whole relay message", () => {
  it("counts the wrapper, the numbers and the escapes", () => {
    const plain = relayMessageBytes(HOST, { k: "ar", r: 1, we: 1, s: 1, q: 1, d: { pad: "x" } });
    const escaped = relayMessageBytes(HOST, { k: "ar", r: 1, we: 1, s: 1, q: 1, d: { pad: '"' } });
    const wide = relayMessageBytes(HOST, { k: "ar", r: 1, we: 1, s: 1, q: 1, d: { pad: "字" } });
    expect(escaped - plain).toBe(1); // `\"` is two bytes
    expect(wide - plain).toBe(2); // three bytes for one character
    expect(plain).toBeGreaterThan(90); // the wrapper is in it
  });

  it("exactly AREA_PIECE_BYTES passes; one byte more is dropped, reported once, and resets the stream", () => {
    const { feed, plan, reports } = setup();
    feed("a", [pieceOf(AREA_PIECE_BYTES)]);
    const ok = plan();
    expect(ok.out).toHaveLength(1);
    expect(ok.bytes).toBe(AREA_PIECE_BYTES);
    expect(reports).toEqual([]);

    const big = setup();
    const bigS = big.feed("a", [pieceOf(AREA_PIECE_BYTES + 1), pieceOf(1000)]);
    const none = big.plan();
    expect(none.out).toEqual([]);
    expect(big.reports).toHaveLength(1);
    expect(big.reports[0]).toContain(`${AREA_PIECE_BYTES + 1} bytes`);
    expect(big.posted).toContainEqual({ t: "areaReset", seat: "a" });
    expect(big.owner.streamNumber("a")).toBe(bigS + 1);
    expect(big.owner.queued("a")).toBe(0); // the stream's queue went with the reset
    expect(big.owner.stats.oversize).toBe(1);
    // The same bug again: reset again, but reported once.
    big.feed("a", [pieceOf(AREA_PIECE_BYTES + 1, bigS + 1)]);
    big.plan();
    expect(big.reports).toHaveLength(1);
    expect(big.owner.stats.oversize).toBe(2);
  });
});

describe("the window and the commit", () => {
  it("never puts more than AREA_WINDOW_BYTES in flight; an ack that releases lets the next go", () => {
    const { owner, feed, plan } = setup();
    feed("a", [pieceOf(6_000), pieceOf(6_000), pieceOf(6_000), pieceOf(6_000)]);
    const first = plan();
    expect(first.out).toHaveLength(1); // 8 KB a seat a commit: one piece of 6 KB
    first.commit(10);
    plan().commit(11);
    expect(owner.openBytes("a")).toBeLessThanOrEqual(AREA_WINDOW_BYTES);
    expect(owner.openBytes("a")).toBeGreaterThan(11_000);
    // The third would make 18 KB: not placed.
    expect(plan().out).toEqual([]);
    expect(owner.queued("a")).toBe(2);
    const s = owner.streamNumber("a") as number;
    expect(owner.onAck("a", { r: ROUND, we: 1, s, cid: "c1", q: 1, g: null }, ROUND, 1)).toBe(true);
    expect(plan().out).toHaveLength(1);
  });

  it("at most AREA_SEAT_COMMIT_BYTES a seat a commit, and the allowance a commit", () => {
    const { feed, plan, owner } = setup();
    const many = Array.from({ length: 10 }, () => pieceOf(1_000));
    for (const seat of ["a", "b", "c", "d", "e", "f"]) feed(seat, many);
    const p = plan(["a", "b", "c", "d", "e", "f"]);
    const bySeat = new Map<string, number>();
    for (const e of p.out) bySeat.set(e.to as string, (bySeat.get(e.to as string) ?? 0) + 1000);
    for (const bytes of bySeat.values()) expect(bytes).toBeLessThanOrEqual(AREA_SEAT_COMMIT_BYTES);
    expect(p.bytes).toBeLessThanOrEqual(AREA_COMMIT_ALLOWANCE_BYTES);
    expect(owner.stats.lastAllowance).toBe(AREA_COMMIT_ALLOWANCE_BYTES);
  });

  it("seats take turns: the next commit starts after the last seat served", () => {
    const { feed, plan } = setup();
    const order = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"];
    for (const seat of order)
      feed(
        seat,
        Array.from({ length: 6 }, () => pieceOf(5_000)),
      );
    const served: string[][] = [];
    for (let k = 0; k < 3; k++) {
      const p = plan(order);
      served.push(p.out.map((e) => e.to as string));
      p.commit(20 + k);
    }
    // 40,000 bytes of 5 KB pieces: eight a commit, one a seat (two would pass 8 KB), so the
    // ninth seat waits and then goes first.
    expect(served[0]).toHaveLength(8);
    expect(served[0]).not.toContain("i");
    expect(served[1]?.[0]).toBe("i");
    expect(new Set([...served.flat()]).size).toBe(10);
  });

  it("maxBytes (the room left in 64,000) caps a commit", () => {
    const { feed, plan } = setup();
    for (const seat of ["a", "b", "c"]) feed(seat, [pieceOf(8_000)]);
    const p = plan(["a", "b", "c"], 17_000);
    expect(p.out).toHaveLength(2);
    expect(p.bytes).toBeLessThanOrEqual(17_000);
  });

  it("a piece is numbered, charged to the window and submitted only when its commit was sent", () => {
    const { feed, plan, owner } = setup();
    feed("a", [pieceOf(3_000), pieceOf(3_000)]);
    const p = plan();
    expect(owner.openBytes("a")).toBe(0);
    expect(owner.queued("a")).toBe(2);
    // The commit was not sent (no link): nothing was charged, the piece stays queued and unnumbered.
    const again = plan();
    expect(again.out[0]?.d).toMatchObject({ q: 1 });
    again.commit(5);
    expect(owner.openBytes("a")).toBeGreaterThan(2_900);
    void p;
  });
});

describe("the one upload bucket", () => {
  it("is charged with the growth of sentBytes and refilled by time; the allowance is tokens minus the floor", () => {
    const { feed, plan, clock, owner } = setup();
    feed("a", [pieceOf(5_000)]);
    // 60,000 bytes of other traffic leave 5,536 in the bucket: below the 16 KB floor, no area.
    clock.sent = 60_000;
    expect(plan().out).toEqual([]);
    expect(owner.stats.lastAllowance).toBe(0);
    expect(owner.stats.charged).toBe(60_000);
    // 100 ms later the bucket got 23,000 back: 28,536 - 16,384 = 12,152 for area.
    clock.now = 100;
    const p = plan();
    expect(owner.stats.lastAllowance).toBe(
      Math.floor(OWNER_UPLOAD_BURST_BYTES - 60_000 + 0.1 * OWNER_UPLOAD_BYTES_PER_S - 16_384),
    );
    expect(p.out).toHaveLength(1);
    // A second of quiet refills it to the burst, no more.
    clock.now = 5_000;
    plan();
    expect(owner.stats.tokens).toBe(OWNER_UPLOAD_BURST_BYTES);
  });

  it("the bucket may go below zero; only area waits for it", () => {
    const { feed, plan, clock, owner } = setup();
    feed("a", [pieceOf(5_000)]);
    clock.sent = 200_000; // a heavy baseline
    expect(plan().out).toEqual([]);
    expect(owner.stats.tokens).toBeLessThan(0);
    clock.now = 1_000; // 230,000 back
    clock.sent = 200_000;
    plan();
    expect(owner.stats.tokens).toBeGreaterThan(0);
  });

  it("no piece is placed while queuedBytes() is above 64 KB; 64 KB exactly is fine", () => {
    const { feed, plan, clock, owner } = setup();
    feed("a", [pieceOf(5_000)]);
    clock.queued = 64 * 1024 + 1;
    expect(plan().out).toEqual([]);
    expect(owner.stats.lastAllowance).toBe(0);
    clock.queued = 64 * 1024;
    expect(plan().out).toHaveLength(1);
  });
});

describe("the owner's table", () => {
  const valid = (s: number, extra: Record<string, unknown> = {}) => ({
    r: ROUND,
    we: 1,
    s,
    cid: "cache-a",
    q: 1,
    g: { installed: ["k"] },
    ...extra,
  });

  function sent2() {
    const t = setup();
    // 5 KB pieces: one a seat a commit, so two commits number pieces 1 and 2 (next is 3).
    const s = t.feed("a", [pieceOf(5_000), pieceOf(5_000), pieceOf(5_000)]);
    t.plan().commit(1);
    t.plan().commit(2);
    t.posted.length = 0;
    return { ...t, s };
  }

  it("a valid ack releases the window and posts the news to the worker", () => {
    const { owner, posted, s } = sent2();
    expect(owner.onAck("a", valid(s, { q: 1 }), ROUND, 1)).toBe(true);
    expect(posted).toEqual([{ t: "areaAck", seat: "a", news: { installed: ["k"] } }]);
    expect(owner.openBytes("a")).toBeLessThan(5_300);
  });

  it("an ack of another round, world epoch or stream, or for a piece never sent, is ignored whole", () => {
    const { owner, posted, s } = sent2();
    const before = owner.openBytes("a");
    expect(owner.onAck("a", valid(s, { r: ROUND - 1 }), ROUND, 1)).toBe(false);
    expect(owner.onAck("a", valid(s, { we: 2 }), ROUND, 1)).toBe(false);
    expect(owner.onAck("a", valid(s - 1), ROUND, 1)).toBe(false);
    expect(owner.onAck("a", valid(s, { q: 3 }), ROUND, 1)).toBe(false); // next is 3: q must be below
    expect(owner.onAck("a", valid(s, { q: 999 }), ROUND, 1)).toBe(false);
    expect(owner.onAck("a", valid(s, { q: -1 }), ROUND, 1)).toBe(false);
    expect(owner.onAck("a", valid(s, { cid: "" }), ROUND, 1)).toBe(false);
    expect(owner.onAck("nobody", valid(s), ROUND, 1)).toBe(false);
    expect(posted).toEqual([]);
    expect(owner.openBytes("a")).toBe(before);
    expect(owner.streamNumber("a")).toBe(s);
  });

  it("a valid reset ack restarts the stream before any credit; a new cache id does too", () => {
    const { owner, posted, s } = sent2();
    expect(owner.onAck("a", valid(s, { reset: 1, q: 2 }), ROUND, 1)).toBe(true);
    expect(posted).toEqual([{ t: "areaReset", seat: "a" }]); // no areaAck: the credit was not taken
    expect(owner.streamNumber("a")).toBe(s + 1);
    expect(owner.openBytes("a")).toBe(0);

    const t = sent2();
    expect(t.owner.onAck("a", valid(t.s, { q: 1 }), ROUND, 1)).toBe(true); // first cid: recorded
    t.posted.length = 0;
    expect(t.owner.onAck("a", valid(t.s, { q: 1, cid: "cache-b" }), ROUND, 1)).toBe(true);
    expect(t.posted).toEqual([{ t: "areaReset", seat: "a" }]);
    expect(t.owner.streamNumber("a")).toBe(t.s + 1);
    // The old stream's acks are stale now.
    expect(t.owner.onAck("a", valid(t.s, { cid: "cache-b" }), ROUND, 1)).toBe(false);
  });

  it("a reset clears open, queue and numbering: pieces flow again from 1 at once", () => {
    const { owner, feed, plan, s } = sent2();
    owner.reset("a");
    expect(owner.openBytes("a")).toBe(0);
    expect(owner.queued("a")).toBe(0);
    const s2 = feed("a", [pieceOf(3_000)]);
    expect(s2).toBe(s + 1);
    const p = plan();
    expect(p.out).toHaveLength(1);
    expect(p.out[0]?.d).toMatchObject({ s: s + 1, q: 1 });
  });

  it("an answer to a stream that was reset since is dropped", () => {
    const { owner } = setup();
    const asks = owner.wants(["a"], () => true);
    const asked = asks[0]?.s as number;
    owner.reset("a");
    owner.enqueue("a", asked, [piece(100)]);
    expect(owner.queued("a")).toBe(0);
  });
});

describe("R3-B5: a piece is queued, submitted, accepted", () => {
  function twoCommits() {
    const t = setup();
    t.feed("a", [pieceOf(3_000), pieceOf(3_000), pieceOf(3_000)]);
    t.feed("b", [pieceOf(3_000), pieceOf(3_000)]);
    const first = t.plan(["a", "b"]);
    first.commit(10);
    const second = t.plan(["a"]);
    second.commit(11);
    t.posted.length = 0;
    return t;
  }

  it("an error that names the commit resets the stream of every seat with pieces in it", () => {
    const { owner, posted } = twoCommits();
    const a = owner.streamNumber("a") as number;
    const b = owner.streamNumber("b") as number;
    owner.commitRefused(10);
    expect(owner.streamNumber("a")).toBe(a + 1);
    expect(owner.streamNumber("b")).toBe(b + 1);
    expect(posted.filter((m) => m.t === "areaReset")).toHaveLength(2);
    expect(owner.stats.refusedCommits).toBe(1);
  });

  it("a committed for a later seq proves the older unconfirmed commit was refused", () => {
    const { owner } = twoCommits();
    const a = owner.streamNumber("a") as number;
    const b = owner.streamNumber("b") as number;
    owner.committed(11); // 10 never got its own answer
    expect(owner.streamNumber("a")).toBe(a + 1);
    expect(owner.streamNumber("b")).toBe(b + 1);
  });

  it("a committed for the commit itself accepts it; nothing resets, a later refusal finds nothing", () => {
    const { owner } = twoCommits();
    const a = owner.streamNumber("a") as number;
    owner.committed(10);
    owner.committed(11);
    owner.commitRefused(10);
    expect(owner.streamNumber("a")).toBe(a);
    expect(owner.stats.refusedCommits).toBe(0);
  });

  it("a stream that was reset since is not reset again by the old commit's refusal", () => {
    const { owner } = twoCommits();
    const a = owner.streamNumber("a") as number;
    owner.reset("a"); // a gap ack, say
    owner.commitRefused(10);
    expect(owner.streamNumber("a")).toBe(a + 1);
  });

  it("every stream restarts on resetAll, and nothing submitted counts any more", () => {
    const { owner } = twoCommits();
    const a = owner.streamNumber("a") as number;
    owner.resetAll();
    expect(owner.streamNumber("a")).toBe(a + 1);
    owner.commitRefused(10);
    expect(owner.streamNumber("a")).toBe(a + 1);
  });

  it("a stream number only grows, also after a seat left and came back", () => {
    const { owner, feed } = setup();
    const s1 = feed("a", [piece(10)]);
    owner.reset("a");
    owner.drop("a");
    const s3 = feed("a", [piece(10)]);
    expect(s3).toBeGreaterThan(s1 + 1);
  });
});

// -- guest ------------------------------------------------------------------------------------

function guestSetup() {
  const calls: string[] = [];
  const def: WorldCache<{ n: number }> = {
    create: () => ({ n: 0 }),
    apply: vi.fn((_cache, d) => {
      calls.push(`apply:${(d as { v?: number }).v}`);
      return (d as { done?: boolean }).done === true;
    }),
    reset: vi.fn(() => void calls.push("reset")),
    news: vi.fn(() => ({ n: calls.length })),
  };
  const cache = def.create();
  const guest = new AreaGuest("cid-1");
  const piece = (s: number, q: number, v = q, extra: Record<string, unknown> = {}) =>
    guest.piece({ r: 5, we: 1, s, q, d: { v, ...extra } }, 1_000, 0, cache, def);
  return { guest, def, cache, calls, piece };
}

describe("the guest's table", () => {
  it("pieces that came before the cache existed: the first ack after the install is a reset ack of that stream", () => {
    const { guest, def, cache } = guestSetup();
    guest.missed({ r: 5, we: 1, s: 3 });
    guest.forget(5); // the full game installed: the new round's cache
    const ack = guest.take(0, cache, def);
    expect(ack).toMatchObject({ r: 5, we: 1, s: 3, q: 0, reset: 1 });
    expect(guest.take(1, cache, def)).toBeNull(); // once
    // Missed pieces of another round are forgotten with the install.
    guest.missed({ r: 4, we: 1, s: 1 });
    guest.forget(5);
    expect(guest.take(2, cache, def)).toBeNull();
    // A newer stream adopted later restarts on its own: no reset ack for the older one.
    guest.missed({ r: 5, we: 1, s: 3 });
    guest.piece({ r: 5, we: 1, s: 4, q: 1, d: { v: 1 } }, 1_000, 0, cache, def);
    expect(guest.take(3, cache, def)?.reset).toBeUndefined();
  });

  it("adopts a newer stream (last 0, partial items dropped) and takes the next piece in order", () => {
    const { guest, calls, piece } = guestSetup();
    piece(1, 1);
    expect(calls).toEqual(["reset", "apply:1"]);
    expect([guest.r, guest.we, guest.s, guest.last]).toEqual([5, 1, 1, 1]);
    piece(1, 2);
    expect(guest.last).toBe(2);
    calls.length = 0;
    piece(2, 1); // a newer stream: adopt
    expect(calls).toEqual(["reset", "apply:1"]);
    expect(guest.last).toBe(1);
  });

  it("drops older rounds, epochs and streams without credit", () => {
    const { guest, def, cache, piece, calls } = guestSetup();
    piece(3, 1);
    calls.length = 0;
    piece(2, 2); // older stream
    guest.piece({ r: 4, we: 1, s: 9, q: 5, d: { v: 5 } }, 1_000, 0, cache, def); // older round
    guest.piece({ r: 5, we: 0, s: 9, q: 5, d: { v: 5 } }, 1_000, 0, cache, def); // older epoch
    expect(calls).toEqual([]);
    expect(guest.last).toBe(1);
    expect(guest.take(0, cache, def)).toBeNull(); // no credit: nothing due yet
  });

  it("a duplicate is dropped and acknowledged again", () => {
    const { guest, cache, def, piece, calls } = guestSetup();
    piece(1, 1);
    piece(1, 2);
    guest.take(0, cache, def);
    calls.length = 0;
    piece(1, 2); // a resent commit's out
    expect(calls).toEqual([]);
    const ack = guest.take(10, cache, def);
    expect(ack).toMatchObject({ k: "aa", r: 5, we: 1, s: 1, cid: "cid-1", q: 2 });
  });

  it("a gap drops partial items and makes the next ack a reset ack at once, with no credit", () => {
    const { guest, cache, def, piece, calls } = guestSetup();
    piece(1, 1);
    guest.take(0, cache, def);
    calls.length = 0;
    piece(1, 5); // gap
    expect(calls).toEqual(["reset"]);
    const ack = guest.take(1, cache, def);
    expect(ack).toMatchObject({ reset: 1, q: 1 });
    // The ack carried the reset once.
    expect(guest.take(2, cache, def)).toBeNull();
  });

  it("acknowledges at 8,192 bytes of credit, 250 ms after the first piece, or with news", () => {
    const { guest, cache, def } = guestSetup();
    const send = (q: number, bytes: number, now: number, done = false) =>
      guest.piece({ r: 5, we: 1, s: 1, q, d: { v: q, done } }, bytes, now, cache, def);
    send(1, 4_000, 0);
    expect(guest.take(100, cache, def)).toBeNull();
    send(2, 4_192, 100);
    expect(guest.take(101, cache, def)?.q).toBe(2); // 8,192 reached
    send(3, 100, 1_000);
    expect(guest.take(1_100, cache, def)).toBeNull(); // 100 ms after the first unacked piece
    expect(guest.take(1_250, cache, def)?.q).toBe(3); // 250 ms
    send(4, 100, 2_000, true); // an item finished: news
    expect(guest.take(2_001, cache, def)?.q).toBe(4);
  });

  it("sends at most AREA_ACKS_PER_SECOND acks a second", () => {
    const { guest, cache, def } = guestSetup();
    let sent = 0;
    for (let k = 1; k <= 30; k++) {
      guest.piece({ r: 5, we: 1, s: 1, q: k, d: { v: k, done: true } }, 100, k * 10, cache, def);
      if (guest.take(k * 10, cache, def)) sent++;
    }
    expect(sent).toBe(AREA_ACKS_PER_SECOND); // 300 ms: only 8 of 30 went
    // After the second passed another one goes.
    guest.piece({ r: 5, we: 1, s: 1, q: 31, d: { v: 31, done: true } }, 100, 1_100, cache, def);
    expect(guest.take(1_100, cache, def)).not.toBeNull();
  });

  it("an ack names the news of the cache (`g`)", () => {
    const { guest, cache, def } = guestSetup();
    guest.piece({ r: 5, we: 1, s: 1, q: 1, d: { v: 1, done: true } }, 100, 0, cache, def);
    const ack = guest.take(1, cache, def);
    expect(ack?.g).toEqual({ n: expect.any(Number) });
    expect(def.news).toHaveBeenCalledTimes(1);
  });

  it("a cache that throws on a piece drops its partial items and the piece still earns credit", () => {
    const { guest, cache, def } = guestSetup();
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    (def.apply as ReturnType<typeof vi.fn>).mockImplementationOnce(() => {
      throw new Error("bad item");
    });
    guest.piece({ r: 5, we: 1, s: 1, q: 1, d: { v: 1 } }, 100, 0, cache, def);
    expect(guest.last).toBe(1);
    expect(def.reset).toHaveBeenCalled();
    spy.mockRestore();
  });

  it("forget() starts over: the next stream is adopted whatever its numbers", () => {
    const { guest, piece, calls } = guestSetup();
    piece(5, 1);
    guest.forget();
    calls.length = 0;
    piece(1, 1);
    expect(calls).toEqual(["reset", "apply:1"]);
  });
});

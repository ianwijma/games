/**
 * Area transport (2C, games with a `world`): how the pieces of the world travel from the owner's
 * page to each guest. The game decides what an item is; the core wraps, measures, numbers, paces
 * and delivers the pieces. Two classes, both plain logic with no clock of their own:
 *
 * - `AreaOwner`: per seat a stream (stream number `s`, next piece number, bytes in flight, the
 *   queue of pieces waiting), the owner's one upload bucket, and the three states of a piece:
 *   queued (in a seat's queue), submitted (numbered and charged to the window when its commit is
 *   sent) and accepted (the relay's `committed` for that commit). A commit is refused only by an
 *   `error` that names its `seq`, or by a `committed` for a later `seq`; either resets the stream
 *   of every seat with pieces in it.
 * - `AreaGuest`: what a guest keeps of the stream it is sent (`r`, `we`, `s`, the last piece in
 *   order) and when it acknowledges.
 */
import type { PlayerId } from "@games/game";
import { utf8Length } from "@games/net";
import type { Json, Outgoing } from "@games/protocol";
import {
  AREA_ACK_AFTER_MS,
  AREA_ACK_CREDIT_BYTES,
  AREA_ACKS_PER_SECOND,
  AREA_COMMIT_ALLOWANCE_BYTES,
  AREA_FLOOR,
  AREA_PIECE_BYTES,
  AREA_QUEUED_STOP_BYTES,
  AREA_SEAT_COMMIT_BYTES,
  AREA_WINDOW_BYTES,
  OWNER_UPLOAD_BURST_BYTES,
  OWNER_UPLOAD_BYTES_PER_S,
  type WorldCache,
} from "./types";
import type { AreaAckMessage, AreaPieceMessage } from "./wire";
import type { PageToSim } from "./worker";

/**
 * The whole relay message a guest receives for room message `d` from `from`, in UTF-8: the wrapper
 * `{t: "msg", from, ch, d}`, escapes included. The owner measures a piece with it before it sends
 * and the guest measures what arrived with it, so both charge the same number to the window.
 * This is the unpacked message, as the guest's handler sees it: on the wire `d` may travel packed
 * (decision 240), which is never longer, so the window and the commit allowance are planned on an
 * upper bound. The 64,000 and 48,000 limits themselves are checked on the packed frame by the net
 * client.
 */
export function relayMessageBytes(from: PlayerId, d: Json): number {
  return utf8Length(JSON.stringify({ t: "msg", from, ch: "reliable", d }));
}

const isInt = (value: unknown): value is number => Number.isInteger(value);

// -- owner ------------------------------------------------------------------------------------

interface Stream {
  /** The stream number the seat's guest is sent now; only grows. */
  s: number;
  /** The number the next placed piece gets (1, 2, ...). */
  next: number;
  /** Pieces sent and not yet acknowledged, oldest first. */
  open: { q: number; bytes: number }[];
  openBytes: number;
  /** The guest's cache id as last seen (random per page load); null before its first ack. */
  cid: string | null;
  /** Pieces the game made, not yet placed in a commit, in send order. */
  queue: Json[];
  /** The stream number the page asked the worker for area under; null: no request is open. */
  asked: number | null;
}

/** What the owner's page needs from its surroundings. */
export interface AreaOwnerEnv {
  /** The page's clock, ms. */
  now(): number;
  /** UTF-8 bytes written to the socket since it opened (`sentBytes()`). */
  sentBytes(): number;
  /** Bytes the socket has accepted but not sent (`queuedBytes()`). */
  queuedBytes(): number;
  /** Posts to the worker; a no-op when there is no run. */
  post(message: PageToSim): void;
  /** Logs a game bug once. */
  report(what: string): void;
}

/** Counters of the owner's area, for tests and debugging. */
export interface AreaStats {
  /** Bytes taken off the bucket for what the socket sent (every message, not only area). */
  charged: number;
  /** Area piece bytes placed in commits, and the pieces. */
  placedBytes: number;
  placedPieces: number;
  /** The allowance of the last commit planned, bytes. */
  lastAllowance: number;
  /** Streams reset, pieces refused by the 8 KB rule, commits found refused. */
  resets: number;
  oversize: number;
  refusedCommits: number;
  /** The bucket now (may be below zero). */
  tokens: number;
}

/** The pieces one commit carries, ready to ride as `out`; not numbered until `commit(seq)`. */
export interface AreaPlan {
  /** The `out` entries, one piece each. */
  out: Outgoing[];
  /** Piece bytes (the whole relay message each) in this plan. */
  bytes: number;
  /** The commit went out under `seq`: the pieces are numbered, charged to the windows, submitted. */
  commit(seq: number): void;
}

export interface AreaPlanInput {
  host: PlayerId;
  round: number;
  worldEpoch: number;
  /** Seats in the order the turns go. */
  order: readonly PlayerId[];
  /** Whether a seat may be sent anything now (connected, has its full game). */
  eligible(id: PlayerId): boolean;
  /** The most piece bytes this commit may add so that the whole commit stays under `AREA_COMMIT_BYTES`. */
  maxBytes: number;
}

export class AreaOwner {
  private readonly streams = new Map<PlayerId, Stream>();
  /** The newest stream number each seat had, kept when its stream goes: `s` only grows. */
  private readonly lastS = new Map<PlayerId, number>();
  /** Submitted commits: seq to the seats (and their stream number) whose pieces ride in it. */
  private readonly submitted = new Map<number, Map<PlayerId, number>>();
  private cursor: PlayerId | null = null;
  private tokens = OWNER_UPLOAD_BURST_BYTES;
  private lastAt: number;
  private lastSent: number;
  private readonly reported = new Set<string>();
  readonly stats: AreaStats = {
    charged: 0,
    placedBytes: 0,
    placedPieces: 0,
    lastAllowance: 0,
    resets: 0,
    oversize: 0,
    refusedCommits: 0,
    tokens: OWNER_UPLOAD_BURST_BYTES,
  };

  constructor(private readonly env: AreaOwnerEnv) {
    this.lastAt = env.now();
    this.lastSent = env.sentBytes();
  }

  // -- streams --

  private stream(id: PlayerId): Stream {
    let stream = this.streams.get(id);
    if (!stream) {
      const s = (this.lastS.get(id) ?? 0) + 1;
      this.lastS.set(id, s);
      stream = { s, next: 1, open: [], openBytes: 0, cid: null, queue: [], asked: null };
      this.streams.set(id, stream);
    }
    return stream;
  }

  /** The stream number of a seat now, or null without a stream. */
  streamNumber(id: PlayerId): number | null {
    return this.streams.get(id)?.s ?? null;
  }

  /** Bytes in flight to a seat (sent, not acknowledged). */
  openBytes(id: PlayerId): number {
    return this.streams.get(id)?.openBytes ?? 0;
  }

  /** Pieces waiting for a seat. */
  queued(id: PlayerId): number {
    return this.streams.get(id)?.queue.length ?? 0;
  }

  /**
   * Restarts a seat's stream: `s` + 1, numbering from 1, nothing in flight, nothing queued, and the
   * game is told (`areaReset`). Pieces of the old stream that are still on the wire are ignored by
   * the guest (older `s`), and its acks of it by the owner.
   */
  reset(id: PlayerId): void {
    const stream = this.stream(id);
    stream.s = (this.lastS.get(id) ?? stream.s) + 1;
    this.lastS.set(id, stream.s);
    stream.next = 1;
    stream.open = [];
    stream.openBytes = 0;
    stream.queue = [];
    stream.asked = null;
    this.stats.resets++;
    this.env.post({ t: "areaReset", seat: id });
  }

  /** Every stream restarts (a term change, a new run, a new round). Nothing submitted counts any more. */
  resetAll(): void {
    this.submitted.clear();
    for (const id of [...this.streams.keys()]) this.reset(id);
  }

  /** The seat left the round: its stream goes (its number is remembered). */
  drop(id: PlayerId): void {
    this.streams.delete(id);
    for (const seats of this.submitted.values()) seats.delete(id);
  }

  // -- asking the worker --

  /**
   * The seats to ask the worker for pieces now: connected ones whose queue is empty with no request
   * open and room in the window. Marks each as asked under its stream number.
   */
  wants(
    order: readonly PlayerId[],
    eligible: (id: PlayerId) => boolean,
  ): { seat: PlayerId; budget: number; s: number }[] {
    const asks: { seat: PlayerId; budget: number; s: number }[] = [];
    for (const id of order) {
      if (!eligible(id)) continue;
      const stream = this.stream(id);
      if (stream.queue.length > 0 || stream.asked !== null) continue;
      const budget = AREA_WINDOW_BYTES - stream.openBytes;
      if (budget < AREA_PIECE_BYTES / 8) continue;
      stream.asked = stream.s;
      asks.push({ seat: id, budget, s: stream.s });
    }
    return asks;
  }

  /** The worker's answer for a seat. An answer to a stream that was reset since is dropped. */
  enqueue(id: PlayerId, s: number | undefined, pieces: readonly Json[]): void {
    const stream = this.streams.get(id);
    if (!stream || s === undefined || stream.s !== s || stream.asked !== s) return;
    stream.asked = null;
    for (const piece of pieces) stream.queue.push(piece);
  }

  // -- the bucket --

  /**
   * A run starts: what the socket sent before it (the lobby, the Start) is not run traffic, so the
   * next charge counts from here. The bucket keeps what it holds.
   */
  rebase(): void {
    this.lastAt = this.env.now();
    this.lastSent = this.env.sentBytes();
  }

  /** Charges the bucket with what the socket sent since the last charge, and refills it by time. */
  private charge(): void {
    const at = this.env.now();
    this.tokens = Math.min(
      OWNER_UPLOAD_BURST_BYTES,
      this.tokens + ((at - this.lastAt) / 1000) * OWNER_UPLOAD_BYTES_PER_S,
    );
    this.lastAt = at;
    const sent = this.env.sentBytes();
    const grown = sent - this.lastSent;
    this.lastSent = sent;
    this.tokens -= grown;
    this.stats.charged += grown;
    this.stats.tokens = this.tokens;
  }

  /** The area bytes one commit may carry now (0 while the socket's queue is long). */
  private allowance(): number {
    if (this.env.queuedBytes() > AREA_QUEUED_STOP_BYTES) return 0;
    return Math.max(0, Math.min(AREA_COMMIT_ALLOWANCE_BYTES, this.tokens - AREA_FLOOR));
  }

  // -- placing pieces in a commit --

  /**
   * Charges the bucket and places pieces for this commit: the seats take turns, each seat's queue in
   * order, at most `AREA_SEAT_COMMIT_BYTES` a seat, never past its window, never past the
   * allowance or `maxBytes`. A piece measured over `AREA_PIECE_BYTES` is a game bug: reported once,
   * and the seat's stream is reset (its queue with it).
   */
  plan(input: AreaPlanInput): AreaPlan {
    this.charge();
    const allowance = Math.min(this.allowance(), input.maxBytes);
    this.stats.lastAllowance = allowance;
    const entries: { id: PlayerId; entry: AreaPieceMessage; bytes: number }[] = [];
    let total = 0;
    const { order } = input;
    if (allowance > 0 && order.length > 0) {
      const from = this.cursor === null ? -1 : order.indexOf(this.cursor);
      for (let k = 1; k <= order.length; k++) {
        const id = order[(from + k + order.length) % order.length] as PlayerId;
        const stream = this.streams.get(id);
        if (!stream || stream.queue.length === 0 || !input.eligible(id)) continue;
        let seatBytes = 0;
        let count = 0;
        while (count < stream.queue.length) {
          const entry: AreaPieceMessage = {
            k: "ar",
            r: input.round,
            we: input.worldEpoch,
            s: stream.s,
            q: stream.next + count,
            d: stream.queue[count] as Json,
          };
          const bytes = relayMessageBytes(input.host, entry as unknown as Json);
          if (bytes > AREA_PIECE_BYTES) {
            this.stats.oversize++;
            this.reportOnce(
              `an area piece for ${id} is ${bytes} bytes, over the limit of ${AREA_PIECE_BYTES}; its stream was reset`,
            );
            // Pieces already placed for it in this plan go with the stream: not sent.
            for (let i = entries.length - 1; i >= 0; i--) {
              const placed = entries[i] as { id: PlayerId; bytes: number };
              if (placed.id !== id) continue;
              total -= placed.bytes;
              entries.splice(i, 1);
            }
            this.reset(id);
            seatBytes = 0;
            count = 0;
            break;
          }
          if (stream.openBytes + seatBytes + bytes > AREA_WINDOW_BYTES) break;
          if (seatBytes + bytes > AREA_SEAT_COMMIT_BYTES) break;
          if (total + bytes > allowance) break;
          entries.push({ id, entry, bytes });
          seatBytes += bytes;
          total += bytes;
          count++;
        }
        if (count > 0) this.cursor = id;
      }
    }
    return {
      out: entries.map((e) => ({ to: e.id, d: e.entry as unknown as Json })),
      bytes: total,
      commit: (seq) => {
        const seats = new Map<PlayerId, number>();
        for (const { id, bytes, entry } of entries) {
          const stream = this.streams.get(id);
          if (!stream || stream.s !== entry.s || stream.next !== entry.q) continue;
          stream.queue.shift();
          stream.next = entry.q + 1;
          stream.open.push({ q: entry.q, bytes });
          stream.openBytes += bytes;
          seats.set(id, stream.s);
          this.stats.placedBytes += bytes;
          this.stats.placedPieces++;
        }
        if (seats.size > 0) this.submitted.set(seq, seats);
      },
    };
  }

  // -- what the relay says about commits --

  /** The relay stored the commit `seq`: an older submitted one that never got its own answer was refused. */
  committed(seq: number): void {
    for (const [sent, seats] of [...this.submitted]) {
      if (sent > seq) continue;
      this.submitted.delete(sent);
      if (sent < seq) this.refuse(seats);
    }
  }

  /** An `error` named this commit: its `out` reached nobody. */
  commitRefused(seq: number): void {
    const seats = this.submitted.get(seq);
    if (!seats) return;
    this.submitted.delete(seq);
    this.refuse(seats);
  }

  private refuse(seats: Map<PlayerId, number>): void {
    this.stats.refusedCommits++;
    for (const [id, s] of seats) {
      // A stream that was reset since already restarted: nothing of this commit counts in it.
      if (this.streams.get(id)?.s === s) this.reset(id);
    }
  }

  // -- acknowledgements --

  /**
   * An ack from a seat (`d` untrusted). Valid only for the current round, world epoch and stream
   * number. A valid reset ack is handled before any credit; a new `cid` resets too. An ack for a
   * piece number never sent, or any stale one, is ignored whole. True when it counted.
   */
  onAck(from: PlayerId, d: Record<string, unknown>, round: number, worldEpoch: number): boolean {
    const stream = this.streams.get(from);
    if (!stream) return false;
    const { r, we, s, cid, q, g, reset } = d;
    if (r !== round || we !== worldEpoch || s !== stream.s) return false;
    if (typeof cid !== "string" || cid.length === 0 || cid.length > 64) return false;
    if (!isInt(q) || q < 0 || q >= stream.next) return false;
    if (reset === 1 || (stream.cid !== null && stream.cid !== cid)) {
      this.reset(from);
      stream.cid = cid; // `reset` keeps the stream object: the new cache id is the one now known
      return true;
    }
    stream.cid = cid;
    while (stream.open.length > 0 && (stream.open[0] as { q: number }).q <= q) {
      stream.openBytes -= (stream.open.shift() as { bytes: number }).bytes;
    }
    this.env.post({ t: "areaAck", seat: from, news: (g ?? null) as Json });
    return true;
  }

  private reportOnce(what: string): void {
    if (this.reported.has(what)) return;
    this.reported.add(what);
    this.env.report(what);
  }
}

// -- guest ------------------------------------------------------------------------------------

/** What a guest keeps of the stream it is sent, and when it acknowledges. */
export class AreaGuest {
  r = -1;
  we = -1;
  s = -1;
  /** The last piece number received in order. */
  last = 0;
  private credit = 0;
  private firstAt: number | null = null;
  private news = false;
  private again = false;
  private gap = false;
  private readonly sentAt: number[] = [];

  /** `cid`: random per page load. */
  constructor(readonly cid: string) {}

  /** The newest stream a piece was dropped from before this guest had a cache (see `missed`). */
  private lost: { r: number; we: number; s: number } | null = null;

  /**
   * A piece of this stream arrived before the guest had a cache or a phase to put it in: it earned
   * no credit and left no gap, so the owner's window would stay full. The first ack after the
   * install is a reset ack of that stream, which restarts it.
   */
  missed(m: { r: number; we: number; s: number }): void {
    const lost = this.lost;
    if (lost && !AreaGuest.newer(m, lost)) return;
    this.lost = { r: m.r, we: m.we, s: m.s };
  }

  private static newer(
    a: { r: number; we: number; s: number },
    b: { r: number; we: number; s: number },
  ): boolean {
    if (a.r !== b.r) return a.r > b.r;
    if (a.we !== b.we) return a.we > b.we;
    return a.s > b.s;
  }

  /** A new round or a cleared view: forgets the stream (and what was missed of another round). */
  forget(round?: number): void {
    if (this.lost && this.lost.r !== round) this.lost = null;
    this.r = -1;
    this.we = -1;
    this.s = -1;
    this.last = 0;
    this.credit = 0;
    this.firstAt = null;
    this.news = false;
    this.again = false;
    this.gap = false;
  }

  /**
   * One piece from the host. `bytes` is the whole relay message it arrived in. Rows of the spec's
   * guest table: an older stream is dropped without credit; a newer `r`, `we` or `s` is adopted
   * (`last` 0, partial items dropped); a duplicate is dropped and acknowledged again; a gap drops
   * partial items and makes the next ack a reset ack; the next piece in order earns credit and is
   * applied. Returns true when the cache applied the piece and it finished or dropped an item.
   */
  piece<Cache>(
    m: { r: number; we: number; s: number; q: number; d: Json },
    bytes: number,
    now: number,
    cache: Cache,
    def: WorldCache<Cache>,
  ): boolean {
    const older =
      m.r < this.r || (m.r === this.r && (m.we < this.we || (m.we === this.we && m.s < this.s)));
    if (older) return false;
    if (m.r !== this.r || m.we !== this.we || m.s !== this.s) {
      this.r = m.r;
      this.we = m.we;
      this.s = m.s;
      this.last = 0;
      this.credit = 0;
      this.firstAt = null;
      this.again = false;
      this.gap = false;
      // A newer stream restarts on its own: what was missed of an older one no longer matters.
      if (this.lost && AreaGuest.newer(m, this.lost)) this.lost = null;
      def.reset(cache);
    }
    if (m.q <= this.last) {
      this.again = true;
      return false;
    }
    if (m.q > this.last + 1) {
      def.reset(cache);
      this.gap = true;
      return false;
    }
    this.last = m.q;
    this.credit += bytes;
    this.firstAt ??= now;
    let installed = false;
    try {
      installed = def.apply(cache, m.d);
    } catch (error) {
      console.error("realtime: the area cache threw on a piece; it is dropped", error);
      def.reset(cache);
      installed = true;
    }
    if (installed) this.news = true;
    return installed;
  }

  /** Whether an acknowledgement is due now (before the rate limit). */
  private due(now: number): boolean {
    if (this.r < 0 && this.lost === null) return false;
    return (
      this.lost !== null ||
      this.gap ||
      this.again ||
      this.news ||
      this.credit >= AREA_ACK_CREDIT_BYTES ||
      (this.firstAt !== null && now - this.firstAt >= AREA_ACK_AFTER_MS)
    );
  }

  /** The ack to send now, or null: not due, or already `AREA_ACKS_PER_SECOND` in the last second. */
  take<Cache>(now: number, cache: Cache, def: WorldCache<Cache>): AreaAckMessage | null {
    if (!this.due(now)) return null;
    while (this.sentAt.length > 0 && now - (this.sentAt[0] as number) >= 1000) this.sentAt.shift();
    if (this.sentAt.length >= AREA_ACKS_PER_SECOND) return null;
    this.sentAt.push(now);
    const lost = this.lost;
    // The missed stream is the one to restart, unless a newer one has been adopted since.
    const ofLost = lost !== null && (this.r < 0 || !AreaGuest.newer(this, lost));
    const ack: AreaAckMessage = {
      k: "aa",
      r: ofLost ? lost.r : this.r,
      we: ofLost ? lost.we : this.we,
      s: ofLost ? lost.s : this.s,
      cid: this.cid,
      q: ofLost && !(lost.r === this.r && lost.we === this.we && lost.s === this.s) ? 0 : this.last,
      g: def.news(cache),
      ...((this.gap || lost !== null) && { reset: 1 as const }),
    };
    this.lost = null;
    this.credit = 0;
    this.firstAt = null;
    this.news = false;
    this.again = false;
    this.gap = false;
    return ack;
  }
}

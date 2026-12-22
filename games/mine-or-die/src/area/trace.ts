/**
 * What crosses the wire at a real table (2C tests): every message the owner's page puts on its
 * socket (commits with the area pieces riding in `out`), and what each guest is sent and sends back.
 * Read only; sizes are measured as the relay measures them.
 */
import { unpackNow } from "@games/game/testing";
import { relayMessageBytes } from "@games/realtime";
import type { Table, TableRig } from "./harness";
import type { Json } from "./wire";

export const bytesOf = (v: unknown): number => new TextEncoder().encode(JSON.stringify(v)).length;

/**
 * A value of a client frame as the game made it. A commit's `state` and `out[].d` go on the wire
 * packed when worth it (decision 241); the trace reads the frame the relay gets and unpacks it.
 */
const plain = unpackNow;

export const kindOf = (data: unknown): string | undefined =>
  (data as { k?: string } | null)?.k ?? undefined;

/** One area piece placed in a commit. */
export interface Placed {
  at: number;
  seq: number;
  to: string;
  /** The stream and the number in it. */
  s: number;
  q: number;
  /** The whole relay message a guest gets, bytes. */
  bytes: number;
  /** The game's piece: `ch`, `rep`, `inv`, `ov`, `ovd`. */
  kind: string;
  /** A report piece: the report, the piece's number, the piece count. */
  id?: number;
  i?: number;
  n?: number;
  /** A chunk piece: its key. */
  key?: string;
  d: Json;
}

export interface CommitRec {
  at: number;
  seq: number;
  /** The whole message, bytes. */
  whole: number;
  /** The message without `out`, bytes. */
  bare: number;
  out: Placed[];
  /** Bytes the owner's socket had sent before this commit, from the trace's start. */
  sentBefore: number;
  /** The bucket's `charged` counter after the charge made for this commit. */
  chargedAt: number;
  owner?: string;
  epoch: number;
}

export interface Received {
  at: number;
  /** Seat index. */
  player: number;
  /** The `ar` message (`{k, r, we, s, q, d}`), as received. */
  ar: { s: number; q: number; we: number; d: Record<string, unknown> };
  /** The whole message the guest got, bytes. */
  bytes: number;
}

export function trace(r: TableRig, charged: () => number = () => 0) {
  const t: Table = r.t;
  const host = r.idOf(0);
  const commits: CommitRec[] = [];
  const up: { at: number; bytes: number }[] = [];
  let upTotal = 0;
  const acks: { at: number; from: string; player: number; ack: Record<string, unknown> }[] = [];
  const snaps = new Map<number, number[]>();
  const received: Received[] = [];
  const guestUp = new Map<number, number[]>();
  const off1 = t.rewriteUp(0, (m) => {
    const at = t.clock.now();
    const whole = bytesOf(m);
    const sentBefore = upTotal;
    upTotal += whole;
    up.push({ at, bytes: whole });
    if (m.t === "commit") {
      const out: Placed[] = [];
      for (const entry of m.out ?? []) {
        const d = plain(entry.d) as {
          k?: string;
          s: number;
          q: number;
          d?: Record<string, unknown>;
        } | null;
        if (d?.k !== "ar") continue;
        const piece = (d.d ?? {}) as {
          k?: string;
          id?: number;
          i?: number;
          n?: number;
          key?: string;
        };
        out.push({
          at,
          seq: m.seq,
          to: entry.to as string,
          s: d.s,
          q: d.q,
          bytes: relayMessageBytes(host, d as unknown as Json),
          kind: piece.k ?? "?",
          ...(piece.id !== undefined && { id: piece.id }),
          ...(piece.i !== undefined && { i: piece.i }),
          ...(piece.n !== undefined && { n: piece.n }),
          ...(piece.key !== undefined && { key: piece.key }),
          d: d.d as Json,
        });
      }
      const game = (plain(m.state) as { game?: { worldEpoch?: number } } | null)?.game;
      commits.push({
        at,
        seq: m.seq,
        whole,
        bare: bytesOf({ ...m, out: [] }),
        out,
        sentBefore,
        chargedAt: charged(),
        ...(m.owner !== undefined && { owner: m.owner }),
        epoch: game?.worldEpoch ?? -1,
      });
    }
    return undefined;
  });
  const off2 = t.observe(({ direction, player, message }) => {
    const at = t.clock.now();
    if (direction === "up" && player !== 0) {
      const list = guestUp.get(player) ?? [];
      list.push(at);
      guestUp.set(player, list);
      if (kindOf(message.data) === "aa") {
        acks.push({ at, from: message.from, player, ack: message.data as Record<string, unknown> });
      }
    }
    if (direction === "down") {
      const k = kindOf(message.data);
      if (k === "s") {
        const list = snaps.get(player) ?? [];
        list.push(at);
        snaps.set(player, list);
      }
      if (k === "ar") {
        const d = message.data as Received["ar"];
        received.push({ at, player, ar: d, bytes: relayMessageBytes(host, d as unknown as Json) });
      }
    }
  });
  const pieces = (to?: string): Placed[] =>
    commits.flatMap((c) => c.out).filter((p) => to === undefined || p.to === to);
  return {
    commits,
    up,
    acks,
    received,
    pieces,
    off: (): void => {
      off1();
      off2();
    },
    /** Snapshots seat `i` was sent between two times. */
    snapshots: (i: number, from = 0, to = Number.POSITIVE_INFINITY): number =>
      (snaps.get(i) ?? []).filter((at) => at >= from && at < to).length,
    /** The most area acks of one guest inside any 1,000 ms. */
    maxAcksPerSecond(from: string): number {
      const times = acks.filter((a) => a.from === from).map((a) => a.at);
      let most = 0;
      for (let i = 0; i < times.length; i++) {
        const at = times[i] as number;
        most = Math.max(most, times.filter((x) => x >= at && x < at + 1000).length);
      }
      return most;
    },
    /** The most messages of one guest inside any 1,000 ms. */
    maxUpPerSecond(i: number): number {
      const times = guestUp.get(i) ?? [];
      let most = 0;
      for (let k = 0; k < times.length; k++) {
        const at = times[k] as number;
        most = Math.max(most, times.filter((x) => x >= at && x < at + 1000).length);
      }
      return most;
    },
    /** Bytes the owner's socket carried since the trace began. */
    upBytes: (): number => upTotal,
  };
}

export type Trace = ReturnType<typeof trace>;

/**
 * The most bytes in flight to one seat at the moment any piece of it was placed: the placed pieces
 * of its stream (this one and the ones before) that no ack sent earlier covered. Acks count only
 * from a time before the placement, so the number is never too low.
 */
export function maxInFlight(tr: Trace, seatId: string, seat: number): number {
  const placed = tr.pieces(seatId);
  const acks = tr.acks.filter((a) => a.player === seat);
  let most = 0;
  for (const p of placed) {
    const covered = acks
      .filter((a) => a.at < p.at && (a.ack as { s?: number }).s === p.s)
      .reduce((m, a) => Math.max(m, (a.ack as { q?: number }).q ?? 0), 0);
    const open = placed
      .filter((o) => o.s === p.s && o.q > covered && o.q <= p.q && o.at <= p.at)
      .reduce((sum, o) => sum + o.bytes, 0);
    most = Math.max(most, open);
  }
  return most;
}

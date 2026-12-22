/**
 * Per-seat overview delivery (spec 2C, "Delivery per seat"). Pure: events in, pieces and deltas
 * out. The owner page keeps one of these; the state is not saved.
 */
import type { Overview, OverviewDelta, OverviewPiece } from "./grid";

export type SeatId = string | number;

/** Something to queue for a seat. `front`: goes first in the seat's queue, before its chunks. */
export interface OverviewOut {
  seat: SeatId;
  d: OverviewPiece | OverviewDelta;
  front: boolean;
}

export type SeatState =
  | { s: "none" }
  | { s: "sending"; v: number }
  | { s: "have"; v: number; pending: number | null };

export interface OverviewDeliveryOptions {
  overview: Overview;
  /** True when the delta fits one area piece (the core measures the whole relay message). */
  fits: (d: unknown) => boolean;
}

export interface OverviewDelivery {
  /** The seat needs the overview: entry, a new `cacheId` or `worldEpoch`. */
  need(seat: SeatId): OverviewOut[];
  /** The seat's ack named `ov` (null: no complete grid). */
  ack(seat: SeatId, ov: number | null): OverviewOut[];
  /** `areaReset` for the seat (its link is back). */
  areaReset(seat: SeatId): OverviewOut[];
  /** A save tick: makes the batch (if any) and sends deltas or restarts full transfers. */
  saveTick(): OverviewOut[];
  /** The seat leaves. */
  leave(seat: SeatId): void;
  state(seat: SeatId): SeatState;
}

export function createOverviewDelivery(opts: OverviewDeliveryOptions): OverviewDelivery {
  const { overview, fits } = opts;
  const seats = new Map<SeatId, SeatState>();

  const free = (seat: SeatId) => {
    const st = seats.get(seat);
    if (st?.s === "sending") overview.release(st.v);
  };

  /**
   * Seats that need the overview before it is built (d258): they stay in "none", and the save tick
   * that finishes the build starts their transfers, in the order they asked.
   */
  const waiting = new Set<SeatId>();

  /** Full transfer at the current version: pin and queue the pieces first. The grid must be built. */
  const startFull = (seat: SeatId): OverviewOut[] => {
    free(seat);
    waiting.delete(seat);
    const v = overview.ver;
    overview.pin(v);
    seats.set(seat, { s: "sending", v });
    return overview.pieces(v).map((d) => ({ seat, d, front: true }));
  };

  /** A seat that asks while the grid is not built waits in "none". */
  const wait = (seat: SeatId): OverviewOut[] => {
    free(seat);
    seats.delete(seat);
    waiting.add(seat);
    return [];
  };

  return {
    need: (seat) => (overview.built ? startFull(seat) : wait(seat)),
    ack(seat, ov) {
      const st = seats.get(seat);
      if (!st) return [];
      const ver = overview.ver;
      if (st.s === "sending") {
        if (ov === st.v) {
          overview.release(st.v);
          seats.set(seat, { s: "have", v: st.v, pending: null });
          return [];
        }
        // Still receiving: null or an older grid is the normal ack while the pieces arrive.
        if (ov !== null && ov > ver) return startFull(seat);
        return [];
      }
      if (st.s === "have") {
        if (ov === st.v) return [];
        if (ov === null || ov < st.v || ov > ver) return startFull(seat);
        seats.set(seat, { s: "have", v: ov, pending: null });
      }
      return [];
    },
    areaReset(seat) {
      const st = seats.get(seat);
      if (!st) return [];
      if (st.s === "sending") return startFull(seat);
      if (st.s === "have") seats.set(seat, { s: "have", v: st.v, pending: null });
      return [];
    },
    saveTick() {
      const out: OverviewOut[] = [];
      // Someone waits for the grid: build the next slice. Nobody waiting and none started: leave it.
      if (!overview.built && (waiting.size > 0 || overview.buildDone() > 0)) overview.buildStep();
      if (!overview.built) return out;
      // The grid is built (by this slice, or by the owner's own minimap): the waiting seats go now.
      for (const seat of [...waiting]) out.push(...startFull(seat));
      overview.tick();
      const ver = overview.ver;
      for (const [seat, st] of [...seats]) {
        if (st.s !== "have" || ver <= st.v) continue;
        const delta = overview.deltaFrom(st.v);
        if (delta === null) {
          out.push(...startFull(seat));
          continue;
        }
        if (st.pending !== null) continue;
        if (!fits(delta)) {
          out.push(...startFull(seat));
          continue;
        }
        seats.set(seat, { s: "have", v: st.v, pending: delta.to });
        out.push({ seat, d: delta, front: false });
      }
      return out;
    },
    leave(seat) {
      free(seat);
      seats.delete(seat);
      waiting.delete(seat);
    },
    state: (seat) => seats.get(seat) ?? { s: "none" },
  };
}

/**
 * Reads what the board draws and shows out of a frame: where each player is and what they are
 * doing (from the snapshot rows), and your own inventory and craft queue (from the page's copy of
 * the round, which the events keep current).
 */
import type { RealtimeFrame, RoundState } from "@games/realtime";
import type { Slot } from "../items";
import { POSITION_GRID } from "../move";
import { seatColour } from "../palette";
import { RECIPE_IDS, type RecipeId } from "../recipes";
import type { Event, Face, Snapshot, SnapshotRow, State } from "../types";
import type { ScenePlayer } from "./render";

export type Frame = RealtimeFrame<State, Snapshot, Event>;

/** Your side of the round: what the sheet and the hotbar show. */
export interface Mine {
  inv: Slot[];
  /** The craft queue, first entry running. */
  queue: RecipeId[];
  /** Progress of the running entry, 0 to 1. */
  progress: number;
  /** The running entry is done and waits for room in the inventory. */
  waiting: boolean;
}

/** Your inventory and queue out of the page's copy of the round, and the newest snapshot row. */
export function mineOf(
  game: RoundState<State> | null,
  seat: number | null,
  row: SnapshotRow | undefined,
): Mine | null {
  if (seat === null || !game) return null;
  const id = game.seats[seat];
  const me =
    id !== undefined && Object.hasOwn(game.game.players, id) ? game.game.players[id] : undefined;
  if (!me) return null;
  const queue = me.craft.map((c) => c.recipe as RecipeId).filter((r) => RECIPE_IDS.includes(r));
  const progress = row && row[5] >= 0 && queue.length > 0 ? (row[6] as number) / 255 : 0;
  return { inv: me.inv, queue, progress, waiting: queue.length > 0 && progress >= 1 };
}

export const readMine = (frame: Frame, seat: number | null): Mine | null =>
  mineOf(frame.game, seat, seat === null ? undefined : frame.latest?.snapshot.p[seat]);

/** A cheap fingerprint of `Mine`, so the page re-renders the sheet only when it changed. */
export function mineKey(m: Mine | null): string {
  if (!m) return "";
  return `${JSON.stringify(m.inv)}|${m.queue.join(",")}|${Math.round(m.progress * 20)}|${m.waiting}`;
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Where a seat is, and what it is doing, in tile units; null when nothing is known yet. */
function rowPose(
  frame: Frame,
  seat: number,
): { x: number; y: number; face: Face; row: SnapshotRow } | null {
  const shown = frame.shown;
  const to = shown?.to.snapshot.p[seat] ?? frame.latest?.snapshot.p[seat];
  if (!to) return null;
  const from = shown?.from.snapshot.p[seat];
  const t = shown ? shown.frac : 1;
  const a = from ?? to;
  return {
    x: lerp(a[0], to[0], t) / POSITION_GRID,
    y: lerp(a[1], to[1], t) / POSITION_GRID,
    face: (to[2] & 3) as Face,
    row: to,
  };
}

/** Everyone in the round, ready to draw. Yourself comes from the prediction. */
export function readPlayers(frame: Frame, mySeat: number | null): ScenePlayer[] {
  const game = frame.game;
  if (!game) return [];
  const out: ScenePlayer[] = [];
  game.seats.forEach((id, seat) => {
    const state = Object.hasOwn(game.game.players, id) ? game.game.players[id] : undefined;
    const pose = rowPose(frame, seat);
    let x = pose?.x ?? state?.x;
    let y = pose?.y ?? state?.y;
    let row: SnapshotRow | null = pose?.row ?? null;
    if (seat === mySeat) {
      // Your own job is read from the newest snapshot, not the delayed one.
      row = frame.latest?.snapshot.p[seat] ?? row;
      if (frame.predicted) {
        x = frame.predicted.x;
        y = frame.predicted.y;
      }
    }
    if (x === undefined || y === undefined) return;
    out.push({
      seat,
      x,
      y,
      face: pose?.face ?? state?.face ?? 0,
      working: row !== null && row[3] > 0,
      progress: row !== null && row[3] > 0 ? (row[4] as number) / 255 : 0,
      colour: seatColour(seat),
    });
  });
  return out;
}

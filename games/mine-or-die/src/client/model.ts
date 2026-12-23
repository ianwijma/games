/**
 * Reads what the board draws and shows out of a frame: where each player is and what they are
 * doing (from the snapshot rows), your craft queue (from the head) and your own inventory (from the
 * page's area cache, where it arrives in the seat's own area payload, 2C).
 */
import type { RealtimeFrame, RoundState } from "@games/realtime";
import { botsOf } from "../bots";
import type { Slot } from "../items";
import { POSITION_GRID } from "../move";
import { playerColour, seatColour } from "../palette";
import { RECIPE_IDS, type RecipeId } from "../recipes";
import {
  type CraftGroup,
  type Event,
  type Face,
  FLAG_TOOL,
  type Head,
  type Snapshot,
  type SnapshotRow,
  type Upgrades,
} from "../types";
import { upgradesOf } from "../upgrades";
import type { ScenePlayer } from "./render";

export type Frame = RealtimeFrame<Head, Snapshot, Event>;

/** Before the first inventory has arrived: nothing in any slot. One array, so a change is a change. */
export const NO_SLOTS: Slot[] = [];

/** Your side of the round: what the sheet and the hotbar show. */
export interface Mine {
  inv: Slot[];
  /** The craft queue as groups (a run of one recipe), first group running (d176). */
  groups: { recipe: RecipeId; n: number }[];
  /** Progress of the running entry, 0 to 1. */
  progress: number;
  /** The running entry is done and waits for room in the inventory. */
  waiting: boolean;
  /** The arrays of the round's copy this was read from: events replace them, so a changed
   * reference is a changed inventory or queue. */
  invRef: Slot[];
  craftRef: CraftGroup[];
  /** The iron tools you have (d344). */
  tools: Upgrades;
}

/** Progress in twentieths: the sheet's bar moves in steps of 5%. */
const bucket = (progress: number): number => Math.round(progress * 20);

/**
 * Your inventory (the area cache's `ownInventory`, null before the first one arrived) and your queue
 * out of the head, and the newest snapshot row.
 */
export function mineOf(
  game: RoundState<Head> | null,
  seat: number | null,
  row: SnapshotRow | undefined,
  inv: Slot[] | null = null,
): Mine | null {
  if (seat === null || !game) return null;
  const id = game.seats[seat];
  const me =
    id !== undefined && Object.hasOwn(game.game.players, id) ? game.game.players[id] : undefined;
  if (!me) return null;
  const slots = inv ?? NO_SLOTS;
  const groups = me.craft
    .filter((c) => RECIPE_IDS.includes(c.recipe as RecipeId))
    .map((c) => ({ recipe: c.recipe as RecipeId, n: c.n }));
  const progress = row && row[5] >= 0 && groups.length > 0 ? (row[6] as number) / 255 : 0;
  return {
    inv: slots,
    groups,
    progress,
    waiting: groups.length > 0 && progress >= 1,
    invRef: slots,
    craftRef: me.craft,
    tools: upgradesOf(me),
  };
}

export const readMine = (
  frame: Frame,
  seat: number | null,
  inv: Slot[] | null = null,
): Mine | null =>
  mineOf(frame.game, seat, seat === null ? undefined : frame.latest?.snapshot.p[seat], inv);

/**
 * Has what the sheet shows changed since `shown`? Allocates nothing: the inventory (the cache
 * replaces it when a new one arrives) and the queue are compared by reference, the progress by its
 * step.
 */
export function mineChanged(
  frame: Frame,
  seat: number | null,
  shown: Mine | null,
  inv: Slot[] | null = null,
): boolean {
  const game = frame.game;
  const id = seat === null || !game ? undefined : game.seats[seat];
  const me =
    game && id !== undefined && Object.hasOwn(game.game.players, id)
      ? game.game.players[id]
      : undefined;
  if (!me || seat === null) return shown !== null;
  if (!shown || (inv ?? NO_SLOTS) !== shown.invRef || me.craft !== shown.craftRef) return true;
  if (me.axe !== shown.tools.axe || me.pickaxe !== shown.tools.pickaxe) return true;
  const row = frame.latest?.snapshot.p[seat];
  const progress = row && row[5] >= 0 && me.craft.length > 0 ? (row[6] as number) / 255 : 0;
  return bucket(progress) !== bucket(shown.progress) || progress >= 1 !== shown.waiting;
}

/** What the page's copy knows of a seat's player or a bot before a snapshot arrives. */
type Walker = { x: number; y: number; face: Face };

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
  // The seats, then the bots (cheats): the order of the snapshot's rows.
  const walkers: { state: Walker | undefined }[] = game.seats.map((id) => ({
    state: Object.hasOwn(game.game.players, id) ? game.game.players[id] : undefined,
  }));
  for (const [, bot] of botsOf(game.game)) walkers.push({ state: bot });
  walkers.forEach(({ state }, seat) => {
    const pose = rowPose(frame, seat);
    let x = pose?.x ?? state?.x;
    let y = pose?.y ?? state?.y;
    let row: SnapshotRow | null = pose?.row ?? null;
    let face: Face = pose?.face ?? state?.face ?? 0;
    if (seat === mySeat) {
      // Your own job and facing come from the newest snapshot, not the delayed one.
      row = frame.latest?.snapshot.p[seat] ?? row;
      if (row) face = (row[2] & 3) as Face;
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
      face,
      working: row !== null && row[3] > 0,
      job: row !== null && (row[3] === 1 || row[3] === 2) ? row[3] : 0,
      tool: row !== null && ((row[7] ?? 0) & FLAG_TOOL) !== 0,
      progress: row !== null && row[3] > 0 ? (row[4] as number) / 255 : 0,
      colour: seat < game.seats.length ? playerColour(game.game, seat) : seatColour(seat),
    });
  });
  return out;
}

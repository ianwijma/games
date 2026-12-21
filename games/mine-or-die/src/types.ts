/** The shapes of Mine or Die's round: state, controls, actions, config, snapshot and events. Plain JSON. */
import type { PlayerId } from "@games/game";
import type { OrePlenty, WorldSettings } from "./gen";
import type { ItemId, Slot } from "./items";

export type { OrePlenty, WorldSettings };

/** 0 = +x (down right), 1 = +y (down left), 2 = -x (up left), 3 = -y (up right). */
export type Face = 0 | 1 | 2 | 3;

export type JobKind = "mine" | "chop";

export interface Job {
  kind: JobKind;
  /** The target tile. */
  x: number;
  y: number;
  /** Ticks left until the next ore or the tree. */
  left: number;
}

/** A run of the same recipe in the hand crafting queue (d176). */
export interface CraftGroup {
  recipe: string;
  /** Crafts still to finish, the running one included. >= 1. */
  n: number;
  /** Ticks left of the running craft (only meaningful for [0]); 0 = finished, waiting for room. */
  left: number;
  /**
   * Per input of the recipe (same order as `recipe.inputs`): items already held for this group's
   * crafts, taken from the inventory or handed over by earlier groups.
   */
  held: number[];
}

export interface PlayerState {
  /** Tile units, a multiple of 1/256. Tile (x, y) covers [x, x + 1) on both axes. */
  x: number;
  y: number;
  face: Face;
  /** 15 slots; 0 to 4 are the hotbar. */
  inv: Slot[];
  job: Job | null;
  /**
   * Groups, at most `craftQueueMax`; [0] runs. Inputs not yet `held` are still to come from the
   * outputs of earlier groups; no two neighbours share a recipe.
   */
  craft: CraftGroup[];
}

/** What changed in one chunk. The terrain itself is never stored (d96). */
export interface ChunkDelta {
  /** Tile index -> ore taken so far. */
  taken?: Record<string, number>;
  /** Tile index -> 0 cut, 1 planted (planting is step 3). */
  trees?: Record<string, 0 | 1>;
}

export interface State {
  /** The generator version this round was made with. */
  gen: number;
  seed: number;
  settings: WorldSettings;
  /** The round's players in seat order. */
  seats: PlayerId[];
  players: Record<PlayerId, PlayerState>;
  /** Only chunks with changes, keyed "cx,cy". */
  chunks: Record<string, ChunkDelta>;
}

/** Held movement: each axis -1..1 in steps of 1/8, along the tile axes (+x down right, +y down left). */
export interface Controls {
  x: number;
  y: number;
}

export const NEUTRAL_CONTROLS: Controls = { x: 0, y: 0 };

export type Action =
  | { type: "work"; x: number; y: number }
  /** `n` crafts of a recipe, 1 to `TUNING.craftHold`: a tap is 1, a hold is more. */
  | { type: "craft"; recipe: string; n: number }
  /**
   * Without `group`: cancel everything that can be cancelled. With it: one craft (or the whole
   * group when `all`) of `craft[group]`, which must still be `recipe`.
   */
  | { type: "cancelCraft"; group?: number; recipe?: string; all?: boolean }
  | { type: "move"; from: number; to: number };

/** Lobby settings; 1B fills them in. All optional. */
export interface Config {
  /** The map seed; random when left out. */
  seed?: number;
  /** Tiles per side, a multiple of 64. Default 128. */
  side?: number;
  orePlenty?: OrePlenty;
}

/**
 * Per player, in seat order: `[x, y, face, job, jobProgress, craftRecipe, craftProgress]`.
 * x and y are in 1/256 tiles; job is 0 none, 1 mine, 2 chop; progress is 0 to 255; craftRecipe is
 * an index into `RECIPE_IDS` or -1 when nothing is queued.
 */
export type SnapshotRow = [
  x: number,
  y: number,
  face: number,
  job: number,
  jobProgress: number,
  craftRecipe: number,
  craftProgress: number,
];

export interface Snapshot {
  p: SnapshotRow[];
}

export type Event =
  | { t: "tile"; k: string; i: number; taken?: number; tree?: 0 | 1 }
  | { t: "inv"; p: PlayerId; inv: Slot[] }
  | { t: "craft"; p: PlayerId; q: CraftGroup[] }
  /** A work job gave a player these items (ore, or wood and maybe a sapling). Changes no state. */
  | { t: "gain"; p: PlayerId; items: { item: ItemId; n: number }[] }
  /** A short message for one player (a job the tick had to cancel). Changes no state. */
  | { t: "note"; p: PlayerId; text: string };

export type Scratch = Record<string, never>;

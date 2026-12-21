/**
 * Every tuned number of Mine or Die, in one place (spec 1A, "Tuning"). Factorio's base numbers are
 * the starting point, adapted. Nothing else in the package may hide a number that changes how the
 * game plays.
 */

import { TICK_RATE } from "@games/realtime";

export { TICK_RATE };

/** Seconds to ticks, rounded up so a recipe is never faster than its table. */
export const ticksOf = (seconds: number): number => Math.ceil(seconds * TICK_RATE - 1e-9);

export const TUNING = {
  /** Character running speed, tiles a second. */
  walkTilesPerSec: 8.9,
  /** One ore by hand. */
  handMineSeconds: 2,
  /** One tree by hand. */
  chopSeconds: 1.1,
  woodPerTree: 4,
  /** Chance of one sapling when a tree falls (d26: "usually one"). */
  saplingChance: 0.8,
  /** Hand crafting speed; a recipe takes `seconds / handCraftSpeed`. */
  handCraftSpeed: 1,
  /** Items in one slot (d104). */
  stackSize: 20,
  /** Slots in an inventory; the first `hotbarSlots` are the hotbar (d104). */
  inventorySlots: 15,
  hotbarSlots: 5,
  /** Ore per tile by ore plenty (d38). */
  oreScarce: 300,
  oreNormal: 600,
  oreRich: 1200,
  /** Candidate patches per kind per region: 1 or 2 (about 6 per kind on the small map). */
  orePatchesMin: 1,
  orePatchesMax: 2,
  /** How far a tile may be to work on it, 2.5 (d180; building reach, 6, comes in 1B). */
  reachTiles: 2.5,
  /** Groups (runs of the same recipe) in the hand crafting queue (d146, d176). */
  craftQueueMax: 10,
  /** Crafts one press-and-hold queues at most (d176). */
  craftHold: 10,
  /** Half the side of the player's collision box, tiles. */
  playerHalf: 0.3,
  /** Radius of a player's round body against other players, tiles; two bodies touch at twice this. */
  playerRadius: 0.4,
  /** Share of the blocked walking distance that shoves the player in the way (soft push). */
  pushShare: 0.25,
  /** Overlapping bodies part by this share of the overlap a tick, but never more than the cap. */
  separateShare: 0.25,
  /** The most a player moves a tick to part from an overlap, tiles. */
  separateMax: 0.08,
} as const;

export const WORLD = {
  /** The only size in step 1. */
  defaultSide: 128,
  minSide: 64,
  maxSide: 65_536,
  chunk: 16,
  /** Ore patches are placed per region of this many tiles. */
  region: 64,
  /** Noise cut-offs (spec "World"). */
  waterBelow: 0.28,
  mountainAbove: 0.75,
  forestAbove: 0.6,
  /** Share of forest tiles that hold a tree. */
  forestTreeShare: 0.5,
  /** Cells of the three noises, tiles. */
  waterCell: 20,
  mountainCell: 14,
  forestCell: 9,
  /** Regional patch radius range and the margin of its centre inside its region. */
  patchRadiusMin: 3,
  patchRadiusMax: 8,
  patchMargin: 8,
  /** Candidate centres tried for one patch before it is rejected for want of ground. */
  patchProbes: 4,
  /** Start area: nothing but ground and no ore or tree within this many tiles of the pit centre. */
  startClear: 12,
  /** Start supply: every ore and at least `startTrees` trees within this many tiles. */
  startReach: 28,
  startTrees: 20,
  /** Start patch radii (3 or 4) and the start forest. */
  startPatchRadiusMin: 3,
  startPatchRadiusMax: 4,
  startForestRadius: 4,
  startForestDistance: 22,
  /** Share of start forest tiles that hold a tree. */
  startForestTreeShare: 0.8,
} as const;

/** Hand recipes (spec 1A table). Seconds are at hand crafting speed 1. */
export const RECIPE_SECONDS = {
  plank: 0.5,
  "iron-plate": 3.2,
  gear: 0.5,
  belt: 0.5,
  mine: 2,
} as const;

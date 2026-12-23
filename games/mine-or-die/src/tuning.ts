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
  /** A group of the hand crafting queue never holds more crafts than this (bounds its width). */
  craftGroupMax: 9999,

  // -- 1B: the factory ------------------------------------------------------------------------
  /** Seconds of mining for one ore from a mine (burner drill 0.25 ore/s, d88). */
  mineSecondsPerOre: 4,
  /** Items one belt tile holds. */
  beltCap: 4,
  /**
   * How fast a belt moves an item and carries a player, tiles a second (d159). One number drives
   * both, so a carried player and an item side by side stay side by side. With `beltCap` items
   * a tile this is also the throughput: 4 x 1.875 = 7.5 items/s.
   */
  beltTilesPerSec: 1.875,
  /** Slots in a chest; each holds a stack like an inventory slot. */
  chestSlots: 3,
  /** Game ticks one swing of an arm takes, out or back: a grab and a drop is one item a second (d207). */
  armSwingTicks: 15,
  /** The quota of day 1 and its growth a day by difficulty (d90, d102); x100 money scale (d148). */
  quotaDay1: 10_000,
  quotaGrowth: { easy: 0.1, normal: 0.2, hard: 0.3 },
  /** The default day length in minutes (d130) and the lengths the owner may pick. */
  dayMinutes: 30,
  dayMinutesChoices: [10, 20, 30, 45, 60],
  /** How long the room waits for a gone owner, in minutes, and the choices (2A, d130). */
  ownerWaitMinutes: 2,
  ownerWaitChoices: [1, 2, 5, 10],
  /** How far a tile may be to build on it, remove from it or sell to the pit. */
  buildReachTiles: 6,
  /** Seats in a room: the owner and 19 guests (2C, d121). */
  maxSeats: 20,
  /** The area around a seat (2C, d80, d153): the largest radius in chunks, and the default one. */
  areaMaxRadius: 4,
  areaDefaultRadius: 2,
  /** Chunks a guest keeps (2C, d87): past this the farthest are dropped. */
  areaCacheChunks: 200,
  /** Pieces one chunk version may take (2C, "Chunk payload"). */
  chunkMaxPieces: 8,
  /** The least ticks between two sends of another player's open inventory: at most 4 a second. */
  invMinTicks: 8,
  // -- 3A: smelters and crafters ---------------------------------------------------------------
  /** Stone furnace speed 1. */
  smelterSpeed: 1,
  /** Seconds one coal burns: 4 MJ at 90 kW, about 13.9 plates per coal. */
  smelterSecondsPerCoal: 44.4,
  /** Assembling machine 1, 2 and 3, for crafter tier I, II and III. */
  crafterSpeed: [0.5, 0.75, 1.25],
  /** An arm from a chest or a machine fills an input to this many crafts' worth, and no more. */
  armFillFactor: 2,
  /** ... and fuel to this many coal. */
  armFuelMax: 5,
  /** Random price mode: the factor of an item is a whole number of thousandths in this band. */
  randomBandMin: 800,
  randomBandMax: 1200,
  /** Demand price mode: nights an item sold most takes to climb back to its normal value. */
  demandNights: 3,
  /** Versions of a chunk's payload the owner keeps to build a diff from. */
  chunkHistory: 8,
  /** Chunk payloads the owner keeps encoded at once (more are dropped, oldest first). */
  chunkEncodeCache: 4096,
  /**
   * World ticks a busy picture (an arm moving, a chest full) stays shown after the last encode saw
   * it, and an arm's shown item after it was last carried: a chunk does not change every swing (2C).
   */
  pictureHoldTicks: 120,
  /** The widest view a seat may ask for, tiles, and the range its `vw` and `vh` are clamped to. */
  viewMaxTiles: 96,
  viewFieldMax: 256,
  /**
   * Characters one world holds, played and unassigned together (2C). A new character beyond it is
   * refused at the let-in; a saved one always rejoins. Far below what a save accepts (256 in
   * `saves.ts`), so a world at the cap still saves and loads.
   */
  maxCharacters: 64,
  /**
   * Picks for players waiting to be let in that State keeps (2B); the oldest goes first. Every
   * guest of a full room may wait at once: `maxSeats` less the owner.
   */
  picksMax: 19,
  /** Longest device id (a UUID) and character name (32 characters, as a seat's). */
  deviceMax: 36,
  nameMax: 32,
  /** The most actions or the most hundredths of a tile counted in one minute (bounds the width). */
  actPerMinuteMax: 9999,
  walkPerMinuteMax: 53_499,

  // -- 1C: test tools (cheats). The tool values live in `tools/constants.ts`. -------------------
  /** The step never repeats its timed part more than this many times a tick (`State.rate`). */
  cheatRateMax: 10,
  /** Desktop keys walk at this fraction of full speed; Shift runs at full speed (the stick sets its own). */
  keyWalkFraction: 0.5,
  /** The lowest zoom with the "Zoom out" cheat on (the normal lowest is in `geometry.ts`). */
  cheatZoomMin: 0.2,

  // -- 3B: tools and planting -------------------------------------------------------------------
  /** Work ticks a tick takes off a job whose worker carries its tool (a whole number, d104). */
  toolSpeed: 2,
  /** Minutes of play a planted tree takes to grow up (d108). */
  treeGrowMinutes: 3,
  /** A closed pocket of fewer open tiles than this counts as being shut in. */
  shutInTiles: 40,
  /** Belt ticks a blocked smelter must have been blocked at every look before it says so (d299). */
  jamTicks: 60,
} as const;

/** Ticks of play a planted tree takes to grow up. */
export const GROW_TICKS = TUNING.treeGrowMinutes * 60 * TICK_RATE;

/** Ticks an item (or a carried player) takes to cross one belt tile: 30 / 1.875 = 16. */
export const BELT_TICKS_PER_TILE = TICK_RATE / TUNING.beltTilesPerSec;
/** The least ticks between two items on a tile, so `beltCap` of them fill it: 16 / 4 = 4. */
export const BELT_GAP = BELT_TICKS_PER_TILE / TUNING.beltCap;
/**
 * Ticks an item stays inside a splitter before it may go on: one belt gap. The splitter holds two
 * items (`SPLITTER_SLOTS`), so each of its two lanes passes as many items a second as a belt does
 * (7.5): two belts in and two belts out keep full speed.
 */
export const NODE_TICKS = BELT_GAP;
/** Items a splitter holds at most: one slot per lane. */
export const SPLITTER_SLOTS = 2;

/** Sound (spec 4, d108). The length of the music phases is in `client/sound/arrange.ts`. */
export const SOUND = {
  /** Seconds one tune takes to fade into the next. */
  musicFadeSeconds: 4,
  /** Seconds the music takes to come in, and to go when the factory stands or the day ends (d321). */
  musicInSeconds: 3,
  musicOutSeconds: 2,
  /** Seconds the music fades out before a rest and back in after it. */
  musicRestFadeSeconds: 5,
  /** Seconds of the cross-fade when the music starts again somewhere else: a jump or a long gap. */
  musicAgainSeconds: 1.5,
  /** Seconds of the fade when you turn sound off, hide the page or leave: short, you asked for it. */
  musicQuietSeconds: 1,
  /** Machines that sound at once. */
  maxMachineVoices: 6,
  /** Effects that sound at once. */
  maxEffectVoices: 12,
  /** Level of all effects and of the music, before the limiter. */
  effectVolume: 0.6,
  musicVolume: 0.35,
  /** Tiles a sound carries: past this it is not heard. */
  hearingTiles: 14,
  /** Tiles a walking player moves for one step sound (one stride of the drawn walk). */
  stepTiles: 3,
} as const;

/** Money, earned and the quota never pass this; it only bounds how wide a number can be. */
export const MONEY_MAX = Number.MAX_SAFE_INTEGER;

/** The most minutes a day lasts. */
export const DAY_MINUTES_MAX = 60;

/** Ticks one coal burns in a smelter. */
export const SMELTER_COAL_TICKS = ticksOf(TUNING.smelterSecondsPerCoal);

/** Pit values, whole money on the x100 scale (recipes.md, d129, d148). No entry: worth 0 (d156). */
export const PIT_VALUES = {
  "iron-ore": 100,
  "copper-ore": 100,
  coal: 100,
  stone: 100,
  wood: 100,
  plank: 200,
  "iron-plate": 400,
  "copper-plate": 400,
  brick: 300,
  gear: 500,
  wire: 1000,
  crate: 1200,
  motor: 4000,
  "machine-kit": 12000,
} as const;

/** The step of each priced item: the "Step" column of recipes.md. A simple item is never worth more than a complex one. */
export const PRICE_STEPS: Record<keyof typeof PIT_VALUES, 0 | 1 | 2 | 3> = {
  "iron-ore": 0,
  "copper-ore": 0,
  coal: 0,
  stone: 0,
  wood: 0,
  plank: 1,
  "iron-plate": 1,
  "copper-plate": 1,
  brick: 1,
  gear: 2,
  wire: 2,
  crate: 2,
  motor: 3,
  "machine-kit": 3,
};

export const WORLD = {
  /** The only size in step 1. */
  defaultSide: 128,
  minSide: 64,
  maxSide: 65_536,
  /** A map side is a whole number of chunks (d149, d260): a multiple of this. */
  sideStep: 16,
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
  /**
   * No water and no mountain within this many tiles of the pit centre (from the 1C play test).
   * Past it the noise cut-offs ease back to their full values over `startFadeWidth` tiles, so a lake
   * or a mountain edge fades in instead of being cut by a circle.
   */
  startClearRadius: 30,
  startFadeWidth: 16,
  /** A regional ore patch needs this many tiles around it with no water and no mountain. */
  oreClearMargin: 3,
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
  "iron-plate": 3.2,
  "copper-plate": 3.2,
  brick: 3.2,
  plank: 0.5,
  gear: 0.5,
  wire: 0.5,
  crate: 0.5,
  motor: 2,
  "machine-kit": 10,
  belt: 0.5,
  mine: 2,
  chest: 0.5,
  splitter: 2,
  arm: 1,
  smelter: 2,
  "crafter-1": 2,
  "crafter-2": 2,
  "crafter-3": 2,
  axe: 0.5,
  pickaxe: 0.5,
} as const;

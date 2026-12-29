/** The shapes of Mine or Die's round: state, controls, actions, config, snapshot and events. Plain JSON. */
import type { PlayerId } from "@games/game";
import type { AreaWorld } from "./area/state";
import type { OrePlenty, WorldSettings } from "./gen";
import type { ItemId, Slot } from "./items";
import type { Overview } from "./overview/grid";
import type { RecipeId } from "./recipes";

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

/**
 * The iron tools a character has: each replaces the starter tool it began with. It is the
 * character's, not an item in a slot (d344).
 */
export interface Upgrades {
  axe?: true;
  pickaxe?: true;
}

/**
 * A seat's player as the head keeps it (2C): the figure and its running work. The inventory is the
 * world's (`World.inv`), never in the head.
 */
export interface PlayerHead extends Upgrades {
  /** Tile units, a multiple of 1/256. Tile (x, y) covers [x, x + 1) on both axes. */
  x: number;
  y: number;
  face: Face;
  job: Job | null;
  /**
   * Groups, at most `craftQueueMax`; [0] runs. Inputs not yet `held` are still to come from the
   * outputs of earlier groups; no two neighbours share a recipe.
   */
  craft: CraftGroup[];
  /**
   * Cheats (test tools, 1C): absent in normal play. Walking speed times 2 or 3, walking through
   * terrain, buildings and bodies, crafts that finish on the next tick, placing without using the
   * item up. Only `tools/host.ts` sets them; the rules read them.
   */
  speed?: 2 | 3;
  ghost?: true;
  instant?: true;
  free?: true;
}

/** A player as a page's picture holds it: the head's figure and the inventory the area carries. */
export interface PlayerState extends PlayerHead {
  /** 15 slots; 0 to 4 are the hotbar. */
  inv: Slot[];
}

/**
 * A bot player (test tools, 1C): it lives in `Head.bots`, not as a seat. The game's normal step
 * moves it with its held `controls` and runs its work `job` with the same code as a seat; only
 * `tools/host.ts` decides what it does (`target`, `wander`, `think`). Its inventory is the
 * world's, under its id.
 */
export interface BotHead extends Upgrades {
  x: number;
  y: number;
  face: Face;
  /** Held movement, as a seat's controls. */
  controls: Controls;
  job: Job | null;
  /** The ore or tree tile it walks to, or null. */
  target: { x: number; y: number } | null;
  /** The way it wanders when nothing is in reach, or null. */
  wander: Controls | null;
  /** The tick it thinks again. */
  think: number;
}

/** A bot as a page's picture holds it. */
export interface BotState extends BotHead {
  inv: Slot[];
}

/** 0 = output towards +x, then clockwise in screen terms (the same turns as `Face`). */
export type Rot = 0 | 1 | 2 | 3;

export type BuildingKind =
  | "mine"
  | "belt"
  | "chest"
  | "splitter"
  | "arm"
  | "smelter"
  | "crafter-1"
  | "crafter-2"
  | "crafter-3";

/**
 * A building: `x`, `y` is its anchor tile. A mine and a smelter are 2 x 2 from their top corner, a
 * crafter 3 x 3; a splitter is 1 deep and 2 wide (the anchor and the tile to its right, seen along
 * `rot`); every other kind is 1 x 1 (see `KINDS`).
 */
export interface Building {
  id: number;
  kind: BuildingKind;
  x: number;
  y: number;
  rot: Rot;
  by: PlayerId;
}

/**
 * A belt tile's contents, front first, one `[item, pos]` per item (at most `beltCap`): `pos` is the
 * ticks it has travelled on the tile, 0 to `BELT_TICKS_PER_TILE`, each at least `BELT_GAP` behind
 * the one ahead (d159). Host truth.
 */
export interface BeltTile {
  q: [ItemId, number][];
  /**
   * The turn. A belt with two or more feeders: the input port tried first (round robin, so no
   * feeder starves). A splitter: the output port tried first (`ro`). Absent = 0. A splitter
   * (`delta.split`) holds at most `SPLITTER_SLOTS` items in `q`, front first; each can go on once
   * it has travelled `NODE_TICKS` (the rate of a belt: 7.5 items a second per lane).
   */
  r?: number;
  /** A splitter only: the input port tried first (`ri`). Absent = 0. */
  ri?: number;
}

/** What an arm's swing is doing. */
export type ArmPhase = 0 | 1 | 2 | 3;

/**
 * An arm's state (host truth): `i` the item it holds, `p` the phase (0 idle at the back, 1 swinging
 * out, 2 waiting at the front for the target to take the item, 3 swinging back empty) and `t` the
 * game ticks into the swing.
 */
export interface ArmState {
  i?: ItemId;
  p: ArmPhase;
  t: number;
}

/** A mine's progress. Host truth. */
export interface MineState {
  held: ItemId | null;
  /** Ticks of progress on the next ore. */
  t: number;
  /** The only ore kind this mine takes (one of `ORE_ITEMS`). */
  ore: ItemId;
}

/**
 * A smelter's or crafter's state (host truth). Counts are enough: a slot can only hold what the
 * recipe says, and a recipe change empties the slots. A slot holds at most `stackSize`.
 */
export interface MachineState {
  /** The chosen recipe. */
  r?: RecipeId;
  /** Items in each input slot; the item is the recipe's input at that index. Empty without a recipe. */
  in: number[];
  /** Coal in the fuel slot (smelter); absent: 0. */
  f?: number;
  /** Ticks of work left in the burning coal (smelter); absent: 0. */
  b?: number;
  /** Items in the output slot (the recipe's output). */
  out: number;
  /** A craft is in progress; its inputs have left the slots. */
  w?: 1;
  /** Ticks of progress of that craft. */
  t: number;
}

/**
 * What a machine's picture shows. `idle`: it waits for input. `muchcoal`, `muchore` and `muchstone`
 * (a smelter only, from `shownStatus`, never from `machineStatus`): an item at the end of its belt
 * has no room, and the smelter waits for something behind it (d299).
 */
export type MachineStatus =
  | "working"
  | "idle"
  | "full"
  | "nofuel"
  | "norecipe"
  | "muchcoal"
  | "muchore"
  | "muchstone";

/** What changed in one chunk. The terrain itself is never stored (d96). */
export interface ChunkDelta {
  /** Tile index -> ore taken so far. */
  taken?: Record<string, number>;
  /**
   * Tile index -> 0 cut, 1 a full tree (planted and grown), 2 a young tree (3B, `grow` has its
   * time). A page's copy also holds 3, a young tree in its second stage (`youngStage`); the host
   * and a save never do.
   */
  trees?: Record<string, 0 | 1 | 2 | 3>;
  /**
   * Tile index -> ticks of play a young tree has left to grow, 1 or more; there exactly when
   * `trees[index]` is 2 (3B). Host truth: a page only learns the stage (`youngStage`).
   */
  grow?: Record<string, number>;
  /** Tile index of a building's origin -> the building. */
  b?: Record<string, Building>;
  /** Tile index -> belt contents (host truth). */
  belt?: Record<string, BeltTile>;
  /** Origin tile index -> mine progress (host truth). */
  mine?: Record<string, MineState>;
  /** Tile index -> a chest's slots, `TUNING.chestSlots` of them (host truth). */
  chest?: Record<string, Slot[]>;
  /** Anchor tile index -> a splitter's items (at most two) and its two turns (host truth). */
  split?: Record<string, BeltTile>;
  /** Tile index -> an arm's swing and the item it holds (host truth). */
  arm?: Record<string, ArmState>;
  /** Origin tile index -> a smelter's or crafter's slots and craft (host truth). */
  machine?: Record<string, MachineState>;
}

export type Difficulty = "easy" | "normal" | "hard";
export type Phase = "day" | "shift" | "over";

/** How the day's prices are made (d129): the same every day, random in a band, or by what sold. */
export type PriceMode = "fixed" | "random" | "demand";

/** The world's settings: the generator reads `side` and `orePlenty`. */
export interface GameSettings extends WorldSettings {
  difficulty: Difficulty;
  /** Minutes the current day lasts; changes only at `continueDay` (d107). */
  dayMinutes: number;
  /** A locked world setting (d130), chosen before the start. */
  priceMode: PriceMode;
}

/**
 * What the price modes remember (3A, "Price modes"): lives with the world, never on a page. `sold`
 * counts today's priced items, by hand and by belt. `stage` is the demand mode's: 0 to 2 of the
 * items still recovering; an item without an entry is at 3 (its normal value).
 */
export interface Market {
  sold: Partial<Record<ItemId, number>>;
  stage: Partial<Record<ItemId, 0 | 1 | 2>>;
}

/** One point per minute of the day, for the three day-end graphs (d135). Reset at day start. */
export interface DaySamples {
  /** Whole minutes of play so far today. */
  minute: number;
  /** Money when the day started. */
  startMoney: number;
  /** Money at the end of each minute; length = minute. */
  money: number[];
  players: Record<PlayerId, { from: number; act: number[]; walk: number[] }>;
  /** The minute in progress, host truth. `walk` is a whole number of hundredths of a tile. */
  cur: Record<PlayerId, { act: number; walk: number }>;
}

/**
 * A character (2B, d19, d20, d36, d123): what a world keeps of a player between rooms. A seat plays
 * one; the character is stored here only while no seat plays it (items out of reach, d36). A
 * played character lives in `players[seat]` and `plays[seat]`, and goes back here when its seat
 * leaves. The save writes both kinds the same way (`saves.ts`). In 2C the head keeps the
 * character without its items (`CharacterHead`); the items are `World.inv` (played) or
 * `World.charInv` (unassigned).
 */
export interface CharacterHead extends Upgrades {
  /** "c" and 1 to 6 digits, made by `newCharacterId`. */
  id: string;
  name: string;
  /** Tile units. */
  x: number;
  y: number;
  /** The device id (`PeerInfo.meta.device`) that last played it, "" when unknown. */
  lastDevice: string;
}

/** A character with its items, as the world's save and a page's picture hold it. */
export interface Character extends CharacterHead {
  inv: Slot[];
}

/** Which character a seat plays now, and the device that plays it. */
export interface Plays {
  /** The character's id. */
  c: string;
  /** The character's name (the seat's name when it was made). */
  name: string;
  device: string;
  /**
   * Set by `setupRound` for every lobby seat: its `c<seat>` id is the new world's. When the room
   * continues a saved world, `rejoin` gives the seat the saved character it wants, or else a new
   * one with a real id. Never saved; a same-room recovery ignores it.
   */
  fresh?: true;
  /**
   * The lobby's pick for a `fresh` seat (`config.picks`). Only `rejoin` reads it: a Start without
   * a save must not take an id of the world the config was made for. Never saved.
   */
  want?: string;
}

/**
 * The owner's pick for a player who waits to be let in (the pick is the let-in, d140): `c` an
 * unassigned character's id, or null for a new one. `playerJoined` takes it in the same step that
 * seats the player.
 */
export interface Pick {
  c: string | null;
  device: string;
}

/**
 * The round's head (2C): what the real-time state keeps now. Small, committed every save tick,
 * never holds the world's data (chunks, buildings, belts, inventories, samples, reports).
 */
export interface Head {
  /** The generator version this round was made with. */
  gen: number;
  seed: number;
  settings: GameSettings;
  /** The round's players in seat order. */
  seats: PlayerId[];
  players: Record<PlayerId, PlayerHead>;
  day: number;
  /** Ticks into the day. */
  dayTick: number;
  phase: Phase;
  /** Whole numbers on the x100 scale (d148). `earned` is today only (d99). */
  money: number;
  earned: number;
  quota: number;
  /** The day length that starts at the next day (d107). */
  nextDayMinutes: number;
  /** Minutes the room waits for a gone owner (2A, d130): copied from the lobby, owner changes it. */
  ownerWait: number;
  /** Today's price list; an item without an entry is worth 0. */
  prices: Partial<Record<ItemId, number>>;
  /** One name per seat, for the graph labels. */
  names: Record<PlayerId, string>;
  /** Set by `finish` (or the owner leaving after a failed day): the round is over. */
  finished: boolean;
  /** The seated players who voted to end the day early, sorted; reset at each day start. */
  votes: PlayerId[];
  /** How many seated players are connected now: the vote needs all of them. Set by the host each tick. */
  voters: number;
  /** Characters no seat plays (2B): their items stay out of reach. Keyed by character id. */
  characters: Record<string, CharacterHead>;
  /** The character each seat plays (2B); every seat has one. */
  plays: Record<PlayerId, Plays>;
  /** The owner's picks for players who wait to be let in (2B); at most `TUNING.picksMax`. */
  picks: Record<PlayerId, Pick>;
  /** The number the next new character gets: its id is "c" and this. */
  nextChar: number;
  /** A world resumed from the entry screen waits for the owner's "Go on" (2B). */
  waiting?: true;
  /** Cheat: ticks of the timed part per tick, 0 (paused), 1 to 10. Absent: 1. */
  rate?: number;
  /** Cheat: bot players, ids `bot-1` to `bot-8`. Absent: none. */
  bots?: Record<string, BotHead>;
  /** The last ended day's id: raised once per day end, so it is the day number (0 before the first). */
  reportId: number;
  /** The first day that has a report; every id from here to `reportId` is in the world. */
  reportFirst: number;
}

/**
 * The world's own data: what a save writes, plain JSON. The host-only `World` is this plus what is
 * rebuilt after a load.
 */
export interface WorldData {
  seed: number;
  /** The generator's inputs (`side`, `orePlenty`); the day settings are the head's. */
  settings: WorldSettings;
  /** Only chunks with changes, keyed "cx,cy". */
  chunks: Record<string, ChunkDelta>;
  /** The id the next building gets. */
  nextId: number;
  /** The items of every seat's player and of every bot, by id. */
  inv: Record<string, Slot[]>;
  /** The items of the characters no seat plays, by character id. */
  charInv: Record<string, Slot[]>;
  /** The day's samples (d135), the minute in progress included. */
  samples: DaySamples;
  /** The finished days' reports, each encoded once (`JSON.stringify` of a `DayReport`), by day. */
  reports: Record<string, string>;
  /**
   * The belts' own clock: raised once every time the factory really moves its belts (not in a
   * pause, the owner's wait, a day's end, the wait for "Go on" or at cheat rate 0; `rate` times a
   * tick at a faster cheat rate). Saved with the world, so it goes on after a reload. A save made
   * before it existed has 0.
   */
  beltTick: number;
  /** What the price modes remember (3A). */
  market: Market;
}

/**
 * The host-only world (2C): mutable, lives in the worker, never JSON-cloned and never sent whole.
 * `WorldData` plus the parts that are not saved.
 */
export interface World extends WorldData {
  /** Fed by every terrain change and every building added or removed; the grid builds on request. */
  overview: Overview;
  /** What the area delivery keeps: encoded chunks and, per seat, what it holds and is owed. Not saved. */
  area: AreaWorld;
  /** Times something serialised the live world (a test counts them: it is never done). */
  jsonCalls: number;
  toJSON(): Record<string, never>;
}

/**
 * A page's picture of the round, the legacy full shape (head plus world parts). Nothing sends it
 * any more: the board builds one from the head and the area cache it holds (`client/picture.ts`),
 * and `migrate` reads a 2B save through it. Not what the game keeps in the real-time state.
 */
export interface State {
  /** The generator version this round was made with. */
  gen: number;
  seed: number;
  settings: GameSettings;
  /** The round's players in seat order. */
  seats: PlayerId[];
  players: Record<PlayerId, PlayerState>;
  /** Only chunks with changes, keyed "cx,cy". */
  chunks: Record<string, ChunkDelta>;
  day: number;
  /** Ticks into the day. */
  dayTick: number;
  phase: Phase;
  /** Whole numbers on the x100 scale (d148). `earned` is today only (d99). */
  money: number;
  earned: number;
  quota: number;
  /** The day length that starts at the next day (d107). */
  nextDayMinutes: number;
  /** Minutes the room waits for a gone owner (2A, d130): copied from the lobby, owner changes it. */
  ownerWait: number;
  /** Today's price list; an item without an entry is worth 0. */
  prices: Partial<Record<ItemId, number>>;
  samples: DaySamples;
  /** One name per seat, for the graph labels. */
  names: Record<PlayerId, string>;
  /** Set by `finish` (or the owner leaving after a failed day): the round is over. */
  finished: boolean;
  /** The id the next building gets. */
  nextId: number;
  /** What the price modes remember (3A). */
  market: Market;
  /** The seated players who voted to end the day early, sorted; reset at each day start. */
  votes: PlayerId[];
  /** How many seated players are connected now: the vote needs all of them. Set by the host each tick. */
  voters: number;
  /** Characters no seat plays (2B): their items stay out of reach. Keyed by character id. */
  characters: Record<string, Character>;
  /** The character each seat plays (2B); every seat has one. */
  plays: Record<PlayerId, Plays>;
  /** The owner's picks for players who wait to be let in (2B); at most `TUNING.picksMax`. */
  picks: Record<PlayerId, Pick>;
  /** The number the next new character gets: its id is "c" and this. */
  nextChar: number;
  /**
   * A world resumed from the entry screen (a new room) waits for the owner's "Go on" (2B): nothing
   * moves until then. Set by `fromSave` for a day in progress, cleared by `goOn` and by `rejoin`.
   */
  waiting?: true;
  /** Cheat: ticks of the timed part per tick, 0 (paused), 1 to 10. Absent: 1. */
  rate?: number;
  /** Cheat: bot players, ids `bot-1` to `bot-8`. Absent: none. */
  bots?: Record<string, BotState>;
}

/** What a finished day leaves in the host's store (d169, d170). A type alias: it must be JSON. */
export type DayReport = {
  id: number;
  day: number;
  startMoney: number;
  quota: number;
  money: number[];
  rows: { p: PlayerId; name: string; from: number; act: number[]; walk: number[] }[];
};

/** Held movement: each axis -1..1 in steps of 1/8, along the tile axes (+x down right, +y down left). */
export interface Controls {
  x: number;
  y: number;
  /**
   * The tiles the guest's canvas shows at its widest zoom, along x and y (2C, d153): whole numbers
   * 1 to 256. Absent when the page has not measured them. The host only derives the area radius
   * from them; they never move anything.
   */
  vw?: number;
  vh?: number;
}

export const NEUTRAL_CONTROLS: Controls = { x: 0, y: 0 };

export type Action =
  | { type: "work"; x: number; y: number }
  /** A sapling from slot `slot` planted on a tile (3B); the host decides, there is no prediction. */
  | { type: "plant"; slot: number; x: number; y: number }
  /** `n` crafts of a recipe, 1 to `TUNING.craftHold`: a tap is 1, a hold is more. */
  | { type: "craft"; recipe: string; n: number }
  /**
   * Without `group`: cancel everything that can be cancelled. With it: one craft (or the whole
   * group when `all`) of `craft[group]`, which must still be `recipe`.
   */
  | { type: "cancelCraft"; group?: number; recipe?: string; all?: boolean }
  | { type: "move"; from: number; to: number }
  /**
   * A building item from slot `slot`, its origin tile and turn (the pit is fixed). A mine may name
   * the ore it takes (one of the kinds under it); left out, the kind under most of its tiles.
   */
  | {
      type: "place";
      slot: number;
      item: BuildingKind;
      x: number;
      y: number;
      rot: Rot;
      ore?: ItemId;
    }
  /** The building covering a tile, with the item and everything it holds going to the remover. */
  | { type: "remove"; x: number; y: number }
  /** Everything a building holds (belt items, a mine's ore, a chest's slots) as far as it fits. */
  | { type: "grab"; x: number; y: number }
  /** The ore a mine takes, among the kinds still under it. */
  | { type: "setMineOre"; x: number; y: number; ore: ItemId }
  /** The whole stack in a slot into the pit. */
  | { type: "sell"; slot: number }
  /** Owner, phase "shift": the next day starts. */
  | { type: "continueDay" }
  /** Owner: the length of the days from the next one on. */
  | { type: "setDayLength"; minutes: number }
  /** Owner: how long the room waits for a gone owner. */
  | { type: "setJoinSettings"; ownerWait: number }
  /** Any player, phase "day", quota met: vote (or take the vote back) to end the day now. */
  | { type: "voteEndDay"; on: boolean }
  /** Owner, phase "over": the round ends. */
  | { type: "finish" }
  /**
   * Owner (2B): the character a player who waits to be let in will play; `character` null is a new
   * one. The owner's next "let in" admits with it. `device` is the joiner's device id (peer meta).
   */
  | { type: "pick"; player: PlayerId; character: string | null; device: string }
  /** Owner (2B): a seated player plays another character (null: a new one); the old one is shelved. */
  | { type: "assign"; player: PlayerId; character: string | null }
  /** Owner (2B): a world resumed from the entry screen goes on. */
  | { type: "goOn" }
  /**
   * An earlier day's report, sent through the area (2C, d154); `id` null: the Reports screen closed.
   * Refused when the day's report is not kept (a number that is not a whole day counts as not kept).
   */
  | { type: "openReport"; id: number | null }
  /** Another player's inventory is sent while it is open and in reach (2C, d57, d70). */
  | { type: "openInv"; player: PlayerId }
  | { type: "closeInv" }
  /**
   * 3A, by hand. `x`, `y` is any tile of the machine. Slots: 0 to 2 the inputs, 3 the fuel, 4 the
   * output. `machinePut` moves what fits of inventory slot `from`, which must hold `item`, into a
   * slot; `machineTake` moves what fits of a slot into the inventory; `machineRecipe` changes the
   * recipe and hands back everything the old one held.
   */
  | { type: "machinePut"; x: number; y: number; from: number; item: ItemId; slot: number }
  | { type: "machineTake"; x: number; y: number; slot: number }
  | { type: "machineRecipe"; x: number; y: number; recipe: string }
  /**
   * Opens the slot stream of the machine covering a tile (replaces an open inventory); `closeInv`
   * closes it. `id` is the building the page means: another building there is refused.
   */
  | { type: "openMachine"; x: number; y: number; id: number };

/** What a Continue lobby reads of the saved world (`savedLobby`; the shell hands it to `Settings`). */
export interface SavedLobby {
  /** Every character of the world, the played ones first. */
  characters: Character[];
  /** What the world was made with, and how long its days are now. The lobby shows it to everybody. */
  made: WorldMade;
}
/** The settings that belong to a world, and not to the room it is played in. */
export interface WorldMade extends WorldSettings {
  seed: number;
  difficulty: Difficulty;
  priceMode: PriceMode;
  dayMinutes: number;
}

/** Lobby settings. All optional; the lobby `Settings` fills them in. */
export interface Config {
  /** The map seed (a whole number 0 to 4,294,967,295); random when left out. */
  seed?: number;
  /** True when the owner typed the seed: "Back to lobby" keeps it (d160). */
  seedTyped?: boolean;
  /** Tiles per side, a multiple of 16 from 64 to 65,536. Default 128. */
  side?: number;
  orePlenty?: OrePlenty;
  difficulty?: Difficulty;
  /** How the day's prices are made; locked once the world starts (d130). Default fixed. */
  priceMode?: PriceMode;
  /** Minutes of the first day: 10, 20, 30, 45 or 60. */
  dayMinutes?: number;
  /** Minutes the room waits for a gone owner: 1, 2, 5 or 10 (2A, d130). Default 2. */
  ownerWait?: number;
  /**
   * The owner's choice of character per lobby seat when the room starts from a saved world (2B):
   * `c` an unassigned character's id, null a new one. Seats without a pick get a new character.
   */
  picks?: Record<PlayerId, Pick>;
  /**
   * The picked characters by id, written by the owner's lobby so that guests can read who plays
   * what (they have no save). Present, even empty, means the lobby continues a saved world. The
   * rules never read it.
   */
  played?: Record<string, { name: string; items: number }>;
}

/**
 * Per player, in seat order: `[x, y, face, job, jobProgress, craftRecipe, craftProgress]`.
 * x and y are in 1/256 tiles; job is 0 none, 1 mine, 2 chop; progress is 0 to 255; craftRecipe is
 * an index into `RECIPE_IDS` or -1 when nothing is queued. `f` is there only when a flag is set
 * (`FLAG_*`: the cheats and `FLAG_TOOL`). The rows of bots follow the seats' rows, in id order.
 */
export type SnapshotRow = [
  x: number,
  y: number,
  face: number,
  job: number,
  jobProgress: number,
  craftRecipe: number,
  craftProgress: number,
  f?: number,
];

/** Bits of a snapshot row's `f`: the walking speed (x2 or x3), then the other cheat flags. */
export const FLAG_SPEED2 = 1;
export const FLAG_SPEED3 = 2;
export const FLAG_GHOST = 4;
export const FLAG_INSTANT = 8;
export const FLAG_FREE = 16;
/** Set while a job runs with its tool (3B): every player sees the figure swing twice as fast. Not a cheat. */
export const FLAG_TOOL = 32;

export interface Snapshot {
  p: SnapshotRow[];
  /** The cheat time rate, only when it is not 1. */
  rate?: number;
  /** The money counters, the day, its phase and the whole seconds left of it. */
  money: number;
  earned: number;
  quota: number;
  day: number;
  phase: Phase;
  left: number;
  /** How many seated players voted to end the day early. */
  votes: number;
  /** How many players the vote needs: the seated players who are connected now. */
  voters: number;
}

/** What a mine's picture shows. */
export type MineStatus = "working" | "waiting" | "empty";

/** One player's counts of the minute that was just folded. */
export interface SampleRow {
  p: PlayerId;
  act: number;
  walk: number;
}

/**
 * What the rules emit. 2C: no event carries a tile, a building, a belt, a mine, a chest, an
 * arm, an inventory or a sample: the world's data travels only in a seat's area (the shared
 * channels ended).
 */
export type Event =
  /** Cheat: a player's flags changed (the page's copy, so its switches show the host's truth). */
  | {
      t: "flags";
      p: PlayerId;
      speed?: 2 | 3;
      ghost?: true;
      instant?: true;
      free?: true;
    }
  /** The day, its phase or the day lengths changed (day end, Continue, finish, setDayLength). */
  | {
      t: "day";
      day: number;
      phase: Phase;
      quota: number;
      money: number;
      /** Today's earnings: a page's copy has no other way to learn them (the splash reads it). */
      earned: number;
      minutes: number;
      next: number;
      finished: boolean;
      /** True when this is the start of a new day. */
      started: boolean;
      /** The head's `reportId` now: raised at a day end, which is when the report is built. */
      reportId: number;
      /** The day's price list (3A): a page takes it when `started`. */
      prices: Head["prices"];
    }
  /** Who voted to end the day early (the whole sorted list: at most four ids). */
  | { t: "votes"; votes: PlayerId[] }
  /**
   * A player took a seat (2A): their record, so every copy has the same `seats` order. 2B: the
   * character they play (`c`, its name `cn`, the device `dev`); an unassigned character leaves
   * `characters`. Its items are the world's: they go to the owner's area, not here.
   */
  | {
      t: "join";
      p: PlayerId;
      name: string;
      x: number;
      y: number;
      face: Face;
      c: string;
      cn: string;
      dev: string;
    }
  /**
   * A seat left (2A): the figure is gone from `seats`. 2B: `ch` is the character it played, now
   * unassigned; every copy files it under `characters` (without items: those are the world's).
   */
  | { t: "left"; p: PlayerId; ch?: CharacterHead }
  /** The owner's picks changed (2B): the whole record. */
  | { t: "picks"; picks: Record<PlayerId, Pick> }
  /**
   * A seat plays another character (2B): its pose, and the character it put down (`drop`, now
   * unassigned). The taken character leaves `characters`.
   */
  | {
      t: "assign";
      p: PlayerId;
      c: string;
      cn: string;
      dev: string;
      x: number;
      y: number;
      drop?: CharacterHead;
    }
  /** The waiting slip came down or went up (2B). */
  | { t: "wait"; on: boolean }
  /** The owner's join settings changed (2A, d130). */
  | { t: "joinset"; ownerWait: number }
  /** A player's iron tools, as they are now (d344). */
  | ({ t: "tools"; p: PlayerId } & Upgrades)
  | { t: "craft"; p: PlayerId; q: CraftGroup[] }
  /** A work job gave a player these items (ore, or wood and maybe a sapling). Changes no state. */
  | { t: "gain"; p: PlayerId; items: { item: ItemId; n: number }[] }
  /** A short message for one player (a job the tick had to cancel). Changes no state. */
  | { t: "note"; p: PlayerId; text: string };

/**
 * Host-only scratch (3B): the ids of the seats and bots whose last `runJob` used a tool and whose
 * job still runs. `stepRound` fills it anew each tick; the snapshot reads it (`FLAG_TOOL`).
 */
export interface Scratch {
  tools: Set<string>;
}

export const newScratch = (): Scratch => ({ tools: new Set() });

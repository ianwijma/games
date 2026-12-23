/**
 * The wire shapes of a seat's area (2C): what the game puts in an area piece's `d`, and how a piece
 * is measured. Five kinds of item, each one or more pieces sent back to back:
 *
 * - `ch`  a chunk version: `{k, key, ver, from?, i, n, p}`. `p` is part of the chunk's content.
 * - `rep` a day report: `{k, id, i, n, h?, rows}`. `h` (the header) is in piece 0.
 * - `ov` / `ovd` the overview (`overview/grid.ts`).
 * - `inv` an inventory: `{k, o?, who, s}`.
 * - `bl` the items on belts: `{k, t, c}` (`BeltPiece`).
 * - `mc` an opened machine, to its opener only: `{k, id, x, y, s}`.
 */

import type { GameSaves } from "@games/game";
import { relayMessageBytes } from "@games/realtime";
import type { ItemId, Slot } from "../items";
import type { RecipeId } from "../recipes";
import type { MachineStatus } from "../types";

export type Json = ReturnType<GameSaves<unknown>["toSave"]>;

/** One chunk's payload, by section. Keys are tile indexes (0..255) as strings; every value is flat. */
export interface ChunkContent {
  /** Ore taken from a tile (terrain as it is now, d80). */
  tk: Record<string, number>;
  /** A tree cut (0), a full tree (1), a young tree in stage one (2) or stage two (3). */
  tr: Record<string, 0 | 1 | 2 | 3>;
  /** A building: `[kind, rot, id, by]`. Its tile is the key. */
  b: Record<string, [string, number, number, string]>;
  /** A mine: `[ore kind (0..3), status (0 working, 1 waiting, 2 empty), ore left in tenths (0..10)]`. */
  mn: Record<string, [number, number, number]>;
  /**
   * An arm: `[item held or shown (-1 none), mode]`, mode 0 idle (at the back, facing its grab side),
   * 1 moving (the page plays the swing in a loop, no event per swing), 2 holding (waiting at the
   * front with the item). The busy picture shows at once and is left only after `pictureHoldTicks`.
   */
  am: Record<string, [number, number]>;
  /**
   * A smelter or crafter: `[recipe index in RECIPE_LIST (-1 none), status]`, the status a number of
   * `MACHINE_STATUS`. "Working" shows at once and is left only after `pictureHoldTicks` without an
   * encode that saw it; the recipe shows at once, and a new recipe drops the hold.
   */
  mc: Record<string, [number, number]>;
  /** A chest that is full (every slot a full stack): `1`; absent otherwise. */
  cf: Record<string, 1>;
  /**
   * The items a splitter holds, front first, three numbers each: `[item, lane it came in by, lane it
   * leaves by]`, one or two items. Nothing about how far along: the page times that itself.
   */
  sp: Record<string, number[]>;
  /** The blocked tiles, 256 bits as 64 hex digits (tile index 0 is the first digit's top bit). */
  bl: string;
}

export const SECTIONS = ["tk", "tr", "b", "mn", "am", "mc", "cf", "sp"] as const;

/** The statuses of a machine on the wire: the number in `mc` is the place in this list. */
export const MACHINE_STATUS: readonly MachineStatus[] = [
  "working",
  "idle",
  "full",
  "nofuel",
  "norecipe",
  "muchcoal",
  "muchore",
  "muchstone",
];
export type Section = (typeof SECTIONS)[number];

/** A part of a chunk's content: changes to the sections (`set`, `del`) and, maybe, the new `bl`. */
export interface ChunkPart {
  set?: Partial<Record<Section, Record<string, unknown>>>;
  del?: Partial<Record<Section, string[]>>;
  bl?: string;
}

export interface ChunkPiece {
  k: "ch";
  key: string;
  ver: number;
  /** A diff builds on this version; absent: the full chunk. */
  from?: number;
  i: number;
  n: number;
  p: ChunkPart;
}

/**
 * The items on belts, in the seat's stream after the chunk pieces they belong to (`beltsend.ts`):
 * `{k: "bl", t, s?, c}`. `t` is the belt tick (`WorldData.beltTick`: the belts' own clock, raised only
 * when the factory really moves its belts) of the owner's save tick that made it; every piece of news
 * in it is of that tick. `s` is the belt stream id (one per world the owner made, so a reload or a new
 * run has another): a page that sees a new one drops what it knew and starts from this piece; absent
 * (an older owner) it is 0. A piece with no entries (`c` empty) only tells the clock: it is sent while
 * the belts run and nothing else changed. `c` is one entry for each chunk, `[key "cx,cy", ...news]`; a run is told by
 * its start tile index in the chunk, `ticks` are along the run (16 to a belt), and an item is
 * `ticks * 256 + item kind` (a kind is 0 to 255):
 *
 * - `[0, start, length, to, blocked 0|1, ...items]` anchor: the whole run, front first. `to` is the
 *   run id its end hands over to, or -1; `blocked` holds the end while it hands over to nobody.
 * - `[1, start, item, rank]` an item came in, to be the `rank`th of the run (front is 0);
 *   `[2, start, ticks]` the item at that place went.
 * - `[3, start, item?]` the end is blocked (with the front item when the page has none there);
 *   `[4, start]` it is free (the front item at the end went).
 * - `[5, start, to, blocked]` the hand-over changed; `[6, start]` the run is gone.
 * - `[7]` (the whole entry): the page forgets every run of the chunk.
 */
export type BeltNews = number[];
export type BeltEntry = [key: string, ...news: BeltNews[]];
export interface BeltPiece {
  k: "bl";
  t: number;
  /** The belt stream id (1 to 2^31 - 1); absent from an older owner. */
  s?: number;
  c: BeltEntry[];
}

export interface ReportHeader {
  day: number;
  startMoney: number;
  quota: number;
  money: number[];
}

export interface ReportRow {
  p: string;
  name: string;
  from: number;
  act: number[];
  walk: number[];
}

export interface ReportPiece {
  k: "rep";
  id: number;
  i: number;
  n: number;
  h?: ReportHeader;
  rows: ReportRow[];
}

export interface InventoryPiece {
  k: "inv";
  /** True: the receiver's own inventory. */
  o?: 1;
  who: string;
  /** The slots, or null: the opened inventory is closed (out of reach). */
  s: Slot[] | null;
}

/** What the host streams about an opened machine: its slots, as counts. 0 for no fuel or no burning coal. */
export interface MachineSlots {
  /** The chosen recipe, or null. */
  r: RecipeId | null;
  /** Items in each input slot, one per input of the recipe. */
  in: number[];
  /** Coal in the fuel slot. */
  f: number;
  /** Ticks of work left in the burning coal. */
  b: number;
  /** Items in the output slot. */
  out: number;
  /** Ticks of progress of the craft in hand. */
  t: number;
  /** What the machine's picture shows. */
  st: MachineStatus;
}

/** What the host streams about an opened chest or mine: its slots (a mine has one, the ore it holds). */
export interface StoreSlots {
  c: Slot[];
  /** The ore a mine takes; absent for a chest. */
  ore?: ItemId;
  // Never sent: a machine's fields, so that `OpenedSlots` can be read without narrowing first.
  r?: undefined;
  in?: undefined;
  out?: undefined;
  st?: undefined;
}

export type OpenedSlots = MachineSlots | StoreSlots;

export const isStore = (s: OpenedSlots): s is StoreSlots => "c" in s;

/**
 * An opened machine, chest or mine, to its opener only. `s: null`: the host closed it (out of reach,
 * or the building is gone).
 */
export interface MachinePiece {
  k: "mc";
  /** The building's id and its origin tile. */
  id: number;
  x: number;
  y: number;
  s: OpenedSlots | null;
}

/** The building a page wants open: its id and its origin tile. */
export interface MachineWant {
  id: number;
  x: number;
  y: number;
}

/** What a guest's cache tells the owner (`WorldCache.news`). */
export interface AreaNews {
  /** Chunk versions installed since the last news. */
  iv?: Record<string, number>;
  /** Chunks the guest evicted. */
  drop?: string[];
  /** Chunks it needs again in full (a diff without its base, a failed assembly). */
  need?: string[];
  /** Reports completed since the last news. */
  rep?: number[];
  /** The overview version it holds, or null. */
  ov?: number | null;
  /** Chunks whose belt items the page cannot trust (news came too late, or it fell behind): tell them again. */
  bl?: string[];
}

/**
 * An upper bound of what the core measures for a piece: the whole relay message the guest gets,
 * `{t: "msg", from, ch, d}` with `d` the core's `{k: "ar", r, we, s, q, d: piece}`, in UTF-8,
 * wrapper and escapes included. The host id is as long as the longest seat id and the counters have
 * nine digits, so the number is never lower than the core's.
 */
export function pieceBytes(host: string, piece: Json): number {
  return relayMessageBytes(host, {
    k: "ar",
    r: 999_999_999,
    we: 999_999_999,
    s: 999_999_999,
    q: 999_999_999,
    d: piece,
  } as unknown as Json);
}

/** The longest id in a list: the id the measure pretends the host has. */
export function hostIdOf(seats: readonly string[]): string {
  let longest = "";
  for (const id of seats) if (id.length > longest.length) longest = id;
  return longest;
}

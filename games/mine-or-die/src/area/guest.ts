/**
 * The guest's side of the area (2C): the page's cache of what the owner sent. It assembles one
 * chunk at a time (and one report at a time), installs only whole, valid items, keeps what was last
 * seen (d87) up to 200 chunks, and tells the owner what it installed, dropped or needs
 * (`news`). The owner's own page keeps the same kind of cache, so the board and `predict` read both
 * alike. Pure: no clock, no random; a piece is untrusted input.
 *
 * Read it through the helpers at the end (`cacheView`, `beltsOf`, `ownInventory`, `reportsOf`,
 * `overviewGrid`, ...), never through its fields.
 */
import { ITEM_IDS, type ItemId, isItem, ORE_ITEMS, type Slot, stackSize } from "../items";
import {
  applyOverviewPiece,
  createOverviewCache,
  type OverviewCache,
  resetOverviewCache,
} from "../overview";
import { RECIPE_LIST, type RecipeId, recipeOf } from "../recipes";
import { SMELTER_COAL_TICKS, TUNING, WORLD } from "../tuning";
import type { ChunkDelta, DayReport, MachineStatus, MineStatus, WorldSettings } from "../types";
import type { WorldView } from "../world";
import type { Item, NetRun } from "./beltnet";
import {
  advanceStore,
  applyBeltPiece,
  type BeltStore,
  forgetKey,
  newBeltStore,
  takeAsks,
} from "./beltstore";
import { applyPart, blockedIn, deltaFrom, isPart, mergeParts, parseKey } from "./chunk";
import {
  type AreaNews,
  type ChunkContent,
  type ChunkPart,
  MACHINE_STATUS,
  type MachinePiece,
  type MachineWant,
  type OpenedSlots,
  type ReportRow,
  type StoreSlots,
} from "./wire";

const CHUNK = WORLD.chunk;

/** One installed chunk. */
export interface InstalledChunk {
  ver: number;
  /**
   * Page memory, not wire: a number new for every full install, carried on by the diffs on it. Two
   * versions with the same `whole` are one line of changes (`chunkWhole`).
   */
  whole: number;
  content: ChunkContent;
  /** What `tileAt` and the drawing read: taken ore, trees, buildings. */
  delta: ChunkDelta;
}

interface ChunkAssembly {
  key: string;
  ver: number;
  from: number | undefined;
  n: number;
  parts: Map<number, ChunkPart>;
}

interface ReportAssembly {
  id: number;
  n: number;
  parts: Map<number, { h?: DayReportHeader; rows: ReportRow[] }>;
}

interface DayReportHeader {
  day: number;
  startMoney: number;
  quota: number;
  money: number[];
}

/** The page's area cache. Its fields are the cache's own; read it through the helpers below. */
export interface AreaCache {
  chunks: Map<string, InstalledChunk>;
  /** The chunks' deltas by key: the record a `WorldView` reads. */
  deltas: Record<string, ChunkDelta>;
  /** Where the player stands, in chunks: the farthest chunk from it goes first when the cache is full. */
  centre: { cx: number; cy: number } | null;
  asm: ChunkAssembly | null;
  overview: OverviewCache;
  newest: DayReport | null;
  opened: DayReport | null;
  repAsm: ReportAssembly | null;
  /** The report the Reports screen waits for, or null. */
  wantReport: number | null;
  own: Slot[] | null;
  openedInv: { who: string; slots: Slot[] } | null;
  /** The player whose items the page asked for: a piece of any other player is not kept. */
  wantInv: string | null;
  /** The building the page wants open, and the newest piece for it (`s: null`: the host closed it). */
  wantMachine: MachineWant | null;
  openedMachine: MachinePiece | null;
  /** Installed chunk versions, evicted and needed keys and completed reports since the last news. */
  iv: Record<string, number>;
  drop: Set<string>;
  need: Set<string>;
  rep: number[];
  /** How many stream resets this cache has seen: a screen that waits for a report asks again after one. */
  resets: number;
  /** The view `cacheView` last made, kept while the world's seed and size stay. */
  view: { seed: number; side: number; world: WorldView } | null;
  /** The items on belts (`advanceBelts`). */
  belts: BeltStore;
  /** How many full installs this cache made: the last one's number is the next `whole`. */
  wholes: number;
}

export function createAreaCache(): AreaCache {
  return {
    chunks: new Map(),
    deltas: {},
    centre: null,
    asm: null,
    overview: createOverviewCache(),
    newest: null,
    opened: null,
    repAsm: null,
    wantReport: null,
    own: null,
    openedInv: null,
    wantInv: null,
    wantMachine: null,
    openedMachine: null,
    iv: {},
    drop: new Set(),
    need: new Set(),
    rep: [],
    resets: 0,
    view: null,
    belts: newBeltStore(),
    wholes: 0,
  };
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const isInt = (v: unknown, min: number, max: number): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;

const isNumbers = (v: unknown, max: number): v is number[] =>
  Array.isArray(v) &&
  v.length <= max &&
  v.every((n) => typeof n === "number" && Number.isFinite(n));

// -- chunks -------------------------------------------------------------------------------------

/** Chunks from the centre, the farthest first. */
function farthest(cache: AreaCache, spare: string): string | null {
  const c = cache.centre ?? parseKey(spare);
  if (!c) return null;
  let far: string | null = null;
  let most = -1;
  for (const key of cache.chunks.keys()) {
    if (key === spare) continue;
    const at = parseKey(key);
    if (!at) continue;
    const d =
      Math.max(Math.abs(at.cx - c.cx), Math.abs(at.cy - c.cy)) * 1e6 +
      Math.hypot(at.cx - c.cx, at.cy - c.cy);
    if (d > most) {
      most = d;
      far = key;
    }
  }
  return far;
}

/** `whole`: that of the chunk a diff builds on; absent for a full chunk, which gets a new one. */
function install(
  cache: AreaCache,
  key: string,
  ver: number,
  content: ChunkContent,
  whole?: number,
): void {
  const delta = deltaFrom(key, content);
  cache.chunks.set(key, { ver, whole: whole ?? ++cache.wholes, content, delta });
  cache.deltas[key] = delta;
  cache.iv[key] = ver;
  cache.drop.delete(key);
  cache.need.delete(key);
  while (cache.chunks.size > TUNING.areaCacheChunks) {
    const gone = farthest(cache, key);
    if (gone === null) break;
    evictChunk(cache, gone);
  }
}

/** The cache lets go of chunk `key` (and the belt items of it); the owner is told with the next news. */
export function evictChunk(cache: AreaCache, key: string): void {
  cache.chunks.delete(key);
  delete cache.deltas[key];
  delete cache.iv[key];
  cache.drop.add(key);
  forgetKey(cache.belts, key);
}

function needAgain(cache: AreaCache, key: string): void {
  cache.need.add(key);
  delete cache.iv[key];
}

function applyChunk(cache: AreaCache, d: Record<string, unknown>): boolean {
  const { key, ver, i, n, from, p } = d;
  if (!parseKey(key) || !isInt(ver, 1, Number.MAX_SAFE_INTEGER)) return false;
  if (!isInt(n, 1, TUNING.chunkMaxPieces) || !isInt(i, 0, n - 1) || !isPart(p)) return false;
  if (from !== undefined && !isInt(from, 1, Number.MAX_SAFE_INTEGER)) return false;
  const k = key as string;
  let dropped = false;
  let asm = cache.asm;
  if (i === 0) {
    if (asm && (asm.key !== k || asm.ver !== ver)) {
      // Only a stream reset can leave one unfinished: it is needed again.
      needAgain(cache, asm.key);
      cache.asm = asm = null;
      dropped = true;
    }
    if (!asm) cache.asm = asm = { key: k, ver, from, n, parts: new Map() };
  } else if (!asm || asm.key !== k || asm.ver !== ver) {
    return false;
  }
  if (asm.parts.has(i)) return false; // a duplicate is ignored
  if (asm.n !== n || asm.from !== from) {
    needAgain(cache, k);
    cache.asm = null;
    return true;
  }
  asm.parts.set(i, p);
  if (asm.parts.size < n) return dropped;
  cache.asm = null;
  const merged = mergeParts(Array.from({ length: n }, (_, at) => asm.parts.get(at) as ChunkPart));
  let base: ChunkContent | null = null;
  let whole: number | undefined;
  if (from !== undefined) {
    const have = cache.chunks.get(k);
    // A diff builds on one version only: a missing or other base is ignored and asked again.
    if (!have || have.ver !== from) {
      needAgain(cache, k);
      return true;
    }
    base = have.content;
    whole = have.whole;
  }
  const content = applyPart(base, merged);
  if (!content) {
    needAgain(cache, k);
    return true;
  }
  install(cache, k, ver as number, content, whole);
  return true;
}

// -- reports ------------------------------------------------------------------------------------

function validRow(r: unknown): r is ReportRow {
  return (
    isRecord(r) &&
    typeof r.p === "string" &&
    r.p.length <= 64 &&
    typeof r.name === "string" &&
    r.name.length <= 200 &&
    isInt(r.from, 0, 1_000_000) &&
    isNumbers(r.act, 100_000) &&
    isNumbers(r.walk, 100_000)
  );
}

function validHeader(h: unknown): h is DayReportHeader {
  return (
    isRecord(h) &&
    isInt(h.day, 0, 1e16) &&
    typeof h.startMoney === "number" &&
    Number.isFinite(h.startMoney) &&
    typeof h.quota === "number" &&
    Number.isFinite(h.quota) &&
    isNumbers(h.money, 100_000)
  );
}

function applyReport(cache: AreaCache, d: Record<string, unknown>): boolean {
  const { id, i, n, h, rows } = d;
  if (!isInt(id, 1, Number.MAX_SAFE_INTEGER) || !isInt(n, 1, 4096) || !isInt(i, 0, n - 1)) {
    return false;
  }
  if (!Array.isArray(rows) || rows.length > 4096 || !rows.every(validRow)) return false;
  if (i === 0 && !validHeader(h)) return false;
  let asm = cache.repAsm;
  if (i === 0) {
    if (!asm || asm.id !== id) cache.repAsm = asm = { id, n, parts: new Map() };
  } else if (!asm || asm.id !== id) {
    return false;
  }
  if (asm.parts.has(i) || asm.n !== n) return false;
  asm.parts.set(i, { ...(i === 0 && { h: h as DayReportHeader }), rows });
  if (asm.parts.size < n) return false;
  cache.repAsm = null;
  const head = asm.parts.get(0)?.h as DayReportHeader;
  const report: DayReport = {
    id,
    day: head.day,
    startMoney: head.startMoney,
    quota: head.quota,
    money: head.money,
    rows: Array.from({ length: n }, (_, at) => asm.parts.get(at)?.rows ?? []).flat(),
  };
  if (!cache.newest || id > cache.newest.id) cache.newest = report;
  if (id === cache.wantReport) cache.opened = report;
  cache.rep.push(id);
  return true;
}

// -- inventories --------------------------------------------------------------------------------

const validSlot = (slot: unknown): slot is Slot =>
  slot === null || (isRecord(slot) && isItem(slot.item) && isInt(slot.n, 1, stackSize(slot.item)));

function validSlots(s: unknown): s is Slot[] {
  return Array.isArray(s) && s.length === TUNING.inventorySlots && s.every(validSlot);
}

function applyInventory(cache: AreaCache, d: Record<string, unknown>): boolean {
  const { o, who, s } = d;
  if (typeof who !== "string" || who.length > 64) return false;
  if (o === 1) {
    if (validSlots(s)) cache.own = s;
    return false;
  }
  if (s === null) {
    // The host closed this player's items: the wish goes with them, or a reload would ask again.
    // A late close of anyone else leaves the current wish alone.
    if (cache.wantInv === who) cache.wantInv = null;
    if (cache.openedInv?.who === who) cache.openedInv = null;
  } else if (cache.wantInv === who && validSlots(s)) {
    // Only the player the page still wants: a piece on its way after Close, or after the page
    // opened a machine instead, shows nothing.
    cache.openedInv = { who, slots: s };
  }
  return false;
}

/** The page asks for this player's items (or, with null, for none). A piece of anyone else is let go. */
export function wantInventory(cache: AreaCache, who: string | null): void {
  if (cache.wantInv === who) return;
  cache.wantInv = who;
  if (cache.openedInv?.who !== who) cache.openedInv = null;
}

// -- an opened machine ------------------------------------------------------------------------------

/** A chest's or a mine's slots, or null when anything in them is invalid. */
function validStore(s: Record<string, unknown>): StoreSlots | null {
  const { c, ore } = s;
  if (!Array.isArray(c) || c.length < 1 || c.length > TUNING.chestSlots) return null;
  if (!c.every(validSlot)) return null;
  if (ore !== undefined && !isItem(ore)) return null;
  return { c: c.map((slot) => (slot ? { ...slot } : null)), ...(ore !== undefined && { ore }) };
}

/** The slots of an opened building as the page keeps them, or null when anything in them is invalid. */
function validMachine(s: unknown): OpenedSlots | null {
  if (!isRecord(s)) return null;
  if ("c" in s) return validStore(s);
  const { r, in: fed, f, b, out, t, st } = s;
  const recipe = r === null ? undefined : recipeOf(r);
  if (r !== null && !recipe) return null;
  const most = TUNING.stackSize;
  if (!Array.isArray(fed) || fed.length !== (recipe?.fed.length ?? 0)) return null;
  if (!fed.every((n) => isInt(n, 0, most))) return null;
  if (!isInt(f, 0, most) || !isInt(out, 0, most)) return null;
  if (!isInt(b, 0, SMELTER_COAL_TICKS) || !isInt(t, 0, 1_000_000)) return null;
  if (!MACHINE_STATUS.includes(st as MachineStatus)) return null;
  return {
    r: recipe ? recipe.id : null,
    in: [...(fed as number[])],
    f,
    b,
    out,
    t,
    st: st as MachineStatus,
  };
}

function applyMachine(cache: AreaCache, d: Record<string, unknown>): boolean {
  const { id, x, y, s } = d;
  const side = WORLD.maxSide - 1;
  if (!isInt(id, 0, Number.MAX_SAFE_INTEGER) || !isInt(x, 0, side) || !isInt(y, 0, side)) {
    return false;
  }
  const slots = s === null ? null : validMachine(s);
  if (s !== null && slots === null) return false;
  // Only the building the page wants: a piece still on its way after Close opens nothing.
  if (cache.wantMachine?.id === id) cache.openedMachine = { k: "mc", id, x, y, s: slots };
  return false;
}

/** The page wants this building open (or, with null, none). A piece of any other building is let go. */
export function wantMachine(cache: AreaCache, want: MachineWant | null): void {
  if (cache.wantMachine?.id === want?.id) return;
  cache.wantMachine = want;
  cache.openedMachine = null;
}

/** The building the page wants open now, or null. */
export const wantedMachine = (cache: AreaCache): MachineWant | null => cache.wantMachine;

/** The newest piece for the wanted building, or null. Its `s` is null once the host closed it. */
export const openedMachine = (cache: AreaCache): MachinePiece | null => cache.openedMachine;

// -- the cache, as the core drives it ---------------------------------------------------------------

/**
 * Takes one piece (the game's `d`). Returns true when it finished or dropped an item, so the core
 * acknowledges at once.
 */
export function applyArea(cache: AreaCache, d: unknown): boolean {
  if (!isRecord(d)) return false;
  switch (d.k) {
    case "ch":
      return applyChunk(cache, d);
    case "rep":
      return applyReport(cache, d);
    case "ov":
    case "ovd": {
      const done = applyOverviewPiece(cache.overview, d);
      return (
        done === "installed" ||
        done === "delta" ||
        done === "invalid" ||
        (done === "ignored" && d.k === "ovd")
      );
    }
    case "inv":
      return applyInventory(cache, d);
    case "bl":
      applyBeltPiece(cache.belts, d);
      return false;
    case "mc":
      return applyMachine(cache, d);
    default:
      return false;
  }
}

/**
 * A new stream (`r`, `we` or `s`): partly received items are dropped and the overview starts over
 * (its versions belong to one world); chunks and reports stay as last seen (d87).
 */
export function resetArea(cache: AreaCache): void {
  if (cache.asm) needAgain(cache, cache.asm.key);
  cache.asm = null;
  cache.repAsm = null;
  // Unsent installs name versions of the old stream; a reloaded world numbers versions again.
  cache.iv = {};
  resetOverviewCache(cache.overview);
  cache.resets += 1;
  // The owner tells every belt run again in the new stream.
  cache.belts = newBeltStore();
}

/**
 * True when the cache has something to tell the owner that no piece reported: belt chunks it wants
 * told again (`areaNews` carries them), or chunks it dropped or needs.
 */
export const areaPending = (cache: AreaCache): boolean =>
  cache.belts.stale.size > 0 || cache.drop.size > 0 || cache.need.size > 0;

/** What changed since the last call: read when an acknowledgement goes out. */
export function areaNews(cache: AreaCache): AreaNews {
  const news: AreaNews = { ov: cache.overview.ver };
  if (Object.keys(cache.iv).length > 0) news.iv = cache.iv;
  if (cache.drop.size > 0) news.drop = [...cache.drop];
  if (cache.need.size > 0) news.need = [...cache.need];
  if (cache.rep.length > 0) news.rep = cache.rep;
  const asks = takeAsks(cache.belts);
  if (asks) news.bl = asks;
  cache.iv = {};
  cache.drop = new Set();
  cache.need = new Set();
  cache.rep = [];
  return news;
}

// -- reading it --------------------------------------------------------------------------------------

/** The chunk key under a tile. */
export const keyOfTile = (x: number, y: number): string =>
  `${Math.floor(x / CHUNK)},${Math.floor(y / CHUNK)}`;

/** True when chunk `key` ("cx,cy") has arrived: otherwise it is smog (d81). */
export const chunkInstalled = (cache: AreaCache, key: string): boolean => cache.chunks.has(key);

/** The version of an installed chunk, or undefined. */
export const chunkVersion = (cache: AreaCache, key: string): number | undefined =>
  cache.chunks.get(key)?.ver;

/**
 * The `whole` of an installed chunk, or undefined: new for every full install, the same across the
 * diffs on it. A reader that compares two versions of a chunk does so only under one `whole`.
 */
export const chunkWhole = (cache: AreaCache, key: string): number | undefined =>
  cache.chunks.get(key)?.whole;

/** The content of an installed chunk, or undefined. Read only: a new version is a new object. */
export const chunkContent = (cache: AreaCache, key: string): ChunkContent | undefined =>
  cache.chunks.get(key)?.content;

/** The keys of the installed chunks. */
export const installedKeys = (cache: AreaCache): string[] => [...cache.chunks.keys()];

/** True where a body cannot stand in an installed chunk; a tile in smog is walkable (d81). */
export function cacheBlocked(cache: AreaCache, x: number, y: number): boolean {
  const have = cache.chunks.get(keyOfTile(x, y));
  if (!have) return false;
  const index = (y - Math.floor(y / CHUNK) * CHUNK) * CHUNK + (x - Math.floor(x / CHUNK) * CHUNK);
  return blockedIn(have.content.bl, index);
}

/**
 * The cache as a world the rules can read (`tileAt`, `buildingAt`, `isBlocked`): the generator's
 * terrain from the seed, the installed chunks' changes and buildings, and the blocked tiles from the
 * chunk payload. A tile in a chunk that has not arrived reads as the generator's terrain (the board
 * draws it as smog; `chunkInstalled` says which) and is walkable.
 */
export function cacheView(cache: AreaCache, seed: number, settings: WorldSettings): WorldView {
  const v = cache.view;
  if (v && v.seed === seed && v.side === settings.side) return v.world;
  const world: WorldView = {
    seed,
    settings: { side: settings.side, orePlenty: settings.orePlenty },
    chunks: cache.deltas,
    blockedAt: (x, y) => cacheBlocked(cache, x, y),
  };
  cache.view = { seed, side: settings.side, world };
  return world;
}

/** Tells the cache where the player stands (tiles), so a full cache drops the chunks farthest from it. */
export function noteCentre(cache: AreaCache, x: number, y: number): void {
  cache.centre = { cx: Math.floor(x / CHUNK), cy: Math.floor(y / CHUNK) };
}

// -- belts --------------------------------------------------------------------------------------

/**
 * Moves the page's belt items on to world tick `target` (`beltstore.ts`). `onLeave` is told of each
 * item that left the end of a run that did not hold it.
 */
export function advanceBelts(
  cache: AreaCache,
  target: number,
  onLeave?: (run: NetRun, item: Item) => void,
): void {
  advanceStore(cache.belts, target, onLeave);
}

/** The page's belt items (`advanceBelts` moves them). */
export const beltsOf = (cache: AreaCache): BeltStore => cache.belts;

/** A mine of an installed chunk. */
export interface MineInfo {
  index: number;
  x: number;
  y: number;
  ore: ItemId;
  status: MineStatus;
  /** Ore left under it in tenths of what the tiles held: 0 to 10. */
  leftTenths: number;
}

const STATUS: readonly MineStatus[] = ["working", "waiting", "empty"];

/** The mines of an installed chunk, in tile order. */
export function minesOf(cache: AreaCache, key: string): MineInfo[] {
  const have = cache.chunks.get(key);
  const at = parseKey(key);
  if (!have || !at) return [];
  return Object.entries(have.content.mn)
    .map(([k, [ore, status, left]]) => {
      const index = Number(k);
      return {
        index,
        x: at.cx * CHUNK + (index % CHUNK),
        y: at.cy * CHUNK + Math.floor(index / CHUNK),
        ore: ORE_ITEMS[ore] as ItemId,
        status: STATUS[status] as MineStatus,
        leftTenths: left,
      };
    })
    .sort((a, b) => a.index - b.index);
}

/** An arm of an installed chunk: the item it holds or shows and its mode (0 idle, 1 moving, 2 holding). */
export interface ArmInfo {
  index: number;
  item: ItemId | null;
  mode: 0 | 1 | 2;
}

/** The arms of an installed chunk, in tile order. */
export function armsOf(cache: AreaCache, key: string): ArmInfo[] {
  const have = cache.chunks.get(key);
  if (!have) return [];
  return Object.entries(have.content.am)
    .map(([k, [item, mode]]) => ({
      index: Number(k),
      item: item < 0 ? null : (ITEM_IDS[item] as ItemId),
      mode: mode as 0 | 1 | 2,
    }))
    .sort((a, b) => a.index - b.index);
}

/** A smelter or crafter of an installed chunk: its recipe (null: none) and the status its picture shows. */
export interface MachineInfo {
  index: number;
  recipe: RecipeId | null;
  status: MachineStatus;
}

/** The smelters and crafters of an installed chunk, in tile order. */
export function machinesOf(cache: AreaCache, key: string): MachineInfo[] {
  const have = cache.chunks.get(key);
  if (!have) return [];
  return Object.entries(have.content.mc)
    .map(([k, [recipe, status]]) => ({
      index: Number(k),
      recipe: recipe < 0 ? null : (RECIPE_LIST[recipe]?.id ?? null),
      status: MACHINE_STATUS[status] as MachineStatus,
    }))
    .sort((a, b) => a.index - b.index);
}

/** The tile indexes of the full chests of an installed chunk. */
export function chestsFullOf(cache: AreaCache, key: string): number[] {
  const have = cache.chunks.get(key);
  return have ? Object.keys(have.content.cf).map(Number) : [];
}

/** An item a splitter holds: its kind, the lane it came in by and the lane it leaves by. */
export interface HeldItem {
  item: ItemId;
  from: number;
  to: number;
}

/** The items the splitters of an installed chunk hold, front first, by tile index. */
export function splitsOf(cache: AreaCache, key: string): Map<number, HeldItem[]> {
  const out = new Map<number, HeldItem[]>();
  const have = cache.chunks.get(key);
  if (!have) return out;
  for (const [k, flat] of Object.entries(have.content.sp)) {
    const held: HeldItem[] = [];
    for (let i = 0; i + 2 < flat.length; i += 3) {
      held.push({
        item: ITEM_IDS[flat[i] as number] as ItemId,
        from: flat[i + 1] as number,
        to: flat[i + 2] as number,
      });
    }
    out.set(Number(k), held);
  }
  return out;
}

/** The seat's own whole inventory, or null before the first one arrived. */
export const ownInventory = (cache: AreaCache): Slot[] | null => cache.own;

/** Another player's inventory this seat opened, or null. */
export const openedInventory = (cache: AreaCache): { who: string; slots: Slot[] } | null =>
  cache.openedInv;

/** The player whose items the page wants open now, or null. */
export const wantedInventory = (cache: AreaCache): string | null => cache.wantInv;

/** The player closed the opened inventory: the cache forgets it (the owner is told by the action). */
export function closeOpenedInventory(cache: AreaCache): void {
  cache.wantInv = null;
  cache.openedInv = null;
}

/** The two report slots: the newest pushed one, and the earlier one the Reports screen asked for. */
export const reportsOf = (
  cache: AreaCache,
): { newest: DayReport | null; opened: DayReport | null } => ({
  newest: cache.newest,
  opened: cache.opened,
});

/**
 * The Reports screen waits for report `id` (null: it closed). A report already in `newest` fills
 * `opened` at once; otherwise `opened` is empty until the report is complete.
 */
export function wantReport(cache: AreaCache, id: number | null): void {
  cache.wantReport = id;
  if (id === null) {
    cache.opened = null;
  } else if (cache.opened?.id !== id) {
    cache.opened = cache.newest?.id === id ? cache.newest : null;
  }
}

/** The overview grid, row by row, its cells a side and its version; all null/0 before it arrived. */
export function overviewGrid(cache: AreaCache): {
  grid: string | null;
  width: number;
  ver: number | null;
} {
  const { grid, width, ver } = cache.overview;
  return { grid, width, ver };
}

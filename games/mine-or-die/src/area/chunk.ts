/**
 * A chunk as the area carries it (2C, "Chunk payload"): the owner encodes what a guest needs to draw
 * and predict (`encodeContent`), builds a diff from an older version (`diffContent`), and splits
 * either into pieces of whole entries that each stay under the piece limit (`packChunk`). The
 * guest's side (`contentFrom`, `applyPart`) validates every part: a piece is untrusted input.
 *
 * Pure: the world is read, never changed.
 */
import { footprint, mineStatus } from "../factory";
import { ITEM_IDS, type ItemId, ORE_ITEMS } from "../items";
import { DIRS, KINDS } from "../kinds";
import { BELT_TICKS_PER_TILE, TUNING, WORLD } from "../tuning";
import type { Building, BuildingKind, ChunkDelta, MineState, Rot, World } from "../types";
import { buildingAt, isPit, locate, terrainOf, tileAt, walkable } from "../world";
import {
  type ChunkContent,
  type ChunkPart,
  type ChunkPiece,
  type Json,
  pieceBytes,
  SECTIONS,
  type Section,
} from "./wire";

const CHUNK = WORLD.chunk;
const TILES = CHUNK * CHUNK;
/** Kinds of the wire, by name. */
const STATUS = { working: 0, waiting: 1, empty: 2 } as const;

export const emptyContent = (): ChunkContent => ({ tk: {}, tr: {}, b: {}, rn: {}, mn: {}, bl: "" });

/** The key and the chunk coordinates of a "cx,cy" key, or null when it is not one. */
export function parseKey(key: unknown): { cx: number; cy: number } | null {
  if (typeof key !== "string" || key.length > 11) return null;
  const m = /^(0|[1-9]\d{0,3}),(0|[1-9]\d{0,3})$/.exec(key);
  if (!m) return null;
  const cx = Number(m[1]);
  const cy = Number(m[2]);
  const last = WORLD.maxSide / CHUNK - 1;
  return cx <= last && cy <= last ? { cx, cy } : null;
}

// -- the owner: encode -------------------------------------------------------------------------

/** The blocked tiles of a chunk as 64 hex digits, from the same `walkable` the tick uses. */
function blockedBits(world: World, cx: number, cy: number): string {
  let out = "";
  for (let d = 0; d < TILES / 4; d++) {
    let nibble = 0;
    for (let k = 0; k < 4; k++) {
      const index = d * 4 + k;
      const x = cx * CHUNK + (index % CHUNK);
      const y = cy * CHUNK + Math.floor(index / CHUNK);
      const open = walkable(tileAt(world, x, y), buildingAt(world, x, y), isPit(world, x, y));
      nibble = nibble * 2 + (open ? 0 : 1);
    }
    out += nibble.toString(16);
  }
  return out;
}

/** Ore left in a mine's covered tiles of its kind, in tenths of what the tiles held, rounded up. */
function leftTenths(world: World, b: Building, mine: MineState): number {
  let left = 0;
  let whole = 0;
  for (const t of footprint(b.kind, b.x, b.y)) {
    const tile = tileAt(world, t.x, t.y);
    if (tile.ore !== mine.ore) continue;
    const at = locate(t.x, t.y);
    const terrain = terrainOf(world, Math.floor(t.x / CHUNK), Math.floor(t.y / CHUNK));
    left += tile.left;
    whole += terrain.amount[at.index] as number;
  }
  return whole > 0 ? Math.max(0, Math.min(10, Math.ceil((10 * left) / whole))) : 0;
}

const oreIndex = (ore: ItemId): number => ORE_ITEMS.indexOf(ore);

/**
 * The belt runs of a chunk: chains of belt tiles that follow each other's turn inside the chunk,
 * each tile in one run. `streak` counts, per run start, the encodes in a row the run's last tile
 * stood full and still; a run counts as backed up after `TUNING.backedStreak`.
 */
function beltRuns(delta: ChunkDelta, streak: Record<string, number>): ChunkContent["rn"] {
  const belts = new Map<number, Rot>();
  for (const [index, b] of Object.entries(delta.b ?? {})) {
    if (b.kind === "belt") belts.set(Number(index), b.rot);
  }
  const next = (index: number): number | null => {
    const rot = belts.get(index);
    if (rot === undefined) return null;
    const [dx, dy] = DIRS[rot] as readonly [number, number];
    const x = (index % CHUNK) + dx;
    const y = Math.floor(index / CHUNK) + dy;
    if (x < 0 || y < 0 || x >= CHUNK || y >= CHUNK) return null;
    const to = y * CHUNK + x;
    return belts.has(to) ? to : null;
  };
  const feeders = new Map<number, number>();
  for (const index of belts.keys()) {
    const to = next(index);
    if (to !== null) feeders.set(to, (feeders.get(to) ?? 0) + 1);
  }
  const seen = new Set<number>();
  const runs: ChunkContent["rn"] = {};
  const tally = (start: number): void => {
    const chain: number[] = [];
    let at: number | null = start;
    while (at !== null && !seen.has(at)) {
      seen.add(at);
      chain.push(at);
      const to = next(at);
      at = to !== null && feeders.get(to) === 1 ? to : null;
    }
    const kinds = new Map<ItemId, number>();
    let items = 0;
    for (const index of chain) {
      for (const [item] of delta.belt?.[index]?.q ?? []) {
        items += 1;
        kinds.set(item, (kinds.get(item) ?? 0) + 1);
      }
    }
    let best: ItemId | null = null;
    let most = 0;
    for (const [item, n] of kinds) {
      if (n > most) {
        most = n;
        best = item;
      }
    }
    const last = delta.belt?.[chain[chain.length - 1] as number]?.q ?? [];
    const still =
      last.length >= TUNING.beltCap && (last[0]?.[1] ?? 0) >= BELT_TICKS_PER_TILE && items > 0;
    const key = String(start);
    streak[key] = still ? (streak[key] ?? 0) + 1 : 0;
    const backed = (streak[key] ?? 0) >= TUNING.backedStreak;
    // The items on the run, as they are: the page spaces them evenly along the whole run. A count
    // that moved by one item since the last encode is not sent again (the items come and go at the
    // ends of a thin run all the time), but never to or from none: one item must show.
    const nKey = `n${key}`;
    const prev = streak[nKey];
    const sent =
      !backed && prev !== undefined && prev > 0 && items > 0 && Math.abs(items - prev) <= 1
        ? prev
        : items;
    streak[nKey] = sent;
    runs[key] = [chain.length, best === null ? -1 : ITEM_IDS.indexOf(best), sent, backed ? 1 : 0];
  };
  for (const index of belts.keys()) if ((feeders.get(index) ?? 0) !== 1) tally(index);
  for (const index of belts.keys()) if (!seen.has(index)) tally(index); // a ring has no start
  return runs;
}

/** What a guest needs of chunk (cx, cy) as it is now. `streak` is the run counters kept between encodes. */
export function encodeContent(
  world: World,
  cx: number,
  cy: number,
  streak: Record<string, number>,
): ChunkContent {
  const delta = world.chunks[`${cx},${cy}`];
  const out = emptyContent();
  if (delta) {
    for (const [index, n] of Object.entries(delta.taken ?? {})) if (n > 0) out.tk[index] = n;
    for (const [index, v] of Object.entries(delta.trees ?? {})) out.tr[index] = v;
    for (const [index, b] of Object.entries(delta.b ?? {})) {
      out.b[index] = [b.kind, b.rot, b.id, b.by];
    }
    out.rn = beltRuns(delta, streak);
    for (const [index, mine] of Object.entries(delta.mine ?? {})) {
      const b = delta.b?.[index];
      if (!b) continue;
      out.mn[index] = [
        oreIndex(mine.ore),
        STATUS[mineStatus(world, b, mine)],
        leftTenths(world, b, mine),
      ];
    }
  }
  out.bl = blockedBits(world, cx, cy);
  return out;
}

const sameValue = (a: unknown, b: unknown): boolean => {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => v === b[i]);
  }
  return a === b;
};

/** What changed from `from` to `to`, or null when nothing did. */
export function diffContent(from: ChunkContent, to: ChunkContent): ChunkPart | null {
  const part: ChunkPart = {};
  for (const sec of SECTIONS) {
    const was = from[sec] as Record<string, unknown>;
    const now = to[sec] as Record<string, unknown>;
    for (const [k, v] of Object.entries(now)) {
      if (Object.hasOwn(was, k) && sameValue(was[k], v)) continue;
      part.set = part.set ?? {};
      const set = part.set[sec] ?? {};
      part.set[sec] = set;
      set[k] = v;
    }
    for (const k of Object.keys(was)) {
      if (Object.hasOwn(now, k)) continue;
      part.del = part.del ?? {};
      const del = part.del[sec] ?? [];
      part.del[sec] = del;
      del.push(k);
    }
  }
  if (from.bl !== to.bl) part.bl = to.bl;
  return part.set || part.del || part.bl !== undefined ? part : null;
}

/** A full chunk as a part: every entry is a set. */
export function fullPart(content: ChunkContent): ChunkPart {
  const set: NonNullable<ChunkPart["set"]> = {};
  for (const sec of SECTIONS) {
    if (Object.keys(content[sec]).length > 0) set[sec] = { ...content[sec] };
  }
  return { ...(Object.keys(set).length > 0 && { set }), bl: content.bl };
}

type Entry =
  | { t: "s"; sec: Section; k: string; v: unknown }
  | { t: "d"; sec: Section; k: string }
  | { t: "bl"; v: string };

function entriesOf(part: ChunkPart): Entry[] {
  const out: Entry[] = [];
  for (const sec of SECTIONS) {
    for (const [k, v] of Object.entries(part.set?.[sec] ?? {})) out.push({ t: "s", sec, k, v });
    for (const k of part.del?.[sec] ?? []) out.push({ t: "d", sec, k });
  }
  if (part.bl !== undefined) out.push({ t: "bl", v: part.bl });
  return out;
}

function partOf(entries: readonly Entry[]): ChunkPart {
  const part: ChunkPart = {};
  for (const e of entries) {
    if (e.t === "bl") {
      part.bl = e.v;
    } else if (e.t === "s") {
      part.set = part.set ?? {};
      const set = part.set[e.sec] ?? {};
      part.set[e.sec] = set;
      set[e.k] = e.v;
    } else {
      part.del = part.del ?? {};
      const del = part.del[e.sec] ?? [];
      part.del[e.sec] = del;
      del.push(e.k);
    }
  }
  return part;
}

const sizeOf = (e: Entry): number =>
  e.t === "bl" ? 70 : e.t === "d" ? e.k.length + 6 : e.k.length + JSON.stringify(e.v).length + 8;

/**
 * Splits a part into pieces of whole entries, each under `limit` bytes measured as the guest gets
 * it. Returns null when one entry alone does not fit. The groups are cut by an estimate and each
 * group is then measured; one that is still too big is halved.
 */
export function packChunk(
  host: string,
  key: string,
  ver: number,
  from: number | undefined,
  part: ChunkPart,
  limit: number,
): ChunkPiece[] | null {
  const entries = entriesOf(part);
  const wrap = (p: ChunkPart, i: number, n: number): ChunkPiece => ({
    k: "ch",
    key,
    ver,
    ...(from !== undefined && { from }),
    i,
    n,
    p,
  });
  const fits = (group: Entry[]): ChunkPart[] | null => {
    const p = partOf(group);
    // Measured with the largest piece numbers the chunk may have.
    if (
      pieceBytes(
        host,
        wrap(p, TUNING.chunkMaxPieces - 1, TUNING.chunkMaxPieces) as unknown as Json,
      ) <= limit
    ) {
      return [p];
    }
    if (group.length <= 1) return null;
    const half = group.length >> 1;
    const a = fits(group.slice(0, half));
    const b = fits(group.slice(half));
    return a && b ? [...a, ...b] : null;
  };
  const groups: Entry[][] = [];
  let cur: Entry[] = [];
  let bytes = 0;
  for (const e of entries) {
    const size = sizeOf(e);
    if (cur.length > 0 && bytes + size > limit - 600) {
      groups.push(cur);
      cur = [];
      bytes = 0;
    }
    cur.push(e);
    bytes += size;
  }
  groups.push(cur);
  const parts: ChunkPart[] = [];
  for (const g of groups) {
    const made = fits(g);
    if (!made) return null;
    parts.push(...made);
  }
  return parts.map((p, i) => wrap(p, i, parts.length));
}

// -- the guest: validate and apply -------------------------------------------------------------

const isInt = (v: unknown, min: number, max: number): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;

const indexOk = (k: string): boolean => /^(0|[1-9]\d{0,2})$/.test(k) && Number(k) < TILES;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const BUILDING_KINDS = Object.keys(KINDS) as BuildingKind[];

/** Each section's value check; `null` means the entry is valid. */
const VALID: Record<Section, (v: unknown) => boolean> = {
  tk: (v) => isInt(v, 1, 1_000_000),
  tr: (v) => v === 0 || v === 1,
  b: (v) =>
    Array.isArray(v) &&
    v.length === 4 &&
    typeof v[0] === "string" &&
    (BUILDING_KINDS as string[]).includes(v[0]) &&
    isInt(v[1], 0, 3) &&
    isInt(v[2], 0, Number.MAX_SAFE_INTEGER) &&
    typeof v[3] === "string" &&
    v[3].length <= 64,
  rn: (v) =>
    Array.isArray(v) &&
    v.length === 4 &&
    isInt(v[0], 1, TILES) &&
    isInt(v[1], -1, ITEM_IDS.length - 1) &&
    isInt(v[2], 0, TILES * TUNING.beltCap) &&
    (v[3] === 0 || v[3] === 1),
  mn: (v) =>
    Array.isArray(v) &&
    v.length === 3 &&
    isInt(v[0], 0, ORE_ITEMS.length - 1) &&
    isInt(v[1], 0, 2) &&
    isInt(v[2], 0, 10),
};

const BL = /^[0-9a-f]{64}$/;

/** The union of the parts of one chunk version (a duplicate entry: the later wins). */
export function mergeParts(parts: readonly ChunkPart[]): ChunkPart {
  const out: ChunkPart = {};
  for (const part of parts) {
    for (const sec of SECTIONS) {
      const set = part.set?.[sec];
      if (set) {
        out.set = out.set ?? {};
        out.set[sec] = { ...out.set[sec], ...set };
      }
      const del = part.del?.[sec];
      if (del) {
        out.del = out.del ?? {};
        out.del[sec] = [...(out.del[sec] ?? []), ...del];
      }
    }
    if (part.bl !== undefined) out.bl = part.bl;
  }
  return out;
}

/** True when `p` has the shape of a part: only known sections, string keys. */
export function isPart(p: unknown): p is ChunkPart {
  if (!isRecord(p)) return false;
  for (const name of Object.keys(p))
    if (name !== "set" && name !== "del" && name !== "bl") return false;
  if (p.bl !== undefined && (typeof p.bl !== "string" || !BL.test(p.bl))) return false;
  for (const field of ["set", "del"] as const) {
    const part = p[field];
    if (part === undefined) continue;
    if (!isRecord(part)) return false;
    for (const [sec, v] of Object.entries(part)) {
      if (!(SECTIONS as readonly string[]).includes(sec)) return false;
      if (field === "set" ? !isRecord(v) : !Array.isArray(v)) return false;
    }
  }
  return true;
}

/**
 * The chunk's content after a merged part: a full chunk (`base` null) or a diff on `base`. Null
 * when anything in it is invalid: a failed version is never installed.
 */
export function applyPart(base: ChunkContent | null, part: ChunkPart): ChunkContent | null {
  const out: ChunkContent = base
    ? {
        tk: { ...base.tk },
        tr: { ...base.tr },
        b: { ...base.b },
        rn: { ...base.rn },
        mn: { ...base.mn },
        bl: base.bl,
      }
    : emptyContent();
  for (const sec of SECTIONS) {
    const target = out[sec] as Record<string, unknown>;
    for (const k of part.del?.[sec] ?? []) {
      if (typeof k !== "string" || !indexOk(k)) return null;
      delete target[k];
    }
    for (const [k, v] of Object.entries(part.set?.[sec] ?? {})) {
      if (!indexOk(k) || !VALID[sec](v)) return null;
      target[k] = v;
    }
  }
  if (part.bl !== undefined) out.bl = part.bl;
  if (!BL.test(out.bl)) return null;
  // A belt run starts on a belt and a mine on a mine: nothing else to draw it from.
  for (const k of Object.keys(out.rn)) if (out.b[k]?.[0] !== "belt") return null;
  for (const k of Object.keys(out.mn)) if (out.b[k]?.[0] !== "mine") return null;
  return out;
}

/** Whether tile `index` of a content's `bl` is blocked. */
export function blockedIn(bl: string, index: number): boolean {
  const digit = Number.parseInt(bl.charAt(index >> 2), 16);
  return ((digit >> (3 - (index & 3))) & 1) === 1;
}

/** A content as the `ChunkDelta` the drawing and the rules read (taken, trees, buildings). */
export function deltaFrom(key: string, content: ChunkContent): ChunkDelta {
  const at = parseKey(key);
  const delta: ChunkDelta = {};
  if (Object.keys(content.tk).length > 0) delta.taken = { ...content.tk };
  if (Object.keys(content.tr).length > 0) delta.trees = { ...content.tr };
  if (at && Object.keys(content.b).length > 0) {
    const b: Record<string, Building> = {};
    for (const [k, [kind, rot, id, by]] of Object.entries(content.b)) {
      const index = Number(k);
      b[k] = {
        id,
        kind: kind as BuildingKind,
        x: at.cx * CHUNK + (index % CHUNK),
        y: at.cy * CHUNK + Math.floor(index / CHUNK),
        rot: rot as Rot,
        by,
      };
    }
    delta.b = b;
  }
  return delta;
}

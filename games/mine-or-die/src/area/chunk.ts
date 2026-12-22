/**
 * A chunk as the area carries it (2C, "Chunk payload"): the owner encodes what a guest needs to draw
 * and predict (`encodeContent`), builds a diff from an older version (`diffContent`), and splits
 * either into pieces of whole entries that each stay under the piece limit (`packChunk`). The
 * guest's side (`contentFrom`, `applyPart`) validates every part: a piece is untrusted input.
 *
 * Pure: the world is read, never changed.
 */
import { exitLanes, splitterLayout } from "../art/pieces";
import { chestFull } from "../contents";
import { footprint, mineStatus } from "../factory";
import { GROUND, OVERLAY_TREE } from "../gen";
import { ITEM_IDS, type ItemId, ORE_ITEMS } from "../items";
import { shownStatus, sweepJams } from "../jam";
import { KINDS, lanesOf } from "../kinds";
import { RECIPE_LIST, recipesFor } from "../recipes";
import { NODE_TICKS, TUNING, WORLD } from "../tuning";
import type { Building, BuildingKind, ChunkDelta, MineState, Rot, World } from "../types";
import {
  buildingAt,
  isPit,
  locate,
  terrainOf,
  tileAt,
  type WorldTile,
  walkable,
  youngStage,
} from "../world";
import {
  type ChunkContent,
  type ChunkPart,
  type ChunkPiece,
  type Json,
  MACHINE_STATUS,
  pieceBytes,
  SECTIONS,
  type Section,
} from "./wire";

const CHUNK = WORLD.chunk;
const TILES = CHUNK * CHUNK;
/** Kinds of the wire, by name. */
const STATUS = { working: 0, waiting: 1, empty: 2 } as const;
/** `mc` status of a working machine. */
const WORKING = MACHINE_STATUS.indexOf("working");

export const emptyContent = (): ChunkContent => ({
  tk: {},
  tr: {},
  b: {},
  mn: {},
  am: {},
  mc: {},
  cf: {},
  sp: {},
  bl: "",
});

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

/** The widest building's side in tiles: its origin is at most `WIDEST - 1` tiles before a tile it covers. */
const WIDEST = Math.max(...Object.values(KINDS).map((k) => k.size));

/**
 * The tiles of chunk (cx, cy) that can have a building answer from `buildingAt`: with no building in
 * this chunk or the eight around it `buildingAt` can only answer nothing, so the rest is skipped.
 * `buildingAt` looks for an origin up to `widest - 1` tiles before the tile (the corner of a 2 x 2
 * or 3 x 3) or one tile to any side (a lane piece), so only a tile in that reach of an origin counts.
 */
export function reachMask(world: World, cx: number, cy: number, widest: number): Uint8Array {
  const x0 = cx * CHUNK;
  const y0 = cy * CHUNK;
  const near = new Uint8Array(TILES);
  const after = Math.max(widest - 1, 1);
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const b = world.chunks[`${cx + dx},${cy + dy}`]?.b;
      if (b === undefined) continue;
      const bx = (cx + dx) * CHUNK;
      const by = (cy + dy) * CHUNK;
      for (const at of Object.keys(b)) {
        const ox = bx + (Number(at) % CHUNK);
        const oy = by + Math.floor(Number(at) / CHUNK);
        for (let ty = Math.max(oy - 1, y0); ty <= Math.min(oy + after, y0 + CHUNK - 1); ty++) {
          for (let tx = Math.max(ox - 1, x0); tx <= Math.min(ox + after, x0 + CHUNK - 1); tx++) {
            near[(ty - y0) * CHUNK + (tx - x0)] = 1;
          }
        }
      }
    }
  }
  return near;
}

/** The blocked tiles of a chunk as 64 hex digits, from the same `walkable` the tick uses. */
function blockedBits(world: World, cx: number, cy: number): string {
  const x0 = cx * CHUNK;
  const y0 = cy * CHUNK;
  const near = reachMask(world, cx, cy, WIDEST);
  // `near` is what the loop below needs; the rest reads the terrain once, not through `tileAt`.
  // The terrain and the chunk's changes are read once, not through `tileAt` for each tile.
  const side = world.settings.side;
  const whole = x0 + CHUNK <= side && y0 + CHUNK <= side;
  const terrain = whole ? terrainOf(world, cx, cy) : null;
  const delta = world.chunks[`${cx},${cy}`];
  const tile: WorldTile = { ground: GROUND, ore: null, left: 0, tree: false, young: 0 };
  let out = "";
  for (let d = 0; d < TILES / 4; d++) {
    let nibble = 0;
    for (let k = 0; k < 4; k++) {
      const index = d * 4 + k;
      const x = x0 + (index % CHUNK);
      const y = y0 + Math.floor(index / CHUNK);
      let open: boolean;
      if (terrain) {
        tile.ground = terrain.ground[index] as number;
        const changed = delta?.trees?.[index];
        tile.tree = changed === undefined ? terrain.overlay[index] === OVERLAY_TREE : changed === 1;
        tile.young = youngStage(delta, index);
        open = walkable(
          tile,
          near[index] ? buildingAt(world, x, y) : undefined,
          isPit(world, x, y),
        );
      } else {
        open = walkable(
          tileAt(world, x, y),
          near[index] ? buildingAt(world, x, y) : undefined,
          isPit(world, x, y),
        );
      }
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
 * The arms and full chests of a chunk, as a page draws them. The picture of a busy arm (moving)
 * shows at once and is left only after `TUNING.pictureHoldTicks` world ticks in which no encode saw
 * it; an arm's item changes only when the shown one was not carried for that long (an arm waiting
 * at the front shows what it holds at once: that is a steady state). So the chunk does not change
 * with every swing, and the page plays the swing itself from "moving". A full chest is shown and
 * withdrawn at once, with no damping.
 * What was last shown lives in `streak` (`am` mode, `ab` tick last busy, `ai` item + 1, `as` tick
 * the item was last carried, `ah` tick it was first seen holding, `cf` tick a chest was full),
 * with the owner's chunk record.
 */
function statePictures(
  world: World,
  delta: ChunkDelta,
  streak: Record<string, number>,
  out: ChunkContent,
): void {
  const now = world.area.ticks;
  const hold = TUNING.pictureHoldTicks;
  // A blocked smelter that is gone from every look leaves nothing behind either.
  sweepJams(world);
  // Every tile-keyed streak key written in this encode: the others are of a building that is gone.
  const live = new Set<string>();
  const keep = (name: string, index: string): string => {
    const key = `${name}${index}`;
    live.add(key);
    return key;
  };
  for (const [index, arm] of Object.entries(delta.arm ?? {})) {
    if (delta.b?.[index]?.kind !== "arm") continue;
    for (const name of ["am", "ab", "ai", "as"]) keep(name, index);
    const item = arm.i === undefined ? -1 : ITEM_IDS.indexOf(arm.i);
    let real = arm.p === 2 && item >= 0 ? 2 : arm.p === 0 && item < 0 ? 0 : 1;
    // Waiting at the front shows only once it has lasted: an arm before a contended belt holds a
    // few ticks every swing, and each flip would be a chunk version.
    const was = streak[`am${index}`];
    if (real === 2) {
      // An arm met for the first time (a chunk sent afresh) has no history to wait on.
      const first = streak[keep("ah", index)] ?? (was === undefined ? now - ARM_HOLD_SHOWN : now);
      streak[`ah${index}`] = first;
      if (now - first < ARM_HOLD_SHOWN) real = 1;
    }
    let mode = real;
    let shown = item;
    if (was !== undefined) {
      let busy = streak[`ab${index}`] ?? now;
      if (real !== 0) busy = now;
      // Idle is shown only when nothing busy was seen for the hold; until then a moving arm moves.
      mode = real !== 0 ? real : now - busy >= hold ? 0 : was === 0 ? 0 : 1;
      streak[`ab${index}`] = busy;
      shown = (streak[`ai${index}`] ?? 0) - 1;
      let seen = streak[`as${index}`] ?? now;
      if (real === 2 || item === shown || (item >= 0 && shown < 0)) {
        shown = item >= 0 ? item : shown;
        seen = now;
      } else if (now - seen >= hold) {
        shown = item;
        seen = now;
      }
      streak[`as${index}`] = seen;
    } else {
      streak[`ab${index}`] = now;
      streak[`as${index}`] = now;
    }
    if (mode === 0) {
      shown = -1;
      streak[`as${index}`] = now;
    }
    streak[`am${index}`] = mode;
    streak[`ai${index}`] = shown + 1;
    out.am[index] = [shown, mode];
  }
  for (const [index, slots] of Object.entries(delta.chest ?? {})) {
    if (delta.b?.[index]?.kind !== "chest") continue;
    const key = `cf${index}`;
    // Full is said at once and withdrawn at once: a freed chest never says it for the hold.
    if (chestFull(slots)) {
      streak[key] = now;
      out.cf[index] = 1;
      live.add(key);
    } else delete streak[key];
  }
  // A smelter or crafter shows its recipe at once; "working" shows at once too and is left only when
  // no encode saw it for the hold (a craft ends and the next starts: the chunk does not follow).
  for (const [index, m] of Object.entries(delta.machine ?? {})) {
    const b = delta.b?.[index];
    if (!b || !KINDS[b.kind].works) continue;
    for (const name of ["mr", "ms", "mw"]) keep(name, index);
    const real = MACHINE_STATUS.indexOf(shownStatus(world, b, m));
    const recipe = m.r === undefined ? -1 : RECIPE_LIST.findIndex((r) => r.id === m.r);
    const was = streak[`ms${index}`];
    const fresh = was === undefined || streak[`mr${index}`] !== recipe + 1;
    let seen = streak[`mw${index}`] ?? now;
    if (real === WORKING) seen = now;
    // Held: it was shown working, the recipe is the same and an encode saw it working lately.
    const shown =
      !fresh && was === WORKING && real !== WORKING && now - seen < hold ? WORKING : real;
    streak[`mw${index}`] = seen;
    streak[`mr${index}`] = recipe + 1;
    streak[`ms${index}`] = shown;
    out.mc[index] = [recipe, shown];
  }
  // A building that is gone leaves nothing behind for the next one on its tile. Only a chunk that
  // has or had some of these looks (`hp`): a chunk of belts alone costs nothing here.
  if (live.size === 0 && !streak.hp) return;
  streak.hp = live.size > 0 ? 1 : 0;
  for (const key of Object.keys(streak)) {
    if (TILE_KEYED.test(key) && !live.has(key)) delete streak[key];
  }
}

/** Ticks an arm must have held an item at the front before the chunk says so. */
const ARM_HOLD_SHOWN = 8;
/**
 * The streak keys of a tile's building: two or more letters and the tile index (`am12`): a new kind
 * of building names its keys with a two letter prefix and `statePictures` cleans them up.
 */
const TILE_KEYED = /^[a-z]{2,}\d+$/;

/**
 * The items each splitter of a chunk holds standing, front first (blocked: ready to go on and not
 * gone on): `[item, lane in, lane out]`. An item only crossing is not listed, the page draws it
 * where a belt run ends on the splitter. The lane an
 * item came in by is not kept by the rules; as on a page that watched the belts, the newest item
 * took the lane the turn `ri` says and the one before it the other. The lane out is the one the
 * rules take it by: the outputs that lead to a belt, a splitter or the pit, in turn order.
 */
function splitterHolds(world: World, delta: ChunkDelta, out: ChunkContent): void {
  for (const [index, tile] of Object.entries(delta.split ?? {})) {
    const b = delta.b?.[index];
    if (b?.kind !== "splitter" || tile.q.length === 0) continue;
    const layout = splitterLayout(b.rot);
    const ports = layout.lanes.length;
    const connected = layout.lanes.map((lane) => {
      const x = b.x + lane.out.dx;
      const y = b.y + lane.out.dy;
      const there = buildingAt(world, x, y)?.kind;
      return there === "belt" || there === "splitter" || isPit(world, x, y);
    });
    const to = exitLanes(tile.q.length, tile.r ?? 0, connected, -1);
    const taken = new Set<number>();
    const from: number[] = [];
    for (let s = tile.q.length - 1; s >= 0; s--) {
      let lane = ((tile.ri ?? 0) + ports - 1) % ports;
      for (let p = 0; p < ports; p++) if (!taken.has(p)) lane = p;
      taken.add(lane);
      from[s] = lane;
    }
    // Only the ones standing (ready to go on): the page draws every crossing itself.
    const standing = tile.q.flatMap(([item, pos], s) =>
      pos >= NODE_TICKS ? [ITEM_IDS.indexOf(item), from[s] as number, to[s] as number] : [],
    );
    if (standing.length > 0) out.sp[index] = standing;
  }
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
    // A young tree goes out as its stage (2 or 3): `grow` stays with the host, and the chunk changes
    // three times in a tree's life, not every tick.
    for (const [index, v] of Object.entries(delta.trees ?? {})) {
      out.tr[index] = v === 2 && youngStage(delta, Number(index)) === 2 ? 3 : v;
    }
    for (const [index, b] of Object.entries(delta.b ?? {})) {
      out.b[index] = [b.kind, b.rot, b.id, b.by];
    }
    for (const [index, mine] of Object.entries(delta.mine ?? {})) {
      const b = delta.b?.[index];
      if (!b) continue;
      out.mn[index] = [
        oreIndex(mine.ore),
        STATUS[mineStatus(world, b, mine)],
        leftTenths(world, b, mine),
      ];
    }
    splitterHolds(world, delta, out);
  }
  // A chunk whose last building went has no delta any more: the pictures still look, to forget its keys.
  statePictures(world, delta ?? {}, streak, out);
  out.bl = blockedBits(world, cx, cy);
  return out;
}

const sameValue = (a: unknown, b: unknown): boolean => {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => sameValue(v, b[i]));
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
  tr: (v) => v === 0 || v === 1 || v === 2 || v === 3,
  b: (v) =>
    Array.isArray(v) &&
    v.length === 4 &&
    typeof v[0] === "string" &&
    (BUILDING_KINDS as string[]).includes(v[0]) &&
    isInt(v[1], 0, 3) &&
    isInt(v[2], 0, Number.MAX_SAFE_INTEGER) &&
    typeof v[3] === "string" &&
    v[3].length <= 64,
  mn: (v) =>
    Array.isArray(v) &&
    v.length === 3 &&
    isInt(v[0], 0, ORE_ITEMS.length - 1) &&
    isInt(v[1], 0, 2) &&
    isInt(v[2], 0, 10),
  am: (v) =>
    Array.isArray(v) && v.length === 2 && isInt(v[0], -1, ITEM_IDS.length - 1) && isInt(v[1], 0, 2),
  mc: (v) =>
    Array.isArray(v) &&
    v.length === 2 &&
    isInt(v[0], -1, RECIPE_LIST.length - 1) &&
    isInt(v[1], 0, MACHINE_STATUS.length - 1),
  cf: (v) => v === 1,
  sp: (v) =>
    Array.isArray(v) &&
    (v.length === 3 || v.length === 6) &&
    v.every((n, i) =>
      i % 3 === 0 ? isInt(n, 0, ITEM_IDS.length - 1) : isInt(n, 0, lanesOf("splitter") - 1),
    ),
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
        mn: { ...base.mn },
        am: { ...base.am },
        mc: { ...base.mc },
        cf: { ...base.cf },
        sp: { ...base.sp },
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
  // A mine stands on a mine: nothing else to draw it from.
  for (const k of Object.keys(out.mn)) if (out.b[k]?.[0] !== "mine") return null;
  for (const k of Object.keys(out.am)) if (out.b[k]?.[0] !== "arm") return null;
  // A machine's picture sits on a smelter or crafter, and its recipe is one that kind makes.
  for (const [k, [recipe]] of Object.entries(out.mc)) {
    const kind = out.b[k]?.[0] as BuildingKind | undefined;
    if (!kind || !KINDS[kind].works) return null;
    if (recipe >= 0 && !recipesFor(kind).some((r) => r.id === RECIPE_LIST[recipe]?.id)) return null;
  }
  for (const k of Object.keys(out.cf)) if (out.b[k]?.[0] !== "chest") return null;
  for (const k of Object.keys(out.sp)) if (out.b[k]?.[0] !== "splitter") return null;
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

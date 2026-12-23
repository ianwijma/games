/**
 * What sounds near a point (spec 4, "Machines" and "Live chunk changes"): the working machines and
 * the moving belts, from the page's area cache, and the pick of the few that get a voice; and the
 * comparison of two versions of a chunk's content. Pure and cheap: it runs four times a second, and a
 * chunk's list of machines is made again only when the chunk's version (or full install) changed.
 */
import { parseKey } from "../../area/chunk";
import {
  type AreaCache,
  armsOf,
  beltsOf,
  chunkVersion,
  chunkWhole,
  machinesOf,
  minesOf,
} from "../../area/guest";
import { type ChunkContent, MACHINE_STATUS } from "../../area/wire";
import { KINDS } from "../../kinds";
import { SOUND, WORLD } from "../../tuning";
import { buildingAt, chunkKey, tileAt, type WorldView } from "../../world";
import type { BeltReader } from "../beltruns";
import type { LoopName } from "./effects";

const CHUNK = WORLD.chunk;
/** Belts that carry something are heard within this many tiles. */
export const BELT_TILES = 6;
/** A voice that already sounds counts this many tiles nearer than it is: it stays, and no one flaps. */
export const STICKY_TILES = 3;
/** Most voices of one kind: belts are one low murmur. */
const PER_KIND: Readonly<Record<LoopName, number>> = {
  mine: 2,
  smelter: 2,
  crafter: 2,
  arm: 2,
  belt: 1,
};

/** A machine or belt tile that makes a sound now. The objects are kept and reused: read, never keep. */
export interface Source {
  /** The same machine has the same id for as long as it stands. */
  id: string;
  loop: LoopName;
  /** Where it is, in tiles (the middle of the building). */
  x: number;
  y: number;
  /** A whole number from the place: where in the loop it starts, how far off its pitch is. */
  seed: number;
  /** Tiles from the point asked for, and the same less the stay bonus. Set by each look. */
  d: number;
  e: number;
}

const seedOf = (x: number, y: number): number =>
  (Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) | 0;

const source = (id: string, loop: LoopName, ox: number, oy: number, size: number): Source => ({
  id,
  loop,
  x: ox + size / 2,
  y: oy + size / 2,
  seed: seedOf(ox, oy),
  d: 0,
  e: 0,
});

/** The sounding machines of one chunk: mines, smelters and crafters at work, arms that move. */
function machinesIn(cache: AreaCache, world: WorldView, key: string): Source[] {
  const at = parseKey(key);
  const buildings = world.chunks[key]?.b;
  const out: Source[] = [];
  if (!at) return out;
  const x0 = at.cx * CHUNK;
  const y0 = at.cy * CHUNK;
  for (const m of minesOf(cache, key)) {
    if (m.status === "working") out.push(source(`mine:${m.x},${m.y}`, "mine", m.x, m.y, 2));
  }
  for (const m of machinesOf(cache, key)) {
    if (m.status !== "working") continue;
    const b = buildings?.[m.index];
    const makes = b ? KINDS[b.kind].works?.makes : undefined;
    if (b && makes) out.push(source(`${makes}:${b.x},${b.y}`, makes, b.x, b.y, KINDS[b.kind].size));
  }
  for (const a of armsOf(cache, key)) {
    if (a.mode !== 1) continue;
    const x = x0 + (a.index % CHUNK);
    const y = y0 + Math.floor(a.index / CHUNK);
    out.push(source(`arm:${x},${y}`, "arm", x, y, 1));
  }
  return out;
}

/**
 * Chooses the voices: the nearest first, at most `SOUND.maxMachineVoices`, `PER_KIND` of a kind, and
 * one that sounded (`chosen`) counts `STICKY_TILES` nearer. Sorts `cands` (by `e`), fills `out`, and
 * leaves `chosen` the ids of what it picked.
 */
export function pickVoices(cands: Source[], chosen: Set<string>, out: Source[]): Source[] {
  out.length = 0;
  for (const s of cands) s.e = chosen.has(s.id) ? s.d - STICKY_TILES : s.d;
  // Insertion sort: there are tens of them at most.
  for (let i = 1; i < cands.length; i++) {
    const s = cands[i] as Source;
    let j = i;
    while (j > 0 && (cands[j - 1] as Source).e > s.e) {
      cands[j] = cands[j - 1] as Source;
      j--;
    }
    cands[j] = s;
  }
  let mine = 0;
  let smelter = 0;
  let crafter = 0;
  let arm = 0;
  let belt = 0;
  for (const s of cands) {
    if (out.length >= SOUND.maxMachineVoices) break;
    let n: number;
    switch (s.loop) {
      case "mine":
        n = ++mine;
        break;
      case "smelter":
        n = ++smelter;
        break;
      case "crafter":
        n = ++crafter;
        break;
      case "arm":
        n = ++arm;
        break;
      default:
        n = ++belt;
    }
    if (n <= PER_KIND[s.loop]) out.push(s);
  }
  chosen.clear();
  for (const s of out) chosen.add(s.id);
  return out;
}

interface ChunkMemory {
  ver: number;
  whole: number | undefined;
  machines: Source[];
  /** The look (`stamp`) that last used this chunk: older ones are out of range and dropped. */
  used: number;
}

export interface Sources {
  /**
   * The voices that sound for a listener at (x, y) now: machines within `SOUND.hearingTiles`, belts
   * that carry a moving item within `BELT_TILES`. `belts.tile` says which tile an item is drawn on.
   * The array and its objects are the object's own and change with the next call.
   */
  voices(
    cache: AreaCache,
    world: WorldView,
    belts: Pick<BeltReader, "tile" | "runOf">,
    x: number,
    y: number,
  ): readonly Source[];
  /** Forgets the chunk lists and who sounded. */
  forget(): void;
  /** How many chunks' machine lists are kept: the ones the last look used. */
  remembered(): number;
}

export function createSources(): Sources {
  let owner: AreaCache | null = null;
  const memory = new Map<string, ChunkMemory>();
  const chosen = new Set<string>();
  const cands: Source[] = [];
  const out: Source[] = [];
  /** Belt tile sources, kept so the same tile is the same object and id. */
  const beltTiles = new Map<number, Source>();
  /** The runs that have an item that moved, by lookup: run id -> the lookup that said so. */
  const movingAt = new Map<number, { stamp: number; moving: boolean }>();
  let stamp = 0;

  const memoryOf = (cache: AreaCache, world: WorldView, key: string): ChunkMemory | undefined => {
    const ver = chunkVersion(cache, key);
    if (ver === undefined) {
      memory.delete(key);
      return undefined;
    }
    const whole = chunkWhole(cache, key);
    const have = memory.get(key);
    if (have && have.ver === ver && have.whole === whole) {
      have.used = stamp;
      return have;
    }
    const made: ChunkMemory = {
      ver,
      whole,
      machines: machinesIn(cache, world, key),
      used: stamp,
    };
    memory.set(key, made);
    return made;
  };

  const isMoving = (cache: AreaCache, id: number): boolean => {
    let m = movingAt.get(id);
    if (m && m.stamp === stamp) return m.moving;
    const run = beltsOf(cache).net.runs.get(id);
    let moving = false;
    if (run) {
      for (const it of run.items) {
        if (it.c !== it.p) {
          moving = true;
          break;
        }
      }
    }
    if (!m) {
      m = { stamp, moving };
      movingAt.set(id, m);
    } else {
      m.stamp = stamp;
      m.moving = moving;
    }
    return moving;
  };

  return {
    voices(cache, world, belts, x, y) {
      if (owner !== cache) {
        owner = cache;
        memory.clear();
        chosen.clear();
        beltTiles.clear();
        movingAt.clear();
      }
      stamp++;
      cands.length = 0;
      const range = SOUND.hearingTiles;
      const c0x = Math.floor((x - range) / CHUNK);
      const c1x = Math.floor((x + range) / CHUNK);
      const c0y = Math.floor((y - range) / CHUNK);
      const c1y = Math.floor((y + range) / CHUNK);
      for (let cy = Math.max(0, c0y); cy <= c1y; cy++) {
        for (let cx = Math.max(0, c0x); cx <= c1x; cx++) {
          const mem = memoryOf(cache, world, chunkKey(cx, cy));
          if (!mem) continue;
          for (const s of mem.machines) {
            s.d = Math.hypot(s.x - x, s.y - y);
            if (s.d < range) cands.push(s);
          }
        }
      }
      // Belts: the tiles within reach that have an item on them, on a run that moves.
      const t0x = Math.floor(x - BELT_TILES);
      const t1x = Math.floor(x + BELT_TILES);
      const t0y = Math.floor(y - BELT_TILES);
      const t1y = Math.floor(y + BELT_TILES);
      for (let ty = Math.max(0, t0y); ty <= t1y; ty++) {
        for (let tx = Math.max(0, t0x); tx <= t1x; tx++) {
          const d = Math.hypot(tx + 0.5 - x, ty + 0.5 - y);
          if (d > BELT_TILES) continue;
          const cx = Math.floor(tx / CHUNK);
          const cy = Math.floor(ty / CHUNK);
          const key = chunkKey(cx, cy);
          const index = (ty - cy * CHUNK) * CHUNK + (tx - cx * CHUNK);
          if (world.chunks[key]?.b?.[index]?.kind !== "belt") continue;
          const mem = memoryOf(cache, world, key);
          if (!mem) continue;
          const id = belts.runOf(key, index);
          if (id === undefined || !belts.tile(key, index) || !isMoving(cache, id)) continue;
          const at = ty * 65536 + tx;
          let s = beltTiles.get(at);
          if (!s) {
            if (beltTiles.size > 256) beltTiles.clear();
            s = source(`belt:${tx},${ty}`, "belt", tx, ty, 1);
            beltTiles.set(at, s);
          }
          s.d = d;
          cands.push(s);
        }
      }
      if (movingAt.size > 512) movingAt.clear();
      // A long walk must not keep every chunk it passed: what this look did not use is dropped.
      for (const [key, mem] of memory) if (mem.used !== stamp) memory.delete(key);
      return pickVoices(cands, chosen, out);
    },
    remembered: () => memory.size,
    forget() {
      owner = null;
      memory.clear();
      chosen.clear();
      beltTiles.clear();
      movingAt.clear();
    },
  };
}

// -- what changed in a chunk ----------------------------------------------------------------------------

/** What a chunk's change is, as sound hears it. */
export type ChunkChange =
  | "place"
  | "remove"
  | "turn"
  | "treeFall"
  | "oreOut"
  | "plant"
  | "treeGrown"
  | "jam";

/** Whether a number of `MACHINE_STATUS` is one of the three "Too much ..." labels. */
const isJam = (status: number | undefined): boolean => {
  const s = status === undefined ? undefined : MACHINE_STATUS[status];
  return s === "muchcoal" || s === "muchore" || s === "muchstone";
};

/**
 * Tells what happened between two contents of one chunk: a building placed (a new kind or another
 * building on the tile counts too), removed or turned, a tree felled (a full one: a young tree that
 * goes is silent), planted (a young tree where there was none) or grown up, a mine gone empty, ore
 * dug out where no mine stands, a machine that shows "Too much ..." where it did not. A young tree's
 * second stage and a jam that turns into another are no news. `world` is the cache's view with
 * `after` in it. `x`, `y` is the origin tile and `size` its side. Nothing is allocated.
 */
export function diffChunk(
  key: string,
  before: ChunkContent,
  after: ChunkContent,
  world: WorldView,
  onChange: (change: ChunkChange, x: number, y: number, size: number) => void,
): void {
  const at = parseKey(key);
  if (!at) return;
  const x0 = at.cx * CHUNK;
  const y0 = at.cy * CHUNK;
  const tx = (k: string): number => x0 + (Number(k) % CHUNK);
  const ty = (k: string): number => y0 + Math.floor(Number(k) / CHUNK);

  for (const k in after.b) {
    const now = after.b[k] as ChunkContent["b"][string];
    const was = before.b[k];
    const size = KINDS[now[0] as keyof typeof KINDS]?.size ?? 1;
    if (!was || was[0] !== now[0] || was[2] !== now[2]) onChange("place", tx(k), ty(k), size);
    else if (was[1] !== now[1]) onChange("turn", tx(k), ty(k), size);
  }
  for (const k in before.b) {
    if (after.b[k]) continue;
    const was = before.b[k] as ChunkContent["b"][string];
    onChange("remove", tx(k), ty(k), KINDS[was[0] as keyof typeof KINDS]?.size ?? 1);
  }
  for (const k in after.tr) {
    const now = after.tr[k];
    const was = before.tr[k];
    if (now === 0) {
      // No entry before is a tree the map grew; 1 a full one. A young tree cut (2 or 3) is silent.
      if (was === undefined || was === 1) onChange("treeFall", tx(k), ty(k), 1);
    } else if (now === 1) {
      if (was === 2 || was === 3) onChange("treeGrown", tx(k), ty(k), 1);
    } else if (was === undefined || was === 0) {
      onChange("plant", tx(k), ty(k), 1);
    }
  }
  for (const k in after.mc) {
    if (!isJam((after.mc[k] as [number, number])[1]) || isJam(before.mc[k]?.[1])) continue;
    const size = KINDS[after.b[k]?.[0] as keyof typeof KINDS]?.size ?? 1;
    onChange("jam", tx(k), ty(k), size);
  }
  for (const k in after.mn) {
    const was = before.mn[k];
    if ((after.mn[k] as number[])[1] === 2 && was && was[1] !== 2)
      onChange("oreOut", tx(k), ty(k), 2);
  }
  for (const k in after.tk) {
    if ((after.tk[k] as number) <= (before.tk[k] ?? 0)) continue;
    const x = tx(k);
    const y = ty(k);
    // Ore a mine took is told by the mine; this is what hands dug out, with nothing left.
    if (tileAt(world, x, y).ore === null && buildingAt(world, x, y)?.kind !== "mine") {
      onChange("oreOut", x, y, 1);
    }
  }
}

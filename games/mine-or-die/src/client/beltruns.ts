/**
 * Items on belts, drawn from what the area carries (2C, "Belts on guests"). A page has no belt
 * contents any more: a chunk says, for each run of belts, the item, the items a minute and whether
 * the run is backed up. So the items are drawn evenly spaced, as many to a tile as the rate says, and
 * glide along the belt at its speed; a run whose rate changes eases to the new spacing over about
 * half a second; a backed-up run is drawn packed and still.
 *
 * The same picture on the owner's page and on a guest's: both read their area cache. Nothing is
 * stepped for runs that are not on the screen: a run catches up the first time it is read (the
 * renderer reads only the belts it draws), so a frame costs nothing for the rest. A frame allocates
 * nothing: `tile` fills one small queue it owns.
 *
 * Pure: no timers, no canvas. The caller gives it the frame time.
 */
import { type AreaCache, beltRunsOf, chunkVersion } from "../area/guest";
import type { BeltQueue } from "../beltflow";
import type { ItemId } from "../items";
import { DIRS } from "../kinds";
import { BELT_GAP, BELT_TICKS_PER_TILE, TICK_RATE, TUNING, WORLD } from "../tuning";
import type { WorldView } from "../world";

/** Milliseconds of one rules tick. */
export const STEP_MS = 1000 / TICK_RATE;
/** A rate change is eased in about this long (ms): the time constant is a third of it. */
export const EASE_MS = 500;
const EASE_TAU = EASE_MS / 3;
/** A gap longer than this between two looks at a run (ms) is not played back. */
const MAX_GAP_MS = 1000;
/** Items a tile holds when a run is packed, and the tiles' pace: the belts' own numbers. */
const CAP = TUNING.beltCap;
const PER_TILE_PER_MIN = TUNING.beltTilesPerSec * 60;
const CHUNK = WORLD.chunk;

/** One run of belts as the page draws it: its target, what is shown now and where its pattern is. */
interface Run {
  length: number;
  item: ItemId | null;
  /** Items to a tile the area says (0 when empty, the cap when backed up). */
  target: number;
  /** Items to a tile drawn now: eases to `target`. */
  level: number;
  backed: boolean;
  /** Where the pattern is, as a fraction of one spacing (0 up to, not including, 1). */
  phase: number;
  /** The frame time (ms) of the last step, or -1 when the run was never looked at. */
  at: number;
}

/** A tile of a run: which run, and how far along it (in belts). */
interface Slot {
  run: Run;
  j: number;
}

interface ChunkRuns {
  ver: number;
  /** Tile index -> its run. */
  tiles: Map<number, Slot>;
}

/** The pieces of a belt's picture the renderer reads. `BeltRuns` is one. */
export interface BeltReader {
  /** The items on the belt tile at `k`, `i` as `[item, ticks along the tile]`, or undefined. */
  tile(k: string, i: number): BeltQueue | undefined;
  /** Where an item of `tile` is drawn, in ticks along its tile. */
  drawPos(e: readonly [unknown, number]): number;
  /** Splitters carry no items on a page; kept so a reader can stand in for the old simulation. */
  lanes(k: string, i: number): { from: number; to: number }[];
}

const NO_LANES: { from: number; to: number }[] = [];

export class BeltRuns implements BeltReader {
  private cache: AreaCache | null = null;
  private world: WorldView | null = null;
  private readonly chunks = new Map<string, ChunkRuns>();
  /** The state of each run, by chunk key and start tile: it survives a new version of the chunk. */
  private readonly runs = new Map<string, Run>();
  private now = 0;
  private rate = 1;
  private readonly queue: BeltQueue = [];
  private readonly pool: [ItemId, number][] = Array.from({ length: CAP + 1 }, () => ["coal", 0]);

  /** Forgets everything (a new round, a restored game). */
  reset(): void {
    this.chunks.clear();
    this.runs.clear();
  }

  /**
   * Starts a frame: the page's cache and its world, the frame time (ms) and the host's cheat time
   * rate (the snapshot's): 0 stops the items, above 1 runs them that many times as fast.
   */
  advance(now: number, cache: AreaCache, world: WorldView, rate = 1): void {
    if (cache !== this.cache) {
      this.chunks.clear();
      this.runs.clear();
    }
    this.cache = cache;
    this.world = world;
    this.now = now;
    this.rate = Math.max(0, rate);
  }

  /** The runs of chunk `key` as they are in the cache now, made again when its version moved on. */
  private chunk(key: string): ChunkRuns | undefined {
    const cache = this.cache;
    const world = this.world;
    if (!cache || !world) return undefined;
    const ver = chunkVersion(cache, key);
    if (ver === undefined) {
      if (this.chunks.has(key)) this.chunks.delete(key);
      return undefined;
    }
    const have = this.chunks.get(key);
    if (have && have.ver === ver) return have;
    const buildings = world.chunks[key]?.b;
    const tiles = new Map<number, Slot>();
    for (const r of beltRunsOf(cache, key)) {
      const id = `${key}:${r.index}`;
      // Items to a tile: whole numbers from the host's rounded rate (113 a minute is one), to a hundredth.
      const target = r.backedUp
        ? CAP
        : Math.min(CAP, Math.round((r.perMin / PER_TILE_PER_MIN) * 100) / 100);
      let run = this.runs.get(id);
      if (!run) {
        // First seen: shown at once, no easing from nothing; neighbours start out of step.
        run = {
          length: r.length,
          item: r.item,
          target,
          level: target,
          backed: r.backedUp,
          phase: (((r.index * 0.618034) % 1) + 1) % 1,
          at: -1,
        };
        this.runs.set(id, run);
      } else {
        run.length = r.length;
        run.item = r.item;
        run.target = target;
        run.backed = r.backedUp;
      }
      // The tiles of the run: from its start, along each belt's turn.
      let x = r.index % CHUNK;
      let y = Math.floor(r.index / CHUNK);
      for (let j = 0; j < r.length; j++) {
        const index = y * CHUNK + x;
        tiles.set(index, { run, j });
        const b = buildings?.[index];
        if (!b) break;
        const d = DIRS[b.rot] as readonly [number, number];
        x += d[0];
        y += d[1];
        if (x < 0 || y < 0 || x >= CHUNK || y >= CHUNK) break;
      }
    }
    const made: ChunkRuns = { ver, tiles };
    this.chunks.set(key, made);
    return made;
  }

  /** Moves a run on to the frame time: its level eases to the target, its pattern glides. */
  private step(run: Run): void {
    if (run.at === this.now) return;
    if (run.at < 0) {
      // The first look: what the area says now, with nothing to ease from.
      run.level = run.target;
      run.at = this.now;
      return;
    }
    const dt = Math.min(MAX_GAP_MS, Math.max(0, this.now - run.at));
    run.at = this.now;
    if (dt === 0) return;
    const gap = run.target - run.level;
    if (Math.abs(gap) < 0.01) run.level = run.target;
    else run.level += gap * (1 - Math.exp(-dt / EASE_TAU));
    if (run.backed && Math.abs(run.target - run.level) < 0.05) return; // packed and still
    const spacing = spacingOf(run.level);
    const ticks = (dt / STEP_MS) * this.rate;
    run.phase = (run.phase + ticks / spacing) % 1;
  }

  tile(k: string, i: number): BeltQueue | undefined {
    const slot = this.chunk(k)?.tiles.get(i);
    if (!slot) return undefined;
    const run = slot.run;
    this.step(run);
    const item = run.item;
    if (item === null || run.level < 0.5) return undefined;
    const q = this.queue;
    q.length = 0;
    let n = 0;
    const put = (pos: number): void => {
      const e = this.pool[n++] as [ItemId, number];
      e[0] = item;
      e[1] = pos;
      q.push(e);
    };
    if (run.backed && Math.abs(run.target - run.level) < 0.05) {
      // Backed up: the tile is full, the front item at its end, a gap apart.
      for (let m = 0; m < CAP; m++) put(BELT_TICKS_PER_TILE - m * BELT_GAP);
      return q;
    }
    const spacing = spacingOf(run.level);
    const room = this.pool.length;
    for (let p = run.phase * spacing; p < BELT_TICKS_PER_TILE && n < room; p += spacing) put(p);
    // Front first, as the belt's own queue keeps them.
    q.reverse();
    return q;
  }

  drawPos(e: readonly [unknown, number]): number {
    return e[1];
  }

  lanes(): { from: number; to: number }[] {
    return NO_LANES;
  }
}

/** Ticks between two items at `level` items to a tile: never closer than the belt's own gap. */
function spacingOf(level: number): number {
  return Math.max(BELT_GAP, BELT_TICKS_PER_TILE / Math.max(1, level));
}

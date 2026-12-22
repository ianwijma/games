/**
 * Items on belts, drawn from what the area carries (2C, "Belts on guests"). A page has no belt
 * contents: a chunk says, for each run of belts, the item, how many items are on the run, whether it
 * is backed up and, for a thin run that flows, where its items were when the count last moved. The
 * page keeps the items it draws as things of their own, and one rule decides where they are:
 *
 * - Each drawn item keeps its identity and only moves forward, at the belt's speed, or stands still
 *   a gap behind the item ahead (a queue at the end of the run when it is backed up).
 * - A new item appears only at the start of a run, or where the area lists one the page does not
 *   draw (a mine's, an arm's or a splitter's output onto the run: where it really was added). An item
 *   leaves only at the end of the run.
 * - A corrected count is worked in at those points, never by spacing the row again, so a packed row
 *   never spreads and no item slides back. Items that the area no longer lists go on to the run's
 *   end and leave there; a run with no list (a dense one) takes the missing ones in at its start and
 *   lets the front one go at its end while it flows.
 *
 * A run seen for the first time (or after a long look away) is shown at once: its listed places, or
 * evenly from its end when backed up, spread along the run when flowing without a list.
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
/** A gap longer than this between two looks at a run (ms) is not played back: the run is shown anew. */
const MAX_GAP_MS = 1000;
/** Items a tile holds when a run is packed: the belts' own number. */
const CAP = TUNING.beltCap;
const CHUNK = WORLD.chunk;
const T = BELT_TICKS_PER_TILE;
const END_EPS = 1e-9;
/** A drawn item and a listed one this close (ticks) are the same item: the news is a little late. */
const SAME = 12;

/** One run of belts as the page draws it: what the area says, and the items drawn on it. */
interface Run {
  length: number;
  /** Ticks along the whole run. */
  total: number;
  /** The item the run carries, as last said: new items are of it. */
  item: ItemId;
  /** Items on the whole run, as the area says. */
  target: number;
  backed: boolean;
  /** The places the area listed, as it says now, and the ones last worked in. */
  incoming: readonly number[] | null;
  listed: readonly number[] | null;
  /** Where the first drawing puts a pattern without a list, as a fraction of one spacing. */
  phase: number;
  /** The drawn items, front first: ticks along the run (the front at most `total`). */
  pos: Float64Array;
  kind: ItemId[];
  /** 1: the area no longer has this item; it leaves when it is at the end. */
  gone: Uint8Array;
  n: number;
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
  /** The ids of the runs, to forget the ones a new version no longer has. */
  ids: string[];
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

/** The tile of a run an item at `p` ticks is drawn on: a tile owns the items up to and with its end. */
const tileOf = (p: number, length: number): number =>
  p <= 0 ? 0 : Math.min(length - 1, Math.ceil(p / T) - 1);

const sameList = (a: readonly number[] | null, b: readonly number[] | null): boolean =>
  a === b || (a !== null && b !== null && a.length === b.length && a.every((v, i) => v === b[i]));

export class BeltRuns implements BeltReader {
  private cache: AreaCache | null = null;
  private world: WorldView | null = null;
  private readonly chunks = new Map<string, ChunkRuns>();
  /** The state of each run, by chunk key and start tile: it survives a new version of the chunk. */
  private readonly runs = new Map<string, Run>();
  private now = 0;
  private rate = 1;
  private readonly queue: BeltQueue = [];
  private readonly pool: [ItemId, number][] = Array.from({ length: CAP + 2 }, () => ["coal", 0]);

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
      this.forget(key);
      return undefined;
    }
    const have = this.chunks.get(key);
    if (have && have.ver === ver) return have;
    const buildings = world.chunks[key]?.b;
    const tiles = new Map<number, Slot>();
    const ids: string[] = [];
    for (const r of beltRunsOf(cache, key)) {
      const id = `${key}:${r.index}`;
      ids.push(id);
      // Items on the whole run: what the host counted, at most a full belt.
      const target = Math.min(r.length * CAP, r.items);
      let run = this.runs.get(id);
      if (!run) {
        run = {
          length: r.length,
          total: r.length * T,
          item: r.item ?? "coal",
          target,
          backed: r.backedUp,
          incoming: r.places,
          listed: null,
          // Neighbours start out of step.
          phase: (((r.index * 0.618034) % 1) + 1) % 1,
          pos: new Float64Array(r.length * CAP),
          kind: new Array<ItemId>(r.length * CAP).fill("coal"),
          gone: new Uint8Array(r.length * CAP),
          n: 0,
          at: -1,
        };
        this.runs.set(id, run);
      } else {
        this.resize(run, r.length);
        if (r.item !== null) run.item = r.item;
        run.target = target;
        run.backed = r.backedUp;
        run.incoming = r.places;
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
    if (have) for (const id of have.ids) if (!ids.includes(id)) this.runs.delete(id);
    const made: ChunkRuns = { ver, tiles, ids };
    this.chunks.set(key, made);
    return made;
  }

  /** Drops chunk `key` and its runs (it left the cache). */
  private forget(key: string): void {
    const have = this.chunks.get(key);
    if (!have) return;
    for (const id of have.ids) this.runs.delete(id);
    this.chunks.delete(key);
  }

  /**
   * A run that grew or shrank at its end (a belt added or taken there): the items stay where they
   * are; the ones past a new end are gone.
   */
  private resize(run: Run, length: number): void {
    if (length === run.length) return;
    run.length = length;
    run.total = length * T;
    if (run.pos.length < length * CAP) {
      const pos = new Float64Array(length * CAP);
      pos.set(run.pos.subarray(0, run.n));
      run.pos = pos;
      const gone = new Uint8Array(length * CAP);
      gone.set(run.gone.subarray(0, run.n));
      run.gone = gone;
      for (let i = run.kind.length; i < length * CAP; i++) run.kind.push("coal");
    }
    while (run.n > 0 && (run.pos[0] as number) > run.total) this.leave(run);
  }

  /** The front item leaves the run (at its end). */
  private leave(run: Run): void {
    run.pos.copyWithin(0, 1, run.n);
    run.kind.copyWithin(0, 1, run.n);
    run.gone.copyWithin(0, 1, run.n);
    run.n -= 1;
  }

  /** A new item at index `k` (so ahead of the item now there), `p` ticks along: false when no room. */
  private insert(run: Run, k: number, p: number): boolean {
    if (run.n >= run.pos.length) return false;
    const ahead = k > 0 ? (run.pos[k - 1] as number) - BELT_GAP : run.total;
    const at = Math.min(p, ahead);
    if (at < 0 || (k < run.n && at < (run.pos[k] as number) + BELT_GAP)) return false;
    run.pos.copyWithin(k + 1, k, run.n);
    run.kind.copyWithin(k + 1, k, run.n);
    run.gone.copyWithin(k + 1, k, run.n);
    run.pos[k] = at;
    run.kind[k] = run.item;
    run.gone[k] = 0;
    run.n += 1;
    return true;
  }

  /** The first look at a run: the area's items shown at once, with nothing to come from. */
  private place(run: Run): void {
    run.listed = run.incoming;
    run.n = 0;
    if (run.incoming && !run.backed) {
      for (const p of run.incoming) this.insert(run, run.n, p);
      return;
    }
    const n = Math.min(run.target, run.length * CAP);
    // Packed from the end when backed up; else spread along the whole run, never closer than a gap.
    const spacing = run.backed ? BELT_GAP : Math.max(BELT_GAP, run.total / Math.max(1, n));
    const first = run.backed ? 0 : run.phase;
    for (let k = 0; k < n; k++) {
      run.pos[k] = run.total - (k + first) * spacing;
      run.kind[k] = run.item;
      run.gone[k] = 0;
    }
    run.n = n;
  }

  /**
   * The area listed the run's items again: each listed item is told from the drawn ones by its place
   * (the same item is within `SAME` ticks). A listed item with no drawn one is new, and is taken in
   * where it is; a drawn item with no listed one is gone, and leaves at the end of the run.
   */
  private work(run: Run, list: readonly number[]): void {
    const pos = run.pos;
    let j = 0;
    for (const l of list) {
      while (j < run.n && (pos[j] as number) > l + SAME) run.gone[j++] = 1;
      if (j < run.n && Math.abs((pos[j] as number) - l) <= SAME) {
        run.gone[j++] = 0;
      } else if (this.insert(run, j, l)) {
        j++;
      }
    }
    while (j < run.n) run.gone[j++] = 1;
  }

  /** Moves a run on to the frame time: its items go forward, then what the area says is worked in. */
  private step(run: Run): void {
    if (run.at === this.now) return;
    const gap = this.now - run.at;
    const first = run.at < 0 || gap > MAX_GAP_MS;
    run.at = this.now;
    if (first) {
      this.place(run);
      return;
    }
    const ticks = (Math.max(0, gap) / STEP_MS) * this.rate;
    const pos = run.pos;
    const total = run.total;
    // Forward, at the belt's speed, or standing a gap behind the item ahead (the front: at the end).
    let limit = total;
    for (let i = 0; i < run.n; i++) {
      const p = pos[i] as number;
      const to = Math.max(p, Math.min(p + ticks, limit));
      pos[i] = to;
      limit = to - BELT_GAP;
    }
    const places = run.backed ? null : run.incoming;
    if (!sameList(places, run.listed)) {
      if (places) this.work(run, places);
      run.listed = places;
    }
    // Out at the end: the ones the area no longer lists; with no list, the front one while the run
    // flows and while more are drawn than the area says.
    while (run.n > 0 && (pos[0] as number) >= total - END_EPS) {
      const out = places ? run.gone[0] === 1 : !run.backed || run.n > run.target || run.gone[0] === 1;
      if (!out) break;
      this.leave(run);
    }
    // Without a list, in at the start one at a time while fewer are drawn than the area says.
    if (!places && run.target > run.n && (run.n === 0 || (pos[run.n - 1] as number) >= BELT_GAP)) {
      pos[run.n] = 0;
      run.kind[run.n] = run.item;
      run.gone[run.n] = 0;
      run.n += 1;
    }
  }

  tile(k: string, i: number): BeltQueue | undefined {
    const slot = this.chunk(k)?.tiles.get(i);
    if (!slot) return undefined;
    const run = slot.run;
    this.step(run);
    const pos = run.pos;
    const j = slot.j;
    // The items are front first, so the tile numbers fall along them: find the first on this tile.
    let lo = 0;
    let hi = run.n;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (tileOf(pos[mid] as number, run.length) > j) lo = mid + 1;
      else hi = mid;
    }
    const q = this.queue;
    q.length = 0;
    const from = j * T;
    for (let m = lo; m < run.n && q.length < this.pool.length; m++) {
      const p = pos[m] as number;
      if (tileOf(p, run.length) !== j) break;
      const e = this.pool[q.length] as [ItemId, number];
      e[0] = run.kind[m] as ItemId;
      e[1] = p - from;
      q.push(e);
    }
    return q.length > 0 ? q : undefined;
  }

  drawPos(e: readonly [unknown, number]): number {
    return e[1];
  }

  lanes(): { from: number; to: number }[] {
    return NO_LANES;
  }
}

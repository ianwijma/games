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
import { type AreaCache, beltRunsOf, chunkVersion, splitsOf } from "../area/guest";
import type { BeltQueue } from "../beltflow";
import type { ItemId } from "../items";
import { DIRS } from "../kinds";
import { BELT_GAP, BELT_TICKS_PER_TILE, NODE_TICKS, TICK_RATE, TUNING, WORLD } from "../tuning";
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
  /** The places the area listed, as it says now, with their serial, and the serial last worked in. */
  incoming: readonly number[] | null;
  serial: number;
  heard: number;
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
  /** The ids of the splitters that held something. */
  splits: string[];
}

/** An item inside a splitter as the page shows it: how long it has been in, and whether it has left. */
interface HeldItem {
  item: ItemId;
  from: number;
  to: number;
  age: number;
  /** The area no longer lists it: it finishes crossing and goes. */
  gone: boolean;
}

interface Held {
  items: HeldItem[];
  at: number;
}

/**
 * Works what the area says a splitter holds (front first) into what the page shows: an item the
 * page has and the area still lists stays, one the page has and the area dropped finishes its
 * crossing, one the area lists and the page has not comes in at the back of the splitter.
 */
function holdWork(h: Held, wire: readonly { item: ItemId; from: number; to: number }[]): void {
  const mine = h.items.filter((e) => !e.gone);
  const next: HeldItem[] = [];
  for (const w of wire) {
    const at = mine.findIndex((e) => e.item === w.item && e.from === w.from && e.to === w.to);
    if (at >= 0) next.push(mine.splice(at, 1)[0] as HeldItem);
    else next.push({ ...w, age: 0, gone: false });
  }
  for (const e of mine) e.gone = true;
  h.items = [...h.items.filter((e) => e.gone && !mine.includes(e)), ...mine, ...next].slice(0, 6);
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
  /** What each splitter shows, by chunk key and anchor tile. */
  private readonly holds = new Map<string, Held>();
  /** The lanes of the splitter `tile` last answered for (one array, reused). */
  private readonly laneBuf: { from: number; to: number }[] = [];
  private readonly lanePool = Array.from({ length: CAP + 2 }, () => ({ from: 0, to: 0 }));
  private laneOf = "";

  /** Forgets everything (a new round, a restored game). */
  reset(): void {
    this.chunks.clear();
    this.runs.clear();
    this.holds.clear();
  }

  /**
   * Starts a frame: the page's cache and its world, the frame time (ms) and the host's cheat time
   * rate (the snapshot's): 0 stops the items, above 1 runs them that many times as fast.
   */
  advance(now: number, cache: AreaCache, world: WorldView, rate = 1): void {
    if (cache !== this.cache) {
      this.chunks.clear();
      this.runs.clear();
      this.holds.clear();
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
          serial: r.serial,
          heard: -1,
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
        run.serial = r.serial;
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
    // The splitters: what each holds now, worked into what the page already shows of it.
    const held = splitsOf(cache, key);
    const splits: string[] = [];
    for (const [index, wire] of held) {
      const id = `${key}:${index}`;
      splits.push(id);
      let h = this.holds.get(id);
      if (!h) {
        h = { items: [], at: -1 };
        this.holds.set(id, h);
      }
      holdWork(h, wire);
    }
    // One that holds nothing any more keeps its leaving items until they are out.
    for (const id of have?.splits ?? []) {
      if (splits.includes(id)) continue;
      const h = this.holds.get(id);
      if (h) holdWork(h, []);
    }
    const known = new Set([...splits, ...(have?.splits ?? [])]);
    const made: ChunkRuns = { ver, tiles, ids, splits: [...known] };
    this.chunks.set(key, made);
    return made;
  }

  /** Drops chunk `key` and its runs (it left the cache). */
  private forget(key: string): void {
    const have = this.chunks.get(key);
    if (!have) return;
    for (const id of have.ids) this.runs.delete(id);
    for (const id of have.splits) this.holds.delete(id);
    this.chunks.delete(key);
  }

  /** The items inside the splitter at `k`, `i`: ticks inside each, front first; undefined when none. */
  private inside(k: string, i: number): BeltQueue | undefined {
    const h = this.holds.get(`${k}:${i}`);
    if (!h) return undefined;
    const first = h.at < 0 || this.now - h.at > MAX_GAP_MS;
    const ticks = first ? 0 : (Math.max(0, this.now - h.at) / STEP_MS) * this.rate;
    if (h.at !== this.now) {
      h.at = this.now;
      let w = 0;
      for (const e of h.items) {
        e.age = Math.min(NODE_TICKS, e.age + ticks);
        if (!(e.gone && e.age >= NODE_TICKS)) h.items[w++] = e;
      }
      h.items.length = w;
    }
    const q = this.queue;
    q.length = 0;
    this.laneBuf.length = 0;
    for (const e of h.items) {
      if (q.length >= this.pool.length) break;
      const slot = this.pool[q.length] as [ItemId, number];
      slot[0] = e.item;
      slot[1] = e.age;
      q.push(slot);
      const lane = this.lanePool[q.length - 1] as { from: number; to: number };
      lane.from = e.from;
      lane.to = e.to;
      this.laneBuf.push(lane);
    }
    this.laneOf = `${k}:${i}`;
    return q.length > 0 ? q : undefined;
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
    run.heard = run.backed || !run.incoming ? -1 : run.serial;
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
    const heard = places ? run.serial : -1;
    if (heard !== run.heard) {
      if (places) this.work(run, places);
      run.heard = heard;
    }
    // Out at the end: the ones the area no longer lists; with no list, the front one while the run
    // flows and while more are drawn than the area says.
    while (run.n > 0 && (pos[0] as number) >= total - END_EPS) {
      const out = places
        ? run.gone[0] === 1
        : !run.backed || run.n > run.target || run.gone[0] === 1;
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
    const made = this.chunk(k);
    const slot = made?.tiles.get(i);
    if (!slot) return made ? this.inside(k, i) : undefined;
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

  /** The lanes of the items `tile` just gave for the splitter at `k`, `i` (call it right after). */
  lanes(k?: string, i?: number): { from: number; to: number }[] {
    return k !== undefined && `${k}:${i}` === this.laneOf ? this.laneBuf : NO_LANES;
  }
}

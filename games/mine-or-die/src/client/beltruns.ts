/**
 * Items on belts, drawn from what the owner told (2C, "Belts on guests"). The page holds the exact
 * items of every belt run it was told about (`area/beltnet.ts`: kind and place along the run), and
 * the one function the owner uses moves them: forward at belt speed, a gap behind the item ahead,
 * stopping at a blocked end and handing over to the next run. The owner's news (an item came in or
 * went, an end blocked or freed) is applied at its world tick, so what is drawn is what the host
 * has, tile by tile and kind by kind, within a few ticks of belt travel.
 *
 * The picture is a few ticks behind the owner's newest news (`LAG_TICKS`), so news that took its
 * time on the way still comes in its own tick. Between two ticks an item that moved is drawn part
 * of the way, so it glides at belt speed; one that stands does not move a hair.
 *
 * The page draws the crossing of every item through a splitter itself (`cross`: where a run's end
 * lets an item go into a splitter); the standing ones come in the chunk (`sp`).
 *
 * The same picture on the owner's page and on a guest's: both read their area cache. A frame
 * allocates nothing: `tile` fills one small queue it owns.
 *
 * Pure: no timers, no canvas. The caller gives it the frame time.
 */
import { chunkKeyOf, type Item, type NetRun, TILE } from "../area/beltnet";
import type { BeltStore } from "../area/beltstore";
import { type AreaCache, advanceBelts, beltsOf, chunkVersion, splitsOf } from "../area/guest";
import { exitLanes, splitterLayout } from "../art/pieces";
import type { BeltQueue } from "../beltflow";
import { ITEM_IDS, type ItemId } from "../items";
import { DIRS, tilesOf } from "../kinds";
import { NODE_TICKS, TICK_RATE, TUNING, WORLD } from "../tuning";
import { buildingAt, isPit, locate, type WorldView } from "../world";

import { SmoothClock, STEP_MS } from "./clock";

export { STEP_MS };
/** The picture is this many ticks behind the owner's newest news (0.4 s). */
export const LAG_TICKS = 12;
/**
 * The page's belt clock runs at most this many ticks (at rate 1; more at a faster cheat rate) past
 * the newest belt tick it was told. The owner tells it at least every `BELT_BEAT_TICKS`.
 */
export const AHEAD_TICKS = 18;
/** A gap between two looks at a splitter (ms) that is not played back. */
const MAX_GAP_MS = 1000;
/** Items a tile holds when a run is packed: the belts' own number. */
const CAP = TUNING.beltCap;
const CHUNK = WORLD.chunk;
const T = TILE;
/** Ticks an item the area does not list waits at the far edge of a splitter after crossing it. */
const GRACE = 4;

/** A tile of a run: which run, and how far along it (in belts). */
interface Slot {
  id: number;
  j: number;
}

interface ChunkRuns {
  ver: number;
  gen: number;
  /** Tile index -> its run. */
  tiles: Map<number, Slot>;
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
  /** The output lane the next item that crosses is given (the page alternates them). */
  turn: number;
}

/**
 * Works what the area says a splitter holds (front first: the items standing in it, blocked) into
 * what the page shows. The page draws the crossing of every other item itself (`cross`), so an
 * item the area lists is first looked for among those: it is the same one, now standing. One the
 * page has and the area does not list finishes its crossing and goes; one the area lists and the
 * page has not stands there at once.
 */
function holdWork(h: Held, wire: readonly { item: ItemId; from: number; to: number }[]): void {
  const pool = h.items.slice();
  const next: HeldItem[] = [];
  for (const w of wire) {
    let at = pool.findIndex((e) => !e.gone && e.item === w.item && e.from === w.from);
    if (at < 0) at = pool.findIndex((e) => e.item === w.item);
    if (at >= 0) {
      const e = pool.splice(at, 1)[0] as HeldItem;
      e.from = w.from;
      e.to = w.to;
      e.gone = false;
      next.push(e);
    } else {
      next.push({ ...w, age: NODE_TICKS, gone: false });
    }
  }
  // The ones the area does not list: a standing one has gone on by its belt; one still crossing
  // finishes (and waits a moment for the area to list it, if it is about to stand).
  const rest = pool.filter((e) => e.gone || e.age < NODE_TICKS);
  for (const e of rest) e.gone = true;
  h.items = [...rest, ...next].slice(0, 6);
}

/** The pieces of a belt's picture the renderer reads. `BeltRuns` is one. */
export interface BeltReader {
  /** The items on the belt tile at `k`, `i` as `[item, ticks along the tile]`, or undefined. */
  tile(k: string, i: number): BeltQueue | undefined;
  /** The id of the run the belt tile at `k`, `i` is on, or undefined (no run, chunk not here). */
  runOf(k: string, i: number): number | undefined;
  /** Where an item of `tile` is drawn, in ticks along its tile. */
  drawPos(e: readonly [unknown, number]): number;
  /** Splitters carry no items on a page; kept so a reader can stand in for the old simulation. */
  lanes(k: string, i: number): { from: number; to: number }[];
}

const NO_LANES: { from: number; to: number }[] = [];

/** The tile of a run an item at `p` ticks is drawn on: a tile owns the items up to and with its end. */
const tileOf = (p: number, length: number): number =>
  p <= 0 ? 0 : Math.min(length - 1, Math.ceil(p / T) - 1);

/**
 * The tile of item `m` of a run (front first). An item exactly at a belt's end that moved this tick
 * has gone on to the next belt, as the host's rules put it (a transfer takes the item to the start
 * of the next tile in the same tick) unless that belt is full; one that stands there is still on
 * its belt, at its end.
 */
function tileAt(items: readonly Item[], m: number, length: number): number {
  const it = items[m] as Item;
  const tile = tileOf(it.c, length);
  if (it.c <= 0 || it.c % T !== 0 || it.c >= length * T || it.c <= it.p) return tile;
  // The next belt is full when it holds `CAP` items: those a tick ago that have not just moved on.
  const next = it.c / T;
  let ahead = 0;
  for (let a = m - 1; a >= 0; a--) {
    const c = (items[a] as Item).c;
    if (c > it.c + T) break;
    if (c < it.c + T || tileAt(items, a, length) === next) ahead += 1;
  }
  return ahead < CAP ? next : tile;
}

export class BeltRuns implements BeltReader {
  private cache: AreaCache | null = null;
  private world: WorldView | null = null;
  private readonly chunks = new Map<string, ChunkRuns>();
  /** Where each run's end leads (map coordinates of the tile past it), by run id. */
  private readonly exits = new Map<number, { x: number; y: number } | null>();
  private now = 0;
  private rate = 1;
  /**
   * The clock, in the owner's belt ticks (`beltTick`, which only moves while the factory moves its
   * belts): it runs smoothly towards the newest belt tick heard (never more than `AHEAD_TICKS` past
   * it, plus the lateness seen: a pause nobody tells of cannot run it away), and the tick drawn.
   */
  private readonly clock = new SmoothClock(AHEAD_TICKS);
  private shown = -1;
  /** The tick the items are drawn at, with its fraction (-1 before any). */
  private drawn = -1;
  /** How far behind the estimate the picture is now: `LAG_TICKS` while the belts run, 0 while they stand. */
  private lag = LAG_TICKS;
  private lastAt = -1;
  /** The store and stream the clock belongs to: another one starts it over. */
  private store: BeltStore | null = null;
  private stream = 0;
  /** After `reset`: the news heard up to here is of the world that went; it starts no clock. */
  private mute: { stream: number; latest: number } | null = null;
  /** How far between the tick drawn and the next one the frame is, 0 to 1. */
  private frac = 0;
  private readonly queue: BeltQueue = [];
  private readonly pool: [ItemId, number][] = Array.from({ length: CAP + 2 }, () => ["coal", 0]);
  /** What each splitter shows, by chunk key and anchor tile. */
  private readonly holds = new Map<string, Held>();
  /** The lanes of the splitter `tile` last answered for (one array, reused). */
  private readonly laneBuf: { from: number; to: number }[] = [];
  private readonly lanePool = Array.from({ length: CAP + 2 }, () => ({ from: 0, to: 0 }));
  private laneOf = "";

  /** Starts the clock and the drawing over (the store or the stream is another). */
  private clear(): void {
    this.chunks.clear();
    this.exits.clear();
    this.holds.clear();
    this.clock.reset();
    this.shown = -1;
    this.drawn = -1;
    this.lag = LAG_TICKS;
  }

  /** The belt tick the items are drawn at, with the glide between two ticks, or -1. */
  drawnTick(): number {
    return this.drawn;
  }

  /**
   * Forgets everything (a new round, a restored game). What the cache was told until now is of the
   * world that went: it starts no clock, the next news of a new stream does.
   */
  reset(): void {
    this.clear();
    const s = this.store;
    this.mute = s ? { stream: s.stream, latest: s.latest } : null;
  }

  /** The belt tick the items are drawn at (before the glide between two ticks), or -1. */
  shownTick(): number {
    return this.shown;
  }

  /**
   * Starts a frame: the page's cache and its world, the frame time (ms) and the rate the factory
   * moves its belts at now: the host's cheat time rate (the snapshot's) while the day runs, 0 when
   * the day is over, the world waits for "Go on" or the rate is 0 (the belts stand), above 1 that
   * many times as fast. The belt items move on to the belt tick the frame is at.
   */
  advance(now: number, cache: AreaCache, world: WorldView, rate = 1): void {
    this.cache = cache;
    this.world = world;
    this.now = now;
    this.rate = Math.max(0, rate);
    const store = beltsOf(cache);
    if (store !== this.store || store.stream !== this.stream) {
      // Another cache, or the owner's belts are another world's: its belt ticks are another count.
      this.clear();
      this.mute = null;
      this.store = store;
      this.stream = store.stream;
    }
    if (this.mute) {
      if (store.stream === this.mute.stream && store.latest === this.mute.latest) return;
      this.mute = null;
    }
    // The clock runs on at the belts' rate, a little faster or slower to meet the news (never back,
    // never still), and never far past the newest belt tick heard: if nothing is heard (the owner's
    // page is hidden, the world is paused) the belts may not be moving.
    const since = this.lastAt < 0 ? 0 : Math.max(0, now - this.lastAt) / STEP_MS;
    this.lastAt = now;
    if (this.clock.step(now, this.rate, store.latest) < 0) return;
    const cap = this.clock.cap(this.rate);
    // The picture trails the news a little while the belts run; a standing belt has no news to wait
    // for, so the trail is worked off (at twice belt speed) and the picture is the newest news.
    const want = this.rate > 0 ? LAG_TICKS : 0;
    this.lag = this.lag > want ? Math.max(want, this.lag - since) : want;
    // While the belts stand the newest belt tick heard is the one they stand at: no further.
    const at = Math.min(this.clock.est, this.clock.heard + (this.rate > 0 ? cap : 0)) - this.lag;
    this.drawn = at;
    const whole = Math.floor(at);
    this.frac = at - whole;
    const target = Math.max(this.shown, whole, 0);
    advanceBelts(cache, target, (run, item) => this.cross(run, item));
    this.shown = store.net.tick;
  }

  /** The runs of chunk `key` as they are in the cache now, made again when the chunk or the runs changed. */
  private chunk(key: string): ChunkRuns | undefined {
    const cache = this.cache;
    const world = this.world;
    if (!cache || !world) return undefined;
    const ver = chunkVersion(cache, key);
    if (ver === undefined) {
      this.forget(key);
      return undefined;
    }
    const net = beltsOf(cache).net;
    const have = this.chunks.get(key);
    if (have && have.ver === ver && have.gen === net.gen) return have;
    const buildings = world.chunks[key]?.b;
    const tiles = new Map<number, Slot>();
    for (const [id, run] of net.runs) {
      if (chunkKeyOf(id) !== key) continue;
      // The tiles of the run: from its start, along each belt's turn.
      let index = id % 256;
      let x = index % CHUNK;
      let y = Math.floor(index / CHUNK);
      let exit: { x: number; y: number } | null = null;
      for (let j = 0; j < run.length; j++) {
        index = y * CHUNK + x;
        tiles.set(index, { id, j });
        const b = buildings?.[index];
        if (!b) break;
        const d = DIRS[b.rot] as readonly [number, number];
        x += d[0];
        y += d[1];
        if (j === run.length - 1) exit = { x: b.x + d[0], y: b.y + d[1] };
        if (x < 0 || y < 0 || x >= CHUNK || y >= CHUNK) break;
      }
      this.exits.set(id, exit);
    }
    let splits = have?.splits ?? [];
    if (!have || have.ver !== ver) {
      // The splitters: what each holds now, worked into what the page already shows of it.
      const held = splitsOf(cache, key);
      const now: string[] = [];
      for (const [index, wire] of held) {
        const id = `${key}:${index}`;
        now.push(id);
        let h = this.holds.get(id);
        if (!h) {
          h = { items: [], at: -1, turn: 0 };
          this.holds.set(id, h);
        }
        holdWork(h, wire);
      }
      // One that holds nothing any more keeps its leaving items until they are out.
      for (const id of splits) {
        if (now.includes(id)) continue;
        const h = this.holds.get(id);
        if (h) holdWork(h, []);
      }
      splits = [...new Set([...now, ...splits])];
    }
    const made: ChunkRuns = { ver, gen: net.gen, tiles, splits };
    this.chunks.set(key, made);
    return made;
  }

  /** Drops chunk `key` (it left the cache). */
  private forget(key: string): void {
    this.chunks.delete(key);
    for (const id of this.holds.keys()) if (id.startsWith(`${key}:`)) this.holds.delete(id);
  }

  /** Moves a splitter's items on to the frame time; the ones the area does not list go when across. */
  private age(h: Held): void {
    if (h.at === this.now) return;
    const first = h.at < 0 || this.now - h.at > MAX_GAP_MS;
    const ticks = first ? 0 : (Math.max(0, this.now - h.at) / STEP_MS) * this.rate;
    h.at = this.now;
    let w = 0;
    for (const e of h.items) {
      // One the area lists stands at the far edge; one it does not waits `GRACE` more ticks there.
      e.age = Math.min(e.gone ? NODE_TICKS + GRACE : NODE_TICKS, e.age + ticks);
      if (!(e.gone && e.age >= NODE_TICKS + GRACE)) h.items[w++] = e;
    }
    h.items.length = w;
  }

  /**
   * An item left the end of a run (the owner said that end is free): when what lies past the end is
   * a splitter, the page draws the crossing itself (the area does not list an item for the few ticks
   * it is inside): it comes in by the lane the run feeds and goes out by the next lane that leads
   * somewhere.
   */
  private cross(run: NetRun, item: Item): void {
    const world = this.world;
    const exit = this.exits.get(run.id);
    if (!world || !exit) return;
    const b = buildingAt(world, exit.x, exit.y);
    if (b?.kind !== "splitter") return;
    const lane = tilesOf("splitter", b.x, b.y, b.rot).findIndex(
      (t) => t.x === exit.x && t.y === exit.y,
    );
    if (lane < 0) return;
    const at = locate(b.x, b.y);
    const id = `${at.key}:${at.index}`;
    let h = this.holds.get(id);
    if (!h) {
      h = { items: [], at: this.now, turn: 0 };
      this.holds.set(id, h);
    }
    this.age(h);
    const layout = splitterLayout(b.rot);
    const leads = layout.lanes.map((l) => {
      const o = buildingAt(world, b.x + l.out.dx, b.y + l.out.dy)?.kind;
      return o === "belt" || o === "splitter" || isPit(world, b.x + l.out.dx, b.y + l.out.dy);
    });
    const to = exitLanes(1, h.turn, leads, -1)[0] as number;
    h.turn = (to + 1) % layout.lanes.length;
    if (h.items.length < 6) {
      h.items.push({ item: ITEM_IDS[item.k] as ItemId, from: lane, to, age: 0, gone: true });
    }
  }

  /** The items inside the splitter at `k`, `i`: ticks inside each, front first; undefined when none. */
  private inside(k: string, i: number): BeltQueue | undefined {
    const h = this.holds.get(`${k}:${i}`);
    if (!h) return undefined;
    this.age(h);
    const q = this.queue;
    q.length = 0;
    this.laneBuf.length = 0;
    for (const e of h.items) {
      if (q.length >= this.pool.length) break;
      const slot = this.pool[q.length] as [ItemId, number];
      slot[0] = e.item;
      slot[1] = Math.min(NODE_TICKS, e.age);
      q.push(slot);
      const lane = this.lanePool[q.length - 1] as { from: number; to: number };
      lane.from = e.from;
      lane.to = e.to;
      this.laneBuf.push(lane);
    }
    this.laneOf = `${k}:${i}`;
    return q.length > 0 ? q : undefined;
  }

  runOf(k: string, i: number): number | undefined {
    return this.chunk(k)?.tiles.get(i)?.id;
  }

  tile(k: string, i: number): BeltQueue | undefined {
    const made = this.chunk(k);
    const slot = made?.tiles.get(i);
    if (!slot || !this.cache) return made ? this.inside(k, i) : undefined;
    const run = beltsOf(this.cache).net.runs.get(slot.id);
    if (!run) return undefined;
    const items = run.items;
    const j = slot.j;
    // The items are front first, so the tile numbers fall along them: find the first on this tile.
    let lo = 0;
    let hi = items.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (tileAt(items, mid, run.length) > j) lo = mid + 1;
      else hi = mid;
    }
    const q = this.queue;
    q.length = 0;
    const from = j * T;
    for (let m = lo; m < items.length && q.length < this.pool.length; m++) {
      const it = items[m] as Item;
      if (tileAt(items, m, run.length) !== j) break;
      const e = this.pool[q.length] as [ItemId, number];
      e[0] = ITEM_IDS[it.k] as ItemId;
      e[1] = it.p + this.frac * (it.c - it.p) - from;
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

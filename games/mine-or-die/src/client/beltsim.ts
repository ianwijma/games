/**
 * The client's own copy of the belts' items, so they glide (d159). The host sends a tile's whole
 * queue only now and then (a `belt` event); in between this runs the very same core the host runs
 * (`stepBelts`), at the host's 30 ticks a second off the frame clock, and the renderer draws each
 * item between where it was a step ago and where it is now. An event corrects the copy but never
 * moves an item backwards on screen: an item the copy has already taken further stays where it is.
 *
 * Pure: no timers, no canvas. The caller gives it the frame time.
 */
import { type BeltGraph, type BeltQueue, linkBelts, stepBelts } from "../beltflow";
import { chunkOrder } from "../factory";
import type { ItemId } from "../items";
import { DIRS } from "../move";
import { BELT_GAP, BELT_TICKS_PER_TILE, TICK_RATE, TUNING } from "../tuning";
import type { Building } from "../types";
import { buildingOrigin, isPit, locate, type WorldView } from "../world";

/** Milliseconds of one rules tick. */
export const STEP_MS = 1000 / TICK_RATE;
/** A frame gap longer than this (a hidden tab) is not played back. */
const MAX_FRAME_MS = 250;
/**
 * An event is a little old when it arrives (the network). Of what it says, an item the copy has
 * moved on to the next tile in the last `LATE` ticks is not new on this one, and an item the copy
 * took in in the last `LATE` ticks is not one the event could know of. Ticks.
 */
const LATE = 3 * BELT_GAP;
/**
 * When an event puts an item further on than the copy had it, the item is where the event says, but
 * it is drawn where it was and catches up by this many extra ticks every step (never backwards).
 */
const EASE_PER_STEP = 1;

type Entry = [ItemId, number];

/** One belt tile of the copy. `q` is changed in place, so the links stay valid. */
interface SimTile {
  q: BeltQueue;
  /** The front item at the start of the last step, to see it leave. */
  front: Entry | undefined;
  /** Items that left for the next tile (or the pit) lately: their kind and the step they left in. */
  gone: [ItemId, number][];
  /** The front item went into a chest in the last step: a picture that still has it is right. */
  ate: boolean;
}

const newTile = (q: BeltQueue): SimTile => ({ q, front: undefined, gone: [], ate: false });

const numeric = (a: string, b: string): number => Number(a) - Number(b);

export class BeltSim {
  private readonly tiles = new Map<string, SimTile>();
  private graph: BeltGraph = { links: [], order: [] };
  private dirty = true;
  private acc = 0;
  private lastNow = -1;
  private stepNo = 0;
  /** Where each item was before the last step, for drawing between the two. */
  private readonly before = new WeakMap<object, number>();
  /** Ticks an item is drawn behind where it is, at the start and the end of the last step. */
  private readonly lag = new WeakMap<object, [number, number]>();
  private readonly merged: Entry[] = [];
  /** What each chest last said: full, or not. A chest the copy knows nothing of takes what comes. */
  private readonly chestFull = new Map<string, boolean>();
  /** For each tile of the graph, in order: the chest in front of it ("chunk:index"), or null. */
  private chestIds: (string | null)[] = [];
  /** For each tile of the graph, in order: its tile in the copy. */
  private graphTiles: SimTile[] = [];
  /** How far (0 to 1) the frame clock is into the next step. */
  frac = 0;

  /** Forgets everything (a new round, a restored game). */
  reset(): void {
    this.tiles.clear();
    this.chestFull.clear();
    this.chestIds = [];
    this.graphTiles = [];
    this.graph = { links: [], order: [] };
    this.dirty = true;
    this.acc = 0;
    this.lastNow = -1;
    this.frac = 0;
  }

  /** The buildings changed (a belt was placed or removed): the links are made again. */
  invalidate(): void {
    this.dirty = true;
  }

  /**
   * A `chest` event: whether the chest refuses what is offered. The copy cannot see inside a chest, so
   * a belt facing one lets items in until the host says it is full, and holds them at the end then; a
   * `belt` picture that still has an item the copy let in puts it back.
   */
  setChest(k: string, i: number, full: boolean): void {
    this.chestFull.set(`${k}:${i}`, full);
  }

  /** The items of the belt tile at `k`, `i`, front first, or undefined when nothing is known. */
  tile(k: string, i: number): BeltQueue | undefined {
    return this.tiles.get(`${k}:${i}`)?.q;
  }

  /** Where the item is drawn, in ticks along its tile; below 0 when it just came from the tile behind. */
  drawPos(e: readonly [unknown, number]): number {
    const p = e[1];
    let b = this.before.get(e) ?? p;
    if (b > p) b -= BELT_TICKS_PER_TILE; // it changed tiles in the last step
    const lag = this.lag.get(e);
    const behind = lag ? lag[0] + (lag[1] - lag[0]) * this.frac : 0;
    return b + (p - b) * this.frac - behind;
  }

  /** A `belt` event: the host's picture of one tile. */
  apply(k: string, i: number, q: readonly (readonly [ItemId, number])[]): void {
    const id = `${k}:${i}`;
    const tile = this.tiles.get(id);
    if (!tile) {
      const fresh: BeltQueue = q.map(([item, pos]) => [item, pos]);
      for (const e of fresh) this.before.set(e, e[1] - 1); // drawn as if on its way, so it never stalls
      this.tiles.set(id, newTile(fresh));
      this.dirty = true; // the tile is linked on the next advance
      return;
    }
    const local = tile.q;
    const out = this.merged;
    out.length = 0;
    let j = 0;
    for (const [item, pos] of q) {
      let m = -1;
      for (let s = j; s < local.length; s++) {
        if ((local[s] as Entry)[0] === item) {
          m = s;
          break;
        }
      }
      if (m < 0) {
        // Not in the copy: new on the tile (a mine's ore), unless it is one that has already left it.
        const left = tile.gone.findIndex((g) => g[0] === item);
        if (left >= 0) tile.gone.splice(left, 1);
        else {
          const e: Entry = [item, pos];
          this.before.set(e, pos - 1);
          out.push(e);
        }
        continue;
      }
      for (let s = j; s < m; s++) {
        const e = local[s] as Entry;
        if (e[1] < LATE) out.push(e); // arrived after the event was made
      }
      const e = local[m] as Entry;
      if (pos > e[1]) {
        // Further on than the copy: take it, and let the picture catch up a little at a time.
        const jump = pos - e[1];
        const lag = this.lag.get(e) ?? [0, 0];
        lag[0] += jump;
        lag[1] += jump;
        this.lag.set(e, lag);
        this.before.set(e, (this.before.get(e) ?? e[1]) + jump); // so the picture does not move
        e[1] = pos;
      }
      out.push(e);
      j = m + 1;
    }
    for (let s = j; s < local.length; s++) {
      const e = local[s] as Entry;
      if (e[1] < LATE) out.push(e);
    }
    // Front first, a gap apart, as the rules keep them.
    out.sort((a, b) => b[1] - a[1]);
    for (let s = 1; s < out.length; s++) {
      const ahead = out[s - 1] as Entry;
      const e = out[s] as Entry;
      if (e[1] > ahead[1] - BELT_GAP) e[1] = ahead[1] - BELT_GAP;
    }
    local.length = 0;
    for (const e of out) if (e[1] >= 0 && local.length < TUNING.beltCap) local.push(e);
    out.length = 0;
  }

  /** Moves the copy on to the frame time `now` (ms). `world` gives the buildings. */
  advance(now: number, world: WorldView): void {
    if (this.dirty) this.link(world);
    const dt = this.lastNow < 0 ? 0 : Math.min(MAX_FRAME_MS, Math.max(0, now - this.lastNow));
    this.lastNow = now;
    this.acc += dt;
    while (this.acc >= STEP_MS) {
      this.acc -= STEP_MS;
      this.step();
    }
    this.frac = this.acc / STEP_MS;
  }

  private step(): void {
    this.stepNo += 1;
    for (const t of this.tiles.values()) {
      for (const e of t.q) {
        this.before.set(e, e[1]);
        const lag = this.lag.get(e);
        if (lag) {
          lag[0] = lag[1];
          lag[1] = Math.max(0, lag[1] - EASE_PER_STEP);
        }
      }
      t.front = t.q[0];
      t.ate = false;
    }
    stepBelts(
      this.graph,
      () => undefined, // the pit takes what reaches it
      undefined,
      (n) => {
        const id = this.chestIds[n];
        if (id === null || id === undefined || this.chestFull.get(id) === true) return false;
        (this.graphTiles[n] as SimTile).ate = true;
        return true;
      },
    );
    for (const t of this.tiles.values()) {
      // An item a chest took is not "gone on": a picture that still has it says the chest refused.
      if (t.front && t.q[0] !== t.front && !t.ate) t.gone.push([t.front[0], this.stepNo]);
      while (t.gone.length > 0 && this.stepNo - (t.gone[0] as [ItemId, number])[1] > LATE) {
        t.gone.shift();
      }
    }
  }

  /** Makes the tiles and their links from the belt buildings of `world`, keeping the items known. */
  private link(world: WorldView): void {
    this.dirty = false;
    const sites: { x: number; y: number; rot: Building["rot"]; q: BeltQueue }[] = [];
    const siteTiles: SimTile[] = [];
    const chestIds: (string | null)[] = [];
    const next = new Map<string, SimTile>();
    for (const k of chunkOrder(world.chunks)) {
      const delta = world.chunks[k];
      if (!delta?.b) continue;
      for (const i of Object.keys(delta.b).sort(numeric)) {
        const b = delta.b[i] as Building;
        if (b.kind !== "belt") continue;
        const id = `${k}:${i}`;
        let tile = this.tiles.get(id);
        if (!tile) {
          // The host's page holds the real items; a guest's copy has none and waits for an event.
          const held = delta.belt?.[i]?.q;
          tile = newTile(held ? held.map(([item, pos]) => [item, pos]) : []);
          for (const e of tile.q) this.before.set(e, e[1] - 1);
        }
        next.set(id, tile);
        sites.push({ x: b.x, y: b.y, rot: b.rot, q: tile.q });
        siteTiles.push(tile);
        const [dx, dy] = DIRS[b.rot] as readonly [number, number];
        const ahead = buildingOrigin(world, b.x + dx, b.y + dy);
        if (ahead && ahead.kind === "chest") {
          const at = locate(ahead.x, ahead.y);
          chestIds.push(`${at.key}:${at.index}`);
        } else {
          chestIds.push(null);
        }
      }
    }
    this.tiles.clear();
    for (const [id, tile] of next) this.tiles.set(id, tile);
    this.graphTiles = siteTiles;
    this.chestIds = chestIds;
    this.graph = linkBelts(
      sites,
      world.settings.side,
      (x, y) => isPit(world, x, y),
      (x, y) => buildingOrigin(world, x, y)?.kind === "chest",
    );
  }
}

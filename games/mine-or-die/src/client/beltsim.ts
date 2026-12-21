/**
 * The client's own copy of the belt pieces' items (belts and splitters), so they glide
 * (d159). The host sends a tile's whole queue only now and then (a `belt` event); in between this
 * runs the very same core the host runs (`stepBelts`, which also decides which output a splitter
 * sends an item to and which feeder a belt or splitter takes from), at the host's 30 ticks a
 * second off the frame clock, and the renderer draws each item between where it was a step ago and
 * where it is now. An event corrects the copy (items and the turns `r`, `ri`) but never moves an
 * item backwards on screen: an item the copy has already taken further stays where it is.
 *
 * What the host does outside the graph (a mine or an arm putting an item on a tile, an arm taking
 * one off) reaches the copy only by events, as a mine's ore always did.
 *
 * Pure: no timers, no canvas. The caller gives it the frame time.
 */
import { exitLanes } from "../art/pieces";
import {
  type BeltGraph,
  type BeltQueue,
  capOf,
  chosenOut,
  gapOf,
  linkBelts,
  stepBelts,
} from "../beltflow";
import { chunkOrder } from "../factory";
import type { ItemId } from "../items";
import { KINDS } from "../kinds";
import { BELT_GAP, BELT_TICKS_PER_TILE, TICK_RATE, TUNING } from "../tuning";
import type { Building, BuildingKind } from "../types";
import { isPit, type WorldView } from "../world";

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

/** One tile of the copy. `q` is changed in place, so the links stay valid. */
interface SimTile {
  q: BeltQueue;
  /** The tile's turns, as the host last said them (see `BeltTile`). */
  r?: number;
  ri?: number;
  /** Items the tile holds at most: a belt `beltCap`, a splitter `SPLITTER_SLOTS`. */
  cap: number;
  /** The least ticks between two items on the tile: a belt `BELT_GAP`, a splitter 0. */
  gap: number;
  /** The front item at the start of the last step, to see it leave. */
  front: Entry | undefined;
  /** Items that left for the next tile (or the pit) lately: their kind and the step they left in. */
  gone: [ItemId, number][];
}

const newTile = (q: BeltQueue, cap: number = TUNING.beltCap, gap: number = BELT_GAP): SimTile => ({
  q,
  cap,
  gap,
  front: undefined,
  gone: [],
});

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
  /** The lane (input port) each item inside a splitter came in by, kept as long as it is inside. */
  private readonly entryLane = new WeakMap<object, number>();
  /** The graph's link of each tile, to ask it where a splitter's items will leave. */
  private readonly linkOf = new Map<object, number>();
  /** How far (0 to 1) the frame clock is into the next step. */
  frac = 0;

  /** Forgets everything (a new round, a restored game). */
  reset(): void {
    this.tiles.clear();
    this.graph = { links: [], order: [] };
    this.dirty = true;
    this.acc = 0;
    this.lastNow = -1;
    this.frac = 0;
  }

  /** The buildings changed (a belt piece was placed or removed): the links are made again. */
  invalidate(): void {
    this.dirty = true;
  }

  /** The items of the tile at `k`, `i`, front first, or undefined when nothing is known. */
  tile(k: string, i: number): BeltQueue | undefined {
    return this.tiles.get(`${k}:${i}`)?.q;
  }

  /**
   * The lane of each item inside the splitter at `k`, `i` (front first): the input it came in by and
   * the output it will leave by. An item keeps its `from` for as long as it is inside, so when the
   * front one leaves the next one stays in its lane. `to` follows the splitter's turn and which
   * outputs lead anywhere, as the rules pick them (the item is hidden between the two).
   */
  lanes(k: string, i: number): { from: number; to: number }[] {
    const t = this.tiles.get(`${k}:${i}`);
    const n = t ? this.linkOf.get(t) : undefined;
    const link = n === undefined ? undefined : this.graph.links[n];
    if (!t || !link) return [];
    const ports = Math.max(1, link.feeders.length);
    // an item the copy did not see come in (the host's picture): the lane the other one leaves free
    const taken = new Set<number>();
    for (const e of t.q) {
      const lane = this.entryLane.get(e);
      if (lane !== undefined) taken.add(lane);
    }
    for (let s = t.q.length - 1; s >= 0; s--) {
      const e = t.q[s] as Entry;
      if (this.entryLane.has(e)) continue;
      let lane = ((t.ri ?? 0) + ports - 1) % ports;
      for (let p = 0; p < ports; p++) if (!taken.has(p)) lane = p;
      this.entryLane.set(e, lane);
      taken.add(lane);
    }
    const to = exitLanes(
      t.q.length,
      t.r ?? 0,
      link.outs.map((o) => o !== undefined),
      chosenOut(this.graph.links, n as number),
    );
    return t.q.map((e, s) => ({ from: this.entryLane.get(e) as number, to: to[s] as number }));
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

  /** A `belt` event: the host's picture of one tile, and its turns `r` and `ri` (absent: 0). */
  apply(
    k: string,
    i: number,
    q: readonly (readonly [ItemId, number])[],
    r?: number,
    ri?: number,
  ): void {
    const id = `${k}:${i}`;
    const tile = this.tiles.get(id);
    if (!tile) {
      const fresh: BeltQueue = q.map(([item, pos]) => [item, pos]);
      for (const e of fresh) this.before.set(e, e[1] - 1); // drawn as if on its way, so it never stalls
      const made = newTile(fresh);
      if (r) made.r = r;
      if (ri) made.ri = ri;
      this.tiles.set(id, made);
      this.dirty = true; // the tile is linked on the next advance
      return;
    }
    if (r) tile.r = r;
    else delete tile.r;
    if (ri) tile.ri = ri;
    else delete tile.ri;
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
      if (e[1] > ahead[1] - tile.gap) e[1] = ahead[1] - tile.gap;
    }
    local.length = 0;
    for (const e of out) if (e[1] >= 0 && local.length < tile.cap) local.push(e);
    out.length = 0;
  }

  /**
   * Moves the copy on to the frame time `now` (ms). `world` gives the buildings. `rate` is the
   * host's cheat time rate (the snapshot's): 0 stops the copy, above 1 runs it that many times as
   * fast, as the host runs its steps.
   */
  advance(now: number, world: WorldView, rate = 1): void {
    if (this.dirty) this.link(world);
    const dt = this.lastNow < 0 ? 0 : Math.min(MAX_FRAME_MS, Math.max(0, now - this.lastNow));
    this.lastNow = now;
    this.acc += dt * Math.max(0, rate);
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
    }
    stepBelts(this.graph, () => undefined); // the pit takes what reaches it
    // A splitter takes at most one item a step, at the back of its queue, by the input the rules
    // just used; the turn `ri` has moved on past it.
    for (const l of this.graph.links) {
      if (l.kind !== "splitter") continue;
      const last = l.q[l.q.length - 1];
      if (last && !this.entryLane.has(last)) {
        const ports = Math.max(1, l.feeders.length);
        this.entryLane.set(last, ((l.tile.ri ?? 0) + ports - 1) % ports);
      }
    }
    for (const t of this.tiles.values()) {
      if (t.front && t.q[0] !== t.front) t.gone.push([t.front[0], this.stepNo]);
      while (t.gone.length > 0 && this.stepNo - (t.gone[0] as [ItemId, number])[1] > LATE) {
        t.gone.shift();
      }
    }
  }

  /** Makes the tiles and their links from the belt pieces of `world`, keeping the items known. */
  private link(world: WorldView): void {
    this.dirty = false;
    const sites: {
      x: number;
      y: number;
      rot: Building["rot"];
      kind: BuildingKind;
      tile: SimTile;
    }[] = [];
    const next = new Map<string, SimTile>();
    for (const k of chunkOrder(world.chunks)) {
      const delta = world.chunks[k];
      if (!delta?.b) continue;
      for (const i of Object.keys(delta.b).sort(numeric)) {
        const b = delta.b[i] as Building;
        if (!KINDS[b.kind].piece) continue;
        const id = `${k}:${i}`;
        let tile = this.tiles.get(id);
        if (!tile) {
          // The host's page holds the real items; a guest's copy has none and waits for an event.
          const held = (KINDS[b.kind].holds === "belt" ? delta.belt : delta.split)?.[i];
          tile = newTile(
            held ? held.q.map(([item, pos]) => [item, pos]) : [],
            capOf(b.kind),
            gapOf(b.kind),
          );
          if (held?.r) tile.r = held.r;
          if (held?.ri) tile.ri = held.ri;
          for (const e of tile.q) this.before.set(e, e[1] - 1);
        }
        tile.cap = capOf(b.kind);
        tile.gap = gapOf(b.kind);
        next.set(id, tile);
        sites.push({ x: b.x, y: b.y, rot: b.rot, kind: b.kind, tile });
      }
    }
    this.tiles.clear();
    for (const [id, tile] of next) this.tiles.set(id, tile);
    this.graph = linkBelts(sites, world.settings.side, (x, y) => isPit(world, x, y));
    this.linkOf.clear();
    this.graph.links.forEach((l, n) => {
      this.linkOf.set(l.tile, n);
    });
  }
}

/**
 * How items move along belts and splitters (d159, d214): the pure core the host runs every tick and
 * a client runs to draw items gliding between the host's pictures. It depends on nothing host-only:
 * only queues, the links between tiles and a callback for what the pit does with an item.
 *
 * A belt tile holds its items front first as `[item, pos]`, `pos` being the ticks travelled on the
 * tile, 0 to `BELT_TICKS_PER_TILE`, each at least `BELT_GAP` behind the one ahead, at most `beltCap`
 * of them. An item crosses a tile in 16 ticks, exactly as fast as a belt carries a player. A
 * splitter holds up to `SPLITTER_SLOTS` items in the same shape (no gap between them: they sit
 * side by side in the two lanes) and lets each go after `NODE_TICKS`.
 *
 * Every transfer is pulled by its receiver, in one fixed order (each tile after the tiles it
 * feeds), so an item never moves twice in a tick. What a kind takes in and gives out, and by which
 * side, comes from `KINDS`.
 */
import type { ItemId } from "./items";
import { inPort, KINDS, outSource, outTile, tilesOf } from "./kinds";
import { BELT_GAP, BELT_TICKS_PER_TILE, NODE_TICKS, SPLITTER_SLOTS, TUNING } from "./tuning";
import type { BeltTile, BuildingKind, Rot } from "./types";

/** One belt tile's items, front first: `[item, ticks travelled on the tile]`. */
export type BeltQueue = [ItemId, number][];

/** Step 1 of a tick: every item moves one tick along its tile, stopping at the end or at the item ahead. */
export function advanceQueue(
  q: BeltQueue,
  end: number = BELT_TICKS_PER_TILE,
  gap: number = BELT_GAP,
): void {
  let limit = end;
  for (let i = 0; i < q.length; i++) {
    const e = q[i] as [ItemId, number];
    e[1] = Math.min(e[1] + 1, limit);
    limit = e[1] - gap;
  }
}

/** The front item has reached the end of the tile and can go on. */
export const frontAtEnd = (q: BeltQueue): boolean =>
  q.length > 0 && (q[0] as [ItemId, number])[1] >= BELT_TICKS_PER_TILE;

/**
 * A new item can be put at the start of the tile: there is a free place and (for a belt) a gap
 * behind its start.
 */
export function canEnter(
  q: BeltQueue,
  cap: number = TUNING.beltCap,
  gap: number = BELT_GAP,
): boolean {
  if (q.length >= cap) return false;
  const last = q[q.length - 1];
  return !last || last[1] >= gap;
}

/** Puts an item at the start of the tile. Call `canEnter` first. */
export function enter(q: BeltQueue, item: ItemId): void {
  q.push([item, 0]);
}

/**
 * How a kind's tile holds items: how many, how far along the tile the front item must have
 * travelled to go on (`ready`, also where items stop), and the least ticks between two of them.
 */
export const capOf = (kind: BuildingKind): number =>
  kind === "belt" ? TUNING.beltCap : SPLITTER_SLOTS;
export const readyOf = (kind: BuildingKind): number =>
  kind === "belt" ? BELT_TICKS_PER_TILE : NODE_TICKS;
export const gapOf = (kind: BuildingKind): number => (kind === "belt" ? BELT_GAP : 0);

/** The tile of this kind has room for one more item (its queue is `q`). */
export const canEnterKind = (q: BeltQueue, kind: BuildingKind): boolean =>
  canEnter(q, capOf(kind), gapOf(kind));

/** Writes a turn into a record; 0 is the default and is left out. */
function setTurn(tile: BeltTile, key: "r" | "ri", r: number): void {
  if (r === 0) delete tile[key];
  else tile[key] = r;
}

/** Where a belt piece is and what it points at, for `linkBelts`. `tile` is changed in place. */
export interface BeltSite {
  x: number;
  y: number;
  rot: Rot;
  /** `belt` or `splitter`. */
  kind: BuildingKind;
  tile: BeltTile;
}

/** What an output port leads to: another piece (by index), or the pit. */
export type Out = { node: number } | { pit: true };

/**
 * A tile for `stepBelts`: its queue and turns, who feeds each input port (`from` is the feeding tile,
 * `out` its output port that leads here) and what each output port leads to. A port with nothing
 * valid on the other side is `undefined`.
 */
export interface BeltLink {
  tile: BeltTile;
  q: BeltQueue;
  kind: BuildingKind;
  cap: number;
  ready: number;
  gap: number;
  feeders: ({ from: number; out: number } | undefined)[];
  outs: (Out | undefined)[];
}

/** The tiles joined, and the order they act in: downstream first (see `linkBelts`). */
export interface BeltGraph {
  links: BeltLink[];
  order: number[];
}

/**
 * Joins the tiles. A tile feeds the piece in front of each of its output ports when that piece
 * takes items in by the side the tile lies on (so a belt never feeds one that faces it, and a
 * splitter takes only from behind its two lanes, never by a short end). `sites` are in a fixed
 * order; the graph's `order` is each tile after every tile it feeds, so a place freed at the front
 * of a full line is used all the way back in the same tick (7.5 items/s, not 7 with a bubble
 * creeping back). Tiles in a ring, which feed each other, follow in site order.
 */
export function linkBelts(
  sites: readonly BeltSite[],
  side: number,
  isPit: (x: number, y: number) => boolean,
): BeltGraph {
  const at = (x: number, y: number): number => y * side + x;
  const inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < side && y < side;
  const byTile = new Map<number, number>();
  sites.forEach((s, n) => {
    for (const t of tilesOf(s.kind, s.x, s.y, s.rot)) byTile.set(at(t.x, t.y), n);
  });
  const links = sites.map(
    (s): BeltLink => ({
      tile: s.tile,
      q: s.tile.q,
      kind: s.kind,
      cap: capOf(s.kind),
      ready: readyOf(s.kind),
      gap: gapOf(s.kind),
      feeders: Array.from({ length: KINDS[s.kind].ins.length }, () => undefined),
      outs: Array.from({ length: KINDS[s.kind].outs.length }, () => undefined),
    }),
  );
  sites.forEach((s, n) => {
    for (let port = 0; port < KINDS[s.kind].outs.length; port++) {
      const t = outTile(s, port);
      if (!inside(t.x, t.y)) continue;
      if (isPit(t.x, t.y)) {
        (links[n] as BeltLink).outs[port] = { pit: true };
        continue;
      }
      const m = byTile.get(at(t.x, t.y));
      if (m === undefined || m === n) continue;
      const from = outSource(s, port);
      const into = inPort(sites[m] as BeltSite, from.x, from.y);
      if (into < 0) continue;
      (links[n] as BeltLink).outs[port] = { node: m };
      (links[m] as BeltLink).feeders[into] = { from: n, out: port };
    }
  });
  // Each tile after the tiles it feeds: Kahn's order from the tiles that feed no piece.
  const pending = links.map((l) => l.outs.filter((o) => o !== undefined && "node" in o).length);
  const order: number[] = [];
  for (let n = 0; n < links.length; n++) if (pending[n] === 0) order.push(n);
  for (let h = 0; h < order.length; h++) {
    for (const f of (links[order[h] as number] as BeltLink).feeders) {
      if (!f) continue;
      pending[f.from] = (pending[f.from] as number) - 1;
      if (pending[f.from] === 0) order.push(f.from);
    }
  }
  const seen = new Set(order);
  for (let n = 0; n < links.length; n++) if (!seen.has(n)) order.push(n);
  return { links, order };
}

/**
 * A source that is not a belt piece (a mine's held ore, an arm waiting at the front) on an input
 * side. `peek` is what it offers now; `take` is called when the tile took it.
 */
export interface External {
  peek(): ItemId | null | undefined;
  take(): void;
}

/** The tile has room for one more item. */
export const accepts = (l: BeltLink): boolean => canEnter(l.q, l.cap, l.gap);

/** The front item may go on. */
const isReady = (l: BeltLink): boolean =>
  l.q.length > 0 && (l.q[0] as [ItemId, number])[1] >= l.ready;

/**
 * The output port a ready item goes by: the ports in turn order (a splitter starts at its `ro`),
 * the first one that can take it now. -1 when none can. The pit always can.
 */
export function chosenOut(links: readonly BeltLink[], n: number): number {
  const l = links[n] as BeltLink;
  const ports = l.outs.length;
  const start = l.kind === "splitter" ? (l.tile.r ?? 0) % ports : 0;
  for (let k = 0; k < ports; k++) {
    const port = (start + k) % ports;
    const o = l.outs[port];
    if (!o) continue;
    if ("pit" in o || accepts(links[o.node] as BeltLink)) return port;
  }
  return -1;
}

/** Moves the output turn `ro` on after an item left by output port `port`. */
function leftBy(l: BeltLink, port: number): void {
  if (l.kind === "splitter") setTurn(l.tile, "r", (port + 1) % l.outs.length);
}

/**
 * One tick of every belt piece. (1) Every item advances. (2) Each tile in the graph's order: sends
 * its ready item into the pit when that is where it goes (the pit takes anything), then, while it
 * has room, pulls the ready item of one feeder (a belt's front at the end, a splitter's front item
 * after `NODE_TICKS`; a splitter gives only by the port it picks, so a blocked output falls back to
 * the other), trying the input ports from its turn on (a splitter's `ri`) and moving the turn past
 * the one it used. A mine or an arm on an input side is a feeder like any other (`externals`), so
 * the turns hold for every kind of feeder. An item that changes tile starts at position 0, so it
 * never moves twice a tick.
 */
export function stepBelts(
  graph: BeltGraph,
  sell: (item: ItemId) => void,
  externals?: readonly (readonly (External | undefined)[] | undefined)[],
): void {
  const { links, order } = graph;
  for (const l of links) advanceQueue(l.q, l.ready, l.gap);
  for (const n of order) {
    const l = links[n] as BeltLink;
    if (isReady(l)) {
      const port = chosenOut(links, n);
      const o = port >= 0 ? l.outs[port] : undefined;
      if (o && "pit" in o) {
        sell((l.q.shift() as [ItemId, number])[0]);
        leftBy(l, port);
      }
    }
    const ports = l.feeders.length;
    if (accepts(l)) {
      const ext = externals?.[n];
      const turn = l.kind === "splitter" ? l.tile.ri : l.tile.r;
      const start = (turn ?? 0) % ports;
      for (let k = 0; k < ports; k++) {
        const p = (start + k) % ports;
        const f = l.feeders[p];
        let entry: [ItemId, number];
        if (f) {
          const from = links[f.from] as BeltLink;
          if (!isReady(from)) continue;
          if (from.kind === "splitter" && chosenOut(links, f.from) !== f.out) continue;
          entry = from.q.shift() as [ItemId, number];
          entry[1] = 0;
          leftBy(from, f.out);
        } else {
          const offer = ext?.[p];
          const offered = offer?.peek();
          if (!offer || !offered) continue;
          entry = [offered, 0];
          offer.take();
        }
        l.q.push(entry);
        // The turn of a taker with a choice of feeders moves on; a belt with one feeder keeps none.
        const sources = l.feeders.filter(Boolean).length + (ext ? ext.filter(Boolean).length : 0);
        if (l.kind === "splitter") setTurn(l.tile, "ri", (p + 1) % ports);
        else if (l.kind === "belt" && sources > 1) setTurn(l.tile, "r", (p + 1) % ports);
        break;
      }
    }
  }
}

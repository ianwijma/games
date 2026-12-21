/**
 * How items move along belts (d159): the pure core the host runs every tick and a client runs to
 * draw items gliding between the host's pictures. It depends on nothing host-only: only queues,
 * the links between tiles and a callback for what the pit does with an item.
 *
 * A tile holds its items front first as `[item, pos]`, `pos` being the ticks travelled on the tile,
 * 0 to `BELT_TICKS_PER_TILE`, each at least `BELT_GAP` behind the one ahead, at most `beltCap` of
 * them. An item crosses a tile in 16 ticks, exactly as fast as a belt carries a player.
 */
import type { ItemId } from "./items";
import { DIRS } from "./move";
import { BELT_GAP, BELT_TICKS_PER_TILE, TUNING } from "./tuning";
import type { Rot } from "./types";

/** One belt tile's items, front first: `[item, ticks travelled on the tile]`. */
export type BeltQueue = [ItemId, number][];

/** Step 1 of a tick: every item moves one tick along its tile, stopping at the end or at the item ahead. */
export function advanceQueue(q: BeltQueue): void {
  let limit = BELT_TICKS_PER_TILE;
  for (let i = 0; i < q.length; i++) {
    const e = q[i] as [ItemId, number];
    e[1] = Math.min(e[1] + 1, limit);
    limit = e[1] - BELT_GAP;
  }
}

/** The front item has reached the end of the tile and can go on. */
export const frontAtEnd = (q: BeltQueue): boolean =>
  q.length > 0 && (q[0] as [ItemId, number])[1] >= BELT_TICKS_PER_TILE;

/** A new item can be put at the start of the tile: there is a free place and a gap behind its start. */
export function canEnter(q: BeltQueue): boolean {
  if (q.length >= TUNING.beltCap) return false;
  const last = q[q.length - 1];
  return !last || last[1] >= BELT_GAP;
}

/** Puts an item at the start of the tile. Call `canEnter` first. */
export function enter(q: BeltQueue, item: ItemId): void {
  q.push([item, 0]);
}

/** Where a belt tile is and what it points at, for `linkBelts`. */
export interface BeltSite {
  x: number;
  y: number;
  rot: Rot;
  q: BeltQueue;
}

/**
 * A tile for `stepBelts`: its queue, the tiles that feed it (in pull order) and whether it points at
 * the pit or at a chest (which may refuse what is offered).
 */
export interface BeltLink {
  q: BeltQueue;
  feeders: readonly number[];
  pit: boolean;
  chest: boolean;
}

/** The tiles joined, and the order they act in: downstream first (see `linkBelts`). */
export interface BeltGraph {
  links: BeltLink[];
  order: number[];
}

/**
 * Joins the tiles: for each, the tiles that feed it (straight behind, then left, then right, looking
 * along it, each only when it points into this tile) and whether the tile in front is the pit or a
 * chest. `sites` are in a fixed order; the graph's `order` is each tile after the one it feeds, so a place
 * freed at the front of a full line is used all the way back in the same tick (7.5 items/s, not
 * 7 with a bubble creeping back). Tiles in a ring, which feed each other, follow in site order.
 */
export function linkBelts(
  sites: readonly BeltSite[],
  side: number,
  isPit: (x: number, y: number) => boolean,
  isChest: (x: number, y: number) => boolean = () => false,
): BeltGraph {
  const at = (x: number, y: number): number => y * side + x;
  const byTile = new Map<number, number>();
  sites.forEach((s, n) => {
    byTile.set(at(s.x, s.y), n);
  });
  const feeder = (x: number, y: number, rot: Rot): number | undefined => {
    if (x < 0 || y < 0 || x >= side || y >= side) return undefined;
    const n = byTile.get(at(x, y));
    return n !== undefined && (sites[n] as BeltSite).rot === rot ? n : undefined;
  };
  const links = sites.map((s): BeltLink => {
    const [dx, dy] = DIRS[s.rot] as readonly [number, number];
    const feeders: number[] = [];
    for (const f of [
      feeder(s.x - dx, s.y - dy, s.rot),
      feeder(s.x + dy, s.y - dx, ((s.rot + 1) % 4) as Rot),
      feeder(s.x - dy, s.y + dx, ((s.rot + 3) % 4) as Rot),
    ]) {
      if (f !== undefined) feeders.push(f);
    }
    return {
      q: s.q,
      feeders,
      pit: isPit(s.x + dx, s.y + dy),
      chest: isChest(s.x + dx, s.y + dy),
    };
  });
  // Each tile feeds at most one: breadth first from the tiles that feed none, then the ones that feed them.
  const feeds = new Set<number>();
  for (const l of links) for (const f of l.feeders) feeds.add(f);
  const order: number[] = [];
  const seen = new Set<number>();
  for (let n = 0; n < links.length; n++) if (!feeds.has(n)) order.push(n);
  for (let h = 0; h < order.length; h++) {
    const n = order[h] as number;
    seen.add(n);
    for (const f of (links[n] as BeltLink).feeders) order.push(f);
  }
  for (let n = 0; n < links.length; n++) if (!seen.has(n)) order.push(n);
  return { links, order };
}

/**
 * One tick of every belt. (1) Every item advances. (2) Each tile in the graph's order: sells its
 * front item into the pit when it points there and the front is at the end (or offers it to the
 * chest it points at: `offer(n, item)` says whether the chest took it, and when it did not the
 * item waits at the end like one before a full pit), then pulls the front item of each feeder that
 * has one at its end, while it can take one; `after(n)` then lets the host put a mine's output on
 * tile `n`. An item that changes tile starts at position 0, so it never moves twice a tick.
 */
export function stepBelts(
  graph: BeltGraph,
  sell: (item: ItemId) => void,
  after?: (n: number) => void,
  offer?: (n: number, item: ItemId) => boolean,
): void {
  const { links, order } = graph;
  for (const l of links) advanceQueue(l.q);
  for (const n of order) {
    const l = links[n] as BeltLink;
    if (l.pit && frontAtEnd(l.q)) {
      sell((l.q.shift() as [ItemId, number])[0]);
    } else if (l.chest && frontAtEnd(l.q)) {
      if (offer?.(n, (l.q[0] as [ItemId, number])[0])) l.q.shift();
    }
    for (const f of l.feeders) {
      const from = (links[f] as BeltLink).q;
      if (!frontAtEnd(from) || !canEnter(l.q)) continue;
      const moved = from.shift() as [ItemId, number];
      moved[1] = 0;
      l.q.push(moved);
    }
    after?.(n);
  }
}

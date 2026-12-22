/**
 * A seat's area without the runtime, for tests: the rig's head and world on one side, a guest cache
 * on the other, and every piece goes through JSON as it would on the wire. `step` is one save tick
 * of the seat: the worker's `area`, the pieces into the cache, the cache's news back as the ack.
 */
import { createRig, type Rig } from "../testing";
import type { Config, Controls } from "../types";
import {
  type AreaCache,
  applyArea,
  areaNews,
  createAreaCache,
  noteCentre,
  resetArea,
} from "./guest";
import { area, areaAck, areaReset } from "./host";
import type { Json } from "./wire";

export const VIEW_PHONE: Controls = { x: 0, y: 0, vw: 32, vh: 32 };
export const VIEW_DESKTOP: Controls = { x: 0, y: 0, vw: 96, vh: 96 };

export interface Link {
  rig: Rig;
  seat: number;
  id: string;
  cache: AreaCache;
  /** One save tick: returns the pieces the seat was sent (as JSON). */
  step(budget?: number, controls?: Controls | null): Json[];
  /** A page reload: a new cache, a new stream. */
  reload(): void;
  /** A reconnect: the stream restarts, the cache stays. */
  reconnect(): void;
}

export function link(rig: Rig, seat: number): Link {
  const id = rig.ids[seat] as string;
  const l: Link = {
    rig,
    seat,
    id,
    cache: createAreaCache(),
    step(budget = 1e9, controls = VIEW_PHONE) {
      rig.world.area.stamp += 1;
      const sent = area(rig.world, rig.head, id, controls, budget);
      const pieces = JSON.parse(JSON.stringify(sent)) as Json[];
      // The page's `predict` tells the cache where the player stands every frame.
      const p = rig.head.players[id];
      if (p) noteCentre(l.cache, p.x, p.y);
      for (const piece of pieces) applyArea(l.cache, piece);
      areaAck(rig.world, id, JSON.parse(JSON.stringify(areaNews(l.cache))));
      return pieces;
    },
    reload() {
      l.cache = createAreaCache();
      areaReset(rig.world, id);
    },
    reconnect() {
      resetArea(l.cache);
      areaReset(rig.world, id);
    },
  };
  return l;
}

/**
 * A small test map for tests that need no room: a seat's first save ticks build the overview of
 * the whole map (a tile generator call per cell), about 0.6 s a test at 512 tiles and a sixteenth
 * of that at 128. A view of 9 x 9 chunks or more does not fit in it.
 */
export const SMALL_SIDE = 128;

/** A rig of `players` seats on a map of `side` tiles (`SMALL_SIDE` unless said). */
export function rigOf(players: number, side = SMALL_SIDE, config: Config = {}): Rig {
  return createRig(players, { seed: 5, config: { side, ...config } });
}

/** The kinds of the pieces, in order. */
export const kindsOf = (pieces: readonly Json[]): string[] =>
  pieces.map((p) => (p as { k: string }).k);

/** The chunk keys of the chunk pieces, in order, each once. */
export function chunkKeys(pieces: readonly Json[]): string[] {
  const out: string[] = [];
  for (const p of pieces) {
    const d = p as { k: string; key: string };
    if (d.k === "ch" && !out.includes(d.key)) out.push(d.key);
  }
  return out;
}

/** The chunk (cx, cy) under a seat's character. */
export function centreOf(rig: Rig, seat: number): { cx: number; cy: number } {
  const p = rig.head.players[rig.ids[seat] as string];
  return { cx: Math.floor((p?.x ?? 0) / 16), cy: Math.floor((p?.y ?? 0) / 16) };
}

/**
 * Every building kind in one table (spec 1C, "Splitter and combiner"): its size, whether it blocks
 * walking, which sides take items in and give items out, and which record of a chunk holds its
 * state. No other code names a side or tests for a kind to know a size: it reads this table. A tier 2
 * splitter or combiner is one more row.
 *
 * Pure: depends on nothing but types.
 */
import type { Building, BuildingKind, ChunkDelta, Rot } from "./types";

/** The unit step of each rotation, in the order of `Rot`: +x, +y, -x, -y. */
export const DIRS: readonly (readonly [number, number])[] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

/** A side of a building, seen along its flow direction (`rot`). */
export type Side = "front" | "back" | "left" | "right";

/** The chunk record that holds a kind's state. */
export type HoldsMap = "belt" | "split" | "mine" | "chest" | "arm";

export interface KindInfo {
  /** Tiles on a side: 1 or 2 (a 2 x 2 has its top corner as origin). */
  size: 1 | 2;
  /** Players cannot walk through it. */
  blocks: boolean;
  /** The sides items come in by, in the order a taker tries them. */
  ins: readonly Side[];
  /** The sides items go out by, in the order of a turn index. */
  outs: readonly Side[];
  /** The chunk record that holds its state. */
  holds: HoldsMap;
  /** A belt piece: belts, splitters and combiners run in the belt graph and pass items on. */
  piece?: true;
  /** A building with an inventory: arms (and machine outputs onto a chest) put items in, arms take them out. */
  inventory?: true;
  /** Has an output of its own (`outputValid` applies): the mine now, every future machine, the arm. */
  machine?: true;
}

export const KINDS: Record<BuildingKind, KindInfo> = {
  belt: {
    size: 1,
    blocks: false,
    ins: ["back", "left", "right"],
    outs: ["front"],
    holds: "belt",
    piece: true,
  },
  splitter: {
    size: 1,
    blocks: false,
    ins: ["back"],
    outs: ["left", "right"],
    holds: "split",
    piece: true,
  },
  combiner: {
    size: 1,
    blocks: false,
    ins: ["left", "right"],
    outs: ["front"],
    holds: "split",
    piece: true,
  },
  mine: { size: 2, blocks: true, ins: [], outs: ["front"], holds: "mine", machine: true },
  arm: { size: 1, blocks: true, ins: ["back"], outs: ["front"], holds: "arm", machine: true },
  chest: {
    size: 1,
    blocks: false,
    ins: ["front", "back", "left", "right"],
    outs: [],
    holds: "chest",
    inventory: true,
  },
};

/** The kind names, in table order. */
export const KIND_IDS = Object.keys(KINDS) as BuildingKind[];

/** Every chunk record a building can have, for clearing them all. */
export const HOLD_MAPS: readonly HoldsMap[] = ["belt", "split", "mine", "chest", "arm"];

export const isKind = (v: unknown): v is BuildingKind =>
  typeof v === "string" && Object.hasOwn(KINDS, v);

/** How many quarter turns clockwise (as `Rot` counts) from the front each side lies. */
const SIDE_TURNS: Record<Side, number> = { front: 0, right: 1, back: 2, left: 3 };

/** The direction a side faces: `front` is `DIRS[rot]`, `left` is `(dy, -dx)`, `right` its mirror. */
export const sideRot = (rot: Rot, side: Side): Rot => ((rot + SIDE_TURNS[side]) % 4) as Rot;

/** The tile in front of a 2 x 2 (a mine's output): the corner beside its far edge (spec 1B "Mine output tile"). */
export function outputTile(b: Pick<Building, "x" | "y" | "rot"> & Partial<Building>): {
  x: number;
  y: number;
} {
  switch (b.rot) {
    case 0:
      return { x: b.x + 2, y: b.y };
    case 1:
      return { x: b.x + 1, y: b.y + 2 };
    case 2:
      return { x: b.x - 1, y: b.y + 1 };
    default:
      return { x: b.x, y: b.y - 1 };
  }
}

/** The neighbouring tile a side of a building opens onto. */
export function sideTile(
  b: Pick<Building, "kind" | "x" | "y" | "rot">,
  side: Side,
): { x: number; y: number } {
  const rot = sideRot(b.rot, side);
  if (KINDS[b.kind].size === 2) return outputTile({ x: b.x, y: b.y, rot });
  const [dx, dy] = DIRS[rot] as readonly [number, number];
  return { x: b.x + dx, y: b.y + dy };
}

/**
 * Where an item pushed out by `side` comes from, as the receiver sees it: the tile of the building
 * that touches the neighbour (a mine's own tile next to its output, not its corner).
 */
export function sourceTile(
  b: Pick<Building, "kind" | "x" | "y" | "rot">,
  side: Side,
): { x: number; y: number } {
  const to = sideTile(b, side);
  const [dx, dy] = DIRS[sideRot(b.rot, side)] as readonly [number, number];
  return { x: to.x - dx, y: to.y - dy };
}

/**
 * The input port (index into `ins`) of `b` that the tile (x, y) lies on, or -1: an item may enter
 * `b` from a neighbouring tile only by one of its input sides.
 */
export function inPort(
  b: Pick<Building, "kind" | "x" | "y" | "rot">,
  x: number,
  y: number,
): number {
  const ins = KINDS[b.kind].ins;
  for (let p = 0; p < ins.length; p++) {
    const t = sideTile(b, ins[p] as Side);
    if (t.x === x && t.y === y) return p;
  }
  return -1;
}

/** The delta record of a building's state, or undefined. */
export function recordOf(
  delta: ChunkDelta | undefined,
  kind: BuildingKind,
): Record<string, unknown> | undefined {
  return delta?.[KINDS[kind].holds] as Record<string, unknown> | undefined;
}

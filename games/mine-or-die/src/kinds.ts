/**
 * Every building kind in one table (spec 1C, "Splitter, 1x2"): its size, whether it blocks
 * walking, which sides take items in and give items out, and which record of a chunk holds its
 * state. No other code names a side or tests for a kind to know a size: it reads this table. The
 * splitter has no settings (d216).
 *
 * Pure: depends on nothing but types.
 */
import { TUNING } from "./tuning";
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
export type HoldsMap = "belt" | "split" | "mine" | "chest" | "arm" | "machine";

/** What a smelter or crafter does (3A): the recipes it makes, its input slots, whether it burns fuel, its speed. */
export interface Works {
  makes: "smelter" | "crafter";
  inputs: 1 | 2 | 3;
  fuel?: true;
  speed: number;
}

export interface KindInfo {
  /** Tiles on a side: 1, 2 or 3 (a 2 x 2 or 3 x 3 has its top corner as origin). */
  size: 1 | 2 | 3;
  /**
   * Lanes of a piece 1 deep and `lanes` wide: lane 0 is the anchor tile, each next lane lies one
   * tile further to the right (seen along `rot`). Ports are listed lane by lane: port `p` of `ins`
   * or `outs` sits on lane `p % lanes`. Absent: 1 (a single tile).
   */
  lanes?: number;
  /** Players cannot walk through it. */
  blocks: boolean;
  /** The sides items come in by, in the order a taker tries them (see `lanes`). */
  ins: readonly Side[];
  /** The sides items go out by, in the order of a turn index (see `lanes`). */
  outs: readonly Side[];
  /** The chunk record that holds its state. */
  holds: HoldsMap;
  /** A belt piece: belts and splitters run in the belt graph and pass items on. */
  piece?: true;
  /** A building with an inventory: arms (and machine outputs onto a chest) put items in, arms take them out. */
  inventory?: true;
  /** Has an output of its own that it pushes (`outputValid` applies): the mine and the arm. */
  pushes?: true;
  /**
   * A smelter or crafter: slots and a recipe (`MachineState`), no belt ports (`ins` and `outs` are
   * empty), an arm puts items in and takes the output out. Hand actions work on it too.
   */
  works?: Works;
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
  // 1 deep, 2 wide: two lanes, each with its input behind it and its output in front; nothing
  // through the short ends.
  splitter: {
    size: 1,
    lanes: 2,
    blocks: false,
    ins: ["back", "back"],
    outs: ["front", "front"],
    holds: "split",
    piece: true,
  },
  mine: { size: 2, blocks: true, ins: [], outs: ["front"], holds: "mine", pushes: true },
  arm: { size: 1, blocks: true, ins: ["back"], outs: ["front"], holds: "arm", pushes: true },
  smelter: {
    size: 2,
    blocks: true,
    ins: [],
    outs: [],
    holds: "machine",
    works: { makes: "smelter", inputs: 1, fuel: true, speed: TUNING.smelterSpeed },
  },
  "crafter-1": {
    size: 3,
    blocks: true,
    ins: [],
    outs: [],
    holds: "machine",
    works: { makes: "crafter", inputs: 1, speed: TUNING.crafterSpeed[0] },
  },
  "crafter-2": {
    size: 3,
    blocks: true,
    ins: [],
    outs: [],
    holds: "machine",
    works: { makes: "crafter", inputs: 2, speed: TUNING.crafterSpeed[1] },
  },
  "crafter-3": {
    size: 3,
    blocks: true,
    ins: [],
    outs: [],
    holds: "machine",
    works: { makes: "crafter", inputs: 3, speed: TUNING.crafterSpeed[2] },
  },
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
export const HOLD_MAPS: readonly HoldsMap[] = ["belt", "split", "mine", "chest", "arm", "machine"];

export const isKind = (v: unknown): v is BuildingKind =>
  typeof v === "string" && Object.hasOwn(KINDS, v);

/** How many quarter turns clockwise (as `Rot` counts) from the front each side lies. */
const SIDE_TURNS: Record<Side, number> = { front: 0, right: 1, back: 2, left: 3 };

/** The direction a side faces: `front` is `DIRS[rot]`, `left` is `(dy, -dx)`, `right` its mirror. */
export const sideRot = (rot: Rot, side: Side): Rot => ((rot + SIDE_TURNS[side]) % 4) as Rot;

/** The lanes of a kind (1 for a single tile). */
export const lanesOf = (kind: BuildingKind): number => KINDS[kind].lanes ?? 1;

/** The lane a port sits on: ports are listed lane by lane. */
export const laneOfPort = (kind: BuildingKind, port: number): number => port % lanesOf(kind);

/** The tile of a lane: lane 0 is the anchor, each next one a tile further to the right. */
export function laneTile(
  b: Pick<Building, "kind" | "x" | "y" | "rot">,
  lane: number,
): { x: number; y: number } {
  if (lane === 0) return { x: b.x, y: b.y };
  const [dx, dy] = DIRS[sideRot(b.rot, "right")] as readonly [number, number];
  return { x: b.x + dx * lane, y: b.y + dy * lane };
}

/** The tiles a building covers at anchor (x, y) turned `rot`: a 2 x 2 has four, a 3 x 3 nine (row by row), a lane piece one per lane. */
export function tilesOf(
  kind: BuildingKind,
  x: number,
  y: number,
  rot: Rot,
): { x: number; y: number }[] {
  const lanes = lanesOf(kind);
  if (lanes > 1) {
    return Array.from({ length: lanes }, (_, lane) => laneTile({ kind, x, y, rot }, lane));
  }
  const size = KINDS[kind].size;
  const tiles: { x: number; y: number }[] = [];
  for (let dy = 0; dy < size; dy++) {
    for (let dx = 0; dx < size; dx++) tiles.push({ x: x + dx, y: y + dy });
  }
  return tiles;
}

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

/** The neighbouring tile a side of a building (of one lane of it) opens onto. */
export function sideTile(
  b: Pick<Building, "kind" | "x" | "y" | "rot">,
  side: Side,
  lane = 0,
): { x: number; y: number } {
  const rot = sideRot(b.rot, side);
  if (KINDS[b.kind].size === 2) return outputTile({ x: b.x, y: b.y, rot });
  const at = laneTile(b, lane);
  const [dx, dy] = DIRS[rot] as readonly [number, number];
  return { x: at.x + dx, y: at.y + dy };
}

/**
 * Where an item pushed out by `side` (of `lane`) comes from, as the receiver sees it: the tile of
 * the building that touches the neighbour (a mine's own tile next to its output, not its corner;
 * a splitter's lane tile, not its anchor).
 */
export function sourceTile(
  b: Pick<Building, "kind" | "x" | "y" | "rot">,
  side: Side,
  lane = 0,
): { x: number; y: number } {
  const to = sideTile(b, side, lane);
  const [dx, dy] = DIRS[sideRot(b.rot, side)] as readonly [number, number];
  return { x: to.x - dx, y: to.y - dy };
}

/** The tile an input port (index into `ins`) of `b` takes items from. */
export const inTile = (
  b: Pick<Building, "kind" | "x" | "y" | "rot">,
  port: number,
): { x: number; y: number } =>
  sideTile(b, KINDS[b.kind].ins[port] as Side, laneOfPort(b.kind, port));

/** The tile an output port (index into `outs`) of `b` gives items to. */
export const outTile = (
  b: Pick<Building, "kind" | "x" | "y" | "rot">,
  port: number,
): { x: number; y: number } =>
  sideTile(b, KINDS[b.kind].outs[port] as Side, laneOfPort(b.kind, port));

/** The tile of `b` an output port gives from (see `sourceTile`). */
export const outSource = (
  b: Pick<Building, "kind" | "x" | "y" | "rot">,
  port: number,
): { x: number; y: number } =>
  sourceTile(b, KINDS[b.kind].outs[port] as Side, laneOfPort(b.kind, port));

/**
 * The input port (index into `ins`) of `b` that the tile (x, y) lies on, or -1: an item may enter
 * `b` from a neighbouring tile only by one of its input sides (never by a short end).
 */
export function inPort(
  b: Pick<Building, "kind" | "x" | "y" | "rot">,
  x: number,
  y: number,
): number {
  const ins = KINDS[b.kind].ins;
  for (let p = 0; p < ins.length; p++) {
    const t = inTile(b, p);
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

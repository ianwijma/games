/**
 * Map data format (plan S1). A board is plain data: the playable outline, solid wall rectangles,
 * named towns, loot spots, candidate drop-in paths and the two marked far corners. Units are token
 * widths; x grows right, y grows down.
 */
import type { Point } from "@games/realtime";
import type { MapId } from "./types";

/** What a wall looks like. Only for drawing; all kinds are solid. */
export type WallKind = "building" | "crate" | "lowwall" | "hedge";

/** Axis-aligned wall, top-left corner and size. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Drawing style; missing means "building". */
  kind?: WallKind;
}

export interface Town {
  name: string;
  x: number;
  y: number;
  /** Rough radius, for labels and minimap. */
  r: number;
}

/** A straight glide across the board. */
export interface DropPath {
  from: Point;
  to: Point;
}

export interface MapData {
  id: MapId;
  /** Bounding box; the outline lies inside `[0, width] x [0, height]`. */
  width: number;
  height: number;
  /** Polygon of the playable area (the odd board shape). Tokens and bullets stay inside. */
  outline: [number, number][];
  walls: Rect[];
  towns: Town[];
  lootSpots: Point[];
  dropPaths: DropPath[];
  /** The two marked far corners (walking between them is the board's size check, A3). */
  corners: [Point, Point];
}

/** A modest 60 x 60 map with a cut corner and a few walls, for tests and as a fallback. */
export const testMap: MapData = {
  id: "test",
  width: 60,
  height: 60,
  outline: [
    [0, 0],
    [60, 0],
    [60, 45],
    [45, 60],
    [0, 60],
  ],
  walls: [
    { x: 20, y: 20, w: 10, h: 4 },
    { x: 40, y: 10, w: 2, h: 20 },
    { x: 10, y: 40, w: 15, h: 2 },
  ],
  towns: [
    { name: "Felt Corner", x: 15, y: 15, r: 10 },
    { name: "Dice Bay", x: 45, y: 40, r: 10 },
  ],
  lootSpots: [
    { x: 5, y: 5 },
    { x: 12, y: 8 },
    { x: 18, y: 14 },
    { x: 33, y: 8 },
    { x: 35, y: 18 },
    { x: 45, y: 6 },
    { x: 50, y: 20 },
    { x: 8, y: 30 },
    { x: 30, y: 33 },
    { x: 45, y: 36 },
    { x: 52, y: 44 },
    { x: 20, y: 52 },
    { x: 35, y: 48 },
    { x: 6, y: 52 },
  ],
  dropPaths: [
    { from: { x: 2, y: 2 }, to: { x: 58, y: 40 } },
    { from: { x: 58, y: 2 }, to: { x: 5, y: 55 } },
  ],
  corners: [
    { x: 3, y: 3 },
    { x: 57, y: 42 },
  ],
};

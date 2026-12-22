/**
 * The minimap and the full-screen overview (spec 2C, "Minimap", d124, d145): what the overview grid
 * looks like and where a player or the view is on it. Pure: no canvas, no clock, no random. The
 * grid is one character per cell (`OVERVIEW_ALPHABET`): the terrain class 0 to 4, plus 8 when a
 * building stands in the cell.
 */
import { cellTiles, DOT, OVERVIEW_ALPHABET } from "../overview/geometry";
import { toTile, type View } from "./geometry";

/** Terrain class colours (ground, trees, rock, ore, water): dark and quiet, the dots stand out. */
export const CLASS_RGB: readonly (readonly [number, number, number])[] = [
  [62, 55, 48], // ground
  [48, 104, 62], // trees
  [118, 122, 130], // rock
  [214, 150, 52], // ore
  [54, 104, 176], // water
];

/** A cell with a building in it: one light dot colour, over any terrain. */
export const DOT_RGB: readonly [number, number, number] = [255, 244, 200];

/** The cell's value (0 to 31); a character outside the alphabet reads as ground. */
export function cellValue(ch: string | undefined): number {
  const at = ch === undefined ? -1 : OVERVIEW_ALPHABET.indexOf(ch);
  return Math.max(at, 0);
}

/** True when the cell holds a building dot. */
export const hasBuilding = (ch: string | undefined): boolean => cellValue(ch) >= DOT;

/** The terrain class of a cell (0 to 4). */
export const cellClassOf = (ch: string | undefined): number => cellValue(ch) & 7;

/** Cells with a building dot in a grid. */
export function buildingCells(grid: string): number {
  let n = 0;
  for (let i = 0; i < grid.length; i++) if (hasBuilding(grid[i])) n++;
  return n;
}

/** The grid as `width` x `width` RGBA pixels, one pixel a cell: what the canvases scale up. */
export function paintOverview(grid: string, width: number): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(width * width * 4);
  for (let i = 0; i < width * width; i++) {
    const v = cellValue(grid[i]);
    const [r, g, b] = v >= DOT ? DOT_RGB : (CLASS_RGB[v & 7] ?? CLASS_RGB[0] ?? DOT_RGB);
    out[i * 4] = r;
    out[i * 4 + 1] = g;
    out[i * 4 + 2] = b;
    out[i * 4 + 3] = 255;
  }
  return out;
}

/** A player on the map, in tile units. */
export interface MinimapPlayer {
  x: number;
  y: number;
  colour: string;
  me: boolean;
}

/** What the board hands the minimap every frame (a ref, so the board does not re-render). */
export interface MinimapLive {
  side: number;
  players: MinimapPlayer[];
  /** The corners of the world view on the ground, in tile units; empty before the first frame. */
  view: { x: number; y: number }[];
}

export const emptyLive = (): MinimapLive => ({ side: 0, players: [], view: [] });

/** Cells a side of the grid for a map side: the same number the owner built it with. */
export const cellsAcross = (side: number): number => Math.ceil(side / cellTiles(side));

/**
 * A tile position as a point on a map drawn `px` wide: the position in cells (tile / cell size),
 * times the px of one cell. A map that does not fill its last cell still lines up.
 */
export function mapPoint(
  tx: number,
  ty: number,
  side: number,
  px: number,
  width: number,
): { x: number; y: number } {
  if (side <= 0 || width <= 0) return { x: 0, y: 0 };
  const cell = cellTiles(side);
  const per = px / width;
  return { x: (tx / cell) * per, y: (ty / cell) * per };
}

/** The ground corners of the world view: top left, top right, bottom right, bottom left. */
export function viewCorners(view: View): { x: number; y: number }[] {
  return [
    toTile(view, 0, 0),
    toTile(view, view.w, 0),
    toTile(view, view.w, view.h),
    toTile(view, 0, view.h),
  ];
}

// -- pan and zoom of the full-screen overview ---------------------------------------------------

/** The overview's pan and zoom: the map is drawn `fit * scale` px wide with its corner at (ox, oy). */
export interface MapView {
  scale: number;
  ox: number;
  oy: number;
}

export const SCALE_MIN = 1;
export const SCALE_MAX = 32;

/** The px a map side is drawn at scale 1: the shorter side of the box, so the whole map shows. */
export const fitSize = (boxW: number, boxH: number): number => Math.max(1, Math.min(boxW, boxH));

/**
 * Keeps the map in the box: a map smaller than the box is centred; a larger one cannot be dragged
 * past its own edges.
 */
export function clampView(v: MapView, boxW: number, boxH: number): MapView {
  const scale = Math.min(SCALE_MAX, Math.max(SCALE_MIN, v.scale));
  const px = fitSize(boxW, boxH) * scale;
  const axis = (o: number, box: number): number =>
    px <= box ? (box - px) / 2 : Math.min(0, Math.max(box - px, o));
  return { scale, ox: axis(v.ox, boxW), oy: axis(v.oy, boxH) };
}

/** The first view: the whole map, centred. */
export const startView = (boxW: number, boxH: number): MapView =>
  clampView({ scale: SCALE_MIN, ox: 0, oy: 0 }, boxW, boxH);

/** Zooms by `factor`, keeping the map point under (px, py) where it is. */
export function zoomAt(
  v: MapView,
  factor: number,
  px: number,
  py: number,
  boxW: number,
  boxH: number,
): MapView {
  const scale = Math.min(SCALE_MAX, Math.max(SCALE_MIN, v.scale * factor));
  const k = scale / v.scale;
  return clampView({ scale, ox: px - (px - v.ox) * k, oy: py - (py - v.oy) * k }, boxW, boxH);
}

/** Moves the map by (dx, dy) px. */
export const panBy = (v: MapView, dx: number, dy: number, boxW: number, boxH: number): MapView =>
  clampView({ ...v, ox: v.ox + dx, oy: v.oy + dy }, boxW, boxH);

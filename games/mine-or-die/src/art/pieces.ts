/**
 * The splitter (spec 1C "Splitter, 1x2" and "Splitter: building, art"): one belt piece, 1 tile deep
 * and 2 wide, in the factory's iron, flat like a belt so items ride over it. THIS IS A PLACEHOLDER:
 * a plate over both tiles, a bold arrow per lane and a dark notch where each lane's input and
 * output open. A designer draws the final art; everything the art needs is exported here and read
 * from `KINDS`, so it can never disagree with the rules:
 *
 *  - `splitterLayout(rot)`: the tiles it covers and, per lane, the lane's own tile, the tile its
 *    input comes from and the tile its output goes to (offsets from the anchor tile),
 *  - `insideItems(q)`: the items inside (`SplitterItem`: item, lane, progress 0 to 1 along it).
 *
 * Every drawing sits in tile space with the anchor tile's north corner at the origin, like the belt.
 */
import type { ItemId } from "../items";
import { inTile, KINDS, lanesOf, laneTile, outTile, sideRot, tilesOf } from "../kinds";
import { NODE_TICKS } from "../tuning";
import type { Rot } from "../types";
import { box, type Ctx, circle, darken, LC, P, type Pt, poly } from "./draw";

const DIR: readonly (readonly [number, number])[] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

/** Height of the plate's top above the ground: level with a belt's surface, so items ride across. */
export const NODE_TOP = 6;

/** The plate colour: cool steel. */
export const SPLITTER_COLOUR = "#5f6a78";

/** The arrow's orange, the mine's chevron yellow-orange made bolder. */
const ARROW = "#ff9a2e";

/** An offset from the anchor tile, in tiles. */
export interface TileOffset {
  dx: number;
  dy: number;
}

/** One lane: its own tile, the tile its input comes from and the tile its output goes to. */
export interface SplitterLane {
  tile: TileOffset;
  in: TileOffset;
  out: TileOffset;
}

/** What the art of a splitter turned `rot` has to fit. */
export interface SplitterLayout {
  rot: Rot;
  /** The direction of flow, a unit step `[dx, dy]`. */
  flow: readonly [number, number];
  /** The tiles it covers, the anchor first. */
  tiles: TileOffset[];
  /** One per lane, lane 0 on the anchor. */
  lanes: SplitterLane[];
}

/** The footprint and the lanes of a splitter facing `rot`, as offsets from its anchor tile. */
export function splitterLayout(rot: Rot): SplitterLayout {
  const at = { kind: "splitter", x: 0, y: 0, rot } as const;
  const off = (t: { x: number; y: number }): TileOffset => ({ dx: t.x, dy: t.y });
  return {
    rot,
    flow: DIR[rot] as readonly [number, number],
    tiles: tilesOf("splitter", 0, 0, rot).map(off),
    lanes: Array.from({ length: lanesOf("splitter") }, (_, lane) => ({
      tile: off(laneTile(at, lane)),
      // Ports are listed lane by lane: port `lane` is that lane's input and output.
      in: off(inTile(at, lane)),
      out: off(outTile(at, lane)),
    })),
  };
}

/** An item inside a splitter: which lane it is drawn in and how far along it has got (0 to 1). */
export interface SplitterItem {
  item: ItemId;
  lane: number;
  progress: number;
}

/**
 * The items inside a splitter (`BeltTile.q`, front first). The front item is drawn in lane 0 and the
 * next in lane 1: the rules keep one queue, not a lane per item. `progress` is the share of
 * `NODE_TICKS` it has been inside.
 */
export function insideItems(q: readonly (readonly [ItemId, number])[]): SplitterItem[] {
  return q.map(([item, pos], n) => ({
    item,
    lane: n % lanesOf("splitter"),
    progress: Math.max(0, Math.min(1, pos / NODE_TICKS)),
  }));
}

/**
 * A bold arrow lying on the plate, centred on (cx, cy), pointing along `d`: a fat shaft and a wide
 * head with a dark outline, so it reads on the plate at zoom 1.
 */
export function drawFlatArrow(
  c: Ctx,
  cx: number,
  cy: number,
  d: readonly [number, number],
  z: number,
  size = 1,
): void {
  const n: readonly [number, number] = [-d[1], d[0]];
  const at = (t: number, s: number): Pt =>
    P(cx + (d[0] * t + n[0] * s) * size, cy + (d[1] * t + n[1] * s) * size, z);
  const shape = [
    at(-0.34, 0.13),
    at(-0.02, 0.13),
    at(-0.02, 0.32),
    at(0.4, 0),
    at(-0.02, -0.32),
    at(-0.02, -0.13),
    at(-0.34, -0.13),
  ];
  poly(c, shape, { fill: ARROW, stroke: LC, width: 2.6, join: "round" });
}

/** A port notch: a dark slot cut into the plate's edge, on the lane tile (tx, ty) towards `d`. */
function drawNotch(c: Ctx, tx: number, ty: number, d: readonly [number, number]): void {
  const n: readonly [number, number] = [-d[1], d[0]];
  const edge = 0.5 - 0.08; // the plate's edge from the tile's centre
  const at = (t: number, s: number): Pt =>
    P(tx + 0.5 + d[0] * t + n[0] * s, ty + 0.5 + d[1] * t + n[1] * s, NODE_TOP);
  poly(c, [at(edge, 0.17), at(edge - 0.17, 0.12), at(edge - 0.17, -0.12), at(edge, -0.17)], {
    fill: "#0a0908",
    stroke: "#d8d2c6",
    width: 1.4,
    join: "round",
  });
}

/** The placeholder splitter facing `rot`: one plate over both tiles, an arrow and two notches per lane. */
export function drawSplitter(c: Ctx, rot: number): void {
  const r = (((rot % 4) + 4) % 4) as Rot;
  const layout = splitterLayout(r);
  const xs = layout.tiles.map((t) => t.dx);
  const ys = layout.tiles.map((t) => t.dy);
  const x0 = Math.min(...xs);
  const y0 = Math.min(...ys);
  const w = Math.max(...xs) - x0 + 1;
  const d = Math.max(...ys) - y0 + 1;
  // the dark bed, slightly bigger than the plate
  const [xa, ya, xb, yb] = [x0 + 0.03, y0 + 0.03, x0 + w - 0.03, y0 + d - 0.03];
  poly(c, [P(xa, ya), P(xb, ya), P(xb, yb), P(xa, yb)], {
    fill: "#1a1816",
    stroke: LC,
    width: 2.4,
    join: "round",
  });
  box(c, x0 + 0.08, y0 + 0.08, w - 0.16, d - 0.16, NODE_TOP, SPLITTER_COLOUR);
  const rim = darken(SPLITTER_COLOUR, 0.6);
  for (const t of layout.tiles) {
    const q = P(t.dx + 0.5, t.dy + 0.5, NODE_TOP);
    circle(c, q[0], q[1], 1.3, { fill: rim });
  }
  const info = KINDS.splitter;
  layout.lanes.forEach((lane, i) => {
    const cx = lane.tile.dx;
    const cy = lane.tile.dy;
    drawNotch(c, cx, cy, DIR[sideRot(r, info.ins[i] ?? "back")] as readonly [number, number]);
    drawNotch(c, cx, cy, DIR[sideRot(r, info.outs[i] ?? "front")] as readonly [number, number]);
    drawFlatArrow(c, cx + 0.5, cy + 0.5, layout.flow, NODE_TOP);
  });
}

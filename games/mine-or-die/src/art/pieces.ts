/**
 * The splitter (spec 1C "Splitter, 1x2" and "Splitter: building, art", d216): a steel housing, taller
 * than a belt and about as tall as the chest, standing on its 1 x 2 footprint. A machine the items
 * go into and come out of: an opening on the back long side for each input belt, one on the front
 * long side for each output belt, and on its top a dark channel per lane with orange chevrons from
 * the back to the front.
 *
 * It is drawn as one bay per lane tile (`drawSplitterBay`), two bays side by side that share a
 * lid and a wall, so the depth sorting of the renderer treats each like a 1 x 1 building (a chest):
 * the items on the belts beside it and the players walking round it come out in the right order.
 * What the art needs from the rules is exported here and read from `KINDS`, so it can never
 * disagree with them:
 *
 *  - `splitterLayout(rot)`: the tiles it covers and, per lane, the lane's own tile, the tile its
 *    input comes from and the tile its output goes to (offsets from the anchor tile),
 *  - `insideItems(q, lanes)`, `insideSpot(rot, e)`: the items inside, each in its own lane, and
 *    where each is drawn.
 *
 * Every drawing sits in the tile space of the tile it is drawn on, that tile's north corner at the
 * origin, like the belt.
 */
import type { ItemId } from "../items";
import { inTile, lanesOf, laneTile, outTile, tilesOf } from "../kinds";
import { NODE_TICKS } from "../tuning";
import type { Rot } from "../types";
import { type Ctx, circle, darken, LC, lighten, OL, P, type Pt, poly, polyline } from "./draw";
import { drawShadow } from "./factory";

const DIR: readonly (readonly [number, number])[] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

/** The height of the surface an item rides on, px: a belt's top. Items inside ride at the same height. */
export const ITEM_Z = 5;

/** The housing's steel. */
export const SPLITTER_COLOUR = "#5f6a78";

/** The housing's height, px (the chest stands 27). */
export const SPLITTER_TOP = 31;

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

/**
 * An item inside a splitter. `from` is the lane it came in by and `to` the lane it leaves by (0 or
 * 1); `lane` is where it is now between the two (0 to 1), `progress` how far along (0 back edge, 1
 * front edge).
 */
export interface SplitterItem {
  item: ItemId;
  from: number;
  to: number;
  lane: number;
  progress: number;
}

/** 0 up to `lo`, 1 from `hi`, smooth between. */
const smooth = (lo: number, hi: number, v: number): number => {
  const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
};

/**
 * The lane each item of a splitter leaves by, front item first (the queue is `count` long). The
 * outputs are given turn about from `turn` (`ro`); `connected` says which output ports lead
 * somewhere; `chosen` is the port the front item takes now (-1 when none can take it). Only the
 * lanes that lead somewhere are used, in turn order, so with one output connected every item goes
 * by it, and with two they alternate.
 */
export function exitLanes(
  count: number,
  turn: number,
  connected: readonly boolean[],
  chosen: number,
): number[] {
  const ports = connected.length;
  const order: number[] = [];
  for (let k = 0; k < ports; k++) {
    const p = (turn + k) % ports;
    if (connected[p]) order.push(p);
  }
  if (order.length === 0) for (let k = 0; k < ports; k++) order.push((turn + k) % ports);
  const at = Math.max(0, order.indexOf(chosen));
  return Array.from({ length: count }, (_, n) => order[(at + n) % order.length] as number);
}

/**
 * The items inside a splitter (`BeltTile.q`, front first), each in its own lane: the one it came in
 * by when it is at the back edge, the one it leaves by when it is at the front, sliding across in
 * between (all of that is hidden in the housing). `lanes` gives each item's `from` and `to`; when it
 * is left out an item stays in the lane of its place in the queue. `progress` is the share of
 * `NODE_TICKS` it has been inside.
 */
export function insideItems(
  q: readonly (readonly [ItemId, number])[],
  lanes?: readonly { from: number; to: number }[],
): SplitterItem[] {
  return q.map(([item, pos], n) => {
    const own = lanes?.[n];
    const from = own?.from ?? n % lanesOf("splitter");
    const to = own?.to ?? from;
    const progress = Math.max(0, Math.min(1, pos / NODE_TICKS));
    return { item, from, to, lane: from + (to - from) * smooth(0.3, 0.7, progress), progress };
  });
}

/** Where an item inside is: tile units from the anchor tile's north corner. */
export function insideSpot(
  rot: Rot,
  e: Pick<SplitterItem, "lane" | "progress">,
): {
  x: number;
  y: number;
} {
  const layout = splitterLayout(rot);
  const a = layout.lanes[0]?.tile as TileOffset;
  const b = layout.lanes[1]?.tile as TileOffset;
  return {
    x: a.dx + (b.dx - a.dx) * e.lane + 0.5 + layout.flow[0] * (e.progress - 0.5),
    y: a.dy + (b.dy - a.dy) * e.lane + 0.5 + layout.flow[1] * (e.progress - 0.5),
  };
}

// ---- the housing ----

/** The tile's own frame: `a` runs 0 to 1 back to front, `s` is the side (lane `s` 0 is the middle). */
interface Frame {
  d: readonly [number, number];
  n: readonly [number, number];
  pt(a: number, s: number, z: number): Pt;
}

function frameOf(rot: Rot): Frame {
  const d = DIR[rot] as readonly [number, number];
  // `n` is the right of the flow, towards the second lane.
  const n: readonly [number, number] = [-d[1], d[0]];
  return {
    d,
    n,
    pt: (a, s, z) => P(0.5 + d[0] * (a - 0.5) + n[0] * s, 0.5 + d[1] * (a - 0.5) + n[1] * s, z),
  };
}

interface Cuboid {
  a0: number;
  a1: number;
  s0: number;
  s1: number;
  z0: number;
  z1: number;
}

type FaceName = "front" | "back" | "endRight" | "endLeft";

interface Face {
  name: FaceName;
  normal: readonly [number, number];
  /** The point at `u` (0 to 1 along the face) and height `z`. */
  at(u: number, z: number): Pt;
}

const facesOf = (f: Frame, b: Cuboid): Face[] => [
  { name: "front", normal: f.d, at: (u, z) => f.pt(b.a1, b.s0 + (b.s1 - b.s0) * u, z) },
  {
    name: "back",
    normal: [-f.d[0], -f.d[1]],
    at: (u, z) => f.pt(b.a0, b.s0 + (b.s1 - b.s0) * u, z),
  },
  { name: "endRight", normal: f.n, at: (u, z) => f.pt(b.a0 + (b.a1 - b.a0) * u, b.s1, z) },
  {
    name: "endLeft",
    normal: [-f.n[0], -f.n[1]],
    at: (u, z) => f.pt(b.a0 + (b.a1 - b.a0) * u, b.s0, z),
  },
];

/** A face the camera sees: the ones turned towards +x and +y. */
const seen = (face: Face): boolean => face.normal[0] > 0 || face.normal[1] > 0;

const quad = (face: Face, u0: number, u1: number, z0: number, z1: number): Pt[] => [
  face.at(u0, z1),
  face.at(u1, z1),
  face.at(u1, z0),
  face.at(u0, z0),
];

/** The lane's side `s` range: the seam side is flush with the next bay, the outer side inset. */
function sides(lane: number, inset: number): [number, number] {
  // The seam side reaches a hair into the other bay, so the two fills overlap and no gap shows.
  return lane === 0 ? [-0.5 + inset, 0.5 + SEAM_OVERLAP] : [-0.5 - SEAM_OVERLAP, 0.5 - inset];
}

/** How far a bay's fill reaches over the seam, tiles. */
const SEAM_OVERLAP = 0.03;

/**
 * The outline of a polygon without one edge (`skip`, the edge on the seam, or -1 for none): one open
 * path, so the corners stay sharp, with round ends where it stops.
 */
function outline(c: Ctx, pts: readonly Pt[], skip: number, width = OL.width): void {
  if (skip < 0) {
    poly(c, pts, { ...OL, width });
    return;
  }
  const n = pts.length;
  const path = Array.from({ length: n }, (_, i) => pts[(skip + 1 + i) % n] as Pt);
  polyline(c, path, { ...OL, width, cap: "round" });
}

/** The wall that is the seam to the other bay (never drawn, the other bay stands in front of it). */
const seamOf = (lane: number): FaceName => (lane === 0 ? "endRight" : "endLeft");

/** A steel block: the faces the camera sees, then the top. The seam wall is left out. */
function block(c: Ctx, f: Frame, b: Cuboid, colour: string, lane: number): Face[] {
  const faces = facesOf(f, b);
  for (const face of faces) {
    if (!seen(face) || face.name === seamOf(lane)) continue;
    const shade = face.normal[1] > 0 ? 0.196 : 0.448;
    const pts = quad(face, 0, 1, b.z0, b.z1);
    poly(c, pts, { fill: darken(colour, shade) });
    // a long side runs along `s`: its seam edge is the left (3) or right (1) one of the quad
    const seam = face.name === "front" || face.name === "back" ? (lane === 0 ? 1 : 3) : -1;
    outline(c, pts, seam);
  }
  const top = [
    f.pt(b.a0, b.s0, b.z1),
    f.pt(b.a1, b.s0, b.z1),
    f.pt(b.a1, b.s1, b.z1),
    f.pt(b.a0, b.s1, b.z1),
  ];
  poly(c, top, { fill: lighten(colour, 0.196) });
  outline(c, top, lane === 0 ? 2 : 0);
  return faces;
}

/** An opening: as wide as a belt, from the belt's surface up, in the middle of the lane. */
const HOLE = { s: 0.33, z0: 5, z1: 19 } as const;

/** A strip across the long side at `a`: `s` from the lane's middle, `z` the height. */
const across = (f: Frame, a: number, s0: number, s1: number, z0: number, z1: number): Pt[] => [
  f.pt(a, s0, z1),
  f.pt(a, s1, z1),
  f.pt(a, s1, z0),
  f.pt(a, s0, z0),
];

/** A long side of the body, with where it is and whether the camera sees it. */
interface Side {
  name: "front" | "back";
  /** Where the body's wall is along the flow, 0 to 1. */
  a: number;
  seen: boolean;
}

function sidesOf(f: Frame): Side[] {
  const body = bodyOf(0);
  return [
    { name: "front", a: body.a1, seen: f.d[0] > 0 || f.d[1] > 0 },
    { name: "back", a: body.a0, seen: -f.d[0] > 0 || -f.d[1] > 0 },
  ];
}

/** Where the openings are, on the sides the camera sees: used by the housing and by what shows through it. */
function holes(f: Frame, shift = 0): Pt[][] {
  return sidesOf(f)
    .filter((side) => side.seen)
    .map((side) => across(f, side.a, shift - HOLE.s, shift + HOLE.s, HOLE.z0, HOLE.z1));
}

/** How deep an opening reaches into the body, along the flow. */
const RECESS_DEPTH = 0.3;

const PLINTH_TOP = 3;
const LID_BOTTOM = 27;

const plinthOf = (lane: number): Cuboid => {
  const [s0, s1] = sides(lane, 0.02);
  return { a0: 0.02, a1: 0.98, s0, s1, z0: 0, z1: PLINTH_TOP };
};
const bodyOf = (lane: number): Cuboid => {
  const [s0, s1] = sides(lane, 0.07);
  return { a0: 0.07, a1: 0.93, s0, s1, z0: PLINTH_TOP, z1: LID_BOTTOM };
};
const lidOf = (lane: number): Cuboid => {
  const [s0, s1] = sides(lane, 0.03);
  return { a0: 0.03, a1: 0.97, s0, s1, z0: LID_BOTTOM, z1: SPLITTER_TOP };
};

/** An item's chevron orange, bolder than the belt's. */
const ARROW = "#ff9a2e";

/**
 * One bay of the splitter facing `rot`, drawn on its own lane tile (`lane` 0 is the anchor's,
 * 1 the second): a plinth with hazard dashes, the steel body with an opening in each long side, an
 * orange strip over every opening, a lid, and on the lid a dark channel with two chevrons that run
 * from the back to the front.
 */
export function drawSplitterBay(c: Ctx, rot: number, lane: number): void {
  const r = (((rot % 4) + 4) % 4) as Rot;
  const f = frameOf(r);
  // the plinth, with the hazard dashes of the mine on the faces the camera sees
  const plinth = plinthOf(lane);
  for (const face of block(c, f, plinth, "#3a3530", lane)) {
    if (!seen(face) || face.name === seamOf(lane)) continue;
    const n = 6;
    for (let i = 0; i < n; i++) {
      const dash = i % 2 === 0 ? "#ffcf3a" : "#2a2a2a";
      poly(c, quad(face, i / n, (i + 1) / n, 0, PLINTH_TOP), {
        fill: face.normal[1] > 0 ? dash : darken(dash, 0.35),
      });
    }
    const long = face.name === "front" || face.name === "back";
    outline(c, quad(face, 0, 1, 0, PLINTH_TOP), long ? (lane === 0 ? 1 : 3) : -1, 1.2);
  }
  // the body: the faces, then the openings cut through them
  const body = bodyOf(lane);
  const faces = block(c, f, body, SPLITTER_COLOUR, lane);
  // the end wall, when the camera sees it: a panel with three vents
  for (const face of faces) {
    if (!seen(face) || face.name === "front" || face.name === "back") continue;
    if (face.name === seamOf(lane)) continue;
    const shade = face.normal[1] > 0 ? 0.196 : 0.448;
    poly(c, quad(face, 0.18, 0.82, 7, 22), {
      stroke: LC,
      width: 1.2,
      join: "round",
      fill: darken(SPLITTER_COLOUR, shade + 0.22),
    });
    for (const z of [10.5, 14.5, 18.5]) {
      poly(c, quad(face, 0.3, 0.7, z, z + 1.8), { fill: "#0c0a09" });
    }
  }
  const open = holes(f);
  c.save();
  c.globalCompositeOperation = "destination-out";
  // The other bay's openings too: this bay is drawn before or after it, and must not show through them.
  for (const h of [...open, ...holes(f, lane === 0 ? 1 : -1)]) poly(c, h, { fill: "#000" });
  c.restore();
  for (const h of open) {
    // a dark frame with a light line inside it, and a bright lip at the sill that carries on the belt's surface
    poly(c, h, { stroke: LC, width: 3.2, join: "miter" });
    poly(c, h, { stroke: "#aab4c2", width: 1, join: "miter" });
    polyline(c, [h[3] as Pt, h[2] as Pt], { stroke: "#dde4ee", width: 1.8, cap: "butt" });
  }
  for (const side of sidesOf(f)) {
    if (!side.seen) continue;
    // the orange strip over the opening, like the mine's latch
    poly(c, across(f, side.a, -HOLE.s, HOLE.s, 21.2, 24.2), {
      stroke: LC,
      width: 1,
      join: "round",
      fill: "#e0802c",
    });
  }
  // the lid, a plain steel frame that overhangs a little
  const lid = lidOf(lane);
  block(c, f, lid, "#8a95a5", lane);
  const top = SPLITTER_TOP;
  // the channel on the lid: dark, with two chevrons pointing along the flow
  const [s0, s1] = [-0.27, 0.27];
  poly(c, [f.pt(0.1, s0, top), f.pt(0.9, s0, top), f.pt(0.9, s1, top), f.pt(0.1, s1, top)], {
    fill: "#26221f",
    stroke: LC,
    width: 1.6,
    join: "round",
  });
  for (const t of [0.36, 0.64]) {
    const chevron = [f.pt(t - 0.1, 0.17, top), f.pt(t + 0.1, 0, top), f.pt(t - 0.1, -0.17, top)];
    polyline(c, chevron, { stroke: LC, width: 5.2, join: "miter", cap: "butt" });
    polyline(c, chevron, { stroke: ARROW, width: 3, join: "miter", cap: "butt" });
  }
  // rivets at the lid's corners
  for (const a of [0.1, 0.9]) {
    for (const s of [-0.4, 0.4]) {
      const q = f.pt(a, s, top);
      circle(c, q[0], q[1], 1.1, { fill: darken("#8a95a5", 0.35) });
    }
  }
}

/**
 * What lies behind the openings of a bay, drawn under the items inside and the bay's own picture,
 * which has the openings cut out of it. Never a flat fill: every opening is a recess with a dark
 * back wall, the belt's surface (with its chevron) running into it, and the lit steel of the side
 * wall the camera sees. The picture is the same for both lanes and for the back and front.
 */
export function drawSplitterInner(c: Ctx, rot: number): void {
  const r = (((rot % 4) + 4) % 4) as Rot;
  const f = frameOf(r);
  const sides = sidesOf(f).filter((side) => side.seen);
  const wallS = f.n[0] + f.n[1] > 0 ? -HOLE.s : HOLE.s;
  holes(f).forEach((h, i) => {
    const side = sides[i] as Side;
    const a0 = side.a;
    const a1 = a0 + (side.name === "front" ? -RECESS_DEPTH : RECESS_DEPTH);
    c.save();
    c.beginPath();
    h.forEach((p, n) => {
      if (n === 0) c.moveTo(p[0], p[1]);
      else c.lineTo(p[0], p[1]);
    });
    c.closePath();
    c.clip();
    // the back wall, dark but a step above black
    poly(c, across(f, a1, -HOLE.s, HOLE.s, HOLE.z0, HOLE.z1), { fill: "#241f1b" });
    // the belt's surface carries on into it, with its chevron
    const floor = [
      f.pt(a0, -HOLE.s, HOLE.z0),
      f.pt(a0, HOLE.s, HOLE.z0),
      f.pt(a1, HOLE.s, HOLE.z0),
      f.pt(a1, -HOLE.s, HOLE.z0),
    ];
    poly(c, floor, { fill: "#4a4540" });
    const mid = (a0 + a1) / 2;
    polyline(
      c,
      [
        f.pt(mid - 0.07, 0.17, HOLE.z0),
        f.pt(mid + 0.07, 0, HOLE.z0),
        f.pt(mid - 0.07, -0.17, HOLE.z0),
      ],
      { stroke: "#e0802c", width: 2, join: "miter", cap: "butt" },
    );
    // the side wall the camera sees, lit steel
    const wall = [
      f.pt(a0, wallS, HOLE.z1),
      f.pt(a1, wallS, HOLE.z1),
      f.pt(a1, wallS, HOLE.z0),
      f.pt(a0, wallS, HOLE.z0),
    ];
    poly(c, wall, { fill: "#46505f" });
    polyline(c, [f.pt(a0, wallS, HOLE.z0), f.pt(a1, wallS, HOLE.z0)], {
      stroke: "#8a8278",
      width: 1.6,
      cap: "butt",
    });
    polyline(c, [f.pt(a1, wallS, HOLE.z1), f.pt(a1, wallS, HOLE.z0)], {
      stroke: LC,
      width: 1,
      cap: "butt",
    });
    c.restore();
  });
}

/** The housing's shadow on the ground, over both tiles: draw it before anything stands on them. */
export function drawSplitterShadow(c: Ctx, rot: number): void {
  const r = (((rot % 4) + 4) % 4) as Rot;
  const tiles = splitterLayout(r).tiles;
  const x0 = Math.min(...tiles.map((t) => t.dx));
  const y0 = Math.min(...tiles.map((t) => t.dy));
  const x1 = Math.max(...tiles.map((t) => t.dx)) + 1;
  const y1 = Math.max(...tiles.map((t) => t.dy)) + 1;
  drawShadow(c, x0 + 0.04, y0 + 0.04, x1 - x0 - 0.08, y1 - y0 - 0.08, SPLITTER_TOP);
}

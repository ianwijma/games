/**
 * The step 3 machines (G4, spec 3A "Buildings"): the smelter, a brick kiln (2 x 2, idle and
 * burning), and the crafter (3 x 3, tiers I to III, idle and working), each in four rotations
 * (d109). The art is as the owner approved it at gate G4. Like the mine, every building is a list of
 * boxes inside its footprint, turned a quarter `rot` times and drawn back to front, with its details
 * put on whichever faces the camera sees.
 *
 * Directions follow the game: 0 = +x (down right), 1 = +y (down left), 2 = -x (up left), 3 = -y (up
 * right). A machine's `rot` is the direction of its front, where the fire mouth or the work window
 * is. Arms load and unload a machine on any side, so there is no chute or spout. The camera only
 * sees the +x and +y faces, so in two of the four rotations the front points away; the state and the
 * direction still read there: the chimney or the gantries stand at the back (so they come to the
 * front when it turns away), the arrow on the kiln's lid points to the front, and the glow shows
 * through peep holes on every side, as smoke over the roof and as light on the ground.
 *
 * Every drawing sits in tile space with the building's north corner (its x, y) at the origin, like
 * the mine; the sprite cache places the canvas around it. The `*_TOP` constants are the height of the
 * body's top above the ground, px, for labels; the `*_HEIGHT` constants are how far a whole drawing
 * reaches up the screen from its north corner, with the chimney, its smoke and the gantries, for
 * canvas size and culling.
 */
import {
  box,
  type Ctx,
  circle,
  darken,
  ellipse,
  LC,
  lighten,
  OL,
  P,
  type Pt,
  poly,
  polyline,
} from "./draw";
import { drawShadow, type Rect } from "./factory";

export type CrafterTier = 1 | 2 | 3;

// ---- the building's frame ----

/** A face of a part the camera sees. `u` runs from 0 at the right end of the face to 1 at the left end. */
interface Face {
  at(u: number, z: number): Pt;
  /** The darker face, turned towards +x. */
  east: boolean;
}

/** A footprint of `n` x `n` tiles, turned a quarter `k` times (+x becomes +y). */
interface Frame {
  k: number;
  rect(r: Rect): Rect;
  pt(x: number, y: number, z?: number): Pt;
  /** How far from the camera a point of the footprint is: larger is nearer. */
  depth(x: number, y: number): number;
  /** The face on side `side` of a part, 0 front, 1 the +y side, 2 back, 3 the -y side; null when hidden. */
  face(r: Rect, side: number): Face | null;
}

function frameOf(rot: number, n: number): Frame {
  const k = ((rot % 4) + 4) % 4;
  const turn = (x: number, y: number): [number, number] => {
    let a = x;
    let b = y;
    for (let i = 0; i < k; i++) [a, b] = [n - b, a];
    return [a, b];
  };
  const rect = (r: Rect): Rect => {
    let [x, y, w, d] = r;
    for (let i = 0; i < k; i++) [x, y, w, d] = [n - y - d, x, d, w];
    return [x, y, w, d];
  };
  return {
    k,
    rect,
    pt: (x, y, z = 0) => {
      const [a, b] = turn(x, y);
      return P(a, b, z);
    },
    depth: (x, y) => {
      const [a, b] = turn(x, y);
      return a + b;
    },
    face: (r, side) => {
      const d = (side + k) % 4;
      if (d > 1) return null;
      const q = rect(r);
      return d === 0
        ? { east: true, at: (u, z) => P(q[0] + q[2], q[1] + u * q[3], z) }
        : { east: false, at: (u, z) => P(q[0] + (1 - u) * q[2], q[1] + q[3], z) };
    },
  };
}

const strip = (f: Face, u0: number, u1: number, z0: number, z1: number): Pt[] => [
  f.at(u0, z1),
  f.at(u1, z1),
  f.at(u1, z0),
  f.at(u0, z0),
];

const pl = (c: Ctx, pts: readonly Pt[], fill: string): void => poly(c, pts, { ...OL, fill });
/** A thin plate laid on a face: a fine outline, so what is under it still shows round it. */
const plate = (c: Ctx, pts: readonly Pt[], fill: string, width = 1): void =>
  poly(c, pts, { stroke: LC, width, join: "round", fill });

/** A part: a box inside the footprint. `layer` orders what stands on what; depth orders the rest. */
interface Part {
  r: Rect;
  z: number;
  h: number;
  colour: string;
  layer: number;
  /** Details on the part's faces, drawn right after it. */
  deco?: () => void;
}

function drawParts(c: Ctx, f: Frame, parts: readonly Part[]): void {
  const depth = (p: Part): number => {
    const q = f.rect(p.r);
    return q[0] + q[2] / 2 + q[1] + q[3] / 2;
  };
  for (const p of [...parts].sort((a, b) => a.layer - b.layer || depth(a) - depth(b))) {
    const q = f.rect(p.r);
    box(c, q[0], q[1], q[2], q[3], p.h, p.colour, p.z);
    p.deco?.();
  }
}

/** Dashes round the foot of a part, on every face the camera sees. */
function hazard(c: Ctx, f: Frame, r: Rect, z1: number, colour: string, dashes: number): void {
  for (let s = 0; s < 4; s++) {
    const face = f.face(r, s);
    if (!face) continue;
    for (let i = 0; i < dashes; i++) {
      const dash = i % 2 === 0 ? colour : "#2a2a2a";
      pl(
        c,
        strip(face, i / dashes, (i + 1) / dashes, 0, z1),
        face.east ? darken(dash, 0.35) : dash,
      );
    }
  }
}

/** Rivets along a line on every visible face. */
function rivets(
  c: Ctx,
  f: Frame,
  r: Rect,
  us: readonly number[],
  zs: readonly number[],
  colour: string,
): void {
  for (let s = 0; s < 4; s++) {
    const face = f.face(r, s);
    if (!face) continue;
    for (const z of zs) {
      for (const u of us) {
        const q = face.at(u, z);
        circle(c, q[0], q[1], 1.2, { fill: face.east ? darken(colour, 0.3) : colour });
      }
    }
  }
}

/** A seam line across every visible face of a part. */
function seams(c: Ctx, f: Frame, r: Rect, zs: readonly number[], colour: string): void {
  for (let s = 0; s < 4; s++) {
    const face = f.face(r, s);
    if (!face) continue;
    for (const z of zs) polyline(c, [face.at(0, z), face.at(1, z)], { stroke: colour, width: 1.1 });
  }
}

/** An orange trim band round a part, on every face the camera sees. */
function trim(c: Ctx, f: Frame, r: Rect, z0: number, z1: number): void {
  for (let s = 0; s < 4; s++) {
    const face = f.face(r, s);
    if (face) plate(c, strip(face, 0, 1, z0, z1), face.east ? darken(ORANGE, 0.35) : ORANGE, 1.2);
  }
}

/** Brick courses on a face: a line per course and staggered joints. */
function bricks(c: Ctx, f: Face, z0: number, z1: number, rows: number, cols: number): void {
  const line = "rgba(40, 16, 8, 0.55)";
  for (let i = 0; i < rows; i++) {
    const za = z0 + ((z1 - z0) * i) / rows;
    const zb = z0 + ((z1 - z0) * (i + 1)) / rows;
    if (i > 0) polyline(c, [f.at(0, za), f.at(1, za)], { stroke: line, width: 1 });
    for (let j = 0; j <= cols; j++) {
      const u = (j + (i % 2 ? 0.5 : 0)) / cols;
      if (u <= 0.02 || u >= 0.98) continue;
      polyline(c, [f.at(u, za), f.at(u, zb)], { stroke: line, width: 1 });
    }
  }
}

/** A flame tongue standing on a face: base at `u`, up to `z`. */
function flame(
  c: Ctx,
  f: Face,
  u: number,
  zBase: number,
  w: number,
  h: number,
  colour: string,
): void {
  c.beginPath();
  const l = f.at(u + w, zBase);
  const r = f.at(u - w, zBase);
  const tip = f.at(u + w * 0.15, zBase + h);
  const mid = f.at(u - w * 0.6, zBase + h * 0.55);
  c.moveTo(l[0], l[1]);
  c.quadraticCurveTo(
    f.at(u + w * 1.1, zBase + h * 0.5)[0],
    f.at(u + w, zBase + h * 0.5)[1],
    tip[0],
    tip[1],
  );
  c.quadraticCurveTo(mid[0], mid[1], r[0], r[1]);
  c.closePath();
  c.fillStyle = colour;
  c.fill();
}

// ---- round things: a stack of drums ----

const SQ2 = Math.SQRT2;

const STEEL_BLUE = "#4d5866";
const ORANGE = "#d9772a";
const DARK_STEEL = "#2e3640";
const SILVER = "#a4aab4";

/** An arch standing on (x, y) on the screen: `w` half width, `h` full height. */
function archPath(c: Ctx, x: number, y: number, w: number, h: number): void {
  c.beginPath();
  c.moveTo(x - w, y);
  c.lineTo(x - w, y - h + w);
  c.arc(x, y - h + w, w, Math.PI, 0);
  c.lineTo(x + w, y);
  c.closePath();
}

interface DrumInk {
  /** The side's colour, lit from the left like the boxes. */
  colour: string;
  /** Course lines: rows of bricks, with their joints. */
  rows?: number;
  /** The top ring's colour; leave out to match the side. */
  top?: string;
  /** No outline on the top, for a course that a smaller one stands on. */
  quiet?: boolean;
}

/**
 * A round course: a cylinder of radius `rho` tiles about (cx, cy), from `z0` to `z1`. A circle on the
 * ground is an ellipse of 36.8 x 18.4 px per tile of radius, in any rotation.
 */
function drum(
  c: Ctx,
  f: Frame,
  cx: number,
  cy: number,
  rho: number,
  z0: number,
  z1: number,
  ink: DrumInk,
): void {
  const b = f.pt(cx, cy, z0);
  const t = f.pt(cx, cy, z1);
  const rx = 26 * SQ2 * rho;
  const ry = 13 * SQ2 * rho;
  const g = c.createLinearGradient(b[0] - rx, 0, b[0] + rx, 0);
  g.addColorStop(0, darken(ink.colour, 0.08));
  g.addColorStop(0.4, darken(ink.colour, 0.22));
  g.addColorStop(1, darken(ink.colour, 0.56));
  c.beginPath();
  c.moveTo(b[0] - rx, b[1]);
  c.ellipse(b[0], b[1], rx, ry, 0, Math.PI, 0, true);
  c.lineTo(t[0] + rx, t[1]);
  c.ellipse(t[0], t[1], rx, ry, 0, 0, Math.PI, false);
  c.closePath();
  c.fillStyle = g;
  c.fill();
  if (ink.rows) {
    const line = "rgba(40, 16, 8, 0.55)";
    const cols = Math.max(8, Math.round(rho * 11));
    for (let i = 0; i < ink.rows; i++) {
      const za = (z1 - z0) * (i / ink.rows);
      const zb = (z1 - z0) * ((i + 1) / ink.rows);
      if (i > 0) {
        c.beginPath();
        c.ellipse(b[0], b[1] - za, rx, ry, 0, 0, Math.PI, false);
        c.strokeStyle = line;
        c.lineWidth = 1;
        c.stroke();
      }
      for (let j = 0; j <= cols; j++) {
        const a = ((j + (i % 2 ? 0.5 : 0)) / cols) * Math.PI;
        if (a <= 0.06 || a >= Math.PI - 0.06) continue;
        const x = b[0] + rx * Math.cos(a);
        const y = b[1] + ry * Math.sin(a);
        polyline(
          c,
          [
            [x, y - za],
            [x, y - zb],
          ],
          { stroke: line, width: 1 },
        );
      }
    }
  }
  c.beginPath();
  c.moveTo(b[0] - rx, b[1]);
  c.ellipse(b[0], b[1], rx, ry, 0, Math.PI, 0, true);
  c.lineTo(t[0] + rx, t[1]);
  c.ellipse(t[0], t[1], rx, ry, 0, 0, Math.PI, false);
  c.closePath();
  c.strokeStyle = LC;
  c.lineWidth = ink.quiet ? 1.6 : 2.4;
  c.lineJoin = "round";
  c.stroke();
  ellipse(c, t[0], t[1], rx, ry, {
    fill: ink.top ?? lighten(ink.colour, 0.18),
    stroke: LC,
    width: ink.quiet ? 1.6 : 2.4,
  });
}

/** Where a round surface faces: the share of the camera's view, 0 (side on) to 1 (straight on). */
const facing = (dx: number, dy: number): number => (dx + dy) / SQ2;

// ---- shadows and light on the ground ----

/** The firelight of a burning machine on the ground round it, over the shadow. */
function groundGlow(c: Ctx, x: number, y: number, w: number, d: number, strength: number): void {
  const m = P(x + w / 2, y + d / 2);
  c.save();
  c.translate(m[0], m[1] + 4);
  c.scale(1, 0.5);
  const r = 26 * (w + d) * 0.62;
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, `rgba(255, 138, 31, ${0.55 * strength})`);
  g.addColorStop(0.55, `rgba(255, 138, 31, ${0.26 * strength})`);
  g.addColorStop(1, "rgba(255, 138, 31, 0)");
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, r, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

// ---- the smelter, 2 x 2 ----

/** The smelter's height to the top of its body (the dome and its lid), px: its label sits above this. */
export const SMELTER_TOP = 40;
/**
 * How far the smelter's drawing reaches above its north corner on the screen, px, with the top of
 * its smoke while it burns, in any rotation: the canvas needs this much room above the origin.
 */
export const SMELTER_HEIGHT = 116;

/** The top of the smelter's chimney, px. */
const CHIMNEY_TOP = 64;

/** What the smelter casts on the ground: its shadow and, while it burns, its firelight. Draw it first. */
export function drawSmelterShadow(c: Ctx, burning: boolean): void {
  drawShadow(c, 0.1, 0.1, 1.8, 1.8, 36);
  // the chimney's shadow is the long thin part of it
  drawShadow(c, 0.12, 0.78, 0.44, 0.44, CHIMNEY_TOP - 8);
  if (burning) groundGlow(c, 0, 0, 2, 2, 1);
}

const EMBER = "#ff9a2a";
const EMBER_HOT = "#ffd36a";

/** Puffs of smoke over a chimney top at the screen point `top`. */
function smoke(c: Ctx, top: Pt): void {
  const puffs: readonly (readonly [number, number, number, number])[] = [
    [2, -9, 6, 0.42],
    [8, -22, 8.5, 0.34],
    [5, -38, 11, 0.26],
    [12, -56, 13, 0.18],
  ];
  for (const [dx, dy, r, a] of puffs)
    circle(c, top[0] + dx, top[1] + dy, r, { fill: "#d8d8d8", alpha: a });
}

/** The smelter, 2 x 2, its north corner at the origin. `rot` 0..3 is the direction of its front. */
export function drawSmelter(c: Ctx, rot: number, burning: boolean): void {
  const f = frameOf(rot, 2);
  const brick = "#a8502f";
  const iron = "#4a4a54";
  const plinth: Rect = [0.03, 0.03, 1.94, 1.94];
  const porch: Rect = [1.26, 0.42, 0.72, 1.16];
  const stack: Rect = [0.1, 0.78, 0.46, 0.44];
  const DRUM_TOP = 25;
  const peep = (dx: number, dy: number, z: number): void => {
    const share = facing(dx, dy);
    if (share <= 0.2) return;
    const q = f.pt(1 + 0.9 * dx, 1 + 0.9 * dy, z);
    archPath(c, q[0], q[1], 3.8 * share + 0.6, 9);
    c.fillStyle = burning ? EMBER : "#0c0a09";
    c.fill();
    c.strokeStyle = LC;
    c.lineWidth = 1.6;
    c.stroke();
    if (burning) circle(c, q[0], q[1] - 4, 8, { fill: EMBER, alpha: 0.28 });
  };

  const parts: Part[] = [
    {
      r: plinth,
      z: 0,
      h: 4,
      colour: "#34302b",
      layer: 0,
      deco: () => {
        for (let s = 0; s < 4; s++) {
          const face = f.face(plinth, s);
          if (face) bricks(c, face, 0, 4, 1, 8);
        }
      },
    },
    // the chimney: a brick pier at the back with an iron band and a cap
    {
      r: stack,
      z: 4,
      h: 56,
      colour: brick,
      layer: 1,
      deco: () => {
        for (let s = 0; s < 4; s++) {
          const face = f.face(stack, s);
          if (face) bricks(c, face, 4, 60, 14, 3);
        }
        for (const z of [38, 56]) {
          for (let s = 0; s < 4; s++) {
            const face = f.face(stack, s);
            if (face) pl(c, strip(face, -0.04, 1.04, z, z + 3.4), iron);
          }
        }
      },
    },
    { r: [0.06, 0.74, 0.54, 0.52], z: 60, h: 4, colour: "#34343c", layer: 2 },
    {
      r: porch,
      z: 4,
      h: 19,
      colour: brick,
      layer: 1,
      deco: () => {
        for (let s = 0; s < 4; s++) {
          const face = f.face(porch, s);
          if (face) bricks(c, face, 4, 23, 4, 5);
        }
        const front = f.face(porch, 0);
        if (!front) return;
        // the arched mouth
        const arch = (u0: number, u1: number, z1: number): Pt[] => {
          const pts: Pt[] = [front.at(u0, 4), front.at(u0, z1 - 4)];
          const mid = (u0 + u1) / 2;
          for (let i = 1; i < 8; i++) {
            const a = (i / 8) * Math.PI;
            pts.push(front.at(mid + ((u0 - u1) / 2) * Math.cos(a), z1 - 4 + 5.2 * Math.sin(a)));
          }
          pts.push(front.at(u1, z1 - 4), front.at(u1, 4));
          return pts;
        };
        poly(c, arch(0.12, 0.88, 21.5), { stroke: LC, width: 2.4, join: "round", fill: "#8a8278" });
        poly(c, arch(0.2, 0.8, 19), {
          stroke: LC,
          width: 1.6,
          join: "round",
          fill: burning ? "#7a2a08" : "#0a0908",
        });
        if (burning) {
          flame(c, front, 0.5, 4, 0.14, 12, EMBER);
          flame(c, front, 0.34, 4, 0.1, 8, EMBER);
          flame(c, front, 0.66, 4, 0.1, 9, EMBER);
          flame(c, front, 0.5, 4, 0.08, 7, EMBER_HOT);
        } else {
          pl(c, strip(front, 0.24, 0.76, 4, 6), "#3a3530");
        }
      },
    },
    { r: [1.24, 0.4, 0.76, 1.2], z: 23, h: 2, colour: "#7a3a22", layer: 2 },
  ];

  // The drum and its dome are round, so they are drawn as a stack of courses between the parts
  // that are behind them and the parts in front of them: the stack and the porch.
  const behind = (r: Rect): boolean => {
    const q = f.rect(r);
    return q[0] + q[2] / 2 + q[1] + q[3] / 2 < f.depth(1, 1);
  };
  const drawDrum = (): void => {
    drum(c, f, 1, 1, 0.92, 4, 8, { colour: brick, rows: 2 });
    drum(c, f, 1, 1, 0.95, 8, 10.6, { colour: iron, top: lighten(iron, 0.1), quiet: true });
    drum(c, f, 1, 1, 0.92, 10.6, 18, { colour: brick, rows: 3 });
    drum(c, f, 1, 1, 0.95, 18, 20.6, { colour: iron, top: lighten(iron, 0.1), quiet: true });
    drum(c, f, 1, 1, 0.92, 20.6, DRUM_TOP, { colour: brick, rows: 2, top: darken(brick, 0.1) });
    // the dome: courses that step in
    drum(c, f, 1, 1, 0.78, DRUM_TOP, 29.5, { colour: brick, rows: 1, top: lighten(brick, 0.04) });
    drum(c, f, 1, 1, 0.62, 29.5, 33.5, { colour: brick, rows: 1, top: lighten(brick, 0.08) });
    drum(c, f, 1, 1, 0.44, 33.5, 37, { colour: brick, rows: 1, top: lighten(brick, 0.12) });
    drum(c, f, 1, 1, 0.3, 37, SMELTER_TOP, { colour: iron, top: lighten(iron, 0.16) });
    // a peep hole on every side, glowing when it burns
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ] as const)
      peep(dx, dy, 12);
    // the arrow on the lid points to the front
    const arrow = [
      f.pt(0.9, 1.1, SMELTER_TOP),
      f.pt(1.1, 1, SMELTER_TOP),
      f.pt(0.9, 0.9, SMELTER_TOP),
    ];
    polyline(c, arrow, { stroke: LC, width: 4.6, join: "miter" });
    polyline(c, arrow, { stroke: "#e0802c", width: 2.6, join: "miter" });
  };

  // the plinth first, then what is behind the drum, the drum, then what is in front of it
  const upright = parts.filter((p) => p.layer > 0);
  drawParts(
    c,
    f,
    parts.filter((p) => p.layer === 0),
  );
  drawParts(
    c,
    f,
    upright.filter((p) => behind(p.r)),
  );
  drawDrum();
  drawParts(
    c,
    f,
    upright.filter((p) => !behind(p.r)),
  );
  if (burning) smoke(c, f.pt(0.33, 1, CHIMNEY_TOP));
}

// ---- the crafter, 3 x 3 ----

/** The crafter's height to the top of its body, px, the same in every tier: its label sits above this. */
export const CRAFTER_TOP = 30;
/**
 * How far the crafter's drawing reaches above its north corner on the screen, px, with its gantries
 * and the lit beacon, in any rotation and tier: the canvas needs this much room above the origin.
 */
export const CRAFTER_HEIGHT = 45;

/** The crafter's shadow on the ground, the same in every tier. Draw it before anything stands on its tiles. */
export function drawCrafterShadow(c: Ctx): void {
  drawShadow(c, 0.1, 0.1, 2.8, 2.8, 30);
}

/** The tier on a plate: one, two or three bars, on every face the camera sees. */
function tierPlate(
  c: Ctx,
  f: Frame,
  r: Rect,
  tier: number,
  u0: number,
  z0: number,
  z1: number,
): void {
  for (let s = 0; s < 4; s++) {
    const face = f.face(r, s);
    if (!face) continue;
    plate(c, strip(face, u0, u0 + 0.2, z0, z1), "#14161a", 1.2);
    for (let i = 0; i < tier; i++) {
      const u = u0 + 0.035 + i * 0.058;
      pl(c, strip(face, u, u + 0.03, z0 + 2, z1 - 2), "#ff9a2e");
    }
  }
}

/** A lamp on a short mast: dark when idle, a glowing yellow when the machine works. */
function beacon(c: Ctx, f: Frame, x: number, y: number, z: number, working: boolean): void {
  const foot = f.pt(x, y, z);
  const top = f.pt(x, y, z + 9);
  polyline(c, [foot, top], { stroke: LC, width: 4.4, cap: "round" });
  polyline(c, [foot, top], { stroke: "#8a8278", width: 2, cap: "round" });
  if (working) circle(c, top[0], top[1] - 2, 11, { fill: "#ffd27a", alpha: 0.34 });
  circle(c, top[0], top[1] - 2, 3.6, {
    fill: working ? "#fff0a0" : "#4a443e",
    stroke: LC,
    width: 1.4,
  });
}

/**
 * The crafter, 3 x 3, its north corner at the origin. `rot` 0..3 is the direction of its front. The
 * same body in every tier, with one gantry across the roof per tier.
 */
export function drawCrafter(c: Ctx, rot: number, tier: CrafterTier, working: boolean): void {
  const f = frameOf(rot, 3);
  const plinth: Rect = [0.03, 0.03, 2.94, 2.94];
  const body: Rect = [0.1, 0.1, 2.8, 2.8];
  const ROOF = CRAFTER_TOP;
  const POST = 16;

  const parts: Part[] = [
    {
      r: plinth,
      z: 0,
      h: 4,
      colour: "#2e2a26",
      layer: 0,
      deco: () => hazard(c, f, plinth, 4, ORANGE, 12),
    },
    {
      r: body,
      z: 4,
      h: ROOF - 4,
      colour: STEEL_BLUE,
      layer: 1,
      deco: () => {
        trim(c, f, body, 25, 29);
        seams(c, f, body, [15], darken(STEEL_BLUE, 0.5));
        rivets(c, f, body, [0.05, 0.95], [7, 22], lighten(STEEL_BLUE, 0.3));
        tierPlate(c, f, body, tier, 0.74, 8, 21);
        // cables on the sides
        for (const s of [1, 3]) {
          const face = f.face(body, s);
          if (!face) continue;
          polyline(c, [face.at(0.3, 22), face.at(0.3, 7)], { stroke: DARK_STEEL, width: 3.4 });
          polyline(c, [face.at(0.42, 22), face.at(0.42, 7)], { stroke: DARK_STEEL, width: 3.4 });
        }
        const front = f.face(body, 0);
        if (!front) return;
        // the work window: a dark opening behind a rubber curtain, amber inside while it works
        plate(c, strip(front, 0.08, 0.46, 7, 21), "#ffffff0d", 1.6);
        pl(c, strip(front, 0.1, 0.44, 8, 20), working ? "#7a4a0c" : "#0a0908");
        for (const u of [0.17, 0.26, 0.35]) {
          pl(c, strip(front, u, u + 0.045, 8, 20), working ? "#a8641a" : "#1a1c20");
        }
        // the screen and the three buttons under it
        plate(c, strip(front, 0.52, 0.7, 13, 21), working ? "#3ecf7a" : "#10281a", 1.2);
        for (const [u, col] of [
          [0.54, "#ffd36a"],
          [0.6, "#ffd36a"],
          [0.66, "#ff5a3a"],
        ] as const) {
          const q = front.at(u, 9.6);
          circle(c, q[0], q[1], 1.9, { fill: col, stroke: "#111", width: 1 });
        }
      },
    },
  ];

  // The gantries stand across the roof, one per tier; each is two posts, a tool head and a beam.
  const xs = tier === 1 ? [1.4] : tier === 2 ? [0.98, 1.92] : [0.62, 1.4, 2.18];
  const order = [...xs].sort((a, b) => f.depth(a, 1.5) - f.depth(b, 1.5));
  order.forEach((x, i) => {
    const post = (y: number): Part => ({
      r: [x - 0.1, y, 0.2, 0.2],
      z: ROOF,
      h: POST,
      colour: DARK_STEEL,
      layer: 10 + 3 * i,
    });
    const head: Rect = [x - 0.16, 1.22, 0.32, 0.56];
    parts.push(post(0.32), post(2.48));
    parts.push({
      r: head,
      z: ROOF + 2,
      h: POST - 2,
      colour: SILVER,
      layer: 10 + 3 * i,
      deco: () => {
        for (let s = 0; s < 4; s++) {
          const face = f.face(head, s);
          if (!face) continue;
          pl(c, strip(face, 0, 1, ROOF + 2, ROOF + 6), working ? "#ffd36a" : "#e0802c");
        }
      },
    });
    parts.push({
      r: [x - 0.13, 0.28, 0.26, 2.44],
      z: ROOF + POST,
      h: 5,
      colour: ORANGE,
      layer: 11 + 3 * i,
    });
  });
  drawParts(c, f, parts);
  beacon(c, f, 2.7, 0.3, ROOF, working);
}

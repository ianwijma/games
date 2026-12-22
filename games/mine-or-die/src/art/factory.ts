/**
 * The factory art: the mine (2 x 2) and the belt (1 x 1), ports of `g.mine`, `g.mineShadow`,
 * `g.beltBase`, `g.beltTop` and `g.onBelt` (`docs/mine-or-die/mockups/g1.js`, decision 173).
 *
 * Every drawing sits in tile space with the building's north corner (its x, y) at the origin, the
 * way `drawPit` does; the sprite cache places the canvas around it. Directions follow the game:
 * 0 = +x (down right), 1 = +y (down left), 2 = -x (up left), 3 = -y (up right). A mine's `rot` is
 * the direction of its output; the chute sits on that side, over the tile in `MINE_OUT`.
 */
import type { ItemId } from "../items";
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
  pathD,
  placed,
  poly,
  polyline,
} from "./draw";
import { drawItem } from "./icons";

export type Dir = 0 | 1 | 2 | 3;

const DIR: readonly (readonly [number, number])[] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

/** The mine's output tile per `rot`, relative to its origin tile (the same as the rules' table). */
export const MINE_OUT: readonly (readonly [number, number])[] = [
  [2, 0],
  [1, 2],
  [-1, 1],
  [0, -1],
];

export type Rect = readonly [number, number, number, number];

/** The two visible faces of a rect [x, y, w, d]: S is the left front, E the right front. */
const fS = (r: Rect, u0: number, u1: number, z0: number, z1: number): Pt[] => [
  P(r[0] + u0 * r[2], r[1] + r[3], z1),
  P(r[0] + u1 * r[2], r[1] + r[3], z1),
  P(r[0] + u1 * r[2], r[1] + r[3], z0),
  P(r[0] + u0 * r[2], r[1] + r[3], z0),
];
const fE = (r: Rect, u0: number, u1: number, z0: number, z1: number): Pt[] => [
  P(r[0] + r[2], r[1] + u0 * r[3], z1),
  P(r[0] + r[2], r[1] + u1 * r[3], z1),
  P(r[0] + r[2], r[1] + u1 * r[3], z0),
  P(r[0] + r[2], r[1] + u0 * r[3], z0),
];

/** Turns a rect inside the 2 x 2 footprint a quarter `k` times: +x becomes +y. */
function rotR(r: Rect, k: number): Rect {
  let [x, y, w, d] = r;
  for (let i = 0; i < k; i++) [x, y, w, d] = [2 - y - d, x, d, w];
  return [x, y, w, d];
}

const pl = (c: Ctx, pts: readonly Pt[], fill: string): void => poly(c, pts, { ...OL, fill });

/** What a tall thing throws on the ground: `E.shadow`, one path so the copies do not darken. */
export function drawShadow(c: Ctx, x: number, y: number, w: number, d: number, h: number): void {
  const fp = [P(x, y), P(x + w, y), P(x + w, y + d), P(x, y + d)];
  const sx = h * 0.96;
  const sy = h * 0.45;
  c.beginPath();
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    fp.forEach((p, k) => {
      if (k === 0) c.moveTo(p[0] + sx * t, p[1] + sy * t);
      else c.lineTo(p[0] + sx * t, p[1] + sy * t);
    });
    c.closePath();
  }
  c.globalAlpha = 0.6;
  c.fillStyle = "#000";
  c.fill();
  c.globalAlpha = 1;
}

/** The mine's shadow on the ground. Draw it before anything stands on the tiles. */
export function drawMineShadow(c: Ctx): void {
  drawShadow(c, 0.1, 0.1, 1.8, 1.8, 30);
}

interface Part {
  r: Rect;
  z: number;
  h: number;
  colour: string;
  deco?: (r: Rect) => void;
}

/** The mine, 2 x 2, its north corner at the origin. `rot` 0..3 is the direction of the output. */
export function drawMine(c: Ctx, rot: number): void {
  const k = ((rot % 4) + 4) % 4;
  const o = DIR[k] as readonly [number, number];
  const n: readonly [number, number] = [-o[1], o[0]];
  const base = "#7a736a";
  const parts: Part[] = [];
  const add = (r: Rect, z: number, h: number, colour: string, deco?: (q: Rect) => void) => {
    parts.push({ r: rotR(r, k), z, h, colour, deco });
  };

  // chute foot: the part that hangs over the output tile
  add([1.9, 0.2, 0.22, 0.6], 0, 18, "#5a544d", (r) => {
    if (k === 0) pl(c, fE(r, 0.14, 0.86, 2, 13), "#0a0908");
    else if (k === 1) pl(c, fS(r, 0.14, 0.86, 2, 13), "#0a0908");
  });
  add([0.1, 0.1, 1.8, 1.8], 0, 18, base, (r) => {
    for (let i = 0; i < 8; i++) {
      pl(c, fS(r, i / 8, (i + 1) / 8, 0, 4), i % 2 ? "#2a2a2a" : "#ffcf3a");
      pl(c, fE(r, i / 8, (i + 1) / 8, 0, 4), i % 2 ? "#ffcf3a" : "#2a2a2a");
    }
    for (const u of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      const s = fS(r, u, u, 14, 14)[0] as Pt;
      const e = fE(r, u, u, 14, 14)[0] as Pt;
      circle(c, s[0], s[1], 1.3, { fill: lighten(base, 0.3) });
      circle(c, e[0], e[1], 1.3, { fill: lighten(base, 0.1) });
    }
  });
  // chute head: above the base, chevrons on top point at the output tile
  add([1.42, 0.2, 0.7, 0.6], 18, 9, "#4a4540", (r) => {
    const cx = r[0] + r[2] / 2;
    const cy = r[1] + r[3] / 2;
    for (const t of [-0.13, 0.13]) {
      polyline(
        c,
        [
          P(cx + o[0] * (t - 0.09) + n[0] * 0.18, cy + o[1] * (t - 0.09) + n[1] * 0.18, 27),
          P(cx + o[0] * (t + 0.09), cy + o[1] * (t + 0.09), 27),
          P(cx + o[0] * (t - 0.09) - n[0] * 0.18, cy + o[1] * (t - 0.09) - n[1] * 0.18, 27),
        ],
        { stroke: "#ffcf3a", width: 2.4, join: "miter" },
      );
    }
    if (k === 0) pl(c, fE(r, 0.1, 0.9, 18, 21), "#ffcf3a");
    if (k === 1) pl(c, fS(r, 0.1, 0.9, 18, 21), "#ffcf3a");
  });
  // motor on the side away from the chute
  add([0.18, 0.48, 0.34, 1.04], 18, 11, "#4a4540", (r) => {
    box(c, r[0], r[1], r[2], r[3], 3, "#d9772a", 29);
    pl(c, fS(r, 0.2, 0.8, 21, 24), "#1a1816");
    pl(c, fE(r, 0.15, 0.85, 21, 24), "#1a1816");
  });
  // body, with its window and gauge
  add([0.58, 0.36, 0.8, 1.28], 18, 20, lighten(base, 0.12), (r) => {
    const gq = fE(r, 0.5, 0.5, 29, 29)[0] as Pt;
    pl(c, fS(r, 0.18, 0.82, 23, 33), "#0a0908");
    pl(c, fS(r, 0.26, 0.74, 27, 29), "#3a3530");
    circle(c, gq[0], gq[1], 4.2, { fill: "#a4a098", stroke: "#111", width: 1.3 });
    polyline(
      c,
      [
        [gq[0], gq[1]],
        [gq[0] + 2.4, gq[1] - 2],
      ],
      { stroke: "#111", width: 1.3, cap: "round", join: "round" },
    );
  });
  // lamp
  add([1.68, 1.3, 0.16, 0.16], 18, 7, "#3a3530", (r) => {
    const q = P(r[0] + 0.08, r[1] + 0.08, 28);
    circle(c, q[0], q[1], 3, { fill: "#fff0a0", stroke: LC, width: 1.2 });
    circle(c, q[0], q[1], 9, { fill: "#ffd27a", alpha: 0.3 });
  });

  const depth = (p: Part) => p.r[0] + p.r[2] / 2 + p.r[1] + p.r[3] / 2;
  parts.sort((a, b) => Number(a.z > 0) - Number(b.z > 0) || depth(a) - depth(b));
  for (const p of parts) {
    box(c, p.r[0], p.r[1], p.r[2], p.r[3], p.h, p.colour, p.z);
    p.deco?.(p.r);
  }

  // derrick on the body
  const u = rotR([0.58, 0.36, 0.8, 1.28], k);
  const tp = P(u[0] + u[2] / 2, u[1] + u[3] / 2, 38);
  const ap: Pt = [tp[0], tp[1] - 34];
  const f = (v: number) => Math.round(v * 10) / 10;
  const dp = `M${f(tp[0] - 14)} ${f(tp[1] + 2)}L${f(ap[0])} ${f(ap[1])}L${f(tp[0] + 14)} ${f(tp[1] + 2)}M${f(tp[0] - 8)} ${f(tp[1] - 13)}H${f(tp[0] + 8)}`;
  pathD(c, dp, { stroke: LC, width: 6, cap: "round", join: "round" });
  pathD(c, dp, { stroke: "#a4a098", width: 2.6, cap: "round", join: "round" });
  circle(c, ap[0], ap[1], 5, { fill: "#c8c4bc", stroke: LC, width: 2 });
  circle(c, ap[0], ap[1], 1.8, { fill: LC });
}

// ---- chest, 1 x 1, its north corner at the origin ----

const CHEST: Rect = [0.08, 0.08, 0.84, 0.84];
const CHEST_H = 22;
const CHEST_LID = 5;
/** The chest's height above the ground, px: its label sits above this. */
export const CHEST_TOP = CHEST_H + CHEST_LID;

/** The chest's shadow on the ground. Draw it before anything stands on the tile. */
export function drawChestShadow(c: Ctx): void {
  drawShadow(c, 0.06, 0.06, 0.88, 0.88, CHEST_TOP);
}

/**
 * The chest: a sturdy wooden crate in the factory's iron. Iron bands round the planks, a grey iron
 * lid with straps across it and a small orange latch (the mine's orange). One look, whatever its `rot`.
 */
export function drawChest(c: Ctx): void {
  const r = CHEST;
  const wood = "#c08a50";
  const iron = "#6a645c";
  const line = (a: Pt, b: Pt, stroke: string, width: number): void => {
    polyline(c, [a, b], { stroke, width, cap: "butt" });
  };
  /** A strip laid on a face: a thin outline, so the wood still shows round it. */
  const strip = (pts: readonly Pt[], fill: string): void => {
    poly(c, pts, { stroke: LC, width: 0.9, join: "round", fill });
  };
  box(c, r[0], r[1], r[2], r[3], CHEST_H, wood);
  // plank seams
  for (const z of [CHEST_H / 3, (2 * CHEST_H) / 3]) {
    line(P(r[0], r[1] + r[3], z), P(r[0] + r[2], r[1] + r[3], z), "#6a4220", 1.1);
    line(P(r[0] + r[2], r[1], z), P(r[0] + r[2], r[1] + r[3], z), "#4a2e14", 1.1);
  }
  // iron bands round both faces, each with a rivet at the top and the bottom
  for (const [u0, u1] of [
    [0.1, 0.26],
    [0.74, 0.9],
  ] as const) {
    strip(fS(r, u0, u1, 0, CHEST_H), iron);
    strip(fE(r, u0, u1, 0, CHEST_H), darken(iron, 0.3));
    const mid = (u0 + u1) / 2;
    for (const z of [3.5, CHEST_H - 3.5]) {
      for (const q of [fS(r, mid, mid, z, z)[0] as Pt, fE(r, mid, mid, z, z)[0] as Pt]) {
        circle(c, q[0], q[1], 1.15, { fill: "#c8c4bc" });
      }
    }
  }
  // the lid, an iron frame a little wider than the crate, with two straps across its top
  box(c, r[0] - 0.04, r[1] - 0.04, r[2] + 0.08, r[3] + 0.08, CHEST_LID, "#8a8278", CHEST_H);
  const top = CHEST_H + CHEST_LID;
  line(P(0.3, 0.12, top), P(0.3, 0.88, top), "#3a3530", 2);
  line(P(0.7, 0.12, top), P(0.7, 0.88, top), "#3a3530", 2);
  // the latch on the front, over the seam of the lid
  strip(fS(r, 0.42, 0.58, 9, 17), "#e0802c");
  const keyhole = fS(r, 0.5, 0.5, 12.2, 12.2)[0] as Pt;
  circle(c, keyhole[0], keyhole[1], 1.4, { fill: "#1a1816" });
}

// ---- belt, 1 x 1, its north corner at the origin ----

interface BeltGeo {
  o: Pt[];
  i: Pt[];
  /** Chevron placement for a travel `phase` (0..1 repeats the picture). */
  chevrons(phase: number): { pts: Pt[]; alpha: number }[];
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** The belt's shape. `from` is the travel direction of the belt that feeds it; a turn when it differs from `dir`. */
function beltGeo(dir: number, from: number | null): BeltGeo {
  const dv = DIR[dir] as readonly [number, number];
  const cx = 0.5;
  const cy = 0.5;
  if (from === null || from === dir) {
    const nv: readonly [number, number] = [-dv[1], dv[0]];
    const at = (t: number, s: number): Pt => [
      cx + dv[0] * t + nv[0] * s,
      cy + dv[1] * t + nv[1] * s,
    ];
    return {
      o: [at(-0.5, 0.36), at(0.5, 0.36)],
      i: [at(-0.5, -0.36), at(0.5, -0.36)],
      chevrons: (phase) => {
        const out: { pts: Pt[]; alpha: number }[] = [];
        for (let j = -1; j <= 3; j++) {
          const t = -0.33 + 0.33 * (j + phase);
          const alpha = clamp01((0.42 - Math.abs(t)) / 0.06);
          if (alpha > 0)
            out.push({ pts: [at(t - 0.08, 0.2), at(t + 0.08, 0), at(t - 0.08, -0.2)], alpha });
        }
        return out;
      },
    };
  }
  const a = DIR[from] as readonly [number, number];
  const pv: Pt = [cx - a[0] / 2 + dv[0] / 2, cy - a[1] / 2 + dv[1] / 2];
  const at = (th: number, r: number): Pt => [
    pv[0] + r * (-dv[0] * Math.cos(th) + a[0] * Math.sin(th)),
    pv[1] + r * (-dv[1] * Math.cos(th) + a[1] * Math.sin(th)),
  ];
  const o: Pt[] = [];
  const i: Pt[] = [];
  for (let j = 0; j <= 8; j++) {
    const th = ((j / 8) * Math.PI) / 2;
    o.push(at(th, 0.86));
    i.push(at(th, 0.14));
  }
  return {
    o,
    i,
    chevrons: (phase) => {
      const out: { pts: Pt[]; alpha: number }[] = [];
      for (let j = -1; j <= 2; j++) {
        const th = 0.42 + 0.73 * (j + phase);
        const alpha = clamp01(Math.min(th - 0.13, 1.42 - th) / 0.25);
        if (alpha > 0)
          out.push({ pts: [at(th - 0.13, 0.7), at(th + 0.15, 0.5), at(th - 0.13, 0.3)], alpha });
      }
      return out;
    },
  };
}

/**
 * Where an item `u` of the way along a belt tile is, in tile units from the tile's north corner,
 * written into `out`: the lane's middle, straight on a straight belt and round the same arc as the
 * belt's surface on a turn. `u` 0 is the edge it comes in at, 1 the edge it leaves by; below 0 it
 * is still on the feeding belt, along that belt's way. Allocates nothing.
 */
export function beltPoint(
  dir: number,
  from: number | null,
  u: number,
  out: [number, number],
): void {
  const dv = DIR[dir] as readonly [number, number];
  if (from === null || from === dir) {
    out[0] = 0.5 + dv[0] * (u - 0.5);
    out[1] = 0.5 + dv[1] * (u - 0.5);
    return;
  }
  const a = DIR[from] as readonly [number, number];
  if (u < 0) {
    out[0] = 0.5 - a[0] / 2 + a[0] * u;
    out[1] = 0.5 - a[1] / 2 + a[1] * u;
    return;
  }
  const th = (Math.min(1, u) * Math.PI) / 2;
  const r = 0.5;
  out[0] = 0.5 - a[0] / 2 + dv[0] / 2 + r * (-dv[0] * Math.cos(th) + a[0] * Math.sin(th));
  out[1] = 0.5 - a[1] / 2 + dv[1] / 2 + r * (-dv[1] * Math.cos(th) + a[1] * Math.sin(th));
}

const lift = (pts: readonly Pt[], z: number): Pt[] => pts.map((q) => P(q[0], q[1], z));

/** The belt's dark bed. Draw the beds of all belts, then their tops, so neighbours join cleanly. */
export function drawBeltBase(c: Ctx, dir: number, from: number | null = null): void {
  const t = beltGeo(dir, from);
  poly(c, lift(t.o.concat(t.i.slice().reverse()), 0), {
    fill: "#1a1816",
    stroke: LC,
    width: 2.4,
    join: "round",
  });
}

/** The belt's surface with its chevrons; `phase` 0..1 slides them along the travel direction. */
export function drawBeltTop(c: Ctx, dir: number, from: number | null = null, phase = 0): void {
  const t = beltGeo(dir, from);
  const ph = phase - Math.floor(phase);
  poly(c, lift(t.o.concat(t.i.slice().reverse()), 5), {
    fill: "#4a4540",
    stroke: "#4a4540",
    width: 0.8,
  });
  for (const ch of t.chevrons(ph)) {
    polyline(c, lift(ch.pts, 5), {
      stroke: "#e0802c",
      width: 3,
      join: "miter",
      cap: "butt",
      alpha: ch.alpha,
    });
  }
  for (const edge of [t.o, t.i]) {
    polyline(c, lift(edge, 5), { stroke: LC, width: 5.4, cap: "butt", join: "round" });
    polyline(c, lift(edge, 5), { stroke: "#8a8278", width: 2.2, cap: "butt", join: "round" });
  }
}

/** A whole belt tile: bed, then top. */
export function drawBelt(c: Ctx, dir: number, from: number | null = null, phase = 0): void {
  drawBeltBase(c, dir, from);
  drawBeltTop(c, dir, from, phase);
}

/**
 * An item riding a belt, `g.onBelt`: small, standing on the belt surface at tile position (x, y)
 * (tile units, relative to the same origin as the belt).
 */
export function drawBeltItem(c: Ctx, item: ItemId, x: number, y: number): void {
  const q = P(x, y, 5);
  placed(c, { x: q[0], y: q[1] + 2 }, () => drawBeltItemBody(c, item));
}

/**
 * One item as it rides, at the origin: a small dark plate with a light rim under it, so dark coal
 * and grey iron ore read against the dark belt bed as well as the bright copper does, then the item.
 */
export function drawBeltItemBody(c: Ctx, item: ItemId): void {
  ellipse(c, 0, 0, 9, 4.6, { fill: "#26221f", stroke: "#d8cfc0", width: 1.6 });
  placed(c, { sx: 0.62 }, () => drawItem(c, item));
}

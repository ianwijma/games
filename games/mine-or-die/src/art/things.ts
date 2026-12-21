/**
 * Upright things on the ground: ore lumps, trees, stumps, saplings and the pit. Ports of `E.ore`,
 * `E.stump`, `E.sapling`, `E.pit` (w4.js) and `g.conifer`, `g.leafy` (g1.js). Each draws at the
 * origin, the thing's foot at (0, 0); the sprite cache places the canvas around it.
 */
import {
  box,
  type Ctx,
  circle,
  ellipse,
  faceQ,
  H,
  LC,
  OL,
  OR,
  P,
  type Pt,
  pathD,
  placed,
  poly,
  polyline,
  rect,
} from "./draw";
import type { GroundKind } from "./terrain";

export type OreKind = Exclude<GroundKind, "l">;

const LEAF = { hi: "#6aa36a", mid: "#3c6647", dk: "#254231", trunk: "#6a4a2e" };

/** An ore lump, base at the origin, at its own scale `s`. */
export function drawOre(c: Ctx, kind: OreKind, s = 1): void {
  placed(c, { sx: s }, () => {
    if (kind === "i") {
      const body: Pt[] = [
        [-9, 0],
        [-10, -7],
        [-4, -15],
        [4, -13],
        [10, -5],
        [8, 0],
      ];
      const lit: Pt[] = [
        [-4, -15],
        [4, -13],
        [10, -5],
        [1, -7],
      ];
      const dark: Pt[] = [
        [1, -7],
        [10, -5],
        [8, 0],
        [0, 0],
      ];
      poly(c, body, { ...OR, fill: "#9db4cc" });
      poly(c, lit, { fill: "#d4e2f0" });
      poly(c, dark, { fill: "#5d7388" });
      const glint: Pt[] = [
        [-5, -9],
        [-1, -2],
      ];
      polyline(c, glint, { stroke: "#e8f2fc", width: 1.2 });
    } else if (kind === "c") {
      circle(c, -4, -6, 6.5, { ...OR, fill: "#e0802c" });
      circle(c, 5, -5, 5.5, { ...OR, fill: "#c86a1c" });
      circle(c, -6, -8, 2.2, { fill: "#ffc08a" });
      circle(c, 3, -7, 1.8, { fill: "#ffc08a" });
      circle(c, 7, -2, 1.6, { fill: "#4aa88a" });
    } else if (kind === "k") {
      const lump: Pt[] = [
        [-9, 0],
        [-10, -6],
        [-5, -13],
        [3, -14],
        [9, -8],
        [8, 0],
      ];
      const facet: Pt[] = [
        [-5, -13],
        [3, -14],
        [0, -8],
      ];
      poly(c, lump, { fill: "#17151a", stroke: "#7a7a8c", width: 1.6, join: "round" });
      poly(c, facet, { fill: "#4a4a5c" });
      pathD(c, "M-6 -6L-3 -10M2 -5L5 -8", {
        stroke: "#c4c4de",
        width: 1.4,
        cap: "round",
      });
    } else {
      ellipse(c, 0, -6, 10, 7.5, { ...OR, fill: "#d2cbbb" });
      ellipse(c, 2, -3, 8, 4.5, { fill: "#a8a090" });
      ellipse(c, -3, -9, 4, 2.4, { fill: "#f2ede0" });
      pathD(c, "M-1 -12L2 -6L-2 -2", { stroke: "#6a6458", width: 1.1 });
    }
  });
}

const shadow = (c: Ctx, cx: number, rx: number, ry: number, alpha: number): void => {
  ellipse(c, cx, 0, rx, ry, { fill: "#000", alpha });
};

/** A pine: `tall` is the bigger of the two. Foot at the origin, scale 1. */
export function drawConifer(c: Ctx, tall: boolean): void {
  const tiers = tall
    ? [
        [15, 17, -7],
        [12, 16, -18],
        [8.5, 15, -29],
      ]
    : [
        [13, 15, -6],
        [10, 14, -16],
        [7, 13, -25],
      ];
  shadow(c, 9, 15, 5, 0.5);
  rect(c, -2.6, -9, 5.2, 9.5, 0, { ...OR, fill: LEAF.trunk });
  for (const [w, h, y0] of tiers as [number, number, number][]) {
    const all: Pt[] = [
      [-w, y0],
      [-w * 0.5, y0 + 2.6],
      [0, y0 + 0.6],
      [w * 0.5, y0 + 2.6],
      [w, y0],
      [0, y0 - h],
    ];
    poly(c, all, { fill: LEAF.dk });
    poly(
      c,
      [
        [-w, y0],
        [-w * 0.5, y0 + 2.6],
        [0, y0 + 0.6],
        [0, y0 - h],
      ],
      { fill: LEAF.mid },
    );
    poly(c, all, OR);
    pathD(c, `M${-w + 3} ${y0 - 1.6}L-1.4 ${y0 - h + 4}`, {
      stroke: LEAF.hi,
      width: 1.3,
      cap: "round",
      alpha: 0.85,
    });
  }
}

/** A leaf tree; `seed` (0 to 3) changes the shape of the crown. Foot at the origin, scale 1. */
export function drawLeafy(c: Ctx, seed: number): void {
  const blob = (cx: number, cy: number, r: number, fill: string, outline: boolean, sd: number) => {
    const pts: Pt[] = [];
    for (let k = 0; k < 8; k++) {
      const a = ((k + 0.5) / 8) * 6.2832;
      const rr = r * (0.88 + 0.22 * H(k, sd, 51));
      pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.9]);
    }
    poly(c, pts, outline ? { ...OR, fill } : { fill });
  };
  shadow(c, 9, 15, 5, 0.5);
  const trunk = "M0 0V-20M0 -12L-7 -20M0 -15L7 -23";
  pathD(c, trunk, { stroke: LC, width: 6.6, cap: "round", join: "round" });
  pathD(c, trunk, { stroke: "#8a6a48", width: 3.4, cap: "round", join: "round" });
  const crowns: [number, number, number][] = [
    [-7, -27, 10],
    [8, -29, 9.5],
    [0, -38, 11],
  ];
  crowns.forEach(([cx, cy, r], i) => {
    const sd = seed * 3 + i;
    blob(cx, cy, r, LEAF.dk, true, sd);
    blob(cx - 1.8, cy - 2, r * 0.66, LEAF.mid, false, sd);
    blob(cx - 3.6, cy - 4.2, r * 0.26, LEAF.hi, false, sd);
  });
}

/**
 * The tree stump a felled tree leaves: low and dark, as wide as the trunk it was cut from, with
 * roots and a shadow lying flush on the tile so it reads as ground, not as something to pick up.
 */
export function drawStump(c: Ctx): void {
  const bark = "#4a3624";
  ellipse(c, 1, 0.6, 11, 3.4, { fill: "#000", alpha: 0.42 });
  // Roots: flat flares that sink into the tile.
  for (const pts of [
    [
      [-4, -1.6],
      [-10, 1.2],
      [-5.5, 1.8],
    ],
    [
      [4, -1.6],
      [10.5, 0.8],
      [5.5, 1.9],
    ],
    [
      [-1.5, 0.6],
      [-3, 3.2],
      [2.5, 2.6],
    ],
  ] as Pt[][]) {
    poly(c, pts, { ...OR, width: 1.4, fill: bark });
  }
  pathD(c, "M-5.6,-4 L-6.2,0.4 Q0,3.2 6.2,0.4 L5.6,-4Z", { ...OR, fill: bark });
  pathD(c, "M-2,-3.4 L-2.2,1.6 M2.4,-3.4 L2.6,1.4", { stroke: "#2e2216", width: 1, alpha: 0.7 });
  ellipse(c, 0, -4, 5.6, 2.8, { ...OR, fill: "#ad9266" });
  ellipse(c, 0, -4, 3.6, 1.8, { stroke: "#6c5536", width: 0.9 });
  ellipse(c, 0, -4, 1.3, 0.65, { fill: "#6c5536" });
}

/**
 * The lit outline of the tile being worked, in the G1 style of the mine's output tile: a soft fill,
 * a solid edge with a glow, all in the worker's own colour (owner, D1 play test: two workers, two
 * colours). A dark under-stroke keeps the edge readable on ore and on dark ground. The sprite's
 * anchor is the tile's top corner, like a ground tile's.
 */
export function drawWorkTile(c: Ctx, colour: string): void {
  const e = 0.03;
  const tile: Pt[] = [P(e, e), P(1 - e, e), P(1 - e, 1 - e), P(e, 1 - e)];
  poly(c, tile, { fill: colour, alpha: 0.3 });
  // Outer glow, then a dark under-stroke and a solid edge that stay readable on blue iron and grass.
  poly(c, tile, { stroke: colour, width: 12, alpha: 0.2, join: "round" });
  poly(c, tile, { stroke: colour, width: 7, alpha: 0.32, join: "round" });
  poly(c, tile, { stroke: "#120c04", width: 5.5, alpha: 0.6, join: "round" });
  poly(c, tile, { stroke: colour, width: 3, join: "round" });
}

/** A planted sapling (planting comes in step 3; the sprite is part of the approved set). */
export function drawSapling(c: Ctx): void {
  ellipse(c, 4, 0, 7, 2.6, { fill: "#000", alpha: 0.45 });
  pathD(c, "M0 0V-13", { stroke: LC, width: 4.2, cap: "round" });
  pathD(c, "M0 0V-13", { stroke: "#8a7a5a", width: 2, cap: "round" });
  ellipse(c, -4.5, -13, 4.8, 2.6, { ...OR, fill: "#7ea040" }, (-25 * Math.PI) / 180);
  ellipse(c, 4.5, -15, 4.8, 2.6, { ...OR, fill: "#8fb44c" }, (25 * Math.PI) / 180);
  ellipse(c, 0, -19, 2.4, 3.6, { ...OR, fill: "#9cc458" });
}

/** The pit, 3 x 3 tiles, its north corner at the origin: a rim, a furnace glow, hazard stripes. */
export function drawPit(c: Ctx): void {
  const w = 3;
  const d = 3;
  box(c, 0, 0, w, d, 8, "#6a645c");
  const i = 0.45;
  const hole = (inset: number, dy = 0): Pt[] =>
    [
      P(inset, inset, 8),
      P(w - inset, inset, 8),
      P(w - inset, d - inset, 8),
      P(inset, d - inset, 8),
    ].map((p): Pt => [p[0], p[1] + dy]);
  poly(c, hole(i), { ...OL, fill: "#0a0908" });
  c.save();
  c.beginPath();
  hole(i).forEach((p, k) => {
    if (k === 0) c.moveTo(p[0], p[1]);
    else c.lineTo(p[0], p[1]);
  });
  c.closePath();
  c.clip();
  poly(c, hole(i, 16), { fill: "#ff8a1f" });
  poly(c, hole(i, 16), { stroke: "#ffd36a", width: 5, alpha: 0.6 });
  c.restore();
  poly(c, hole(0.9, 6), { stroke: "#2a2420", width: 1.6, alpha: 0.8 });
  for (let k = 0; k < 12; k += 2) {
    poly(c, faceQ(0, 0, w, d, k / 12, (k + 1) / 12, 0, 8), { ...OL, fill: "#222222" });
  }
}

/** The soft furnace light around the pit, centred on the sprite, radius 130. */
export function drawPitGlow(c: Ctx): void {
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 130);
  g.addColorStop(0, "rgba(255,138,31,0.5)");
  g.addColorStop(1, "rgba(255,138,31,0)");
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, 130, 0, Math.PI * 2);
  c.fill();
}

/** What the pit's rim throws on the ground: `E.shadow(x, y, 3, 3, 8)`. */
export function drawPitShadow(c: Ctx): void {
  const fp = [P(0, 0), P(3, 0), P(3, 3), P(0, 3)];
  const sx = 8 * 0.96;
  const sy = 8 * 0.45;
  // One path, one fill: the copies overlap and must not darken each other.
  c.beginPath();
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    fp.forEach((p, k) => {
      const x = p[0] + sx * t;
      const y = p[1] + sy * t;
      if (k === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    });
    c.closePath();
  }
  c.globalAlpha = 0.6;
  c.fillStyle = "#000";
  c.fill();
  c.globalAlpha = 1;
}

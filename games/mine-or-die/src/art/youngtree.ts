/**
 * The young tree of step 3 (G5, decision 293): a planted sapling inside a small fence of posts and
 * rails, in two stages (a sprout and a young tree that is nearly grown), as a conifer and as a
 * leafy tree. It draws with its foot at the origin, like `drawStump`. The fence is the "planted,
 * leave it" signal.
 */
import { type Ctx, circle, ellipse, LC, OR, type Pt, pathD, poly, rect, seg } from "./draw";

export type YoungKind = "pine" | "leaf";
/** 1 is a sprout, 2 is a young tree that is nearly grown. */
export type YoungStage = 1 | 2;

/** Fresh new growth reads lighter and yellower than the deep green of a full tree. */
const FRESH = { hi: "#b4d868", leaf1: "#7ea040", dk: "#4f7a2c" };
const WOOD = { mid: "#d9a868", lit: "#e8c488", trunk: "#8a6a48" };

/** Stage two of the leafy tree is drawn at this fraction of its first size (32.5 px tall to about 26.7). */
export const LEAF_TWO_SCALE = 0.82;

/** The planting mound: a shadow, a dark ring of turned earth, a mound and a few clods. */
function mound(c: Ctx): void {
  ellipse(c, 1, 0.8, 12.5, 4.2, { fill: "#000", alpha: 0.4 });
  ellipse(c, 0, 0.4, 10, 3.5, { fill: "#2e2014" });
  pathD(c, "M-7 0.6 Q-7 -3.6 0 -4.4 Q7 -3.6 7 0.6 Q0 3.2 -7 0.6Z", {
    ...OR,
    width: 1.4,
    fill: "#5a4129",
  });
  ellipse(c, -1, -3.4, 4.6, 1.3, { fill: "#7a5a38" });
  circle(c, -9, 1.6, 1, { fill: "#6a4a2e" });
  circle(c, 9.5, 0.8, 1.1, { fill: "#6a4a2e" });
  circle(c, 5.5, 3.2, 0.9, { fill: "#8a6a48" });
}

function trunk(c: Ctx, h: number, w: number): void {
  pathD(c, `M0 0.4V${-h}`, { stroke: LC, width: w + 2.6, cap: "round" });
  pathD(c, `M0 0.4V${-h}`, { stroke: WOOD.trunk, width: w, cap: "round" });
}

/** Conifer tiers, each `[half width, height, base y]`. */
function tiers(c: Ctx, list: [number, number, number][]): void {
  for (const [w, h, y0] of list) {
    const all: Pt[] = [
      [-w, y0],
      [-w * 0.5, y0 + 2.2],
      [0, y0 + 0.5],
      [w * 0.5, y0 + 2.2],
      [w, y0],
      [0, y0 - h],
    ];
    poly(c, all, { fill: FRESH.dk });
    poly(
      c,
      [
        [-w, y0],
        [-w * 0.5, y0 + 2.2],
        [0, y0 + 0.5],
        [0, y0 - h],
      ],
      { fill: FRESH.leaf1 },
    );
    poly(c, all, OR);
    pathD(c, `M${-w + 2.6} ${y0 - 1.4}L-1.2 ${y0 - h + 3.6}`, {
      stroke: FRESH.hi,
      width: 1.2,
      cap: "round",
      alpha: 0.9,
    });
  }
}

/** A round clump of leaves: dark body, a lit inner shape, a highlight. */
function blob(c: Ctx, cx: number, cy: number, r: number): void {
  const pts: Pt[] = [];
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.9]);
  }
  poly(c, pts, { ...OR, fill: FRESH.dk });
  const mid = pts.map(
    (p): Pt => [cx + (p[0] - cx) * 0.68 - r * 0.15, cy + (p[1] - cy) * 0.68 - r * 0.2],
  );
  poly(c, mid, { fill: FRESH.leaf1 });
  circle(c, cx - r * 0.38, cy - r * 0.45, r * 0.22, { fill: FRESH.hi });
}

/** The plant itself, without the mound or the fence. */
function plant(c: Ctx, kind: YoungKind, stage: YoungStage): void {
  if (kind === "pine") {
    if (stage === 1) {
      trunk(c, 6, 2.2);
      tiers(c, [[5.5, 9, -4]]);
    } else {
      trunk(c, 11, 2.8);
      tiers(c, [
        [8.5, 10, -5.5],
        [6, 9.5, -12.5],
      ]);
    }
  } else if (stage === 1) {
    trunk(c, 9, 2.2);
    blob(c, 0, -13, 6);
  } else {
    // Drawn at LEAF_TWO_SCALE of its first shape so it stays under 70% of the smallest full leafy
    // tree (growth must show in the last step); the shape and colours are the approved ones.
    c.save();
    c.scale(LEAF_TWO_SCALE, LEAF_TWO_SCALE);
    const boughs = "M0 0.4V-15M0 -9L-4.6 -14M0 -11L4.6 -16";
    pathD(c, boughs, { stroke: LC, width: 5.6, cap: "round", join: "round" });
    pathD(c, boughs, { stroke: WOOD.trunk, width: 2.8, cap: "round", join: "round" });
    blob(c, -5.5, -19, 6.6);
    blob(c, 5.8, -21, 6.2);
    blob(c, 0, -25.5, 7.2);
    c.restore();
  }
}

/** The fence's four corner posts, back, right, front, left, around the mound. */
const POSTS: readonly Pt[] = [
  [0, -6.4],
  [12.4, 0],
  [0, 6.4],
  [-12.4, 0],
];
const POST_H = 9;
const RAIL_Z = 5.2;

function rail(c: Ctx, a: Pt, b: Pt): void {
  seg(c, [a[0], a[1] - RAIL_Z], [b[0], b[1] - RAIL_Z], LC, 3.4, undefined, "butt");
  seg(c, [a[0], a[1] - RAIL_Z], [b[0], b[1] - RAIL_Z], WOOD.mid, 1.7, undefined, "butt");
}

function post(c: Ctx, p: Pt): void {
  rect(c, p[0] - 1.8, p[1] - POST_H, 3.6, POST_H + 1, 0.8, {
    ...OR,
    width: 1.4,
    fill: WOOD.mid,
  });
  rect(c, p[0] - 1.8, p[1] - POST_H, 1.5, POST_H + 1, 0.6, { fill: WOOD.lit });
}

/** A young tree: a mound in a small fence of posts and rails, foot at the origin. */
export function drawYoungTree(c: Ctx, kind: YoungKind, stage: YoungStage): void {
  const [back, right, front, left] = POSTS as [Pt, Pt, Pt, Pt];
  mound(c);
  // the back half of the fence first, then the plant, then the front half
  post(c, back);
  rail(c, left, back);
  rail(c, back, right);
  post(c, left);
  post(c, right);
  plant(c, kind, stage);
  rail(c, left, front);
  rail(c, front, right);
  post(c, front);
}

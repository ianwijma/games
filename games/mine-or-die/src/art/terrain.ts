/**
 * Terrain drawings: ground, ore ground, water and the mountain, ported from `E.tile` (w4.js) and
 * `g.rock` (g1.js). Each draws one tile at the origin: tile (0, 0), the diamond's top corner at
 * (0, 0). Variants that the mockup took from the tile's position (shade, specks, blots) are
 * arguments here, so a handful of sprites serves every tile.
 */
import {
  type Ctx,
  circle,
  darken,
  ellipse,
  H,
  LC,
  lerp,
  lighten,
  OL,
  P,
  type Pt,
  pathD,
  placed,
  poly,
  seg,
} from "./draw";

/** Ground and ore tint: flat, then iron, copper, coal, stone. */
export type GroundKind = "l" | "i" | "c" | "k" | "s";

const GV: Record<GroundKind, readonly [string, string, string]> = {
  l: ["#33302c", "#2b2825", "#3a3631"],
  i: ["#3c4854", "#36424e", "#435060"],
  c: ["#623d25", "#56331f", "#6e4429"],
  k: ["#2a232e", "#241e28", "#302834"],
  s: ["#66645d", "#5b5953", "#72706a"],
};
const SPECK: Record<Exclude<GroundKind, "l">, string> = {
  i: "#9db4cc",
  c: "#e0802c",
  k: "#17151a",
  s: "#d2cbbb",
};
const WATER = ["#123a35", "#0f302c"] as const;
const SHALLOW = ["#1f5c54", "#1a504a"] as const;
const BANK = "#1a1512";
const FOAM = "#58b8a0";
const ROCK = {
  nw: "#8d8379",
  ne: "#7a7168",
  sw: "#5f5750",
  se: "#3f3934",
  fS: "#4a443e",
  fE: "#332f2b",
};
const STRATA = "#1e1b18";
const ASH = "#c4bcae";

/** The colour of the ground behind everything. */
export const GROUND_BACK = "#2b2825";

export interface GroundSpec {
  kind: GroundKind;
  /** 0 to 2: the three tints; the mockup picked one from the tile's hash. */
  shade: 0 | 1 | 2;
  /** A dark blot on a flat ground tile (the mockup's 18% of the lightest tint). */
  blot: boolean;
  /** Water lies to the south or the east: draw the bank face there. */
  bankS: boolean;
  bankE: boolean;
  /** Which of the ore speck layouts. */
  speck: number;
}

/** The ground tile's tint from its hash: the mockup's thresholds. */
export const shadeOf = (h: number): 0 | 1 | 2 => (h < 0.6 ? 0 : h < 0.85 ? 1 : 2);

const bankFace = (c: Ctx, p: Pt, q: Pt, depth: number, colour: string): void => {
  poly(c, [P(p[0], p[1], 0), P(q[0], q[1], 0), P(q[0], q[1], -depth), P(p[0], p[1], -depth)], {
    ...OL,
    fill: colour,
  });
  seg(c, P(p[0], p[1], -depth), P(q[0], q[1], -depth), FOAM, 2.2, 0.85);
};

export function drawGround(c: Ctx, s: GroundSpec): void {
  const col = GV[s.kind][s.shade];
  if (s.bankS) bankFace(c, [0, 1], [1, 1], 8, BANK);
  if (s.bankE) bankFace(c, [1, 1], [1, 0], 8, darken(BANK, 0.18));
  const top = [P(0, 0), P(1, 0), P(1, 1), P(0, 1)];
  poly(c, top, { fill: col, stroke: "rgba(14,12,11,0.9)", width: 1 });
  poly(c, [P(0.1, 0.1), P(0.9, 0.1), P(0.9, 0.9), P(0.1, 0.9)], {
    stroke: darken(col, 0.35),
    width: 1,
    alpha: 0.85,
  });
  for (const q of [P(0.2, 0.2), P(0.8, 0.2), P(0.8, 0.8), P(0.2, 0.8)]) {
    circle(c, q[0], q[1], 1.3, { fill: lighten(col, 0.22) });
  }
  if (s.kind === "l" && s.blot) {
    const q = P(0.5, 0.55);
    ellipse(c, q[0], q[1], 9, 4, { fill: "#000", alpha: 0.22 });
  }
  if (s.kind !== "l") {
    for (let i = 0; i < 3; i++) {
      const q = P(0.2 + H(s.speck, 5, 20 + i) * 0.6, 0.2 + H(s.speck, 5, 30 + i) * 0.6);
      poly(
        c,
        [
          [q[0] - 3, q[1]],
          [q[0], q[1] - 1.7],
          [q[0] + 3, q[1]],
          [q[0], q[1] + 1.7],
        ],
        s.kind === "k" ? { fill: SPECK.k, stroke: "#6a6a7a", width: 0.8 } : { fill: SPECK[s.kind] },
      );
    }
  }
}

export interface WaterSpec {
  /** Land touches it: the lighter, shallow colour. */
  shallow: boolean;
  /** 0 to 2: dark tint no wave, dark tint with a wave, light tint with a wave. */
  variant: 0 | 1 | 2;
}

export function drawWater(c: Ctx, s: WaterSpec): void {
  // Water lies 8 px below the ground.
  const col = (s.shallow ? SHALLOW : WATER)[s.variant === 2 ? 1 : 0];
  poly(c, [P(0, 0, -8), P(1, 0, -8), P(1, 1, -8), P(0, 1, -8)], {
    fill: col,
    stroke: col,
    width: 0.6,
  });
  if (s.variant > 0) {
    const q = P(0.5, 0.5, -8);
    placed(c, { x: q[0], y: q[1] }, () => {
      pathD(c, "M-9 0q4.5 -3.6 9 0t9 0", {
        stroke: "#6fd0b4",
        width: 1.6,
        cap: "round",
        alpha: 0.75,
      });
    });
  }
}

/** Mountain heights by depth (how far inside the mountain a tile lies), and the jitter step. */
export const ROCK_BASE = [0, 16, 32, 48] as const;
export const ROCK_JITTER = [0, 3, 6] as const;

/**
 * A cliff face seen from the front, `dz` px tall, standing on a floor `dz` below the tile's top.
 * Drawn with its foot on the tile's edge at height 0. `side` is the south or the east face.
 */
export function drawRockFace(c: Ctx, side: "S" | "E", dz: number, shade: number): void {
  const p: Pt = side === "S" ? [0, 1] : [1, 1];
  const q: Pt = side === "S" ? [1, 1] : [1, 0];
  const fill = darken(side === "S" ? ROCK.fS : ROCK.fE, shade * 0.12);
  poly(c, [P(p[0], p[1], dz), P(q[0], q[1], dz), P(q[0], q[1], 0), P(p[0], p[1], 0)], {
    fill,
    stroke: LC,
    width: 1.5,
    join: "round",
  });
  for (let k = 1; k * 13 < dz; k++) {
    seg(c, P(p[0], p[1], dz - k * 13), P(q[0], q[1], dz - k * 13), STRATA, 1.3, 0.7);
  }
}

export interface RockCapSpec {
  /** Depth 1 to 3. */
  level: 1 | 2 | 3;
  /** The peak's height step 0 to 2 and where it sits over the tile, each 0 to 1. */
  peak: number;
  ax: number;
  ay: number;
  shade: number;
}

/** The faceted top of a mountain tile, drawn with the tile's top at height 0. */
export function drawRockCap(c: Ctx, s: RockCapSpec): void {
  const l = s.level;
  const cap = [0, 7, 13, 20][l] as number;
  const capVar = [0, 7, 12, 16][l] as number;
  const A = P(0, 0);
  const B = P(1, 0);
  const C = P(1, 1);
  const D = P(0, 1);
  const ap = P(0.32 + s.ax * 0.36, 0.32 + s.ay * 0.36, cap + s.peak * capVar);
  const tri = (a: Pt, b: Pt, fill: string) =>
    poly(c, [a, b, ap], {
      fill: darken(fill, s.shade * 0.1),
      stroke: LC,
      width: 1.5,
      join: "round",
    });
  tri(A, B, ROCK.ne);
  tri(A, D, ROCK.nw);
  tri(B, C, ROCK.se);
  tri(D, C, ROCK.sw);
  if (l === 3) {
    poly(c, [lerp(ap, A, 0.4), lerp(ap, B, 0.4), lerp(ap, C, 0.32), lerp(ap, D, 0.4)], {
      fill: ASH,
      stroke: LC,
      width: 1.2,
      join: "round",
    });
    seg(c, ap, lerp(ap, C, 0.32), ROCK.nw, 1);
    seg(c, ap, lerp(ap, B, 0.4), ROCK.nw, 1);
    seg(c, ap, lerp(ap, D, 0.4), ROCK.nw, 1);
  } else {
    seg(c, lerp(ap, A, 0.15), lerp(ap, A, 0.8), lighten(ROCK.nw, 0.25), 1.1);
  }
}

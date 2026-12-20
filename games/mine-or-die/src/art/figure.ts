/**
 * The player figure: four facings, a working pose, any colour. A port of `g.fig` (g1.js).
 * Facing numbers are the rules': 0 = +x (down right), 1 = +y (down left), 2 = -x (up left),
 * 3 = -y (up right). Facings 2 and 3 show the back; 1 and 3 are the mirror of 0 and 2.
 */
import {
  type Ctx,
  circle,
  darken,
  ellipse,
  lighten,
  type Pt,
  pathD,
  placed,
  poly,
  rect,
} from "./draw";

export interface FigureSpec {
  face: 0 | 1 | 2 | 3;
  work: boolean;
}

/** How big a figure is drawn, against the tile: the mockup's 0.86. */
export const FIGURE_SCALE = 0.86;

export function drawFigure(c: Ctx, colour: string, spec: FigureSpec): void {
  const back = spec.face >= 2;
  const flip = spec.face === 1 || spec.face === 3 ? -1 : 1;
  const dir = back ? -1 : 1;
  const b = colour;
  const dk = darken(b, 0.5);
  const hat = lighten(b, 0.28);
  const skin = "#d9b48a";
  const ol = { stroke: darken(b, 0.8), width: 1.7, join: "round" as const };
  const arm = (ax: number) => {
    rect(c, ax, -28, 5.5, 15, 2.7, { ...ol, fill: b });
    circle(c, ax + 2.75, -13, 2.5, { ...ol, fill: skin });
  };

  placed(c, { sx: FIGURE_SCALE }, () => {
    ellipse(c, 6, 1, 13, 4.5, { fill: "#000", alpha: 0.6 });
    placed(c, { sx: flip, sy: 1 }, () => {
      for (const lx of [-6.5, 1]) {
        rect(c, lx, -13, 5.5, 13, 1.6, { ...ol, fill: dk });
        rect(c, lx + (dir > 0 ? 0 : -2.5), -3.4, 8, 3.4, 1.2, { fill: "#1a1816" });
      }
      if (spec.work) arm(dir > 0 ? -13 : 7.5);
      else {
        arm(-13);
        arm(7.5);
      }
      rect(c, -8.5, -30, 17, 19, 4, { ...ol, fill: b });
      rect(c, -8.5, -17, 17, 3.2, 0, { fill: dk });
      if (back) {
        rect(c, -6.5, -28, 11, 10.5, 2.2, { ...ol, fill: darken(b, 0.32) });
        pathD(c, "M-4 -24.5h6M-4 -21.5h6", { stroke: lighten(b, 0.1), width: 1.1, alpha: 0.7 });
      } else {
        rect(c, -1.5, -27, 8, 7, 1.8, { fill: lighten(b, 0.25) });
      }
      if (spec.work) {
        // The raised arm swings the hands: turned about the shoulder.
        const sx = dir * 9.8;
        placed(c, { x: sx, y: -27, rot: (dir * 38 * Math.PI) / 180 }, () => {
          rect(c, -2.75, -16, 5.5, 17, 2.7, { ...ol, fill: b });
          circle(c, 0, -17, 3.1, { ...ol, fill: skin });
        });
      }
      const hx = dir * 1.5;
      if (back) {
        circle(c, hx, -38, 8.6, { ...ol, fill: darken(hat, 0.45) });
        circle(c, -9.8, -36.4, 2, { ...ol, fill: skin });
      } else {
        circle(c, hx, -38, 8.6, { ...ol, fill: skin });
        circle(c, 2.4, -37.6, 1.5, { fill: "#1a1a1a" });
        circle(c, 7.2, -37.6, 1.5, { fill: "#1a1a1a" });
      }
      pathD(c, `M${hx - 10},-39 C${hx - 10},-53 ${hx + 10},-53 ${hx + 10},-39 Z`, {
        ...ol,
        fill: hat,
      });
      rect(c, hx - 11 + (dir > 0 ? 0 : -3), -41, 25, 3.4, 1.5, { ...ol, fill: hat });
      if (back) {
        circle(c, hx + 3, -47, 2.6, { fill: darken(hat, 0.4) });
      } else {
        circle(c, hx + 4, -47, 9, { fill: "#ffd27a", alpha: 0.12 });
        circle(c, hx + 4, -47, 6, { fill: "#ffd27a", alpha: 0.2 });
        circle(c, hx + 4, -47, 3.5, { fill: "#fff6c8", stroke: darken(b, 0.8), width: 1 });
      }
      if (spec.work) {
        pathD(c, `M${dir * 19} -51q${dir * 8} 4 ${dir * 7} 14`, {
          stroke: "#f2efe6",
          width: 1.6,
          cap: "round",
          alpha: 0.8,
        });
        for (const [qx, qy] of [
          [21, -24],
          [27, -30],
          [17, -19],
        ] as const) {
          const pts: Pt[] = [
            [dir * qx - 2, qy],
            [dir * qx, qy - 2.4],
            [dir * qx + 2, qy],
            [dir * qx, qy + 2.4],
          ];
          poly(c, pts, { fill: "#ffd36a" });
        }
      }
    });
  });
}

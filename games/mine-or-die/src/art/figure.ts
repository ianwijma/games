/**
 * The player figure: four facings, any colour, and a pose. A port of `g.fig` (g1.js), with the
 * poses added: standing, four frames of a walk cycle, and four frames of a tool swing for mining
 * (a pick) and for chopping (an axe). Facing numbers are the rules': 0 = +x (down right),
 * 1 = +y (down left), 2 = -x (up left), 3 = -y (up right). Facings 2 and 3 show the back; 1 and 3
 * are the mirror of 0 and 2.
 *
 * A pose is one small integer so the sprite cache can key on it without building strings.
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

/** Frames in a walk cycle and in a swing. */
export const POSE_FRAMES = 4;
export const POSE_IDLE = 0;
/** Poses: 0 standing, 1 to 4 walking, 5 to 8 swinging the pick, 9 to 12 swinging the axe. */
export const POSE_COUNT = 13;
export const walkPose = (frame: number): number => 1 + (frame & 3);
export const swingPose = (chop: boolean, frame: number): number => (chop ? 9 : 5) + (frame & 3);

export interface FigureSpec {
  face: 0 | 1 | 2 | 3;
  /** See `POSE_IDLE`, `walkPose`, `swingPose`. */
  pose: number;
}

/** How big a figure is drawn, against the tile: the mockup's 0.86. */
export const FIGURE_SCALE = 0.86;

const rad = (deg: number): number => (deg * Math.PI) / 180;
/** The raised arm's angle in each swing frame, degrees from straight up toward the work: wind up
 * behind, raise, strike, follow through. */
const SWING_DEG = [-25, 12, 100, 62] as const;
/** The body's height in each swing frame: it dips into the strike. */
const SWING_BOB = [0.6, 1.4, -1.4, -0.4] as const;

export function drawFigure(c: Ctx, colour: string, spec: FigureSpec): void {
  const back = spec.face >= 2;
  const flip = spec.face === 1 || spec.face === 3 ? -1 : 1;
  const dir = back ? -1 : 1;
  const b = colour;
  const dk = darken(b, 0.5);
  const hat = lighten(b, 0.28);
  const skin = "#d9b48a";
  const ol = { stroke: darken(b, 0.8), width: 1.7, join: "round" as const };

  const walking = spec.pose >= 1 && spec.pose <= 4;
  const swinging = spec.pose >= 5;
  const chop = spec.pose >= 9;
  const frame = walking ? spec.pose - 1 : swinging ? (spec.pose - 5) % POSE_FRAMES : 0;
  const phase = walking ? (frame / POSE_FRAMES) * Math.PI * 2 : 0;
  // Legs are together at frames 0 and 2 and apart at 1 and 3; the body is highest when together.
  const bob = walking
    ? Math.abs(Math.cos(phase)) * 1.8
    : swinging
      ? (SWING_BOB[frame] as number)
      : 0;
  const swing = Math.sin(phase) * 0.5;

  /** A hanging arm, turned about the shoulder. */
  const arm = (ax: number, rot: number) => {
    placed(c, { x: ax + 2.75, y: -27, rot }, () => {
      rect(c, -2.75, -1, 5.5, 15, 2.7, { ...ol, fill: b });
      circle(c, 0, 14, 2.5, { ...ol, fill: skin });
    });
  };

  placed(c, { sx: FIGURE_SCALE }, () => {
    ellipse(c, 6, 1, 13, 4.5, { fill: "#000", alpha: 0.6 });
    placed(c, { sx: flip, sy: 1 }, () => {
      [-6.5, 1].forEach((lx, i) => {
        const s = Math.sin(phase + i * Math.PI);
        const lift = walking ? Math.max(0, -Math.cos(phase + i * Math.PI)) * 2.4 : 0;
        placed(c, { x: walking ? s * 4 : 0, y: -lift }, () => {
          rect(c, lx, -13, 5.5, 13, 1.6, { ...ol, fill: dk });
          rect(c, lx + (dir > 0 ? 0 : -2.5), -3.4, 8, 3.4, 1.2, { fill: "#1a1816" });
        });
      });
      placed(c, { y: -bob }, () => {
        if (swinging) arm(dir > 0 ? -13 : 7.5, 0);
        else {
          arm(-13, swing);
          arm(7.5, -swing);
        }
        rect(c, -8.5, -30, 17, 19, 4, { ...ol, fill: b });
        rect(c, -8.5, -17, 17, 3.2, 0, { fill: dk });
        if (back) {
          rect(c, -6.5, -28, 11, 10.5, 2.2, { ...ol, fill: darken(b, 0.32) });
          pathD(c, "M-4 -24.5h6M-4 -21.5h6", { stroke: lighten(b, 0.1), width: 1.1, alpha: 0.7 });
        } else {
          rect(c, -1.5, -27, 8, 7, 1.8, { fill: lighten(b, 0.25) });
        }
        if (swinging) {
          // The raised arm swings the hands, and the tool in them, about the shoulder.
          const sx = dir * 9.8;
          placed(c, { x: sx, y: -27, rot: dir * rad(SWING_DEG[frame] as number) }, () => {
            tool(c, chop, dir);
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
      });
      if (swinging && frame >= 2) {
        // The blow lands: chips fly.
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
          poly(c, pts, { fill: chop ? "#d8c08a" : "#ffd36a" });
        }
      }
    });
  });
}

/** The tool in the raised hand, in the arm's own space (the arm points up, the hand at -17). */
function tool(c: Ctx, chop: boolean, dir: number): void {
  const ol = { stroke: "#1a1410", width: 1.5, join: "round" as const };
  rect(c, -1.5, -34, 3, 24, 1.2, { ...ol, fill: "#7a5a3a" });
  if (chop) {
    const head: Pt[] = [
      [dir * 1.5, -34],
      [dir * 9, -37],
      [dir * 10.5, -26],
      [dir * 1.5, -26],
    ];
    poly(c, head, { ...ol, fill: "#b9c2cc" });
    poly(
      c,
      [
        [dir * 1.5, -34],
        [dir * 9, -37],
        [dir * 8, -34],
      ],
      { fill: "#e6edf4" },
    );
  } else {
    pathD(c, "M-11,-27 Q0,-39 11,-27 L8.5,-25.5 Q0,-33 -8.5,-25.5Z", { ...ol, fill: "#aeb8c4" });
    pathD(c, "M-8,-29.5 Q0,-35.5 8,-29.5", { stroke: "#e6edf4", width: 1, alpha: 0.9 });
  }
}

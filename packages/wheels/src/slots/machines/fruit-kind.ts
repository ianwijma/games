/** What the machine of this game looks like: the wood, brass and felt of the site, and fruit on its drums. */
import type { Kind } from "../kind";
import { BELL, CHERRY, fruit, JOKER, LEMON, PLUM, STAR } from "./fruit";
import { type Ctx, glint, INK, jokerPlate, shape } from "./paint";

const HUES: Readonly<Record<number, string>> = {
  [CHERRY]: "#d23b3b",
  [LEMON]: "#f0c22e",
  [PLUM]: "#7d4fb0",
  [BELL]: "#e08a1e",
  [STAR]: "#2f9fc4",
  [JOKER]: "#f0c22e",
};
function leaf(ctx: Ctx, x: number, y: number, turn: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  shape(
    ctx,
    "#4c9a4f",
    () => {
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(0.12, -0.15, 0.3, 0);
      ctx.quadraticCurveTo(0.12, 0.15, 0, 0);
    },
    0.045,
  );
  ctx.restore();
}

const PAINT: Readonly<Record<number, (ctx: Ctx, hue: string) => void>> = {
  [CHERRY]: (ctx, hue) => {
    ctx.beginPath();
    ctx.moveTo(-0.2, 0.1);
    ctx.quadraticCurveTo(-0.1, -0.25, 0.12, -0.4);
    ctx.quadraticCurveTo(0.12, -0.1, 0.22, 0.05);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.06;
    ctx.stroke();
    leaf(ctx, 0.1, -0.38, 0.15);
    for (const [x, y] of [
      [-0.21, 0.19],
      [0.22, 0.15],
    ] as const) {
      shape(ctx, hue, () => ctx.arc(x, y, 0.21, 0, Math.PI * 2));
      glint(ctx, x - 0.07, y - 0.08, 0.06);
    }
  },
  [LEMON]: (ctx, hue) => {
    ctx.rotate(-0.5);
    shape(ctx, hue, () => {
      ctx.moveTo(-0.46, 0);
      ctx.bezierCurveTo(-0.36, -0.08, -0.3, -0.31, 0, -0.31);
      ctx.bezierCurveTo(0.3, -0.31, 0.36, -0.08, 0.46, 0);
      ctx.bezierCurveTo(0.36, 0.08, 0.3, 0.31, 0, 0.31);
      ctx.bezierCurveTo(-0.3, 0.31, -0.36, 0.08, -0.46, 0);
    });
    glint(ctx, -0.1, -0.15, 0.1);
  },
  [PLUM]: (ctx, hue) => {
    leaf(ctx, 0.02, -0.32, -0.4);
    shape(ctx, hue, () => ctx.ellipse(0, 0.06, 0.32, 0.36, 0, 0, Math.PI * 2));
    ctx.beginPath();
    ctx.moveTo(0.02, -0.3);
    ctx.quadraticCurveTo(0.16, 0.06, 0.02, 0.4);
    ctx.lineWidth = 0.04;
    ctx.strokeStyle = "rgb(30 10 50 / 0.5)";
    ctx.stroke();
    glint(ctx, -0.13, -0.08, 0.08);
  },
  [BELL]: (ctx, hue) => {
    shape(ctx, INK, () => ctx.arc(0, 0.33, 0.1, 0, Math.PI * 2));
    shape(ctx, hue, () => {
      ctx.moveTo(-0.38, 0.27);
      ctx.quadraticCurveTo(-0.24, 0.14, -0.24, -0.08);
      ctx.quadraticCurveTo(-0.22, -0.38, 0, -0.38);
      ctx.quadraticCurveTo(0.22, -0.38, 0.24, -0.08);
      ctx.quadraticCurveTo(0.24, 0.14, 0.38, 0.27);
      ctx.closePath();
    });
    glint(ctx, -0.1, -0.16, 0.07);
  },
  [STAR]: (ctx, hue) => {
    shape(ctx, hue, () => {
      for (let i = 0; i < 10; i++) {
        const [r, a] = [i % 2 ? 0.2 : 0.45, (i * Math.PI) / 5 - Math.PI / 2];
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r + 0.03);
      }
      ctx.closePath();
    });
    glint(ctx, -0.07, -0.09, 0.06);
  },
  // The cap of a jester, as everybody knows it from a pack of cards.
  [JOKER]: (ctx, hue) => {
    for (const [side, sign] of [
      [-1, CHERRY],
      [1, STAR],
    ] as const) {
      shape(ctx, HUES[sign] as string, () => {
        ctx.moveTo(side * 0.27, 0.16);
        ctx.bezierCurveTo(side * 0.29, -0.1, side * 0.33, -0.2, side * 0.41, -0.06);
        ctx.bezierCurveTo(side * 0.4, -0.4, side * 0.12, -0.42, 0, 0.16);
        ctx.closePath();
      });
    }
    shape(ctx, hue, () => {
      ctx.moveTo(-0.17, 0.16);
      ctx.quadraticCurveTo(-0.14, -0.16, 0, -0.38);
      ctx.quadraticCurveTo(0.14, -0.16, 0.17, 0.16);
      ctx.closePath();
    });
    for (const [x, y] of [
      [-0.39, -0.02],
      [0.39, -0.02],
      [0, -0.4],
    ] as const) {
      shape(ctx, "#ffdf7a", () => ctx.arc(x, y, 0.07, 0, Math.PI * 2), 0.045);
    }
    jokerPlate(ctx);
  },
};

export const fruitKind: Kind = {
  id: "slot-machine",
  title: "Slot machine",
  machine: fruit,
  paint(ctx, sign) {
    ctx.save();
    PAINT[sign]?.(ctx, HUES[sign] as string);
    ctx.restore();
  },
  // Its felt, wood and brass (`packages/react/src/table.css`).
  style: {
    body: { kind: "wood", colour: "#94623a", dark: "#5c391f" },
    posts: { kind: "wood", colour: "#7a4e2c", dark: "#442a17", along: "y" },
    metal: { kind: "metal", colour: "#e9b550", dark: "#8f6315" },
    tray: { kind: "felt", colour: "#1f6b4a", dark: "#154a34" },
    dark: { kind: "plain", colour: "#241610" },
    glass: { kind: "glass", colour: "#f3ead8" },
    ...{ lamps: ["#ffd873", "#6b4a1c"], ink: "#3a2a10" },
    ...{ paper: "#f7f0e1", behind: "#fff0ce", held: "#ffb93d" },
    lever: {
      rod: { kind: "metal", colour: "#e9b550", dark: "#8f6315" },
      ball: { kind: "plain", colour: "#b8322a" },
    },
    coin: { kind: "metal", colour: "#f2c55c", dark: "#8a5a14" },
    room: "#1a1411",
    light: {
      ...{ from: [-14, 34, 40], sun: "#fff0da", strength: 0.76 },
      ...{ sky: "#fff4e4", ground: "#75655a", around: 0.5, soft: 1.6 },
    },
  },
};

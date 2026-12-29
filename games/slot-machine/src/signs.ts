/** The signs, painted in code: on the drums, on the card and in the book. */
import { BELL, CHERRY, JOKER, LEMON, PLUM, type Sign, STAR } from "./tasks";

type Ctx = CanvasRenderingContext2D;
const INK = "#2b211a";
const HUES: Readonly<Record<Sign, string>> = {
  [CHERRY]: "#d23b3b",
  [LEMON]: "#f0c22e",
  [PLUM]: "#7d4fb0",
  [BELL]: "#e08a1e",
  [STAR]: "#2f9fc4",
  [JOKER]: "#fffaf0",
};

/** A shape with a dark line around it. */
function shape(ctx: Ctx, fill: string, path: () => void, line = 0.06) {
  ctx.beginPath();
  path();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = line;
  ctx.strokeStyle = INK;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.stroke();
}
function glint(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.6, -0.7, 0, Math.PI * 2);
  ctx.fillStyle = "rgb(255 255 255 / 0.6)";
  ctx.fill();
}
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

const PAINT: Readonly<Record<Sign, (ctx: Ctx, hue: string) => void>> = {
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
  // A piece of every other sign: it is whatever you need.
  [JOKER]: (ctx, hue) => {
    for (const [i, sign] of ([CHERRY, LEMON, PLUM, BELL, STAR] as const).entries()) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      shape(
        ctx,
        HUES[sign],
        () => {
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, 0.4, a, a + (Math.PI * 2) / 5);
          ctx.closePath();
        },
        0.045,
      );
    }
    shape(ctx, hue, () => ctx.arc(0, 0, 0.15, 0, Math.PI * 2), 0.045);
  },
};

/** Paints a sign with its middle at 0, 0, about 1 wide and 1 high. */
export function paintSign(ctx: Ctx, sign: Sign) {
  ctx.save();
  PAINT[sign](ctx, HUES[sign]);
  ctx.restore();
}

const SIZE = 96;
const made = new Map<Sign, string>();
/** For `src` of an image. Painted once. */
export function pictureOf(sign: Sign): string {
  const known = made.get(sign);
  if (known) return known;
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [SIZE, SIZE];
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.translate(SIZE / 2, SIZE / 2);
  ctx.scale(SIZE * 0.96, SIZE * 0.96);
  paintSign(ctx, sign);
  const url = canvas.toDataURL();
  made.set(sign, url);
  return url;
}

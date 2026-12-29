/** Card faces and chips as paintings, for a game that wants plain ones. No image files. */
import type { Colour, Paint } from "@games/stage";
import { RANKS, rankOf, SUITS, type Suit, suitOf } from "../cards";

type Ctx = CanvasRenderingContext2D;

/** A suit as a shape: letters would come out as emoji on some phones. In a box of `size`. */
export function drawSuit(ctx: Ctx, suit: Suit, x: number, y: number, size: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 2, size / 2);
  ctx.beginPath();
  if (suit === "diamonds") {
    ctx.moveTo(0, -1);
    ctx.quadraticCurveTo(0.35, -0.42, 0.76, 0);
    ctx.quadraticCurveTo(0.35, 0.42, 0, 1);
    ctx.quadraticCurveTo(-0.35, 0.42, -0.76, 0);
    ctx.quadraticCurveTo(-0.35, -0.42, 0, -1);
  } else if (suit === "clubs") {
    for (const [cx, cy] of [
      [0, -0.52],
      [-0.48, 0.16],
      [0.48, 0.16],
    ] as const) {
      ctx.moveTo(cx + 0.44, cy);
      ctx.arc(cx, cy, 0.44, 0, Math.PI * 2);
    }
    ctx.rect(-0.16, -0.2, 0.32, 0.5);
  } else {
    // A heart, and upside down it is a spade.
    const up = suit === "spades" ? -1 : 1;
    const low = suit === "spades" ? 0.9 : 0.95;
    ctx.moveTo(0, low * up);
    ctx.bezierCurveTo(-0.35, 0.45 * up, -0.98, 0.12 * up, -0.96, -0.42 * up);
    ctx.bezierCurveTo(-0.94, -0.92 * up, -0.28, -1.02 * up, 0, -0.5 * up);
    ctx.bezierCurveTo(0.28, -1.02 * up, 0.94, -0.92 * up, 0.96, -0.42 * up);
    ctx.bezierCurveTo(0.98, 0.12 * up, 0.35, 0.45 * up, 0, low * up);
  }
  ctx.fill();
  if (suit === "spades" || suit === "clubs") {
    ctx.beginPath();
    ctx.moveTo(0, 0.2);
    ctx.quadraticCurveTo(-0.06, 0.8, -0.38, 0.98);
    ctx.lineTo(0.38, 0.98);
    ctx.quadraticCurveTo(0.06, 0.8, 0, 0.2);
    ctx.fill();
  }
  ctx.restore();
}

export interface FaceStyle {
  black: Colour;
  red: Colour;
  /** The letters: a list of fonts, as in CSS. */
  font: string;
}

/**
 * A face for a phone: its number and suit big in the corner, because in a hand that is all you see of
 * most cards, and one big suit in the middle.
 */
export const plainFace =
  (card: number, { black, red, font }: FaceStyle): Paint =>
  (ctx) => {
    const [rank, suit] = [RANKS[rankOf(card)] ?? "A", SUITS[suitOf(card)] ?? "spades"];
    const colour = suit === "hearts" || suit === "diamonds" ? red : black;
    ctx.fillStyle = colour;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    for (const turn of [0, Math.PI]) {
      ctx.save();
      ctx.rotate(turn);
      ctx.font = `900 ${rank === "10" ? 17 : 20}px ${font}`;
      ctx.fillText(rank, -21, -24.5);
      drawSuit(ctx, suit, -21, -14.5, 12.5);
      ctx.restore();
    }
    const picture = rank === "J" || rank === "Q" || rank === "K";
    if (!picture) return drawSuit(ctx, suit, 6, 2, rank === "A" ? 40 : 32);
    // A frame, a big letter and its suit, twice: as a picture card, but you can read it.
    ctx.strokeStyle = colour;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.roundRect(-11, -33, 34, 66, 3);
    ctx.stroke();
    ctx.globalAlpha = 0.1;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.font = `900 34px ${font}`;
    ctx.fillText(rank, 6, 3);
    drawSuit(ctx, suit, 6, 17, 15);
  };

/** A chip: its clay, six blocks in the rim, and what it is worth on paper in the middle. */
export const plainChip =
  (
    value: number,
    [clay, blocks]: readonly [Colour, Colour],
    { paper, ink, font }: { paper: Colour; ink: Colour; font: string },
  ): Paint =>
  (ctx) => {
    const disc = (r: number, colour: Colour) => {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    };
    // A little over the edge, so the rim never mixes with nothing.
    disc(1.5, clay);
    ctx.fillStyle = blocks;
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 1.5, a - 0.22, a + 0.22);
      ctx.fill();
    }
    disc(0.68, clay);
    disc(0.61, paper);
    ctx.fillStyle = ink;
    const text = String(value);
    ctx.font = `900 ${[0.86, 0.7, 0.5][text.length - 1] ?? 0.4}px ${font}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    // The middle of the figures, not of the line they stand on.
    const box = ctx.measureText(text);
    ctx.fillText(text, 0, (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2);
  };

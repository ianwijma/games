/** The small map at the top of the screen, north at the top, and what both maps point out: see `bigmap.ts`. */
import type { Colour } from "./solids";
import type { Squares } from "./squares";

/** Something to point out. Out of sight it stays at the edge, on the side where it is. */
export interface Mark {
  x: number;
  y: number;
  colour: Colour;
  /** A dot for a player, a cross for who needs help, and a ring for a place. */
  kind: "dot" | "cross" | "ring";
}

/**
 * One picture on a canvas of `wide` by `high` pixels. `metres`: how many of them fit from left to right. `at`: who
 * plays, in the middle.
 */
export function drawMinimap(
  c: CanvasRenderingContext2D,
  squares: Squares,
  [wide, high]: readonly [number, number],
  at: { x: number; y: number; dir: number },
  metres: number,
  marks: readonly Mark[],
) {
  const k = wide / metres;
  const [left, top] = [at.x - metres / 2, at.y - high / k / 2];
  c.imageSmoothingEnabled = false;
  squares.paint(c, [wide, high], left, top, k);
  for (const m of marks) markOn(c, wide, high, (m.x - left) * k, (m.y - top) * k, m);
  arrowOn(c, wide / 2, high / 2, at.dir, 1);
}

/** A mark at a spot of a canvas, or at its edge when that spot is off it. */
export function markOn(
  c: CanvasRenderingContext2D,
  wide: number,
  high: number,
  px: number,
  py: number,
  { colour, kind }: Mark,
) {
  // On the way there from the middle, so at the edge it still says which way.
  const [dx, dy] = [px - wide / 2, py - high / 2];
  const out = Math.max(Math.abs(dx) / (wide / 2 - 6), Math.abs(dy) / (high / 2 - 6), 1);
  const [x, y] = [wide / 2 + dx / out, high / 2 + dy / out];
  const own = `rgb(${colour.join(" ")})`;
  c.fillStyle = "#17101f";
  if (kind === "cross") {
    c.fillRect(x - 6, y - 3, 12, 6);
    c.fillRect(x - 3, y - 6, 6, 12);
    c.fillStyle = own;
    c.fillRect(x - 5, y - 2, 10, 4);
    c.fillRect(x - 2, y - 5, 4, 10);
    return;
  }
  const round = (r: number, paint: string) => {
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.fillStyle = paint;
    c.fill();
  };
  round(5, "#17101f");
  round(3.6, own);
  if (kind === "ring") round(1.6, "#17101f");
}

/** Whoever plays here: an arrow the way they look. */
export function arrowOn(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  dir: number,
  size: number,
) {
  c.save();
  c.translate(x, y);
  c.rotate(dir);
  c.scale(size, size);
  c.beginPath();
  c.moveTo(7, 0);
  c.lineTo(-5, 5);
  c.lineTo(-3, 0);
  c.lineTo(-5, -5);
  c.closePath();
  c.lineWidth = 3;
  c.lineJoin = "round";
  c.strokeStyle = "#17101f";
  c.stroke();
  c.fillStyle = "#ffe14d";
  c.fill();
  c.restore();
}

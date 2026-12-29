/** What the signs of every machine are painted with. All of it in a square of 1 by 1, with its middle at 0, 0. */
export type Ctx = CanvasRenderingContext2D;
export const INK = "#2b211a";

/** A shape with a dark line around it. */
export function shape(ctx: Ctx, fill: string, path: () => void, line = 0.06) {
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

/** A line with a dark line around it. */
export function tube(ctx: Ctx, colour: string, path: () => void, wide: number, line = 0.06) {
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  for (const [style, width] of [
    [INK, wide + line * 2],
    [colour, wide],
  ] as const) {
    ctx.beginPath();
    path();
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

export function glint(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.6, -0.7, 0, Math.PI * 2);
  ctx.fillStyle = "rgb(255 255 255 / 0.6)";
  ctx.fill();
}

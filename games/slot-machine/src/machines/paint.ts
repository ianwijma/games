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

/** The word on a joker, at the bottom of its sign. Without it nobody knows that it is whatever they need. */
export function jokerPlate(ctx: Ctx) {
  shape(ctx, "#fffaf0", () => ctx.roundRect(-0.44, 0.14, 0.88, 0.3, 0.08), 0.045);
  ctx.save();
  // Letters smaller than a pixel are not drawn well everywhere.
  ctx.scale(0.01, 0.01);
  ctx.fillStyle = INK;
  ctx.font = "900 25px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("JOKER", 0, 30.5, 78);
  ctx.restore();
}

export function glint(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.6, -0.7, 0, Math.PI * 2);
  ctx.fillStyle = "rgb(255 255 255 / 0.6)";
  ctx.fill();
}

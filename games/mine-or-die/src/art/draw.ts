/**
 * Colour maths and small canvas helpers behind the sprite drawings. The drawings are ports of the
 * approved G1 art (`docs/mine-or-die/mockups/w4.js` and `g1.js`), which built inline SVG; here the
 * same shapes are painted on a canvas once, at load.
 */

export type Pt = readonly [number, number];
export type Ctx = CanvasRenderingContext2D;

const hexa = (c: string): [number, number, number] => {
  let h = c.replace("#", "");
  if (h.length === 3) {
    h = h
      .split("")
      .map((x) => x + x)
      .join("");
  }
  return [0, 2, 4].map((i) => Number.parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
};

const toHex = (a: readonly number[]): string =>
  `#${a
    .map((v) =>
      Math.max(0, Math.min(255, Math.round(v)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;

const mix = (c: string, t: string, k: number): string => {
  const a = hexa(c);
  const b = hexa(t);
  return toHex(a.map((v, i) => v + ((b[i] as number) - v) * k));
};

export const lighten = (c: string, k: number): string => mix(c, "#ffffff", k);
export const darken = (c: string, k: number): string => mix(c, "#000000", k);

/** The art's own deterministic hash: 0 to 1 from a position and a salt. */
export const H = (x: number, y: number, s = 0): number => {
  let h =
    Math.imul(Math.round(x * 4) + 101, 374761393) ^
    Math.imul(Math.round(y * 4) + 211, 668265263) ^
    Math.imul(s + 7, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** Outline colour of the art. */
export const LC = "#080706";

/** Isometric projection, tile (0, 0) at the origin: 52 x 26 px diamonds, z up. */
export const P = (x: number, y: number, z = 0): Pt => [(x - y) * 26, (x + y) * 13 - z];

export const lerp = (a: Pt, b: Pt, t: number): Pt => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];

export interface Ink {
  fill?: string;
  stroke?: string;
  width?: number;
  join?: CanvasLineJoin;
  cap?: CanvasLineCap;
  alpha?: number;
}

/** The heavy outline of boxes (`OL`) and the lighter one of small things (`OR`). */
export const OL: Ink = { stroke: LC, width: 2.4, join: "miter" };
export const OR: Ink = { stroke: LC, width: 1.8, join: "round" };

function paint(c: Ctx, ink: Ink, path?: Path2D): void {
  const a = c.globalAlpha;
  if (ink.alpha !== undefined) c.globalAlpha = a * ink.alpha;
  if (ink.fill) {
    c.fillStyle = ink.fill;
    if (path) c.fill(path);
    else c.fill();
  }
  if (ink.stroke) {
    c.strokeStyle = ink.stroke;
    c.lineWidth = ink.width ?? 1;
    c.lineJoin = ink.join ?? "miter";
    c.lineCap = ink.cap ?? "butt";
    if (path) c.stroke(path);
    else c.stroke();
  }
  c.globalAlpha = a;
}

const trace = (c: Ctx, pts: readonly Pt[], close: boolean): void => {
  c.beginPath();
  pts.forEach((p, i) => {
    if (i === 0) c.moveTo(p[0], p[1]);
    else c.lineTo(p[0], p[1]);
  });
  if (close) c.closePath();
};

/** A filled and outlined polygon. */
export function poly(c: Ctx, pts: readonly Pt[], ink: Ink): void {
  trace(c, pts, true);
  paint(c, ink);
}

/** An open stroked line through points. */
export function polyline(c: Ctx, pts: readonly Pt[], ink: Ink): void {
  trace(c, pts, false);
  paint(c, ink);
}

/** SVG path data, drawn with the given ink. */
export function pathD(c: Ctx, data: string, ink: Ink): void {
  paint(c, ink, new Path2D(data));
}

export function circle(c: Ctx, x: number, y: number, r: number, ink: Ink): void {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  paint(c, ink);
}

export function ellipse(
  c: Ctx,
  x: number,
  y: number,
  rx: number,
  ry: number,
  ink: Ink,
  rot = 0,
): void {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  paint(c, ink);
}

/** A rectangle with rounded corners. */
export function rect(
  c: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  ink: Ink,
): void {
  const k = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + k, y);
  c.arcTo(x + w, y, x + w, y + h, k);
  c.arcTo(x + w, y + h, x, y + h, k);
  c.arcTo(x, y + h, x, y, k);
  c.arcTo(x, y, x + w, y, k);
  c.closePath();
  paint(c, ink);
}

/** One straight stroke. */
export function seg(
  c: Ctx,
  a: Pt,
  b: Pt,
  colour: string,
  width: number,
  alpha?: number,
  cap: CanvasLineCap = "round",
): void {
  trace(c, [a, b], false);
  paint(c, { stroke: colour, width, cap, alpha });
}

/** Runs `draw` under a translation, rotation (radians) and scale. */
export function placed(
  c: Ctx,
  at: { x?: number; y?: number; rot?: number; sx?: number; sy?: number },
  draw: () => void,
): void {
  c.save();
  c.translate(at.x ?? 0, at.y ?? 0);
  if (at.rot) c.rotate(at.rot);
  if (at.sx !== undefined || at.sy !== undefined) c.scale(at.sx ?? 1, at.sy ?? at.sx ?? 1);
  draw();
  c.restore();
}

/** An axis box like `E.box`: south face, east face, top, each shaded from `colour`. */
export function box(
  c: Ctx,
  x: number,
  y: number,
  w: number,
  d: number,
  h: number,
  colour: string,
  z = 0,
): void {
  const A = P(x, y, z + h);
  const B = P(x + w, y, z + h);
  const C = P(x + w, y + d, z + h);
  const D = P(x, y + d, z + h);
  const C0 = P(x + w, y + d, z);
  const D0 = P(x, y + d, z);
  const B0 = P(x + w, y, z);
  poly(c, [D, C, C0, D0], { ...OL, fill: darken(colour, 0.196) });
  poly(c, [B, C, C0, B0], { ...OL, fill: darken(colour, 0.448) });
  poly(c, [A, B, C, D], { ...OL, fill: lighten(colour, 0.196) });
}

/** A strip of the south face of a box, like `E.faceQ`. */
export function faceQ(
  x: number,
  y: number,
  w: number,
  d: number,
  u0: number,
  u1: number,
  z0: number,
  z1: number,
): Pt[] {
  return [
    P(x + u0 * w, y + d, z1),
    P(x + u1 * w, y + d, z1),
    P(x + u1 * w, y + d, z0),
    P(x + u0 * w, y + d, z0),
  ];
}

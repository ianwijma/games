/**
 * Marks drawn over the world: the label stack over a building (d211), the in and out carets (d212)
 * and the arm ghost's arrow (d209). Shapes are drawn on the canvas each frame (they are a few
 * strokes); what to draw comes from pure code (`carets.ts`, `labels.ts`).
 */
import { NO_OUTPUT } from "../arm";
import { DIRS } from "../kinds";
import { EMPTY, FULL } from "../labels";
import type { Rot } from "../types";
import type { Caret } from "./carets";
import { toScreen, type View } from "./geometry";

export const CARET_OUT = "#4fe08a";
export const CARET_IN = "#ff9a3c";
const CARET_OUTLINE = "#0a0908";

/** The colour of each label's text and rim; an unknown label is plain light. */
export const LABEL_COLOURS: Readonly<Record<string, string>> = {
  [FULL]: "#ffd36a",
  [EMPTY]: "#9a948a",
  [NO_OUTPUT]: "#ff8f7d",
};
const LABEL_PLAIN = "#f2efe6";

/** One pill of a stack: the row counts from the bottom (0) up. */
export interface StackRow {
  text: string;
  colour: string;
  row: number;
}

/**
 * The pills of a building's labels. `labels` come top first (as `labels()` returns them), so the
 * last one sits lowest, nearest the building.
 */
export function stackRows(labels: readonly string[]): StackRow[] {
  return labels.map((text, i) => ({
    text,
    colour: LABEL_COLOURS[text] ?? LABEL_PLAIN,
    row: labels.length - 1 - i,
  }));
}

/** A stack of labels over a point: `x`, `y` a tile position, `lift` px over the ground for the lowest pill. */
export interface LabelStack {
  x: number;
  y: number;
  lift: number;
  labels: readonly string[];
}

const PILL_H = 20;
const PILL_GAP = 3;

/** One pill on the screen: its centre, size and look. */
interface Pill {
  text: string;
  colour: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A rectangle on the screen, px. */
export interface ScreenBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Where a stack's pills are on the screen: each pill's centre and size, and the box around all of
 * them. The one place the sizes live: `drawLabelStack` paints from it and the name tags avoid it.
 * `width` measures a text in the stack's font (`labelFont`).
 */
export function stackLayout(
  width: (text: string) => number,
  view: View,
  s: LabelStack,
): { pills: Pill[]; box: ScreenBox } {
  const z = view.zoom;
  const base = toScreen(view, s.x, s.y, s.lift);
  const h = PILL_H * z;
  const box: ScreenBox = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  const pills: Pill[] = [];
  for (const r of stackRows(s.labels)) {
    const y = base.y - r.row * (PILL_H + PILL_GAP) * z;
    const w = width(r.text) + 16 * z;
    pills.push({ text: r.text, colour: r.colour, x: base.x, y, w, h });
    // The rim is 2 px wide, centred on the edge: 1 px of it lies outside.
    box.left = Math.min(box.left, base.x - w / 2 - 1);
    box.right = Math.max(box.right, base.x + w / 2 + 1);
    box.top = Math.min(box.top, y - h / 2 - 1);
    box.bottom = Math.max(box.bottom, y + h / 2 + 1);
  }
  return { pills, box };
}

/** The font a stack is drawn in. */
export const labelFont = (z: number): string => `800 ${Math.round(13 * z)}px system-ui, sans-serif`;

/**
 * Draws every stack: a dark pill per label with a coloured rim and text, one above the other.
 * Returns the box the stack covers on the screen.
 */
export function drawLabelStack(c: CanvasRenderingContext2D, view: View, s: LabelStack): ScreenBox {
  c.font = labelFont(view.zoom);
  c.textAlign = "center";
  c.textBaseline = "middle";
  const { pills, box } = stackLayout((t) => c.measureText(t).width, view, s);
  for (const p of pills) {
    c.fillStyle = "rgba(12,11,10,0.92)";
    c.beginPath();
    c.roundRect(p.x - p.w / 2, p.y - p.h / 2, p.w, p.h, p.h / 2);
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = p.colour;
    c.stroke();
    c.fillStyle = p.colour;
    c.fillText(p.text, p.x, p.y + 1);
  }
  return box;
}

/** A tile-space point of a tile, lifted `lift` px, on the screen. */
const point = (view: View, x: number, y: number, lift: number): { x: number; y: number } =>
  toScreen(view, x, y, lift);

/**
 * An open chevron on a tile, fully opaque, with a dark outline so it reads on any ground: green
 * pointing away for an output, orange pointing in for an input.
 */
export function drawCaret(c: CanvasRenderingContext2D, view: View, caret: Caret): void {
  const d = DIRS[caret.dir] as readonly [number, number];
  const n: readonly [number, number] = [-d[1], d[0]];
  const cx = caret.x + 0.5;
  const cy = caret.y + 0.5;
  const at = (t: number, s: number) =>
    point(view, cx + d[0] * t + n[0] * s, cy + d[1] * t + n[1] * s, 3);
  const tip = at(0.3, 0);
  const a = at(-0.14, 0.36);
  const b = at(-0.14, -0.36);
  const z = view.zoom;
  c.save();
  c.globalAlpha = 1;
  c.lineJoin = "miter";
  c.miterLimit = 4;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(a.x, a.y);
  c.lineTo(tip.x, tip.y);
  c.lineTo(b.x, b.y);
  c.lineWidth = 9.6 * z;
  c.strokeStyle = CARET_OUTLINE;
  c.stroke();
  c.lineWidth = 5 * z;
  c.strokeStyle = caret.role === "out" ? CARET_OUT : CARET_IN;
  c.stroke();
  c.restore();
}

/**
 * The arm ghost's arrow (d209): from its middle across the edge to the tile where it will put items
 * down. Bold orange with a dark outline, opaque, on top of the see-through ghost.
 */
export function drawArmArrow(
  c: CanvasRenderingContext2D,
  view: View,
  b: { x: number; y: number; rot: Rot },
): void {
  const d = DIRS[b.rot] as readonly [number, number];
  const n: readonly [number, number] = [-d[1], d[0]];
  const cx = b.x + 0.5;
  const cy = b.y + 0.5;
  const at = (t: number, s: number) =>
    point(view, cx + d[0] * t + n[0] * s, cy + d[1] * t + n[1] * s, 8);
  const shape = [
    at(0.14, 0.11),
    at(0.44, 0.11),
    at(0.44, 0.27),
    at(0.74, 0),
    at(0.44, -0.27),
    at(0.44, -0.11),
    at(0.14, -0.11),
  ];
  c.save();
  c.globalAlpha = 1;
  c.beginPath();
  shape.forEach((p, i) => {
    if (i === 0) c.moveTo(p.x, p.y);
    else c.lineTo(p.x, p.y);
  });
  c.closePath();
  c.fillStyle = "#ff9a2e";
  c.fill();
  c.lineWidth = 2.8 * view.zoom;
  c.lineJoin = "round";
  c.strokeStyle = CARET_OUTLINE;
  c.stroke();
  c.restore();
}

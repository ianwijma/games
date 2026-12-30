/** What every toy is made of. */
import type { Colour, Point } from "@games/stage";
import { ball, joined, moved, rod, type Shape } from "./shapes";

/** `skin` takes the colour of whoever it is. `glow` is as bright as its colour, whatever the light, and takes a colour too. */
export type Cloth = "plush" | "rubber" | "gold" | "skin" | "ink" | "glow";
export interface Piece {
  shape: Shape;
  colour: Colour;
  cloth?: Cloth;
}

export const WHITE: Colour = "#f6f2ea";
export const INK: Colour = "#17130f";
export const WOODEN: Colour = "#d9b27a";

/** A bent line of little rods, for a mouth, a moustache or a digit. */
export const bent = (points: readonly Point[], r: number, around = 8): Shape =>
  joined(points.slice(1).map((p, i) => rod(points[i] as Point, p, r, { around })));

export const balls = (list: readonly (readonly [at: Point, size: number | Point])[], around = 14) =>
  joined(list.map(([at, size]) => ball(at, size, around)));

/** What lies at the far end of a hammer instead of at its grip. */
export const away = (shape: Shape, long: number): Shape => moved(shape, [0, 0, -long]);

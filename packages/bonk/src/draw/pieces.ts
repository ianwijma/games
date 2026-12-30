/** What every toy is made of. */
import type { Colour, Point } from "@games/stage";
import { ball, joined, lathe, rod, type Shape } from "./shapes";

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

/** The dark inside of a hat: it flies, and then you see it from below. */
export const inside = (r: number, y: number): Piece => ({
  colour: "#241d1a",
  shape: lathe([
    [0, y],
    [r, y],
  ]),
});

/** A drop of whatever it was. */
export const drop = (colour: Colour): Piece[] => [
  { colour, cloth: "rubber", shape: ball([0, 0, 0], [0.75, 1.1, 0.75], 10) },
];

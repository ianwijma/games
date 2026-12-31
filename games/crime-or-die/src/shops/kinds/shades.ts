/** The light and the colours that the shops in this folder share, and how one of their goods is written. */
import type { Effect, Goods, Rgb } from "../kind";

export const WARM: Rgb = [1.06, 0.95, 0.82];
export const WHITE: Rgb = [0.9, 0.92, 0.95];
export const COLD: Rgb = [0.8, 0.89, 1.02];
export const DIM: Rgb = [0.9, 0.75, 0.7];
export const NEON: Rgb = [0.9, 0.72, 1.0];
/** Goods in every colour, for a supermarket. */
export const MIXED: Rgb[] = [
  [206, 72, 66],
  [236, 178, 64],
  [84, 150, 92],
  [72, 122, 188],
  [226, 222, 214],
  [176, 98, 168],
  [230, 124, 60],
];
export const item = (name: string, price: number, does: Effect = "bag"): Goods => ({
  name,
  price,
  does,
});

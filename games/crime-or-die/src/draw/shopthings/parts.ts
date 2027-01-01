/** What the things in the shops share: colours, dice, goods on a board, a table. */
import type { Rgb } from "../../shops/kind";
import type { Colour, Solids } from "../solids";
import type { Ask } from "../thing";

export const WOOD: Colour = [150, 104, 68];
export const DARK: Colour = [70, 52, 46];
export const STEEL: Colour = [168, 172, 184];
export const IRON: Colour = [84, 86, 98];
export const WHITE: Colour = [232, 232, 236];
export const BLACK: Colour = [34, 32, 40];
export const CARD: Colour = [186, 142, 92];
export const GREEN: Colour = [70, 134, 74];
export const GLASS: Colour = [176, 220, 232];
export const GOLD: Colour = [232, 190, 84];
export const SKIN: Colour = [214, 170, 132];

/** A throw for part `k` of a thing, always the same. */
export const roll = (dice: number, k: number): number => {
  const v = Math.sin(dice * 917.3 + k * 78.233) * 43758.5453;
  return v - Math.floor(v);
};
export const by = (c: Rgb, k: number): Colour => [
  Math.min(255, c[0] * k),
  Math.min(255, c[1] * k),
  Math.min(255, c[2] * k),
];

/** Goods in little blocks on a board. */
export function goods(
  { o, dice, tone }: Ask,
  [a0, a1]: number[],
  [b0, b1]: number[],
  z: number,
  step = 0.5,
) {
  let k = 0;
  const [a, b, c, e] = [a0 as number, a1 as number, b0 as number, b1 as number];
  for (let p = a; p < b - step * 0.6; p += step) {
    k++;
    if (roll(dice, k) < 0.08) continue;
    // Three or four of the same next to each other, as on a real shelf.
    const colour = by(
      tone(Math.floor(roll(dice, Math.floor(k / 3) + 40) * 97)),
      0.85 + 0.3 * roll(dice, k + 9),
    );
    o.box(
      [p + 0.03, Math.min(b, p + step) - 0.03],
      [c, e],
      [z, z + 0.14 + 0.16 * roll(dice, k + 20)],
      colour,
    );
  }
}
export const table = (
  o: Solids,
  l: number,
  d: number,
  z: number,
  c: Colour,
  legs: Colour = DARK,
) => {
  o.box([-l, l], [-d, d], [z - 0.08, z], c);
  o.box([-l + 0.1, l - 0.1], [-d + 0.1, d - 0.1], [0, z - 0.08], legs);
};
export const chair = (o: Solids, a: number, b: number, back: number, c: Colour) => {
  o.box([a - 0.2, a + 0.2], [b - 0.2, b + 0.2], [0, 0.45], c);
  o.box(
    [a - 0.2, a + 0.2],
    [b + back * 0.2 - 0.04, b + back * 0.2 + 0.04],
    [0.45, 0.85],
    by(c, 0.75),
  );
};
export const steam = (o: Solids, a: number, b: number, z: number, clock: number, seed: number) => {
  for (let k = 0; k < 3; k++) {
    const t = (clock * 0.45 + k / 3 + seed) % 1;
    const r = 0.09 + t * 0.14;
    const [p, q] = [a + Math.sin((t + seed) * 5) * 0.14, b + t * 0.1];
    o.box([p - r, p + r], [q - r, q + r], [z + t * 1.1, z + t * 1.1 + 0.05], [214, 212, 216]);
  }
};

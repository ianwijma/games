/** What the things in a hospital share: colours, dice, small wheels and a dish. */
import type { Colour, Solids } from "../solids";

export const WHITE: Colour = [242, 244, 248];
export const LINEN: Colour = [226, 234, 240];
export const STEEL: Colour = [178, 184, 198];
export const DULL: Colour = [138, 144, 160];
export const IRON: Colour = [84, 88, 102];
export const DARK: Colour = [40, 42, 54];
export const BLUE: Colour = [76, 134, 206];
export const GREEN: Colour = [56, 156, 118];
export const RED: Colour = [214, 44, 48];
export const YELLOW: Colour = [250, 206, 60];
export const WATER: Colour = [150, 206, 230];
export const LIT: Colour = [120, 255, 170];
export const GLOW: Colour = [255, 252, 236];
export const GLASS: Colour = [150, 214, 236];
export const SCREENS: Colour[] = [LIT, [110, 200, 255], [255, 190, 90]];
export const CAPS: Colour[] = [RED, BLUE, YELLOW, [90, 200, 130], [186, 110, 230], [240, 140, 60]];

export const roll = (dice: number, k: number): number => {
  const v = Math.sin(dice * 917.3 + k * 78.233) * 43758.5453;
  return v - Math.floor(v);
};
export const pick = <T>(list: readonly T[], k: number): T =>
  list[Math.floor(Math.abs(k)) % list.length] as T;
export const by = (c: Colour, k: number): Colour =>
  c.map((v) => Math.min(255, v * k)) as unknown as Colour;

/** Four small wheels under something. */
export function wheels(o: Solids, l: number, d: number) {
  for (const a of [-l + 0.08, l - 0.08])
    for (const b of [-d + 0.08, d - 0.08])
      o.box([a - 0.05, a + 0.05], [b - 0.05, b + 0.05], [0, 0.14], DARK);
}
/** Something round and flat with a rim. */
export function dish(
  o: Solids,
  a: number,
  b: number,
  r: number,
  z: number,
  rim: Colour,
  inner: Colour,
) {
  o.round(a, b, r, [z, z + 0.03], rim);
  o.round(a, b, r * 0.74, [z + 0.03, z + 0.04], inner);
}

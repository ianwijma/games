/** What the drawings of more than one casino or arcade game have in common: colours, a cabinet, a stool, and what turns or goes to and fro. */
import type { Rgb } from "../shops/kind";
import { type Colour, PATTERN, type Solids } from "./solids";
import type { Ask } from "./thing";

export const DARK: Colour = [30, 28, 38];
export const IRON: Colour = [84, 86, 98];
export const STEEL: Colour = [176, 180, 192];
export const WHITE: Colour = [238, 238, 242];
export const GOLD: Colour = [232, 190, 84];
export const WOOD: Colour = [128, 82, 52];
export const RED: Colour = [214, 52, 60];
export const BLUE: Colour = [60, 110, 214];
export const GREEN: Colour = [34, 122, 80];
export const PINK: Colour = [255, 92, 176];
export const NEON: Colour[] = [
  PINK,
  [90, 230, 255],
  [150, 255, 120],
  [255, 214, 70],
  [186, 110, 255],
];
export const TOYS: Colour[] = [
  [240, 130, 60],
  [90, 170, 230],
  [246, 220, 110],
  [230, 110, 170],
  [140, 200, 110],
];
export const by = (c: Rgb, k: number): Colour => [
  Math.min(255, c[0] * k),
  Math.min(255, c[1] * k),
  Math.min(255, c[2] * k),
];
export const pick = <T>(list: readonly T[], k: number): T =>
  list[((Math.floor(k) % list.length) + list.length) % list.length] as T;
export const wave = (t: number) => Math.abs((((t % 2) + 2) % 2) - 1);
/** The body of a cabinet against a wall: dark sides, a lit screen, and the panel in front of it. */
export function cabinet({ o, l, d, dice, clock }: Ask, high: number, c: Colour, panel = 0.35) {
  o.box([-l + 0.08, l - 0.08], [d - 0.45, d - 0.04], [0, high], c);
  o.box([-l + 0.08, l - 0.08], [d - 0.45 - panel, d - 0.45], [0, 0.95], by(c, 0.75));
  const beat = Math.floor(clock * 1.6 + dice * 9);
  const lit = pick(NEON, beat + dice * 5);
  o.box([-l + 0.16, l - 0.16], [d - 0.62, d - 0.46], [0.98, 1.03], lit, PATTERN.light);
  o.box(
    [-l + 0.12, l - 0.12],
    [d - 0.16, d - 0.08],
    [high, high + 0.03],
    by(lit, 0.8),
    PATTERN.light,
  );
}
/** Two seats, or more, before something. */
export const stools = (o: Solids, at: readonly (readonly [number, number])[], c: Colour) => {
  for (const [a, b] of at) o.round(a, b, 0.17, [0, 0.55], c);
};
/** Spins hard, slows down, and stands a while. */
export const spin = (clock: number, dice: number, round = 9) => {
  const t = (clock + dice * 31) % round;
  const turns = Math.floor((clock + dice * 31) / round);
  const p = Math.min(1, t / (round * 0.6));
  return turns * 2.4 + (1 - (1 - p) ** 3) * 14;
};

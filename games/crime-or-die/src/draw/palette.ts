/** Colours that many things share, and the small helpers that every list of things uses. */
import { BOX_PAINT } from "../drive/vehicles";
import type { Colour, Solids } from "./solids";
import { cellOf, type Picture } from "./sprites";

/** Which picture, its size in metres and how high it hangs above the ground. */
export interface SpriteLook {
  cell: number;
  width: number;
  depth: number;
  height: number;
  /** Sizes differ by this part, up and down. */
  vary: number;
  shadow: boolean;
  colours: Colour[];
}

export interface Prop {
  sprites?: SpriteLook[];
  /** `dice` is 0 to 1: the same thing always throws the same. `rich`: with all its parts, see `parked` in `detail.ts`. */
  solids?: (s: Solids, dice: number, rich?: boolean) => void;
  /** Light on the ground: red, green, blue, strength, metres across, metres in front of it. */
  glow?: [number, number, number, number, number, number];
  /** So big that you see it from far away, like a crane. */
  big?: boolean;
}

export const WHITE: Colour[] = [[255, 255, 255]];
export const LEAVES: Colour[] = [
  [255, 255, 255],
  [225, 245, 215],
  [255, 235, 200],
];
export const CARS: Colour[] = [
  [176, 52, 58],
  [206, 160, 74],
  [62, 92, 140],
  [150, 152, 164],
  [66, 116, 92],
  [96, 62, 118],
  [210, 204, 190],
];
export const CLOTH: Colour[] = [
  [226, 84, 86],
  [66, 148, 196],
  [238, 176, 72],
  [94, 176, 134],
  [206, 104, 170],
  [240, 236, 226],
];
export const BOXES = BOX_PAINT as Colour[];
export const STEEL: Colour = [96, 92, 108];
export const DARK: Colour = [38, 34, 46];
export const GLASS: Colour = [54, 72, 96];
export const CONCRETE: Colour = [136, 128, 142];
export const YELLOW: Colour = [226, 168, 54];
export const PAPER: Colour = [222, 214, 204];
export const WOOD: Colour = [142, 104, 70];
export const RED: Colour = [196, 62, 54];
export const BLUE: Colour = [64, 112, 168];
export const BEACON: Colour = [255, 70, 60];
export const WARM: Colour = [255, 214, 140];
export const PINK: Colour = [255, 96, 180];
export const SKY: Colour = [120, 210, 255];

/** One of a list, by dice. `k` gives another throw. */
export const one = <T>(list: readonly T[], dice: number, k = 1): T =>
  list[Math.floor(((dice * 997 * k) % 1) * list.length)] as T;

export const flat = (
  picture: Picture,
  width: number,
  depth: number,
  more: Partial<SpriteLook> = {},
): SpriteLook => ({
  cell: cellOf(picture),
  width,
  depth,
  height: 0.5,
  vary: 0,
  shadow: false,
  colours: WHITE,
  ...more,
});

/** Four legs in a square. */
export const legs = (s: Solids, r: number, top: number, thick: number, c: Colour) => {
  for (const a of [-r, r]) {
    for (const b of [-r, r]) {
      s.box([a - thick / 2, a + thick / 2], [b - thick / 2, b + thick / 2], [0, top], c);
    }
  }
};

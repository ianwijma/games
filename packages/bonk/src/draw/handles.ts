/**
 * What every hammer has: a grip at 0, 0, 0 and a head 27 cm away from the player, with the side that hits below.
 */
import type { Colour, Point } from "@games/stage";
import type { Feel } from "../feel";
import type { Piece } from "./pieces";
import { joined, lathe, moved, rod, type Shape } from "./shapes";

/** How far the middle of its head is from the grip. */
export const LONG = 27;

export interface Tool {
  name: string;
  feel: Feel;
  /** How high its head is. It has to be true, or it hangs above who it hits. */
  high: number;
  pieces: () => Piece[];
  /** What flies around besides stars when it hits, about 2 cm big: feathers, crumbs. */
  bit?: () => Piece[];
}

/** What lies at the far end of a hammer instead of at its grip. */
export const away = (shape: Shape, long = LONG): Shape => moved(shape, [0, 0, -long]);
/** A round block of wood or rubber that hits with its flat end. */
export const drum = (r: number, high: number, waist = 0.93): Shape => {
  const half = high / 2;
  // A thin one has a smaller edge.
  const soft = Math.min(0.9, high / 3);
  return joined([
    lathe([
      [0, -half],
      [r - soft * 0.8, -half],
      [r - soft * 0.17, -half + soft * 0.28],
      [r, -half + soft],
    ]),
    lathe([
      [r, -half + soft],
      [r * waist, 0],
      [r, half - soft],
    ]),
    lathe([
      [r, half - soft],
      [r - soft * 0.17, half - soft * 0.28],
      [r - soft * 0.8, half],
      [0, half],
    ]),
  ]);
};
/** Something that lies around a round thing. */
export const band = (r: number, y: number, wide = 0.7): Shape =>
  lathe([
    [r - 0.2, y - wide - 0.2],
    [r + 0.2, y - wide],
    [r + 0.2, y + wide],
    [r - 0.2, y + wide + 0.2],
  ]);
/** A stick with something soft around it where you hold it. `to`: how far it stays away from the middle of the head. */
export const stick = (colour: Colour, grip: Colour, to = 3, r = 1.15): Piece[] => [
  { colour, cloth: "rubber", shape: rod([0, 0, 2], [0, 0, -LONG + to], r, { around: 16 }) },
  { colour: grip, cloth: "rubber", shape: rod([0, 0, 2.4], [0, 0, -5], r + 0.3, { around: 16 }) },
];
/** A rod that gets thinner, or thicker, along a line of points. */
export const tapered = (line: readonly (readonly [at: Point, r: number])[]): Shape =>
  joined(
    line.slice(1).map(([to, r], i) => {
      const [from, was] = line[i] as readonly [Point, number];
      return rod(from, to, (r + was) / 2, { around: 12 });
    }),
  );

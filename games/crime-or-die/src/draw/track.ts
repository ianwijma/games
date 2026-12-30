/** The rails of a line: where they are at any distance, how high, and how far apart. */
import { beside, type Spot } from "../traffic/track";
import { type Colour, PATTERN, type Solids } from "./solids";

/** Something that differs along the line, like how far a track lies from the middle. */
type Along = number | ((p: Spot) => number);
const value = (v: Along, p: Spot) => (typeof v === "number" ? v : v(p));

/** A bar that follows the rails, `off` metres to their left. Heights count from the rails. */
export function bar(
  s: Solids,
  spots: Spot[],
  off: Along,
  [z0, z1]: readonly [number, number],
  width: Along,
  colour: Colour,
  pattern: number = PATTERN.plain,
) {
  for (let i = 0; i + 1 < spots.length; i++) {
    const [p, q] = [spots[i] as Spot, spots[i + 1] as Spot];
    const wide = (value(width, p) + value(width, q)) / 2;
    if (wide < 0.05) continue;
    const z = (z0 + z1) / 2;
    s.at(0, 0).beam(
      [...beside(p, value(off, p)), p.high + z],
      [...beside(q, value(off, q)), q.high + z],
      wide,
      colour,
      pattern,
      z1 - z0,
    );
  }
}

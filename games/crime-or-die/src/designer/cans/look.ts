/** The three places of the game on the site, in the big pixels of this one, and closer by: it is a small screen. Pure. */
import { COUNTER, lookOf, type Place, type PlaceLook } from "@games/tumble/cans";

/** As on the other machines: big and wide, because everything is painted in big pixels. */
const LETTERS = 'ui-monospace, "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace';
/** How high the highest can stands there, in centimetres, and how far a shelf goes to both sides. The boards above it may fall off. */
const HIGH: Readonly<Record<Place["id"], number>> = { table: 74, fence: 74, fair: 82 };
const WIDE = 46;

/** `pixel`: how big they are, 1 is usual. */
export function paintOf(place: Place["id"], pixel: number): PlaceLook {
  const own = lookOf(place, LETTERS);
  return {
    ...own,
    look: { ...own.look, pixels: { size: 2 * pixel, steps: 12, line: "#150f26" } },
    show: [-1, 1].flatMap((s) => [
      [s * WIDE, HIGH[place], 14] as const,
      [s * WIDE, 0, 14] as const,
      [s * 30, COUNTER.y - 3, 87] as const,
    ]),
  };
}

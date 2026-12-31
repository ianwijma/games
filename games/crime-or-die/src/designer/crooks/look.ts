/**
 * The race machine of a casino, at night and in big pixels. Every way to play has a machine of its own: red and gold where you jump
 * over, and an old green one with a purple light where they throw bananas. So you see at once which one it is.
 */
import type { RaceLook } from "@games/race";
import type { Way } from "../../casino/crooksview";
import { BRASS, DARK, WOOD } from "../cardlook";

/** How big a pixel is with the usual graphics, in those of the page. The toys are small, so it is less than at a card table. */
const PIXEL = 1.5;
const NIGHT = "#120c1e";

const LOOKS: Record<Way, Pick<RaceLook, "belt" | "stripes" | "machine" | "edge" | "light">> = {
  jump: {
    belt: ["#8c2436", "#7c1e30"],
    ...{ stripes: "#ffd79a", machine: WOOD, edge: BRASS },
    light: {
      from: [-0.5, 1, 0.42],
      ...{ sun: "#ffe9c8", strength: 0.86, sky: "#d9c4ff", ground: "#4a3668", around: 0.46 },
      soft: 2.2,
    },
  },
  tricks: {
    belt: ["#2f5a4c", "#294f43"],
    ...{ stripes: "#b9d8a4", machine: DARK, edge: { kind: "metal", colour: "#a99bc4" } },
    light: {
      from: [0.5, 1, 0.42],
      ...{ sun: "#f0dcff", strength: 0.8, sky: "#a7f0c8", ground: "#3c2a5c", around: 0.48 },
      soft: 2.2,
    },
  },
};

/** `pixel`: how big a pixel is, in times the usual size: see `draw/detail.ts`. */
export const lookOf = (way: Way, pixel: number): RaceLook => ({
  ...LOOKS[way],
  room: NIGHT,
  view: { tilt: 46, wide: 0.3 },
  pixels: { size: PIXEL * pixel, steps: 28 },
});

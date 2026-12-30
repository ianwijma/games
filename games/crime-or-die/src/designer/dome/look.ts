/**
 * What a table with a dome looks like in a casino, at night and in big pixels. Every way to play has a cloth of its own, and in a back
 * room the dome is a closed lid of metal: nobody there wants to see anything through it. What it has in common with the card tables
 * is in `designer/cardlook.ts`.
 */
import type { Colour, Material, Part, Point, Scenery, StageLook } from "@games/stage";
import { type Dome, type DomeLook, TABLE_TOP } from "@games/tumble/dome";
import type { Shot } from "@games/wheels";
import type { DomeWay } from "../../casino/dome";
import { BRASS, casinoLook, DARK, WOOD } from "../cardlook";

/** A bit finer than a card table: a die is small. */
const FINER = 0.75;

const FELT: Readonly<Record<DomeWay, readonly [Colour, Colour]>> = {
  liar: ["#51307a", "#331c50"],
  streak: ["#8a2f3e", "#571a29"],
  open: ["#1f6b4a", "#114230"],
};
/** The cloth in the dish. Never that of the table, or you do not see where one ends. */
const FLOOR: Readonly<Record<DomeWay, Colour>> = {
  ...{ liar: "#241636", streak: "#2b2140", open: "#7c2430" },
};
export const KIND: Readonly<Record<DomeWay, Dome>> = {
  ...{ liar: "metal", streak: "glass", open: "glass" },
};

const corners = (x: number, y0: number, y1: number, z0: number, z1: number): Point[] =>
  [-1, 1].flatMap((side) => [y0, y1].flatMap((y) => [z0, z1].map((z): Point => [side * x, y, z])));
/** The dome on its dish, with a bit of room for it to go up. The dice come to light in the order of this camera. */
export const WHOLE: Shot = {
  ...{ tilt: 48, at: [0, 0, 0] },
  show: corners(6.9, TABLE_TOP, 7.4, -5.6, 6.6),
};
/** The dice, when all of them are open. */
export const CLOSE: Shot = {
  ...{ tilt: 64, at: [0, 0, 0] },
  show: corners(5.7, 0, 1.6, -5, 5.2),
};
/** With a die that lies in front of the dish. */
export const FRONT: Shot = {
  ...{ tilt: 53, at: [0, 0, 1.4] },
  show: corners(6.9, TABLE_TOP, 6.4, -6, 9),
};

/** Far behind the table there is a rail. You only see it on a wide screen. */
const RAIL: Material = { ...WOOD, along: "x" };
const scenery = (way: DomeWay): Scenery => {
  const [colour, dark] = FELT[way];
  const top: Part = {
    ...{ from: [-60, TABLE_TOP - 2, -40], to: [60, TABLE_TOP, 40], round: 0 },
    material: { kind: "felt", colour, dark },
  };
  const rail: Part = {
    ...{ from: [-60, TABLE_TOP - 2, -46], to: [60, TABLE_TOP + 5, -38], round: 1.4 },
    material: RAIL,
  };
  return {
    parts: [top, rail],
    show: WHOLE.show,
    reach: { from: [-34, TABLE_TOP - 1, -34], to: [34, 19, 34] },
  };
};

export function domeLook(
  way: DomeWay,
  chips: readonly number[],
  pixel: number,
): { stage: StageLook; dome: DomeLook; scenery: Scenery } {
  const { room, light, pixels } = casinoLook(chips, pixel * FINER);
  const closed = way === "liar";
  const lid = closed ? { kind: "metal" as const, colour: "#c7bfd6", dark: "#4b4360" } : BRASS;
  return {
    stage: {
      ...{ room, ...(pixels && { pixels }), view: { tilt: WHOLE.tilt, wide: 0.26 } },
      // From the front too: when the dome opens, the light falls in with your eyes.
      light: { ...light, from: [-0.42, 1, 0.62], strength: 0.92, around: 0.5 },
    },
    dome: {
      ...{ floor: FLOOR[way], metal: lid as DomeLook["metal"] },
      dish: (closed ? DARK : WOOD) as DomeLook["dish"],
      under: { kind: "metal", colour: "#6f5a86", dark: "#2b2140" },
      ...{ glass: "#dfe6f2", mist: "#9a93b8", dice: "#fbf4e4", spots: "#17101f" },
    },
    scenery: scenery(way),
  };
}

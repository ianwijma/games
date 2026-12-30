/** A table of the site: wood, brass and green felt, and on it a wooden dish with a dome. */
import type { Colour, Material, Part, Point, Scenery, StageLook } from "@games/stage";
import { type DomeLook, TABLE_TOP } from "@games/tumble/dome";
import type { Shot } from "@games/wheels";

/** The colour of everybody, by their seat. Next to it there is always their name or a letter. */
const COLOURS: readonly Colour[] = [
  ...(["#e0ab45", "#3f8fd9", "#c94f9b", "#e2762f", "#3aa39a", "#8d6fe0", "#9db33c"] as const),
  ...(["#d9535f", "#5b7bb0", "#a9764a", "#58b368", "#b59be8", "#d8c25a", "#2f6f8f"] as const),
  ...(["#e59aa8", "#7a8a52", "#7fc4e8", "#a03f6d", "#c9cdd3", "#6a5acd"] as const),
];
export const colourOf = (seat: number): Colour => COLOURS[seat % COLOURS.length] as Colour;
/** Dark letters on a light colour. */
export const inkOn = (colour: Colour): Colour => {
  const n = Number.parseInt(colour.slice(1), 16);
  const bright = ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11;
  return bright > 150 ? "#2b1c05" : "#fffaf0";
};

const WOOD: Material = { kind: "wood", colour: "#94623a", dark: "#5a371e" };
const BRASS = { kind: "metal", colour: "#f0c56a", dark: "#8a5f10" } as const;
export const LOOK: StageLook = {
  room: "#1a1411",
  light: {
    // From the front too: when the dome opens, the light falls in with your eyes.
    from: [-0.42, 1, 0.62],
    ...{ sun: "#fff0d8", strength: 0.78, sky: "#fff1dc", ground: "#6b5a48" },
    ...{ around: 0.44, soft: 1.5 },
  },
  view: { tilt: 50, wide: 0.27 },
};
export const DOME_LOOK: DomeLook = {
  floor: "#7c2430",
  dish: { kind: "wood", colour: "#94623a", dark: "#5a371e" },
  metal: BRASS,
  under: { kind: "metal", colour: "#a07c3a", dark: "#4a340c" },
  ...{ glass: "#e3ead9", mist: "#b9bfa8", dice: "#fbf4e2", spots: "#231a14" },
};

const corners = (x: number, y0: number, y1: number, z0: number, z1: number): Point[] =>
  [-1, 1].flatMap((side) => [y0, y1].flatMap((y) => [z0, z1].map((z): Point => [side * x, y, z])));
/** The dome on its dish, with room for it to go up. The dice come to light in the order of this camera. */
export const WHOLE: Shot = {
  ...{ tilt: 50, at: [0, 0, 0] },
  show: corners(7.3, TABLE_TOP, 9.2, -6.2, 7.2),
};
/** The dice, when all of them are open. */
export const CLOSE: Shot = {
  ...{ tilt: 63, at: [0, 0, 0] },
  show: corners(5.9, 0, 2.4, -5.6, 5.8),
};
/** With a die that lies open in front of the dish. */
export const FRONT: Shot = {
  ...{ tilt: 53, at: [0, 0, 1.4] },
  show: corners(7.3, TABLE_TOP, 7.6, -7.2, 9.2),
};

/** Far behind the table there is a rail. You only see it on a wide screen. */
const RAIL: Part = {
  ...{ from: [-60, TABLE_TOP - 2, -46], to: [60, TABLE_TOP + 5, -38], round: 1.4 },
  material: { ...WOOD, along: "x" },
};
export const SCENERY: Scenery = {
  parts: [
    {
      ...{ from: [-60, TABLE_TOP - 2, -40], to: [60, TABLE_TOP, 40], round: 0 },
      material: { kind: "felt", colour: "#1f6b4a", dark: "#154c34" },
    },
    RAIL,
  ],
  show: WHOLE.show,
  reach: { from: [-34, TABLE_TOP - 1, -34], to: [34, 19, 34] },
};

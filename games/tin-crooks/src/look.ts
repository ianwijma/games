/** The race machine as the site has its tables: wood and brass, with a belt of green felt, in the light of one lamp. */
import type { RaceLook } from "@games/race";
import type { Colour, Part } from "@games/stage";

const WOOD: Part["material"] = { kind: "wood", colour: "#94623a", dark: "#5a371e", along: "z" };
const BRASS: Part["material"] = { kind: "metal", colour: "#f0c56a", dark: "#8a5f10" };

export const LOOK: RaceLook = {
  room: "#1a1411",
  light: {
    from: [-0.5, 1, 0.42],
    ...{ sun: "#fff0d8", strength: 0.8, sky: "#fff1dc", ground: "#6b5a48", around: 0.42 },
    soft: 2.2,
  },
  view: { tilt: 46, wide: 0.3 },
  belt: ["#26795a", "#22704f"],
  stripes: "#e9dfc4",
  machine: WOOD,
  edge: BRASS,
};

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

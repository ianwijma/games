/** The colours that the police, the army and their helicopters have in common. */
import type { Colour } from "./solids";

export const [RED, BLUE]: [Colour, Colour] = [
  [255, 60, 56],
  [70, 120, 255],
];
/** The blue of the police on the minimap: their circle, and where they are. And the green of the army. */
export const LAW: Colour = [96, 156, 255];
export const ARMED: Colour = [166, 224, 74];

export const [RUBBER, STEEL, AMBER]: [Colour, Colour, Colour] = [
  [30, 26, 38],
  [214, 220, 232],
  [255, 176, 40],
];

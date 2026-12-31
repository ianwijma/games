/**
 * What stations are made of. Every one has a look of its own, so you know where you are before you
 * read the sign. General types from all over the world, mixed into our own: none is a copy of a real
 * station. From docs/crime-or-die/research/26-stations-metro-and-elevated.md, section 6.
 */
import type { STATION_LOOKS } from "../map/stations";
import { type Colour, PATTERN } from "./solids";

export type MetroLook = (typeof STATION_LOOKS.metro)[number];
export type OverLook = (typeof STATION_LOOKS.express)[number];
export type TramLook = (typeof STATION_LOOKS.tram)[number];

export interface Inside {
  floor: Colour;
  pattern: number;
  /** The line along the edge of a platform. */
  edge: Colour;
  wall: Colour;
  column: Colour;
  shape: "round" | "square" | "slim" | "fat" | "rock" | "giant";
  seat: Colour;
  light: "tubes" | "rings" | "spots" | "lamps" | "edge" | "day";
  /** The one thing you remember of it. */
  special?: "medals" | "mural" | "statues" | "plants" | "domes" | "beams" | "seats";
}

const YELLOW: Colour = [240, 190, 74];
const WHITE: Colour = [236, 232, 238];

export const INSIDE: Record<MetroLook, Inside> = {
  // Marble, thick columns and lamps like crowns.
  palace: {
    floor: [226, 206, 204],
    pattern: PATTERN.check,
    edge: WHITE,
    wall: [214, 196, 172],
    column: [238, 230, 222],
    shape: "fat",
    seat: [122, 78, 52],
    light: "lamps",
    special: "medals",
  },
  // Ribbed steel with lamps in rings.
  ribs: {
    floor: [212, 190, 190],
    pattern: PATTERN.border,
    edge: WHITE,
    wall: [150, 160, 168],
    column: [196, 204, 214],
    shape: "round",
    seat: [96, 84, 92],
    light: "rings",
    special: "medals",
  },
  // Rock, painted red.
  cave: {
    floor: [140, 130, 140],
    pattern: PATTERN.plain,
    edge: WHITE,
    wall: [196, 72, 62],
    column: [176, 64, 60],
    shape: "rock",
    seat: [92, 76, 84],
    light: "spots",
    special: "statues",
  },
  // White tiles, dark asphalt and coloured seats.
  "white-tile": {
    floor: [96, 92, 106],
    pattern: PATTERN.plain,
    edge: WHITE,
    wall: [232, 230, 236],
    column: [226, 224, 232],
    shape: "slim",
    seat: [240, 140, 52],
    light: "tubes",
    special: "seats",
  },
  // A forest of thin painted steel.
  "steel-forest": {
    floor: [138, 132, 142],
    pattern: PATTERN.tiles,
    edge: YELLOW,
    wall: [206, 204, 204],
    column: [52, 116, 92],
    shape: "slim",
    seat: [142, 96, 62],
    light: "tubes",
  },
  // Pale, bright and exact.
  clean: {
    floor: [222, 220, 228],
    pattern: PATTERN.tiles,
    edge: YELLOW,
    wall: [240, 240, 246],
    column: [244, 244, 250],
    shape: "square",
    seat: [120, 170, 214],
    light: "tubes",
    special: "plants",
  },
  // Loud waves in the floor.
  pop: {
    floor: [240, 120, 150],
    pattern: PATTERN.waves,
    edge: WHITE,
    wall: [246, 206, 72],
    column: [34, 30, 42],
    shape: "round",
    seat: [80, 200, 190],
    light: "tubes",
  },
  // Columns far too big, each in a colour of its own.
  giants: {
    floor: [196, 190, 204],
    pattern: PATTERN.border,
    edge: YELLOW,
    wall: [86, 116, 190],
    column: [230, 90, 70],
    shape: "giant",
    seat: [250, 200, 80],
    light: "day",
  },
  // Raw concrete with beams across, far below the daylight.
  concrete: {
    floor: [104, 102, 114],
    pattern: PATTERN.tiles,
    edge: YELLOW,
    wall: [150, 146, 154],
    column: [164, 160, 168],
    shape: "square",
    seat: [220, 220, 226],
    light: "day",
    special: "beams",
  },
  // The oldest one: small, low, green iron and white tiles.
  little: {
    floor: [190, 168, 140],
    pattern: PATTERN.check,
    edge: WHITE,
    wall: [228, 222, 210],
    column: [38, 92, 70],
    shape: "slim",
    seat: [128, 80, 48],
    light: "lamps",
  },
  // Turquoise walls, lit domes and stars in the granite.
  domes: {
    floor: [128, 138, 172],
    pattern: PATTERN.stars,
    edge: WHITE,
    wall: [48, 170, 182],
    column: [226, 222, 206],
    shape: "round",
    seat: [180, 146, 84],
    light: "rings",
    special: "domes",
  },
  // Red-brown tiles, light from the edge of the platform, and dim above.
  coffers: {
    floor: [156, 96, 80],
    pattern: PATTERN.tiles,
    edge: [255, 240, 206],
    wall: [168, 158, 162],
    column: [176, 168, 172],
    shape: "square",
    seat: [196, 186, 186],
    light: "edge",
  },
  // Plants under holes with daylight.
  garden: {
    floor: [202, 200, 182],
    pattern: PATTERN.tiles,
    edge: WHITE,
    wall: [104, 158, 98],
    column: [212, 206, 190],
    shape: "round",
    seat: [150, 104, 62],
    light: "day",
    special: "plants",
  },
  // Everything in the colour of its line: see `insideOf`.
  "one-colour": {
    floor: [168, 162, 174],
    pattern: PATTERN.border,
    edge: WHITE,
    wall: [200, 200, 200],
    column: [200, 200, 200],
    shape: "square",
    seat: [230, 226, 234],
    light: "tubes",
    special: "mural",
  },
};

/** The colours of one station. One look takes them from its line. */
export function insideOf(look: MetroLook, line: Colour): Inside {
  const own = INSIDE[look];
  return look === "one-colour" ? { ...own, wall: shade(line, 0.8), column: line } : own;
}

export const shade = (c: Colour, much: number): Colour => [
  Math.min(255, c[0] * much),
  Math.min(255, c[1] * much),
  Math.min(255, c[2] * much),
];

export interface Over {
  floor: Colour;
  pattern: number;
  /** The steel: girders under the platform, posts and railings. */
  frame: Colour;
  roof: Colour;
  /** How the roof is made: two slopes, flat, or glass in a frame. */
  shape: "gable" | "flat" | "glass";
  roofPattern: number;
  wall: Colour;
  stair: Colour;
}

export const OVER: Record<OverLook, Over> = {
  iron: {
    floor: [146, 120, 98],
    pattern: PATTERN.planks,
    frame: [48, 92, 82],
    roof: [70, 116, 104],
    shape: "gable",
    roofPattern: PATTERN.ribs,
    wall: [122, 78, 64],
    stair: [120, 104, 98],
  },
  glass: {
    floor: [190, 186, 198],
    pattern: PATTERN.tiles,
    frame: [120, 128, 146],
    roof: [150, 196, 214],
    shape: "glass",
    roofPattern: PATTERN.lattice,
    wall: [92, 128, 150],
    stair: [168, 166, 180],
  },
  timber: {
    floor: [168, 128, 92],
    pattern: PATTERN.planks,
    frame: [104, 70, 58],
    roof: [150, 74, 60],
    shape: "gable",
    roofPattern: PATTERN.ribs,
    wall: [178, 138, 96],
    stair: [142, 108, 82],
  },
  brick: {
    floor: [156, 144, 148],
    pattern: PATTERN.tiles,
    frame: [88, 78, 92],
    roof: [94, 88, 108],
    shape: "gable",
    roofPattern: PATTERN.ribs,
    wall: [158, 82, 66],
    stair: [140, 128, 136],
  },
  white: {
    floor: [206, 202, 210],
    pattern: PATTERN.border,
    frame: [170, 168, 182],
    roof: [226, 224, 232],
    shape: "flat",
    roofPattern: PATTERN.plain,
    wall: [214, 212, 222],
    stair: [186, 182, 194],
  },
};

export interface Street {
  floor: Colour;
  roof: Colour;
  frame: Colour;
  seat: Colour;
  round: boolean;
}

/** The make of the tram stops: the same on a whole island. */
export const STREET: Record<TramLook, Street> = {
  steel: {
    floor: [150, 142, 156],
    roof: [92, 88, 118],
    frame: [104, 102, 120],
    seat: [222, 214, 206],
    round: false,
  },
  round: {
    floor: [182, 172, 170],
    roof: [130, 158, 172],
    frame: [86, 98, 112],
    seat: [160, 112, 70],
    round: true,
  },
  green: {
    floor: [146, 138, 132],
    roof: [52, 104, 84],
    frame: [38, 84, 68],
    seat: [148, 98, 60],
    round: false,
  },
  yellow: {
    floor: [160, 152, 158],
    roof: [226, 172, 60],
    frame: [70, 66, 82],
    seat: [96, 92, 110],
    round: false,
  },
};

/**
 * What things look like. Buildings have one row per design (`map/designs.ts` has their shape);
 * changing a row changes that building on the whole map. Colours are as seen at dusk; the time of
 * day tints them.
 */
import { DESIGNS } from "../map/index";

type Rgb = readonly [number, number, number];

export interface Look {
  wall: Rgb;
  /** Three roofs, picked per building. */
  roofs: readonly [Rgb, Rgb, Rgb];
  trim: Rgb;
  /** Metres from window to window, and how much of that is glass. */
  bay: number;
  glass: number;
  /** Metres per floor. */
  floor: number;
  /** How many windows are lit, compared with the rest of the city. */
  lit: number;
  /** Roof: 0 vents, 1 tiles, 2 ribbed metal, 3 panels, 4 parking places, 5 roof garden. */
  roof: number;
}

const base: Look = {
  wall: [0.27, 0.13, 0.32],
  roofs: [
    [0.33, 0.18, 0.4],
    [0.22, 0.24, 0.44],
    [0.45, 0.17, 0.34],
  ],
  trim: [0.55, 0.36, 0.6],
  bay: 3.4,
  glass: 0.62,
  floor: 3.5,
  lit: 1.15,
  roof: 0,
};
const brick: Look = {
  ...base,
  wall: [0.4, 0.19, 0.16],
  roofs: [
    [0.36, 0.23, 0.2],
    [0.43, 0.28, 0.18],
    [0.29, 0.2, 0.22],
  ],
  trim: [0.55, 0.36, 0.28],
  bay: 3,
  glass: 0.46,
  lit: 1.1,
};
const harbour: Look = {
  ...base,
  wall: [0.38, 0.2, 0.17],
  roofs: [
    [0.4, 0.24, 0.2],
    [0.31, 0.22, 0.24],
    [0.46, 0.3, 0.2],
  ],
  trim: [0.62, 0.44, 0.33],
  bay: 5,
  glass: 0.4,
  lit: 0.8,
  roof: 1,
};
const pale: Look = {
  ...base,
  wall: [0.4, 0.4, 0.42],
  roofs: [
    [0.2, 0.36, 0.38],
    [0.26, 0.4, 0.36],
    [0.34, 0.37, 0.45],
  ],
  trim: [0.66, 0.68, 0.64],
  bay: 4.2,
  glass: 0.66,
  lit: 1,
  roof: 3,
};
const home: Look = {
  ...base,
  wall: [0.46, 0.38, 0.32],
  roofs: [
    [0.44, 0.24, 0.2],
    [0.34, 0.27, 0.27],
    [0.4, 0.33, 0.24],
  ],
  trim: [0.68, 0.58, 0.48],
  bay: 4,
  glass: 0.42,
  lit: 1,
  roof: 1,
};
const works: Look = {
  ...base,
  wall: [0.33, 0.33, 0.38],
  roofs: [
    [0.36, 0.37, 0.42],
    [0.42, 0.4, 0.4],
    [0.3, 0.33, 0.38],
  ],
  trim: [0.58, 0.52, 0.4],
  bay: 9,
  glass: 0.5,
  floor: 8,
  lit: 0.5,
  roof: 2,
};
const seaside: Look = {
  ...base,
  wall: [0.44, 0.32, 0.42],
  roofs: [
    [0.24, 0.44, 0.5],
    [0.55, 0.3, 0.44],
    [0.56, 0.46, 0.28],
  ],
  trim: [0.78, 0.62, 0.7],
  glass: 0.6,
  lit: 1.3,
  roof: 3,
};
const farm: Look = {
  ...base,
  wall: [0.42, 0.18, 0.15],
  roofs: [
    [0.36, 0.3, 0.26],
    [0.4, 0.22, 0.18],
    [0.33, 0.31, 0.24],
  ],
  trim: [0.7, 0.6, 0.5],
  bay: 6,
  glass: 0.3,
  lit: 0.6,
  roof: 2,
};

/** The same roof on every building of this design. */
const one = (c: Rgb): Look["roofs"] => [c, c, c];

const PAINT: Record<string, Look> = {
  tower: base,
  "slab-tower": {
    ...base,
    wall: [0.15, 0.2, 0.36],
    roofs: [
      [0.18, 0.24, 0.42],
      [0.24, 0.3, 0.4],
      [0.2, 0.2, 0.36],
    ],
    trim: [0.4, 0.52, 0.7],
    bay: 2.6,
    glass: 0.8,
    lit: 1.3,
    roof: 3,
  },
  "twin-towers": {
    ...base,
    wall: [0.33, 0.16, 0.24],
    roofs: [
      [0.42, 0.2, 0.3],
      [0.36, 0.17, 0.24],
      [0.3, 0.2, 0.34],
    ],
    trim: [0.72, 0.42, 0.46],
    bay: 3,
    glass: 0.55,
  },
  "stepped-tower": {
    ...base,
    wall: [0.4, 0.29, 0.26],
    roofs: [
      [0.42, 0.32, 0.3],
      [0.36, 0.27, 0.3],
      [0.46, 0.35, 0.27],
    ],
    trim: [0.8, 0.62, 0.42],
    bay: 2.8,
    glass: 0.42,
  },
  "office-court": {
    ...base,
    wall: [0.23, 0.28, 0.33],
    roofs: [
      [0.24, 0.32, 0.36],
      [0.29, 0.29, 0.38],
      [0.2, 0.3, 0.3],
    ],
    trim: [0.5, 0.64, 0.66],
    glass: 0.74,
    lit: 0.8,
    roof: 5,
  },
  "parking-garage": {
    ...base,
    wall: [0.34, 0.31, 0.36],
    roofs: [
      [0.27, 0.25, 0.32],
      [0.3, 0.28, 0.33],
      [0.25, 0.24, 0.3],
    ],
    trim: [0.52, 0.49, 0.54],
    bay: 5.5,
    glass: 0.86,
    lit: 0.25,
    roof: 4,
  },
  "landmark-tower": {
    ...base,
    wall: [0.2, 0.17, 0.42],
    roofs: [
      [0.3, 0.26, 0.56],
      [0.3, 0.26, 0.56],
      [0.3, 0.26, 0.56],
    ],
    trim: [0.95, 0.74, 0.4],
    bay: 2.6,
    glass: 0.72,
    lit: 1.7,
    roof: 3,
  },
  warehouse: harbour,
  "warehouse-row": {
    ...harbour,
    wall: [0.34, 0.24, 0.22],
    roofs: [
      [0.3, 0.3, 0.34],
      [0.42, 0.27, 0.2],
      [0.33, 0.24, 0.26],
    ],
    roof: 2,
  },
  "market-hall": {
    ...harbour,
    wall: [0.24, 0.33, 0.32],
    roofs: [
      [0.24, 0.36, 0.34],
      [0.3, 0.34, 0.3],
      [0.22, 0.32, 0.36],
    ],
    trim: [0.8, 0.7, 0.46],
    lit: 1.4,
    roof: 3,
  },
  loft: {
    ...harbour,
    wall: [0.34, 0.17, 0.2],
    roofs: [
      [0.31, 0.24, 0.29],
      [0.36, 0.29, 0.28],
      [0.27, 0.23, 0.3],
    ],
    bay: 3.6,
    glass: 0.7,
    lit: 1.2,
    roof: 0,
  },
  "terrace-flats": pale,
  "corner-flats": {
    ...pale,
    wall: [0.46, 0.4, 0.36],
    roofs: [
      [0.4, 0.36, 0.36],
      [0.3, 0.38, 0.32],
      [0.43, 0.39, 0.32],
    ],
    trim: [0.74, 0.66, 0.54],
    roof: 5,
  },
  villa: {
    ...home,
    wall: [0.56, 0.5, 0.46],
    roofs: [
      [0.52, 0.32, 0.22],
      [0.3, 0.33, 0.4],
      [0.44, 0.36, 0.3],
    ],
    trim: [0.84, 0.78, 0.7],
    glass: 0.55,
  },
  "courtyard-block": {
    ...pale,
    wall: [0.44, 0.34, 0.3],
    roofs: [
      [0.4, 0.26, 0.22],
      [0.34, 0.27, 0.28],
      [0.28, 0.32, 0.36],
    ],
    trim: [0.72, 0.58, 0.44],
    bay: 3.2,
    glass: 0.5,
    roof: 1,
  },
  "brick-block": brick,
  terrace: {
    ...brick,
    wall: [0.44, 0.26, 0.2],
    roofs: [
      [0.34, 0.24, 0.24],
      [0.4, 0.3, 0.24],
      [0.3, 0.26, 0.28],
    ],
    trim: [0.64, 0.46, 0.34],
  },
  "slab-flats": {
    ...brick,
    wall: [0.37, 0.34, 0.36],
    roofs: [
      [0.33, 0.3, 0.33],
      [0.37, 0.33, 0.31],
      [0.29, 0.29, 0.35],
    ],
    trim: [0.5, 0.56, 0.6],
    bay: 2.8,
    glass: 0.52,
    roof: 3,
  },
  tenement: {
    ...brick,
    wall: [0.34, 0.2, 0.22],
    roofs: [
      [0.32, 0.22, 0.26],
      [0.38, 0.23, 0.23],
      [0.28, 0.23, 0.24],
    ],
  },
  church: {
    ...brick,
    wall: [0.43, 0.38, 0.38],
    roofs: [
      [0.26, 0.3, 0.38],
      [0.32, 0.26, 0.3],
      [0.24, 0.34, 0.33],
    ],
    trim: [0.74, 0.66, 0.5],
    bay: 5,
    glass: 0.34,
    floor: 7,
    lit: 1.8,
    roof: 1,
  },
  "house-garage": home,
  "corner-house": {
    ...home,
    wall: [0.42, 0.42, 0.4],
    roofs: [
      [0.3, 0.32, 0.38],
      [0.42, 0.28, 0.24],
      [0.32, 0.3, 0.28],
    ],
  },
  bungalow: {
    ...home,
    wall: [0.5, 0.43, 0.36],
    roofs: [
      [0.38, 0.35, 0.3],
      [0.46, 0.33, 0.24],
      [0.29, 0.35, 0.34],
    ],
  },
  "twin-house": {
    ...home,
    wall: [0.43, 0.3, 0.27],
    roofs: [
      [0.36, 0.23, 0.23],
      [0.29, 0.28, 0.33],
      [0.41, 0.29, 0.21],
    ],
  },
  factory: works,
  "saw-tooth-hall": {
    ...works,
    wall: [0.38, 0.27, 0.25],
    roofs: [
      [0.38, 0.31, 0.32],
      [0.33, 0.33, 0.37],
      [0.41, 0.33, 0.29],
    ],
  },
  "distribution-hall": {
    ...works,
    wall: [0.29, 0.35, 0.43],
    roofs: [
      [0.4, 0.42, 0.47],
      [0.36, 0.4, 0.46],
      [0.44, 0.43, 0.45],
    ],
    trim: [0.86, 0.6, 0.3],
    glass: 0.2,
    roof: 3,
  },
  "power-works": {
    ...works,
    wall: [0.34, 0.31, 0.32],
    roofs: [
      [0.31, 0.3, 0.33],
      [0.37, 0.32, 0.3],
      [0.29, 0.31, 0.35],
    ],
    lit: 0.9,
    roof: 0,
  },
  hotel: seaside,
  "hotel-court": {
    ...seaside,
    wall: [0.5, 0.42, 0.37],
    roofs: [
      [0.58, 0.42, 0.3],
      [0.36, 0.48, 0.48],
      [0.56, 0.35, 0.36],
    ],
    trim: [0.86, 0.74, 0.58],
  },
  arcade: {
    ...seaside,
    wall: [0.3, 0.17, 0.4],
    roofs: [
      [0.36, 0.22, 0.48],
      [0.22, 0.3, 0.5],
      [0.5, 0.22, 0.42],
    ],
    trim: [0.98, 0.42, 0.72],
    lit: 1.8,
    roof: 0,
  },
  "department-store": {
    ...pale,
    wall: [0.44, 0.4, 0.44],
    roofs: [
      [0.4, 0.37, 0.42],
      [0.34, 0.36, 0.44],
      [0.44, 0.38, 0.38],
    ],
    trim: [0.86, 0.74, 0.56],
    bay: 5,
    glass: 0.72,
    lit: 1.5,
    roof: 0,
  },
  cinema: {
    ...base,
    wall: [0.36, 0.13, 0.2],
    roofs: [
      [0.4, 0.17, 0.24],
      [0.3, 0.16, 0.3],
      [0.44, 0.24, 0.2],
    ],
    trim: [0.95, 0.72, 0.36],
    bay: 8,
    glass: 0.2,
    lit: 1.6,
    roof: 0,
  },
  boutiques: {
    ...pale,
    wall: [0.52, 0.44, 0.4],
    roofs: [
      [0.46, 0.34, 0.32],
      [0.36, 0.4, 0.42],
      [0.48, 0.42, 0.34],
    ],
    trim: [0.84, 0.76, 0.66],
    bay: 3,
    lit: 1.2,
    roof: 0,
  },
  "strip-mall": {
    ...seaside,
    wall: [0.5, 0.42, 0.36],
    roofs: [
      [0.42, 0.38, 0.38],
      [0.46, 0.36, 0.3],
      [0.36, 0.38, 0.42],
    ],
    trim: [0.84, 0.5, 0.34],
    roof: 0,
  },
  supermarket: {
    ...pale,
    wall: [0.46, 0.46, 0.46],
    roofs: [
      [0.42, 0.42, 0.45],
      [0.46, 0.43, 0.42],
      [0.38, 0.41, 0.44],
    ],
    trim: [0.32, 0.62, 0.42],
    bay: 0,
    roof: 3,
  },
  diner: {
    ...seaside,
    wall: [0.46, 0.5, 0.52],
    roofs: [
      [0.52, 0.26, 0.26],
      [0.28, 0.46, 0.5],
      [0.54, 0.44, 0.28],
    ],
    trim: [0.95, 0.4, 0.44],
    lit: 1.8,
    roof: 0,
  },
  motel: {
    ...seaside,
    wall: [0.52, 0.41, 0.33],
    roofs: [
      [0.5, 0.31, 0.25],
      [0.31, 0.43, 0.43],
      [0.5, 0.41, 0.29],
    ],
    roof: 1,
  },
  barn: farm,
  farmhouse: {
    ...farm,
    wall: [0.52, 0.46, 0.4],
    roofs: [
      [0.41, 0.26, 0.2],
      [0.34, 0.31, 0.29],
      [0.43, 0.33, 0.21],
    ],
    lit: 1,
    roof: 1,
  },
  terminal: {
    ...pale,
    wall: [0.5, 0.5, 0.54],
    roofs: [
      [0.52, 0.52, 0.58],
      [0.52, 0.52, 0.58],
      [0.52, 0.52, 0.58],
    ],
    trim: [0.86, 0.86, 0.9],
    bay: 5,
    glass: 0.8,
    floor: 5,
    lit: 1.7,
  },
  concourse: {
    ...pale,
    wall: [0.46, 0.47, 0.52],
    roofs: [
      [0.47, 0.49, 0.56],
      [0.47, 0.49, 0.56],
      [0.47, 0.49, 0.56],
    ],
    trim: [0.8, 0.82, 0.88],
    glass: 0.84,
    lit: 1.7,
  },
  hangar: {
    ...works,
    wall: [0.38, 0.41, 0.46],
    roofs: [
      [0.42, 0.45, 0.5],
      [0.36, 0.42, 0.44],
      [0.46, 0.44, 0.44],
    ],
    trim: [0.78, 0.6, 0.34],
    bay: 0,
  },
  "control-tower": {
    ...pale,
    wall: [0.52, 0.5, 0.54],
    trim: [0.84, 0.8, 0.78],
    bay: 0,
    lit: 1.7,
    roof: 0,
  },
  // A busier city. Dark walls for what lives at night, so the neon has something to shine against.
  "crown-tower": {
    ...base,
    wall: [0.24, 0.22, 0.32],
    trim: [0.9, 0.74, 0.44],
    bay: 2.4,
    glass: 0.7,
    lit: 1.3,
  },
  "blade-tower": {
    ...base,
    wall: [0.16, 0.24, 0.3],
    trim: [0.44, 0.72, 0.76],
    bay: 2.8,
    glass: 0.62,
  },
  "stack-tower": {
    ...pale,
    roofs: [
      [0.44, 0.42, 0.46],
      [0.36, 0.42, 0.44],
      [0.48, 0.42, 0.38],
    ],
    bay: 3.2,
    glass: 0.74,
  },
  "plaza-tower": { ...pale, wall: [0.3, 0.34, 0.4], bay: 2.4, glass: 0.82, lit: 1.2 },
  "pencil-row": {
    ...brick,
    wall: [0.3, 0.2, 0.26],
    roofs: [
      [0.3, 0.26, 0.32],
      [0.34, 0.24, 0.24],
      [0.24, 0.28, 0.34],
    ],
    bay: 2.4,
    glass: 0.62,
    lit: 1.5,
  },
  "karaoke-tower": {
    ...base,
    wall: [0.24, 0.14, 0.32],
    roofs: one([0.28, 0.2, 0.36]),
    bay: 6,
    glass: 0.24,
    lit: 1.6,
  },
  "screen-corner": {
    ...base,
    wall: [0.18, 0.18, 0.24],
    roofs: one([0.26, 0.26, 0.33]),
    glass: 0.7,
  },
  theatre: {
    ...brick,
    wall: [0.42, 0.18, 0.18],
    roofs: one([0.36, 0.2, 0.22]),
    trim: [0.88, 0.7, 0.42],
    bay: 7,
    glass: 0.3,
  },
  casino: {
    ...seaside,
    wall: [0.4, 0.16, 0.24],
    roofs: one([0.46, 0.2, 0.28]),
    trim: [0.94, 0.76, 0.4],
    lit: 1.6,
  },
  "grand-hotel": {
    ...pale,
    wall: [0.5, 0.44, 0.38],
    roofs: one([0.38, 0.48, 0.42]),
    trim: [0.9, 0.8, 0.56],
    bay: 3,
    lit: 1.3,
  },
  "shopping-arcade": {
    ...pale,
    wall: [0.46, 0.38, 0.32],
    roofs: one([0.46, 0.34, 0.28]),
    trim: [0.8, 0.7, 0.54],
  },
  "shop-row": {
    ...brick,
    roofs: [
      [0.36, 0.26, 0.3],
      [0.28, 0.32, 0.38],
      [0.42, 0.32, 0.24],
    ],
    bay: 3.4,
    lit: 1.3,
  },
  "night-club": {
    ...base,
    wall: [0.12, 0.1, 0.18],
    roofs: one([0.2, 0.16, 0.28]),
    trim: [0.72, 0.3, 0.7],
    bay: 0,
    roof: 0,
  },
  "garage-shops": {
    ...works,
    wall: [0.4, 0.38, 0.42],
    roofs: one([0.3, 0.29, 0.34]),
    bay: 5,
    floor: 3.4,
    lit: 0.8,
    roof: 4,
  },
  "news-tower": { ...base, wall: [0.2, 0.26, 0.36], trim: [0.92, 0.6, 0.36], bay: 2.8, glass: 0.6 },
  "food-hall": {
    ...brick,
    wall: [0.4, 0.22, 0.18],
    roofs: one([0.34, 0.3, 0.3]),
    trim: [0.86, 0.68, 0.42],
  },
  drugstore: {
    ...pale,
    wall: [0.44, 0.48, 0.46],
    roofs: one([0.44, 0.52, 0.48]),
    trim: [0.4, 0.84, 0.6],
    lit: 1.4,
  },
  "capsule-hotel": {
    ...pale,
    wall: [0.5, 0.5, 0.54],
    roofs: one([0.54, 0.54, 0.58]),
    bay: 2.6,
    glass: 0.36,
  },
  "gas-station": {
    ...pale,
    wall: [0.66, 0.6, 0.5],
    roofs: one([0.6, 0.34, 0.2]),
    trim: [0.94, 0.9, 0.8],
    bay: 0,
    lit: 1.6,
  },
  "drive-through": {
    ...pale,
    wall: [0.6, 0.5, 0.36],
    roofs: [
      [0.5, 0.2, 0.36],
      [0.24, 0.46, 0.36],
      [0.58, 0.38, 0.18],
    ],
    trim: [0.94, 0.82, 0.5],
    bay: 0,
    lit: 1.6,
  },
  "big-box": {
    ...works,
    wall: [0.5, 0.52, 0.54],
    roofs: [
      [0.22, 0.44, 0.46],
      [0.46, 0.46, 0.5],
      [0.5, 0.44, 0.38],
    ],
    trim: [0.84, 0.86, 0.86],
    bay: 0,
  },
  "warehouse-club": {
    ...works,
    wall: [0.44, 0.44, 0.46],
    roofs: one([0.38, 0.4, 0.42]),
    trim: [0.62, 0.86, 0.3],
    bay: 0,
  },
  "furniture-store": {
    ...works,
    wall: [0.2, 0.36, 0.28],
    roofs: one([0.24, 0.4, 0.32]),
    trim: [0.92, 0.56, 0.74],
    bay: 0,
  },
  "corner-shop": {
    ...brick,
    wall: [0.44, 0.3, 0.24],
    roofs: [
      [0.4, 0.26, 0.24],
      [0.32, 0.3, 0.36],
      [0.44, 0.36, 0.26],
    ],
    bay: 3.6,
  },
  "wash-block": {
    ...brick,
    wall: [0.32, 0.36, 0.44],
    roofs: one([0.3, 0.34, 0.42]),
    trim: [0.6, 0.76, 0.86],
    bay: 3.4,
  },
  "tyre-shop": {
    ...works,
    wall: [0.44, 0.24, 0.2],
    roofs: one([0.42, 0.3, 0.28]),
    trim: [0.86, 0.74, 0.4],
    bay: 0,
  },
  "bowling-hall": {
    ...seaside,
    wall: [0.24, 0.3, 0.5],
    roofs: one([0.3, 0.38, 0.58]),
    trim: [0.92, 0.88, 0.8],
    bay: 0,
  },
  "beach-club": {
    ...seaside,
    wall: [0.7, 0.64, 0.56],
    roofs: one([0.66, 0.56, 0.44]),
    trim: [0.4, 0.74, 0.78],
  },
  brewery: {
    ...brick,
    wall: [0.4, 0.2, 0.16],
    roofs: one([0.36, 0.24, 0.2]),
    trim: [0.86, 0.6, 0.3],
    bay: 5,
  },
  gallery: {
    ...pale,
    wall: [0.7, 0.68, 0.68],
    roofs: one([0.62, 0.6, 0.6]),
    trim: [0.86, 0.84, 0.84],
    bay: 0,
  },
  "garden-centre": {
    ...farm,
    wall: [0.36, 0.44, 0.3],
    roofs: one([0.34, 0.46, 0.3]),
    trim: [0.8, 0.84, 0.6],
  },
  roadhouse: {
    ...farm,
    wall: [0.34, 0.22, 0.16],
    roofs: one([0.36, 0.26, 0.2]),
    trim: [0.86, 0.5, 0.3],
    lit: 1.6,
  },
  // The places a player looks for: one clear colour each, so you know the roof.
  bank: { ...pale, wall: [0.56, 0.52, 0.4], roofs: one([0.3, 0.46, 0.34]), trim: [0.9, 0.8, 0.5] },
  safehouse: { ...brick, roofs: one([0.42, 0.3, 0.5]), trim: [0.86, 0.7, 0.94], roof: 0 },
  hospital: {
    ...pale,
    wall: [0.66, 0.66, 0.68],
    roofs: one([0.62, 0.62, 0.66]),
    trim: [0.92, 0.4, 0.4],
    lit: 1.7,
    roof: 0,
  },
  "hospital-tower": {
    ...pale,
    wall: [0.7, 0.71, 0.73],
    roofs: one([0.56, 0.58, 0.62]),
    trim: [0.92, 0.36, 0.38],
    bay: 2.8,
    glass: 0.7,
    lit: 1.7,
    roof: 0,
  },
  "hospital-cross": {
    ...pale,
    wall: [0.7, 0.71, 0.72],
    roofs: one([0.56, 0.6, 0.62]),
    trim: [0.92, 0.3, 0.32],
    lit: 1.7,
    roof: 0,
  },
  "hospital-park": {
    ...pale,
    wall: [0.62, 0.7, 0.68],
    roofs: one([0.4, 0.54, 0.5]),
    trim: [0.92, 0.4, 0.4],
    lit: 1.6,
    roof: 0,
  },
  "school-comb": {
    ...brick,
    wall: [0.56, 0.4, 0.3],
    roofs: [
      [0.62, 0.34, 0.26],
      [0.3, 0.44, 0.56],
      [0.6, 0.5, 0.28],
    ],
    trim: [0.94, 0.78, 0.36],
    lit: 0.8,
  },
  "school-wing": {
    ...pale,
    wall: [0.68, 0.64, 0.56],
    roofs: [
      [0.3, 0.5, 0.52],
      [0.7, 0.46, 0.3],
      [0.42, 0.52, 0.36],
    ],
    trim: [0.98, 0.84, 0.5],
    lit: 0.8,
  },
  "school-high": {
    ...pale,
    wall: [0.6, 0.56, 0.52],
    roofs: [
      [0.56, 0.54, 0.54],
      [0.6, 0.55, 0.48],
      [0.5, 0.54, 0.58],
    ],
    trim: [0.3, 0.42, 0.72],
    lit: 0.8,
    roof: 0,
  },
  "school-old": {
    ...brick,
    wall: [0.46, 0.24, 0.2],
    roofs: one([0.3, 0.32, 0.38]),
    trim: [0.82, 0.78, 0.68],
    lit: 0.7,
  },
  "police-station": {
    ...pale,
    wall: [0.4, 0.44, 0.56],
    roofs: one([0.24, 0.32, 0.54]),
    trim: [0.7, 0.8, 1],
    lit: 1.6,
    roof: 0,
  },
  "chop-shop": { ...works, roofs: one([0.44, 0.34, 0.26]), trim: [0.86, 0.56, 0.3] },
  respray: {
    ...works,
    wall: [0.36, 0.48, 0.52],
    roofs: one([0.3, 0.5, 0.54]),
    trim: [0.96, 0.5, 0.7],
  },
  store: {
    ...pale,
    wall: [0.5, 0.4, 0.3],
    roofs: one([0.54, 0.4, 0.24]),
    trim: [1, 0.76, 0.36],
    roof: 0,
  },
  mall: {
    ...pale,
    wall: [0.56, 0.5, 0.52],
    roofs: [
      [0.5, 0.48, 0.54],
      [0.54, 0.48, 0.5],
      [0.46, 0.48, 0.54],
    ],
    trim: [0.92, 0.5, 0.62],
    bay: 6,
    lit: 1.8,
  },
  "mall-grand": {
    ...pale,
    wall: [0.6, 0.55, 0.6],
    roofs: [
      [0.54, 0.5, 0.58],
      [0.58, 0.5, 0.52],
      [0.48, 0.52, 0.6],
    ],
    trim: [0.96, 0.72, 0.36],
    bay: 6,
    lit: 1.9,
  },
  "mall-low": {
    ...pale,
    wall: [0.58, 0.5, 0.44],
    roofs: [
      [0.5, 0.46, 0.46],
      [0.54, 0.46, 0.4],
      [0.46, 0.46, 0.5],
    ],
    trim: [0.9, 0.42, 0.36],
    bay: 6,
    lit: 1.6,
  },
  "mall-flats": {
    ...pale,
    wall: [0.52, 0.5, 0.54],
    roofs: [
      [0.44, 0.42, 0.48],
      [0.48, 0.42, 0.42],
      [0.4, 0.44, 0.5],
    ],
    trim: [0.4, 0.74, 0.8],
    bay: 4,
    lit: 1.5,
  },
  greenhouses: { ...farm, wall: [0.42, 0.5, 0.46], trim: [0.7, 0.78, 0.72], lit: 1.5, roof: 3 },
};

/** Six colours per design, for the texture the building shader reads. */
export const LOOK_COLUMNS = 6;
export function looksTexture(): Float32Array {
  const out: number[] = [];
  for (const d of DESIGNS) {
    const l = PAINT[d.name] ?? base;
    out.push(...l.wall, l.roof, ...l.trim, 0);
    for (const r of l.roofs) out.push(...r, 0);
    out.push(l.bay, l.glass, l.floor, l.lit);
  }
  return Float32Array.from(out);
}

/** Ground surfaces: a name and its colour. */
const SURFACES = {
  sea: [0.075, 0.11, 0.24],
  grass: [0.2, 0.29, 0.2],
  sand: [0.6, 0.5, 0.36],
  quay: [0.36, 0.33, 0.38],
  asphalt: [0.17, 0.14, 0.23],
  pavement: [0.36, 0.3, 0.41],
  lawn: [0.23, 0.32, 0.21],
  plaza: [0.3, 0.25, 0.34],
  yard: [0.31, 0.29, 0.32],
  park: [0.16, 0.3, 0.19],
  field: [0.31, 0.34, 0.19],
  shallow: [0.13, 0.26, 0.42],
  shade: [0.03, 0.03, 0.08],
  alley: [0.22, 0.18, 0.25],
  path: [0.44, 0.38, 0.42],
  dirt: [0.36, 0.29, 0.22],
  fence: [0.09, 0.08, 0.11],
  flowers: [0.2, 0.32, 0.19],
  pitch: [0.22, 0.38, 0.22],
  court: [0.3, 0.27, 0.36],
  wood: [0.11, 0.2, 0.13],
  meadow: [0.24, 0.36, 0.2],
  lot: [0.21, 0.18, 0.26],
  hedge: [0.13, 0.25, 0.14],
  planks: [0.42, 0.31, 0.23],
  rubber: [0.42, 0.24, 0.24],
  wheat: [0.5, 0.41, 0.2],
  crops: [0.24, 0.36, 0.16],
  soil: [0.31, 0.22, 0.17],
  picket: [0.66, 0.6, 0.6],
  wet: [0.4, 0.32, 0.26],
  foam: [0.62, 0.7, 0.82],
  rock: [0.33, 0.31, 0.36],
  cliff: [0.4, 0.33, 0.31],
  wall: [0.2, 0.18, 0.24],
  mud: [0.25, 0.22, 0.2],
  reeds: [0.25, 0.31, 0.19],
  basin: [0.085, 0.14, 0.27],
  ballast: [0.31, 0.27, 0.29],
  coal: [0.15, 0.13, 0.17],
  ore: [0.38, 0.22, 0.17],
  track: [0.5, 0.24, 0.2],
  river: [0.08, 0.15, 0.26],
  concrete: [0.42, 0.4, 0.44],
  slope: [0.36, 0.34, 0.39],
  puddle: [0.2, 0.24, 0.31],
  ramp: [0.31, 0.28, 0.34],
  hay: [0.45, 0.42, 0.25],
  rapeseed: [0.62, 0.53, 0.17],
  maize: [0.17, 0.29, 0.13],
  vines: [0.36, 0.28, 0.21],
  orchard: [0.24, 0.35, 0.2],
  tulips: [0.52, 0.28, 0.36],
  taxi: [0.235, 0.205, 0.285],
  shoulder: [0.31, 0.29, 0.31],
  marking: [0.88, 0.66, 0.24],
  pit: [0.42, 0.34, 0.27],
  pitwall: [0.3, 0.23, 0.2],
  // Wild land.
  prairie: [0.29, 0.37, 0.19],
  marsh: [0.22, 0.29, 0.18],
  savanna: [0.42, 0.36, 0.18],
  scrub: [0.33, 0.31, 0.19],
  dunes: [0.54, 0.43, 0.28],
  redsand: [0.46, 0.2, 0.11],
} as const satisfies Record<string, Rgb>;

export type SurfaceName = keyof typeof SURFACES;
/** The number of each surface, for the ground shader. */
export const SURFACE = Object.fromEntries(
  Object.keys(SURFACES).map((name, i) => [name, i]),
) as Record<SurfaceName, number>;
export const SURFACE_COLOURS: Rgb[] = Object.values(SURFACES);

const surfaces = (...names: SurfaceName[]): number[] => names.map((n) => SURFACE[n]);

/** What an empty bit of a lot looks like, per zone. */
export const LOT_SURFACE = surfaces(
  "plaza",
  "yard",
  "lawn",
  "yard",
  "lawn",
  "yard",
  "plaza",
  "field",
  "park",
  "grass",
);

/** The ground of each kind of park, in the order of `PARK`. */
export const PARK_SURFACE = surfaces(
  "park",
  "meadow",
  "park",
  "wood",
  "park",
  "lawn",
  "lawn",
  "prairie",
  "wood",
  "marsh",
  "savanna",
  "scrub",
  "dunes",
  "redsand",
);

/** In the order of `PATH`. */
export const PATH_SURFACE = surfaces(
  "alley",
  "path",
  "dirt",
  "shallow",
  "meadow",
  "fence",
  "flowers",
  "pitch",
  "court",
  "lot",
  "hedge",
  "planks",
  "sand",
  "rubber",
  "wheat",
  "crops",
  "soil",
  "picket",
  "basin",
  "quay",
  "ballast",
  "coal",
  "ore",
  "rock",
  "wall",
  "grass",
  "track",
  "river",
  "wall",
  "rock",
  "concrete",
  "slope",
  "puddle",
  "ramp",
  "asphalt",
  "hay",
  "rapeseed",
  "maize",
  "vines",
  "orchard",
  "tulips",
  "taxi",
  "shoulder",
  "marking",
  "pit",
  "pitwall",
);

/** For the "zone colours" layer, in the order of `ZONES`. */
export const ZONE_COLOURS: Rgb[] = [
  [0.72, 0.33, 0.82],
  [0.88, 0.52, 0.3],
  [0.3, 0.74, 0.68],
  [0.86, 0.36, 0.33],
  [0.72, 0.64, 0.36],
  [0.55, 0.57, 0.66],
  [0.95, 0.52, 0.74],
  [0.55, 0.68, 0.3],
  [0.25, 0.72, 0.38],
  [0.42, 0.62, 0.92],
];

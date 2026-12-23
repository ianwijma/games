/**
 * What things look like. Buildings have one row per design (`map/designs.ts` has their shape);
 * changing a row changes that building on the whole map. Colours are as seen at dusk; the time of
 * day tints them.
 */
import { DESIGNS, isWild, type WILD_ZONES, ZONES, type ZoneName } from "../map/index";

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

const mud: Look = {
  ...base,
  wall: [0.6, 0.46, 0.33],
  roofs: [
    [0.64, 0.52, 0.39],
    [0.58, 0.45, 0.33],
    [0.68, 0.58, 0.46],
  ],
  trim: [0.74, 0.62, 0.48],
  bay: 3.4,
  glass: 0.26,
  lit: 0.9,
  roof: 0,
};
/** Rusty sheets, blue and green paint. */
const shack: Look = {
  ...base,
  wall: [0.4, 0.4, 0.42],
  roofs: [
    [0.52, 0.32, 0.23],
    [0.34, 0.46, 0.52],
    [0.46, 0.45, 0.42],
  ],
  trim: [0.5, 0.42, 0.36],
  bay: 3,
  glass: 0.34,
  lit: 1.1,
  roof: 2,
};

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
  greenhouses: { ...farm, wall: [0.42, 0.5, 0.46], trim: [0.7, 0.78, 0.72], lit: 1.5, roof: 3 },
  "canal-houses": {
    ...brick,
    wall: [0.36, 0.2, 0.17],
    roofs: [
      [0.4, 0.22, 0.17],
      [0.28, 0.25, 0.28],
      [0.44, 0.29, 0.2],
    ],
    trim: [0.86, 0.8, 0.7],
    bay: 2.2,
    glass: 0.6,
    lit: 1.3,
    roof: 1,
  },
  "merchant-houses": {
    ...brick,
    wall: [0.3, 0.2, 0.2],
    roofs: [
      [0.3, 0.27, 0.3],
      [0.4, 0.24, 0.19],
      [0.34, 0.28, 0.25],
    ],
    trim: [0.84, 0.78, 0.66],
    bay: 2.4,
    glass: 0.62,
    lit: 1.2,
    roof: 1,
  },
  "old-shops": {
    ...brick,
    wall: [0.46, 0.34, 0.27],
    roofs: [
      [0.42, 0.26, 0.2],
      [0.36, 0.26, 0.24],
      [0.3, 0.29, 0.32],
    ],
    trim: [0.82, 0.7, 0.52],
    bay: 2.4,
    glass: 0.6,
    lit: 1.4,
    roof: 1,
  },
  "street-flats": {
    ...pale,
    wall: [0.5, 0.43, 0.35],
    roofs: [
      [0.38, 0.32, 0.3],
      [0.33, 0.31, 0.33],
      [0.42, 0.33, 0.28],
    ],
    trim: [0.76, 0.68, 0.54],
    bay: 2.8,
    glass: 0.5,
    roof: 0,
  },
  "mansard-flats": {
    ...pale,
    wall: [0.54, 0.48, 0.4],
    roofs: [
      [0.27, 0.3, 0.36],
      [0.3, 0.31, 0.35],
      [0.25, 0.28, 0.32],
    ],
    trim: [0.82, 0.76, 0.64],
    bay: 2.6,
    glass: 0.52,
    lit: 1.2,
    roof: 1,
  },
  "balcony-flats": {
    ...brick,
    wall: [0.44, 0.3, 0.24],
    roofs: [
      [0.36, 0.3, 0.3],
      [0.4, 0.31, 0.27],
      [0.31, 0.29, 0.32],
    ],
    trim: [0.74, 0.62, 0.5],
    roof: 5,
  },
  "row-houses": {
    ...home,
    wall: [0.42, 0.25, 0.2],
    roofs: [
      [0.42, 0.25, 0.2],
      [0.31, 0.27, 0.29],
      [0.37, 0.28, 0.23],
    ],
    trim: [0.8, 0.74, 0.66],
    bay: 3,
    glass: 0.5,
  },
  "stepped-row": {
    ...home,
    wall: [0.48, 0.42, 0.37],
    roofs: [
      [0.34, 0.27, 0.27],
      [0.43, 0.29, 0.22],
      [0.29, 0.29, 0.33],
    ],
    bay: 3,
    glass: 0.5,
  },
  "gallery-flats": {
    ...pale,
    wall: [0.42, 0.41, 0.42],
    roofs: [
      [0.34, 0.34, 0.38],
      [0.38, 0.36, 0.36],
      [0.31, 0.33, 0.37],
    ],
    trim: [0.44, 0.62, 0.68],
    bay: 3,
    glass: 0.6,
    roof: 0,
  },
  "point-block": {
    ...pale,
    wall: [0.46, 0.42, 0.39],
    roofs: [
      [0.36, 0.34, 0.36],
      [0.32, 0.34, 0.39],
      [0.4, 0.36, 0.34],
    ],
    trim: [0.8, 0.6, 0.42],
    bay: 3,
    glass: 0.56,
    roof: 0,
  },
  school: {
    ...home,
    wall: [0.44, 0.27, 0.21],
    roofs: [
      [0.4, 0.38, 0.38],
      [0.36, 0.36, 0.4],
      [0.43, 0.37, 0.33],
    ],
    trim: [0.84, 0.76, 0.5],
    bay: 5,
    glass: 0.7,
    lit: 0.7,
    roof: 3,
  },
  hospital: {
    ...pale,
    wall: [0.54, 0.54, 0.55],
    roofs: [
      [0.46, 0.47, 0.5],
      [0.42, 0.45, 0.49],
      [0.48, 0.47, 0.46],
    ],
    trim: [0.42, 0.66, 0.72],
    lit: 1.7,
    roof: 0,
  },
  "big-box": {
    ...pale,
    wall: [0.4, 0.42, 0.48],
    roofs: [
      [0.44, 0.44, 0.47],
      [0.4, 0.42, 0.46],
      [0.47, 0.45, 0.44],
    ],
    trim: [0.92, 0.66, 0.24],
    bay: 0,
    roof: 3,
  },
  "courtyard-house": mud,
  "mud-houses": {
    ...mud,
    wall: [0.52, 0.37, 0.26],
    roofs: [
      [0.56, 0.42, 0.3],
      [0.5, 0.36, 0.26],
      [0.6, 0.48, 0.36],
    ],
  },
  shacks: shack,
  "stacked-shacks": {
    ...shack,
    wall: [0.5, 0.28, 0.2],
    roofs: [
      [0.36, 0.44, 0.5],
      [0.56, 0.46, 0.24],
      [0.44, 0.34, 0.3],
    ],
    roof: 0,
  },
  huts: {
    ...farm,
    wall: [0.44, 0.33, 0.23],
    roofs: [
      [0.5, 0.4, 0.23],
      [0.44, 0.35, 0.21],
      [0.54, 0.44, 0.28],
    ],
    trim: [0.6, 0.48, 0.32],
    glass: 0.2,
    roof: 1,
  },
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
  /** Whatever grows here by itself: the shader looks it up in the terrain, see `NATURE`. */
  nature: [0.24, 0.36, 0.2],
  jungle: [0.09, 0.22, 0.12],
  savanna: [0.38, 0.33, 0.17],
  dunes: [0.51, 0.4, 0.27],
  redsand: [0.43, 0.18, 0.1],
  salt: [0.55, 0.54, 0.54],
  scrub: [0.31, 0.3, 0.18],
  needles: [0.14, 0.23, 0.18],
  tundra: [0.3, 0.3, 0.22],
  snow: [0.5, 0.54, 0.62],
  lava: [0.13, 0.11, 0.12],
  paddy: [0.27, 0.42, 0.2],
  rows: [0.2, 0.32, 0.15],
  river: [0.1, 0.22, 0.33],
  /** The same as `basin`, or you would see where one becomes the other. */
  rapids: [0.085, 0.14, 0.27],
} as const satisfies Record<string, Rgb>;

export type SurfaceName = keyof typeof SURFACES;
/** The number of each surface, for the ground shader. */
export const SURFACE = Object.fromEntries(
  Object.keys(SURFACES).map((name, i) => [name, i]),
) as Record<SurfaceName, number>;
export const SURFACE_COLOURS: Rgb[] = Object.values(SURFACES);

const surfaces = (...names: SurfaceName[]): number[] => names.map((n) => SURFACE[n]);

/** The ground of each kind of nature. */
const NATURE: Record<(typeof WILD_ZONES)[number], SurfaceName> = {
  grassland: "meadow",
  woodland: "wood",
  wetland: "reeds",
  jungle: "jungle",
  savanna: "savanna",
  desert: "dunes",
  "red-desert": "redsand",
  "salt-flat": "salt",
  bushland: "scrub",
  "pine-forest": "needles",
  tundra: "tundra",
  snow: "snow",
  rock: "rock",
  lava: "lava",
  mangrove: "mud",
  "rice-fields": "paddy",
  plantation: "rows",
};
/** The same for the shader: by zone number. */
export const NATURE_SURFACE: number[] = ZONES.map(
  (name) => SURFACE[(NATURE as Partial<Record<ZoneName, SurfaceName>>)[name] ?? "meadow"],
);

/** What an empty bit of a lot looks like, per zone. */
const TOWN_SURFACE = surfaces(
  "plaza",
  "yard",
  "lawn",
  "yard",
  "lawn",
  "yard",
  "plaza",
  "field",
  "park",
  "plaza",
  "plaza",
  "lawn",
  "lawn",
  "lawn",
  "lot",
  "ballast",
  "meadow",
  "wood",
  "reeds",
  "lawn",
  "path",
);
export const LOT_SURFACE = ZONES.map((_, zone) =>
  isWild(zone) ? SURFACE.nature : (TOWN_SURFACE[zone] ?? SURFACE.dirt),
);

/** The ground of each kind of park, in the order of `PARK`. */
export const PARK_SURFACE = surfaces("park", "meadow", "park", "wood", "park");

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
  "foam",
  "rapids",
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
  [0.93, 0.7, 0.36],
  [0.84, 0.46, 0.5],
  [0.9, 0.62, 0.5],
  [0.5, 0.6, 0.85],
  [0.95, 0.9, 0.5],
  [0.96, 0.4, 0.55],
  [0.42, 0.38, 0.42],
  [0.62, 0.86, 0.42],
  [0.12, 0.46, 0.24],
  [0.36, 0.66, 0.62],
  [0.6, 0.72, 0.6],
  [0.86, 0.82, 0.76],
  [0.05, 0.36, 0.16],
  [0.8, 0.7, 0.3],
  [0.94, 0.78, 0.5],
  [0.8, 0.32, 0.16],
  [0.92, 0.92, 0.9],
  [0.56, 0.54, 0.26],
  [0.14, 0.4, 0.36],
  [0.52, 0.52, 0.4],
  [0.86, 0.94, 1],
  [0.5, 0.48, 0.54],
  [0.3, 0.12, 0.12],
  [0.24, 0.42, 0.36],
  [0.6, 0.9, 0.6],
  [0.5, 0.62, 0.16],
  [0.9, 0.66, 0.42],
  [0.7, 0.4, 0.3],
  [0.74, 0.56, 0.3],
];

/** Light over the day: hour, colour of the light, how dark it is (0 to 1). */
export const DAY: [number, Rgb, number][] = [
  [0, [0.5, 0.55, 0.95], 1],
  [5, [0.55, 0.58, 0.95], 0.95],
  [7, [1.2, 1.0, 1.0], 0.3],
  [9, [1.42, 1.38, 1.32], 0],
  [16, [1.45, 1.36, 1.22], 0],
  [18.5, [1.25, 0.95, 0.9], 0.4],
  [20, [0.98, 0.82, 1.05], 0.8],
  [22, [0.58, 0.58, 0.98], 1],
  [24, [0.5, 0.55, 0.95], 1],
];

export function lightAt(hour: number): { tint: Rgb; dark: number } {
  let i = 1;
  while (i < DAY.length - 1 && (DAY[i] as (typeof DAY)[number])[0] < hour) i++;
  const [h0, a, d0] = DAY[i - 1] as (typeof DAY)[number];
  const [h1, b, d1] = DAY[i] as (typeof DAY)[number];
  const t = Math.min(1, Math.max(0, (hour - h0) / (h1 - h0)));
  const mix = (k: 0 | 1 | 2) => a[k] + (b[k] - a[k]) * t;
  return { tint: [mix(0), mix(1), mix(2)], dark: d0 + (d1 - d0) * t };
}

/**
 * What things look like. One building per zone for now; replacing a row here changes that building
 * on the whole map. Colours are as seen at dusk; the time of day tints them.
 */

type Rgb = readonly [number, number, number];

/** One box of a building. Sizes are parts of the building's own width, depth and height. */
export interface Part {
  /** Left, right, front, back: 0 to 1 over the footprint. */
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** From and to, as a part of the height. */
  z0: number;
  z1: number;
  /** Extra metres on top of `z1`. */
  up?: number;
  /** At most this many metres high. */
  cap?: number;
  /** Metres the ridge of a pitched roof stands above the walls. */
  ridge?: number;
  /** 0 the zone's wall, 1 plain concrete, 2 dark metal. */
  skin?: number;
  /** Shop windows along the street on the ground floor. */
  shop?: boolean;
  /** Only when the building is at least this many metres high. */
  from?: number;
}

export interface Look {
  wall: Rgb;
  /** Three roofs, picked per building. */
  roofs: [Rgb, Rgb, Rgb];
  trim: Rgb;
  /** Metres from window to window, and how much of that is glass. 0 = no windows. */
  bay: number;
  glass: number;
  /** Metres per floor. */
  floor: number;
  /** How many windows are lit, compared with the rest of the city. */
  lit: number;
  /** Roof pattern: 0 flat with vents, 1 tiles, 2 ribbed metal, 3 panels. */
  pattern: number;
  parts: Part[];
}

const FULL = { x0: 0, x1: 1, y0: 0, y1: 1, z0: 0, z1: 1 };

/** In the order of `ZONES`. Parks have none. */
export const LOOKS: Look[] = [
  {
    // Downtown: a shop base with a tower on it.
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
    pattern: 0,
    parts: [
      { ...FULL, cap: 14, shop: true },
      { x0: 0.13, x1: 0.87, y0: 0.12, y1: 0.88, z0: 0, z1: 1, from: 20 },
      { x0: 0.36, x1: 0.64, y0: 0.36, y1: 0.64, z0: 1, z1: 1, up: 5, skin: 1, from: 30 },
    ],
  },
  {
    // Old waterfront: a long warehouse with a pitched roof.
    wall: [0.38, 0.2, 0.17],
    roofs: [
      [0.4, 0.24, 0.2],
      [0.31, 0.22, 0.24],
      [0.46, 0.3, 0.2],
    ],
    trim: [0.62, 0.44, 0.33],
    bay: 5,
    glass: 0.4,
    floor: 3.5,
    lit: 0.8,
    pattern: 1,
    parts: [{ ...FULL, ridge: 5, shop: true }],
  },
  {
    // Rich side: pale flats with a set-back top floor.
    wall: [0.4, 0.4, 0.42],
    roofs: [
      [0.2, 0.36, 0.38],
      [0.26, 0.4, 0.36],
      [0.34, 0.37, 0.45],
    ],
    trim: [0.66, 0.68, 0.64],
    bay: 4.2,
    glass: 0.66,
    floor: 3.5,
    lit: 1,
    pattern: 3,
    parts: [{ ...FULL }, { x0: 0.16, x1: 0.84, y0: 0.2, y1: 0.8, z0: 1, z1: 1, up: 3.5 }],
  },
  {
    // Poor side: a brick block with a water tank.
    wall: [0.4, 0.19, 0.16],
    roofs: [
      [0.36, 0.23, 0.2],
      [0.43, 0.28, 0.18],
      [0.29, 0.2, 0.22],
    ],
    trim: [0.55, 0.36, 0.28],
    bay: 3,
    glass: 0.46,
    floor: 3.5,
    lit: 1.1,
    pattern: 0,
    parts: [
      { ...FULL, shop: true },
      { x0: 0.12, x1: 0.24, y0: 0.6, y1: 0.76, z0: 1, z1: 1, up: 4, skin: 2 },
    ],
  },
  {
    // Suburbs: a house with a garage.
    wall: [0.46, 0.38, 0.32],
    roofs: [
      [0.44, 0.24, 0.2],
      [0.34, 0.27, 0.27],
      [0.4, 0.33, 0.24],
    ],
    trim: [0.68, 0.58, 0.48],
    bay: 4,
    glass: 0.42,
    floor: 3.5,
    lit: 1,
    pattern: 1,
    parts: [
      { x0: 0, x1: 0.68, y0: 0, y1: 1, z0: 0, z1: 1, ridge: 3.6 },
      { x0: 0.68, x1: 1, y0: 0.16, y1: 0.78, z0: 0, z1: 1, cap: 3.2, ridge: 1.6 },
    ],
  },
  {
    // Industry: a factory hall with a chimney and a tank.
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
    pattern: 2,
    parts: [
      { x0: 0, x1: 0.78, y0: 0, y1: 1, z0: 0, z1: 1, ridge: 3 },
      { x0: 0.82, x1: 1, y0: 0.05, y1: 0.4, z0: 0, z1: 0.7, skin: 1 },
      { x0: 0.86, x1: 0.93, y0: 0.6, y1: 0.68, z0: 0, z1: 1, up: 18, skin: 2 },
    ],
  },
  {
    // Leisure coast: a bright hotel.
    wall: [0.44, 0.32, 0.42],
    roofs: [
      [0.24, 0.44, 0.5],
      [0.55, 0.3, 0.44],
      [0.56, 0.46, 0.28],
    ],
    trim: [0.78, 0.62, 0.7],
    bay: 3.4,
    glass: 0.6,
    floor: 3.5,
    lit: 1.3,
    pattern: 3,
    parts: [
      { ...FULL, shop: true },
      { x0: 0.4, x1: 0.6, y0: 0.1, y1: 0.4, z0: 1, z1: 1, up: 4, skin: 1 },
    ],
  },
  {
    // Countryside: a barn.
    wall: [0.42, 0.18, 0.15],
    roofs: [
      [0.36, 0.3, 0.26],
      [0.4, 0.22, 0.18],
      [0.33, 0.31, 0.24],
    ],
    trim: [0.7, 0.6, 0.5],
    bay: 6,
    glass: 0.3,
    floor: 3.5,
    lit: 0.6,
    pattern: 2,
    parts: [
      { x0: 0, x1: 0.62, y0: 0, y1: 1, z0: 0, z1: 1, ridge: 5 },
      { x0: 0.7, x1: 1, y0: 0.1, y1: 0.6, z0: 0, z1: 0.8, ridge: 3 },
    ],
  },
];

/** Ground surfaces. The number is the place in the list. */
export const SURFACE = {
  sea: 0,
  grass: 1,
  sand: 2,
  quay: 3,
  asphalt: 4,
  pavement: 5,
  lawn: 6,
  plaza: 7,
  yard: 8,
  park: 9,
  field: 10,
  deck: 11,
  shallow: 12,
  shade: 13,
  alley: 14,
  path: 15,
  dirt: 16,
  fence: 17,
  flowers: 18,
  pitch: 19,
  court: 20,
  wood: 21,
  meadow: 22,
} as const;

export const SURFACE_COLOURS: Rgb[] = [
  [0.075, 0.11, 0.24],
  [0.2, 0.29, 0.2],
  [0.6, 0.5, 0.36],
  [0.36, 0.33, 0.38],
  [0.17, 0.14, 0.23],
  [0.36, 0.3, 0.41],
  [0.23, 0.32, 0.21],
  [0.3, 0.25, 0.34],
  [0.31, 0.29, 0.32],
  [0.16, 0.3, 0.19],
  [0.31, 0.34, 0.19],
  [0.3, 0.27, 0.33],
  [0.13, 0.26, 0.42],
  [0.03, 0.03, 0.08],
  [0.22, 0.18, 0.25],
  [0.44, 0.38, 0.42],
  [0.36, 0.29, 0.22],
  [0.09, 0.08, 0.11],
  [0.2, 0.32, 0.19],
  [0.22, 0.38, 0.22],
  [0.3, 0.27, 0.36],
  [0.11, 0.2, 0.13],
  [0.24, 0.36, 0.2],
];

/** What an empty bit of a lot looks like, per zone. */
export const LOT_SURFACE: number[] = [
  SURFACE.plaza,
  SURFACE.yard,
  SURFACE.lawn,
  SURFACE.yard,
  SURFACE.lawn,
  SURFACE.yard,
  SURFACE.plaza,
  SURFACE.field,
  SURFACE.park,
];

/** The ground of each kind of park, in the order of `PARK`. */
export const PARK_SURFACE: number[] = [
  SURFACE.park,
  SURFACE.meadow,
  SURFACE.park,
  SURFACE.wood,
  SURFACE.park,
];

/** In the order of `PATH`. */
export const PATH_SURFACE: number[] = [
  SURFACE.alley,
  SURFACE.path,
  SURFACE.dirt,
  SURFACE.shallow,
  SURFACE.meadow,
  SURFACE.fence,
  SURFACE.flowers,
  SURFACE.pitch,
  SURFACE.court,
];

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

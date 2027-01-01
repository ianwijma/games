/** What the mansions of `map/mansiondesigns.ts` look like. */
import { home, type Look, one } from "./plain";

const mansion: Look = {
  ...home,
  roofs: [
    [0.46, 0.34, 0.28],
    [0.32, 0.32, 0.38],
    [0.4, 0.36, 0.32],
  ],
  trim: [0.84, 0.78, 0.7],
  bay: 4.2,
  glass: 0.58,
  floor: 4,
  lit: 1.3,
};
export const MANSIONS: Record<string, Look> = {

  // The mansions of the rich island: see `map/mansiondesigns.ts`. Mostly glass, and a lamp behind every window.
  "glass-bar": {
    ...mansion,
    wall: [0.62, 0.62, 0.64],
    roofs: [
      [0.6, 0.58, 0.6],
      [0.5, 0.5, 0.54],
      [0.66, 0.62, 0.58],
    ],
    trim: [0.86, 0.84, 0.8],
    bay: 5.2,
    glass: 0.88,
    roof: 3,
  },
  "court-of-palms": {
    ...mansion,
    wall: [0.66, 0.48, 0.36],
    roofs: [
      [0.56, 0.28, 0.18],
      [0.6, 0.36, 0.22],
      [0.5, 0.24, 0.2],
    ],
    trim: [0.88, 0.74, 0.56],
  },
  "old-money": {
    ...mansion,
    wall: [0.56, 0.52, 0.46],
    roofs: [
      [0.27, 0.29, 0.36],
      [0.32, 0.31, 0.33],
      [0.24, 0.3, 0.32],
    ],
    trim: [0.82, 0.78, 0.7],
    bay: 3.6,
  },
  "little-palace": {
    ...mansion,
    wall: [0.66, 0.58, 0.44],
    roofs: [
      [0.22, 0.28, 0.42],
      [0.25, 0.33, 0.36],
      [0.32, 0.27, 0.38],
    ],
    trim: [0.92, 0.82, 0.6],
    bay: 3.2,
    glass: 0.5,
  },
  driftwood: {
    ...mansion,
    wall: [0.44, 0.45, 0.46],
    roofs: [
      [0.36, 0.38, 0.42],
      [0.42, 0.37, 0.34],
      [0.3, 0.36, 0.42],
    ],
    trim: [0.86, 0.86, 0.84],
  },
  "step-house": {
    ...mansion,
    wall: [0.52, 0.49, 0.47],
    roofs: [
      [0.28, 0.4, 0.26],
      [0.34, 0.42, 0.24],
      [0.24, 0.36, 0.3],
    ],
    trim: [0.78, 0.68, 0.56],
    bay: 4.6,
    glass: 0.8,
    roof: 5,
  },
  "quarry-block": {
    ...mansion,
    wall: [0.58, 0.5, 0.4],
    roofs: [
      [0.54, 0.47, 0.4],
      [0.5, 0.45, 0.42],
      [0.58, 0.5, 0.38],
    ],
    trim: [0.72, 0.6, 0.44],
    bay: 6,
    glass: 0.4,
    roof: 0,
  },
  "long-roof": {
    ...mansion,
    wall: [0.46, 0.3, 0.2],
    roofs: [
      [0.36, 0.25, 0.19],
      [0.3, 0.27, 0.24],
      [0.42, 0.28, 0.18],
    ],
    trim: [0.74, 0.54, 0.34],
    glass: 0.7,
    roof: 1,
  },
  "white-liner": {
    ...mansion,
    wall: [0.72, 0.7, 0.66],
    roofs: [
      [0.68, 0.64, 0.6],
      [0.62, 0.66, 0.68],
      [0.7, 0.58, 0.54],
    ],
    trim: [0.3, 0.62, 0.66],
    bay: 3.8,
    glass: 0.62,
    roof: 3,
  },
  "black-barns": {
    ...mansion,
    wall: [0.15, 0.14, 0.17],
    roofs: [
      [0.17, 0.17, 0.21],
      [0.21, 0.18, 0.19],
      [0.15, 0.19, 0.21],
    ],
    trim: [0.62, 0.42, 0.24],
    bay: 5,
    glass: 0.5,
    roof: 2,
  },
  "fools-fort": {
    ...mansion,
    wall: [0.44, 0.42, 0.46],
    roofs: [
      [0.38, 0.36, 0.4],
      [0.42, 0.38, 0.36],
      [0.34, 0.36, 0.42],
    ],
    trim: [0.66, 0.3, 0.3],
    bay: 5,
    glass: 0.26,
    roof: 0,
  },
  "guest-house": { ...mansion, wall: [0.6, 0.54, 0.48] },
  "pool-house": { ...mansion, wall: [0.66, 0.62, 0.58], glass: 0.7, roof: 3 },
  "gate-lodge": { ...mansion, wall: [0.52, 0.47, 0.42] },
  "car-gallery": { ...mansion, wall: [0.5, 0.5, 0.54], glass: 0.8, roof: 3 },
  "garden-temple": { ...mansion, wall: [0.7, 0.66, 0.6] },
  "plant-house": { ...mansion, wall: [0.5, 0.58, 0.54], roof: 3 },
  stables: { ...mansion, wall: [0.46, 0.26, 0.2] },
  "country-club": {
    ...mansion,
    wall: [0.7, 0.66, 0.6],
    roofs: one([0.24, 0.36, 0.3]),
    trim: [0.92, 0.86, 0.74],
    bay: 3.6,
    glass: 0.66,
  },
  "palm-house": { ...mansion, wall: [0.5, 0.6, 0.56], roofs: one([0.4, 0.56, 0.5]), roof: 3 },
};

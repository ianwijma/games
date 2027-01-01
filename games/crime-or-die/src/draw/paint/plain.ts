/** What a building can look like, and the looks that most of them begin with. */
import type { Rgb } from "../surfaces";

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

export const base: Look = {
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
export const brick: Look = {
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
export const harbour: Look = {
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
export const pale: Look = {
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
export const home: Look = {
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
export const works: Look = {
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
export const seaside: Look = {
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
export const farm: Look = {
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
export const one = (c: Rgb): Look["roofs"] => [c, c, c];

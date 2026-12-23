/**
 * Famous things that stand in one place on earth. A map of that place gets them by itself, and you can
 * put one anywhere on a map you draw. What they look like is in `draw/props-landmarks.ts`.
 */

/** Left, right, back and front in metres, seen along the direction of the landmark. */
export type Foot = readonly [a0: number, a1: number, b0: number, b1: number];

export interface Landmark {
  label: string;
  /** Half the length and half the width of the ground that stays free of houses. */
  plot: readonly [number, number];
  ground: "paved" | "clearing" | "sand" | "dirt";
  /** What a car bumps into. Under the Eiffel Tower you can drive through. */
  feet: readonly Foot[];
  /** Latitude, longitude, and how many degrees it is turned, clockwise from east. */
  places: readonly (readonly [number, number, number])[];
}

const square = (r: number): Foot => [-r, r, -r, r];
/** Four legs, each `thick` wide, with their middle `r` from the middle. */
const four = (r: number, thick: number): Foot[] =>
  [-r, r].flatMap((a) =>
    [-r, r].map((b): Foot => [a - thick / 2, a + thick / 2, b - thick / 2, b + thick / 2]),
  );

export const LANDMARKS = {
  eiffel: {
    label: "Eiffel Tower",
    plot: [80, 80],
    ground: "paved",
    feet: four(50, 25),
    places: [[48.85837, 2.29448, 45]],
  },
  arch: {
    label: "Arc de Triomphe",
    plot: [38, 34],
    ground: "paved",
    feet: [
      [-22, -8, -11, 11],
      [8, 22, -11, 11],
    ],
    places: [[48.87379, 2.29503, 66]],
  },
  liberty: {
    label: "Statue of Liberty",
    plot: [46, 46],
    ground: "clearing",
    feet: [square(24)],
    places: [[40.68925, -74.0445, 135]],
  },
  bigben: {
    label: "Big Ben",
    plot: [16, 16],
    ground: "paved",
    feet: [square(7)],
    places: [[51.50073, -0.12463, 0]],
  },
  colosseum: {
    label: "Colosseum",
    plot: [106, 92],
    ground: "paved",
    feet: [
      [-94, -70, -40, 40],
      [70, 94, -40, 40],
      [-66, 66, -78, -56],
      [-66, 66, 56, 78],
    ],
    places: [[41.89021, 12.49223, 20]],
  },
  pisa: {
    label: "Leaning Tower",
    plot: [18, 18],
    ground: "clearing",
    feet: [square(8)],
    places: [[43.72295, 10.3966, 90]],
  },
  stonehenge: {
    label: "Stonehenge",
    plot: [34, 34],
    ground: "clearing",
    feet: [square(4)],
    places: [[51.17888, -1.82622, 0]],
  },
  pyramid: {
    label: "Great Pyramid",
    plot: [150, 150],
    ground: "sand",
    feet: [square(112)],
    places: [
      [29.97918, 31.1342, 0],
      [29.97604, 31.13076, 0],
    ],
  },
  pyramidsmall: {
    label: "Small pyramid",
    plot: [72, 72],
    ground: "sand",
    feet: [square(52)],
    places: [[29.97253, 31.12803, 0]],
  },
  sphinx: {
    label: "Sphinx",
    plot: [48, 22],
    ground: "sand",
    feet: [[-36, 30, -9, 9]],
    places: [[29.97526, 31.13758, 0]],
  },
  taj: {
    label: "Taj Mahal",
    plot: [78, 78],
    ground: "paved",
    feet: [square(30), ...four(48, 9)],
    places: [[27.17501, 78.04216, 90]],
  },
  christ: {
    label: "Christ the Redeemer",
    plot: [20, 20],
    ground: "paved",
    feet: [square(5)],
    places: [[-22.95192, -43.21049, 0]],
  },
  opera: {
    label: "Sydney Opera House",
    plot: [98, 66],
    ground: "paved",
    feet: [[-86, 86, -52, 52]],
    places: [[-33.85678, 151.2153, 285]],
  },
  moai: {
    label: "Moai",
    plot: [46, 14],
    ground: "dirt",
    feet: [[-40, 40, -4, 4]],
    places: [[-27.12577, -109.2769, 40]],
  },
  tokyotower: {
    label: "Tokyo Tower",
    plot: [58, 58],
    ground: "paved",
    feet: [...four(34, 14), square(16)],
    places: [[35.65858, 139.74543, 0]],
  },
  skytree: {
    label: "Tokyo Skytree",
    plot: [48, 48],
    ground: "paved",
    feet: [square(30)],
    places: [[35.71006, 139.8107, 30]],
  },
  torii: {
    label: "Great Torii",
    plot: [18, 18],
    ground: "sand",
    feet: [
      [-2, 2, -13, -9],
      [-2, 2, 9, 13],
    ],
    places: [[34.29727, 132.31817, 130]],
  },
  toriirow: {
    label: "Thousand Torii",
    plot: [64, 10],
    ground: "dirt",
    feet: [
      [-60, 60, -6, -4.6],
      [-60, 60, 4.6, 6],
    ],
    places: [[34.96714, 135.77267, 100]],
  },
  castle: {
    label: "Japanese castle",
    plot: [56, 50],
    ground: "clearing",
    feet: [[-34, 34, -28, 28]],
    places: [
      [34.83941, 134.6939, 90],
      [34.68739, 135.52585, 90],
    ],
  },
  pagoda: {
    label: "Pagoda",
    plot: [20, 20],
    ground: "paved",
    feet: [square(8)],
    places: [
      [34.98057, 135.74765, 0],
      [35.71459, 139.79569, 0],
      [34.29755, 132.32, 0],
    ],
  },
  buddha: {
    label: "Great Buddha",
    plot: [24, 24],
    ground: "paved",
    feet: [square(11)],
    places: [[35.31681, 139.53574, 90]],
  },
} as const satisfies Record<string, Landmark>;

export type LandmarkName = keyof typeof LANDMARKS;
export const LANDMARK_NAMES = Object.keys(LANDMARKS) as LandmarkName[];
export const landmarkOf = (name: LandmarkName): Landmark => LANDMARKS[name];

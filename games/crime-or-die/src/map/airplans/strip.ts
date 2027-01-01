/** One runway with a curved terminal, and the same again for a small town. */
import type { AirPlan, Spot } from "./kinds";

/** The gates of a town strip stand along a part of a ring. This many degrees between two. */
const STEP = 4.55;
const ring = (r: number, degrees: number): Spot => {
  // Written out, so the numbers are the same in every browser.
  const a = (degrees * Math.PI) / 180;
  const a2 = a * a;
  const sin = a * (1 - (a2 / 6) * (1 - (a2 / 20) * (1 - a2 / 42)));
  const cos = 1 - (a2 / 2) * (1 - (a2 / 12) * (1 - a2 / 30));
  return [120 + r * sin, 535 - r * cos];
};
const steps = (from: number, count: number): number[] =>
  Array.from({ length: count }, (_, i) => from + i * STEP);

const STRIP_ROAD: readonly Spot[] = [
  [262, 262],
  [262, 62],
  [225, 38],
  [15, 38],
  [-12, 62],
  [-12, 262],
];
export const STRIP: AirPlan = {
  name: "strip",
  length: 1250,
  least: 0.95,
  most: 1.25,
  outline: [
    [-755, -255],
    [-715, -300],
    [690, -300],
    [755, -265],
    [755, -160],
    [680, -90],
    [575, -20],
    [455, 70],
    [430, 200],
    [400, 235],
    [-120, 235],
    [-160, 150],
    [-330, 60],
    [-560, 0],
    [-700, -75],
    [-755, -150],
  ],
  runways: [{ from: [-625, -215], to: [625, -215], wide: 45 }],
  ways: [
    [
      [625, -215],
      [625, -125],
      [-380, -125],
      [-460, -142],
      [-625, -142],
      [-625, -215],
    ],
    [
      [-140, -215],
      [-296, -125],
    ],
    [
      [190, -215],
      [346, -125],
    ],
    [
      [20, -215],
      [20, -125],
    ],
  ],
  lanes: [
    [
      [-20, -125],
      [-90, -100],
      [-190, -40],
      [-250, -70],
      [-250, -125],
    ],
    [
      [260, -125],
      [330, -100],
      [430, -45],
      [490, -75],
      [490, -125],
    ],
  ],
  aprons: [
    [
      [-30, -100],
      [270, -100],
      [400, -72],
      [530, -70],
      [530, -30],
      [400, 45],
      [366, 12],
      [240, -40],
      [0, -40],
      [-126, 12],
      [-150, 40],
      [-240, 20],
      [-290, -25],
      [-560, -75],
      [-560, -112],
      [-150, -100],
    ],
  ],
  fire: [[-215, 15, 40, 22, 24]],
  hangars: [
    [-310, 0, 56, 50, 12],
    [-376, -14, 56, 50, 12],
    [-442, -28, 56, 50, 12],
    [-508, -42, 56, 50, 12],
  ],
  cargo: [[480, 0, 90, 34, -36]],
  fuel: [
    [-150, 75],
    [-122, 90],
    [-108, 120],
  ],
  moving: [
    {
      by: 120,
      halls: [[120, 3, 150, 44]],
      piers: steps(-22.75, 11).map((a): [Spot, Spot] => [
        ring(568, a - STEP / 2),
        ring(568, a + STEP / 2),
      ]),
      stands: steps(-22.75, 11).map((a) => [...ring(606, a), 90 + a] as const),
      towers: [[-50, 45, 16, 16]],
      garages: [[60, 120, 84, 60]],
      carParks: [
        [190, 125, 108, 96],
        [320, 175, 100, 64],
      ],
      roads: [STRIP_ROAD],
      fences: [
        [
          [45, 10],
          [-22, 34],
          [-34, 70],
          [-34, 240],
        ],
        [
          [195, 10],
          [276, 40],
          [290, 130],
          [384, 132],
          [384, 240],
        ],
      ],
    },
  ],
};

/** The same with one car park and seven gates, for a small town. */
export const SHORT_STRIP: AirPlan = {
  ...STRIP,
  name: "short-strip",
  least: 0.76,
  most: 0.95,
  hangars: [
    [-330, -4, 56, 50, 12],
    [-420, -23, 56, 50, 12],
  ],
  cargo: [],
  moving: [
    {
      by: 120,
      halls: [[120, 3, 110, 44]],
      piers: steps(-13.65, 7).map((a): [Spot, Spot] => [
        ring(568, a - STEP / 2),
        ring(568, a + STEP / 2),
      ]),
      stands: steps(-13.65, 7).map((a) => [...ring(606, a), 90 + a] as const),
      towers: [[-50, 45, 16, 16]],
      garages: [[60, 120, 84, 60]],
      carParks: [[190, 125, 108, 96]],
      roads: [STRIP_ROAD],
      fences: [
        [
          [65, 10],
          [-22, 34],
          [-34, 70],
          [-34, 240],
        ],
        [
          [175, 10],
          [276, 40],
          [284, 70],
          [284, 240],
        ],
      ],
    },
  ],
};

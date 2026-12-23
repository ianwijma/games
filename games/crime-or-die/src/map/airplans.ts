/**
 * What airports look like: six plans, drawn by hand after 80 real ones. Only numbers, no code. How
 * they came about is in docs/crime-or-die/research/25-airports.md.
 *
 * Metres. x runs along the main runway and y inland, so the sea lies at the lowest y. A plan is
 * stretched along x to the length its runway should have. Buildings and parked planes keep their
 * size: only their middle moves.
 */

export type Spot = readonly [x: number, y: number];
/** The middle, how wide and how deep it is, and how many degrees it is turned from x towards y. */
export type Box = readonly [x: number, y: number, wide: number, deep: number, turn?: number];

/** Everything that can lie on an airport. */
export interface Parts {
  /** The middle lines of taxiways, and of the narrower lanes between parked planes. */
  ways?: readonly (readonly Spot[])[];
  lanes?: readonly (readonly Spot[])[];
  /** Concrete where planes stand. */
  aprons?: readonly (readonly Spot[])[];
  /** The halls of the terminal. Their front is the side of the road. */
  halls?: readonly Box[];
  /** Long buildings with gates, from end to end. */
  piers?: readonly (readonly [Spot, Spot])[];
  /** Where a plane parks: the middle, and where the nose points, in degrees like `turn`. */
  stands?: readonly (readonly [x: number, y: number, nose: number])[];
  /** Rows of small planes: y, and from where to where. */
  rows?: readonly (readonly [y: number, from: number, to: number])[];
  towers?: readonly Box[];
  hangars?: readonly Box[];
  cargo?: readonly Box[];
  fire?: readonly Box[];
  garages?: readonly Box[];
  /** Other buildings, by the name of their design. */
  others?: readonly (readonly [Box, string, high: number])[];
  carParks?: readonly Box[];
  fuel?: readonly Spot[];
  roads?: readonly (readonly Spot[])[];
  /** Between the road and the planes. */
  fences?: readonly (readonly Spot[])[];
}

export interface AirPlan extends Parts {
  name: string;
  /** The length of the main runway as drawn, and how far the plan may be stretched. */
  length: number;
  least: number;
  most: number;
  /** The edge of the ground, starting at the sea and going round by the side of +x. */
  outline: readonly Spot[];
  runways: readonly { from: Spot; to: Spot; wide: number; grass?: boolean }[];
  /** For small planes only: narrow taxiways, no jets. */
  small?: boolean;
  /** Parts that move as one piece when the plan is stretched: `by` metres per length it gains. */
  moving?: readonly (Parts & { by: number })[];
  /** New land in the sea, for a runway there. What lies below this y moves out to it. */
  strip?: { below: number; land: readonly Spot[]; bridges: readonly (readonly Spot[])[] };
}

const AIRFIELD: AirPlan = {
  name: "airfield",
  length: 700,
  least: 0.86,
  most: 1.35,
  small: true,
  outline: [
    [-420, -120],
    [-300, -145],
    [385, -145],
    [425, -105],
    [425, -15],
    [375, 95],
    [250, 145],
    [-70, 145],
    [-120, 60],
    [-290, 10],
    [-420, -10],
  ],
  runways: [
    { from: [-395, -22], to: [-15, -125], wide: 30, grass: true },
    { from: [-350, -85], to: [350, -85], wide: 23 },
  ],
  ways: [
    [
      [350, -85],
      [350, -38],
      [-70, -38],
      [-120, -85],
    ],
    [
      [130, -85],
      [130, -38],
    ],
  ],
  lanes: [
    [
      [60, -38],
      [60, 0],
      [290, 0],
      [290, -38],
    ],
  ],
  aprons: [
    [
      [-55, -15],
      [330, -15],
      [330, 38],
      [240, 62],
      [-55, 40],
    ],
  ],
  rows: [
    [27, -40, 44],
    [24, 150, 234],
  ],
  halls: [[-5, 58, 54, 16, 4]],
  towers: [[-45, 62, 9, 9]],
  hangars: [
    [75, 72, 30, 26, 4],
    [115, 76, 30, 26, 4],
    [185, 80, 78, 11, 4],
    [265, 78, 44, 34, -22],
    [318, 52, 34, 30, -22],
  ],
  carParks: [[4, 115, 80, 34]],
  roads: [
    [
      [70, 170],
      [70, 100],
      [45, 88],
      [-50, 84],
      [-62, 100],
      [-62, 170],
    ],
  ],
  fuel: [
    [-95, 30],
    [-95, 44],
  ],
  fences: [
    [
      [-30, 58],
      [-60, 68],
      [-80, 90],
      [-84, 150],
    ],
    [
      [20, 60],
      [50, 64],
      [92, 98],
      [92, 150],
    ],
  ],
};

/** The gates of a town strip stand along a part of a ring. This many degrees between two. */
const STEP = 4.55;
const ring = (r: number, degrees: number): Spot => {
  // Written out, so the numbers are the same in every browser.
  const a = (degrees * 3.141592653589793) / 180;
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
const STRIP: AirPlan = {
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
const SHORT_STRIP: AirPlan = {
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

const CROSSED: AirPlan = {
  name: "crossed",
  length: 1250,
  least: 0.9,
  most: 1.4,
  outline: [
    [-745, -290],
    [-330, -290],
    [-235, -440],
    [-70, -450],
    [40, -340],
    [110, -290],
    [700, -290],
    [745, -260],
    [745, -150],
    [700, -70],
    [650, 50],
    [470, 95],
    [330, 150],
    [290, 330],
    [230, 430],
    [-90, 430],
    [-250, 380],
    [-450, 400],
    [-560, 470],
    [-690, 460],
    [-745, 385],
    [-735, 300],
    [-560, 40],
    [-520, -60],
    [-690, -90],
    [-745, -130],
  ],
  runways: [
    { from: [-147, -367], to: [-663, 370], wide: 40 },
    { from: [-625, -220], to: [625, -220], wide: 45 },
  ],
  ways: [
    [
      [625, -220],
      [625, -130],
      [-203, -130],
      [-589, 422],
      [-663, 370],
    ],
    [
      [-203, -130],
      [-625, -130],
      [-625, -220],
    ],
    [
      [20, -130],
      [20, -290],
      [-60, -345],
      [-147, -367],
    ],
    [
      [150, -220],
      [-6, -130],
    ],
    [
      [250, -220],
      [406, -130],
    ],
    [
      [-439, 50],
      [-455, 230],
    ],
  ],
  lanes: [
    [
      [330, -130],
      [330, -85],
      [590, -85],
      [590, -130],
    ],
  ],
  aprons: [
    [
      [-290, 15],
      [-190, -100],
      [140, -100],
      [145, 80],
      [50, 135],
      [-60, 190],
      [-130, 235],
      [-230, 215],
      [-400, 170],
    ],
    [
      [310, -100],
      [620, -100],
      [605, 0],
      [460, 25],
      [310, 25],
    ],
    [
      [-560, 372],
      [-420, 172],
      [-385, 200],
      [-385, 330],
      [-470, 378],
    ],
  ],
  hangars: [
    [350, 10, 62, 54],
    [424, 6, 62, 54, -8],
    [497, -2, 62, 54, -14],
    [570, -16, 62, 54, -20],
  ],
  cargo: [[-395, 300, 110, 36, -55]],
  fire: [[230, -70, 40, 22]],
  carParks: [[235, 200, 90, 80, -20]],
  fuel: [
    [-280, 330],
    [-252, 342],
    [-224, 354],
  ],
  moving: [
    {
      by: -104,
      lanes: [
        [
          [-203, -130],
          [-147, -22],
        ],
        [
          [-396, 146],
          [-154, 144],
        ],
        [
          [115, -130],
          [115, 67],
          [-8, 67],
        ],
      ],
      piers: [
        [
          [-117, 61],
          [-224, 61],
        ],
        [
          [-97, 50],
          [-35, -38],
        ],
        [
          [-98, 73],
          [-49, 167],
        ],
      ],
      halls: [[-39, 185, 170, 42, -27.5]],
      stands: [
        [-153, 24, 90],
        [-200, 24, 90],
        [-153, 98, -90],
        [-200, 98, -90],
        [-250, 61, 0],
        [-45, 42, -145],
        [-18, 3, -145],
        [-106, -1, 35],
        [-79, -39, 35],
        [-20, -59, 125],
        [-114, 121, -27],
        [-92, 163, -27],
        [-48, 87, 153],
        [-27, 129, 153],
      ],
      towers: [[-141, 232, 16, 16]],
      garages: [[-33, 306, 80, 60, -27.5]],
      carParks: [[60, 257, 100, 100, -27.5]],
      roads: [
        [
          [130, 460],
          [126, 330],
          [154, 293],
          [99, 186],
          [62, 174],
          [-107, 261],
          [-102, 290],
          [-46, 397],
          [-40, 460],
        ],
      ],
      fences: [
        [
          [-112, 222],
          [-128, 258],
          [-124, 294],
          [-68, 402],
          [-60, 440],
        ],
        [
          [34, 144],
          [70, 150],
          [114, 172],
          [178, 294],
          [152, 336],
          [152, 440],
        ],
      ],
    },
  ],
};

const SEA: AirPlan = {
  name: "sea",
  length: 1250,
  least: 0.9,
  most: 2,
  outline: [
    [-520, -90],
    [-470, -165],
    [-330, -180],
    [-60, -168],
    [210, -182],
    [560, -170],
    [620, -110],
    [600, 20],
    [520, 90],
    [430, 150],
    [400, 290],
    [340, 335],
    [-250, 335],
    [-330, 230],
    [-440, 160],
    [-520, 40],
  ],
  strip: {
    below: -200,
    land: [
      [-725, -375],
      [-690, -405],
      [690, -405],
      [725, -375],
      [725, -285],
      [690, -255],
      [-690, -255],
      [-725, -285],
    ],
    bridges: [
      [
        [-558.5, -262],
        [-486, -172],
      ],
      [
        [303, -262],
        [385.7, -172],
      ],
    ],
  },
  runways: [{ from: [-625, -330], to: [625, -330], wide: 45 }],
  ways: [
    [
      [-486, -172],
      [-460, -140],
      [470, -140],
      [555, -100],
      [555, -40],
    ],
    [
      [-625, -330],
      [-558.5, -262],
    ],
    [
      [215, -330],
      [303, -262],
    ],
    [
      [385.7, -172],
      [415, -140],
    ],
    [
      [-565, -270],
      [-500, -330],
    ],
  ],
  aprons: [
    [
      [-420, -112],
      [580, -112],
      [580, -20],
      [440, 60],
      [300, 105],
      [-285, 105],
      [-430, 40],
    ],
  ],
  hangars: [
    [-380, 60, 62, 54, 28],
    [-440, 20, 62, 54, 28],
  ],
  cargo: [[475, 60, 110, 36, -38]],
  fire: [[-465, -70, 40, 22, 70]],
  carParks: [[320, 215, 90, 110]],
  fuel: [
    [-260, 200],
    [-235, 215],
    [-262, 228],
  ],
  moving: [
    {
      by: 10,
      lanes: [
        [
          [-95, -140],
          [-83, 60],
        ],
        [
          [115, -140],
          [103, 60],
        ],
        [
          [-330, -140],
          [-275, 40],
        ],
        [
          [345, -140],
          [295, 40],
        ],
      ],
      halls: [[10, 125, 470, 40]],
      piers: [
        [
          [-165, 105],
          [-195, -35],
        ],
        [
          [10, 105],
          [10, -35],
        ],
        [
          [185, 105],
          [215, -35],
        ],
      ],
      stands: [
        [-137, 60, 168],
        [-147, 13, 168],
        [-209, 76, -12],
        [-219, 29, -12],
        [-200, -60, 78],
        [47, 67, 180],
        [47, 19, 180],
        [-27, 67, 0],
        [-27, 19, 0],
        [10, -61, 90],
        [229, 76, -168],
        [239, 29, -168],
        [157, 60, 12],
        [167, 13, 12],
        [220, -60, 102],
      ],
      towers: [[-262, 135, 16, 16]],
      garages: [[-55, 235, 110, 70]],
      carParks: [[95, 235, 130, 100]],
      roads: [
        [
          [200, 362],
          [200, 180],
          [170, 160],
          [-150, 160],
          [-180, 180],
          [-180, 362],
        ],
      ],
      fences: [
        [
          [-225, 125],
          [-236, 165],
          [-236, 345],
        ],
        [
          [245, 125],
          [256, 150],
          [390, 154],
        ],
      ],
    },
  ],
};

const HUB: AirPlan = {
  name: "hub",
  length: 1550,
  least: 1,
  most: 1.3,
  outline: [
    [-880, -410],
    [-830, -460],
    [830, -460],
    [890, -410],
    [900, -300],
    [1010, -180],
    [1090, 0],
    [1110, 230],
    [1110, 380],
    [1060, 420],
    [420, 420],
    [330, 540],
    [-60, 560],
    [-180, 420],
    [-380, 400],
    [-470, 250],
    [-700, 180],
    [-880, 60],
  ],
  runways: [
    { from: [-250, 320], to: [1000, 320], wide: 45 },
    { from: [-775, -370], to: [775, -370], wide: 45 },
  ],
  ways: [
    [
      [-775, -370],
      [-775, -280],
      [775, -280],
      [775, -370],
    ],
    [
      [-250, 320],
      [-250, 230],
      [1000, 230],
      [1000, 320],
    ],
    [
      [-300, -280],
      [-300, 170],
      [-250, 230],
    ],
    [
      [650, -280],
      [650, 60],
      [700, 120],
      [700, 230],
    ],
    [
      [-150, -370],
      [-306, -280],
    ],
    [
      [150, -370],
      [306, -280],
    ],
    [
      [330, 320],
      [174, 230],
    ],
    [
      [560, 320],
      [716, 230],
    ],
    [
      [60, -370],
      [60, -280],
    ],
    [
      [200, 320],
      [200, 410],
    ],
  ],
  lanes: [
    [
      [-300, -236],
      [650, -236],
    ],
    [
      [-300, 185],
      [690, 185],
    ],
    [
      [60, 410],
      [330, 410],
    ],
    [
      [-690, -280],
      [-690, 0],
      [-626, 46],
    ],
  ],
  aprons: [
    [
      [-320, -260],
      [670, -260],
      [670, 60],
      [720, 120],
      [720, 210],
      [-230, 210],
      [-320, 150],
    ],
    [
      [-770, -260],
      [-320, -260],
      [-320, 140],
      [-580, 110],
      [-720, 0],
      [-770, -120],
    ],
    [
      [-40, 395],
      [345, 395],
      [300, 470],
      [-40, 480],
    ],
  ],
  hangars: [
    [-800, -150, 80, 70, 90],
    [-800, -60, 80, 70, 90],
    [-735, 70, 80, 70, 35],
    [-655, 118, 80, 70, 20],
  ],
  cargo: [
    [30, 505, 130, 44],
    [180, 500, 130, 44],
  ],
  fire: [
    [790, 150, 50, 26],
    [740, -180, 40, 22],
  ],
  carParks: [[935, 118, 140, 110]],
  fuel: [
    [-455, 160],
    [-420, 170],
    [-385, 180],
  ],
  roads: [
    [
      [1130, -20],
      [900, -65],
      [440, -88],
      [-110, -88],
      [-145, -60],
      [-145, 10],
      [-110, 38],
      [440, 38],
      [880, -15],
      [1130, 20],
    ],
  ],
  fences: [
    [
      [400, -110],
      [900, -90],
      [1080, -52],
    ],
    [
      [400, 60],
      [840, 12],
      [840, 180],
      [1070, 180],
    ],
  ],
  moving: [
    {
      by: 120,
      halls: [[-175, -25, 230, 30, -90]],
      piers: [
        [
          [-160, -125],
          [400, -125],
        ],
        [
          [-160, 75],
          [400, 75],
        ],
      ],
      stands: [
        ...Array.from({ length: 12 }, (_, i) => [-150 + i * 48, -166, 90] as const),
        ...Array.from({ length: 12 }, (_, i) => [-150 + i * 48, 116, -90] as const),
        [-216, -97, 0],
        [-216, -49, 0],
        [-216, -1, 0],
        [-216, 47, 0],
      ],
      towers: [[-120, -25, 18, 18]],
      garages: [
        [0, -25, 90, 64],
        [110, -25, 90, 64],
      ],
      others: [
        [[205, -25, 60, 30], "arcade", 12],
        [[290, -25, 60, 24], "hotel", 26],
      ],
      carParks: [[415, -25, 130, 100]],
    },
    {
      by: -495,
      lanes: [
        [
          [-495, -280],
          [-495, -216],
        ],
        [
          [-300, -85],
          [-364, -85],
        ],
        [
          [-495, -216],
          [-364, -216],
          [-364, 46],
          [-626, 46],
          [-626, -216],
          [-495, -216],
        ],
      ],
      piers: [
        [
          [-560, -150],
          [-430, -20],
        ],
        [
          [-560, -20],
          [-503, -77],
        ],
        [
          [-487, -93],
          [-430, -150],
        ],
      ],
      stands: [
        [-518, -161, 135],
        [-571, -108, -45],
        [-578, -168, 45],
        [-472, -9, -45],
        [-419, -62, 135],
        [-412, -2, -135],
        [-571, -62, 45],
        [-518, -9, -135],
        [-578, -2, -45],
        [-419, -108, -135],
        [-472, -161, 45],
        [-412, -168, 135],
      ],
    },
  ],
};

/** The hub with a third runway next to the first, and a fourth one at an angle. */
const BIG_HUB: AirPlan = {
  ...HUB,
  name: "big-hub",
  most: 1.65,
  outline: [
    [-880, -410],
    [-760, -560],
    [-700, -680],
    [780, -680],
    [840, -600],
    [890, -410],
    [900, -300],
    [1010, -180],
    [1090, 0],
    [1110, 230],
    [1110, 380],
    [1060, 420],
    [420, 420],
    [330, 540],
    [-60, 560],
    [-180, 420],
    [-250, 640],
    [-370, 700],
    [-470, 660],
    [-1130, 110],
    [-1120, 0],
    [-1050, -70],
    [-880, -150],
  ],
  runways: [
    { from: [-575, -590], to: [675, -590], wide: 45 },
    { from: [-1040, 60], to: [-400, 597], wide: 45 },
    ...HUB.runways,
  ],
  ways: [
    ...(HUB.ways ?? []),
    [
      [-575, -590],
      [-575, -480],
      [675, -480],
      [675, -590],
    ],
    [
      [-450, -480],
      [-450, -280],
    ],
    [
      [500, -480],
      [500, -280],
    ],
    [
      [-1040, 60],
      [-982, -9],
      [-342, 528],
      [-400, 597],
    ],
    [
      [-580, 328],
      [-540, 200],
      [-540, 46],
    ],
  ],
};

export const AIR_PLANS = {
  airfield: AIRFIELD,
  "short-strip": SHORT_STRIP,
  strip: STRIP,
  crossed: CROSSED,
  sea: SEA,
  hub: HUB,
  "big-hub": BIG_HUB,
} as const satisfies Record<string, AirPlan>;
export type AirPlanName = keyof typeof AIR_PLANS;

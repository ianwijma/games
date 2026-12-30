/** Hammers that are no hammer at all. The owner asked for more of them after playing with the first twelve. */
import type { Point } from "@games/stage";
import {
  ANVIL,
  BELL,
  BOOT,
  CACTUS,
  CHICKEN,
  GUITAR,
  HAM,
  LOLLY,
  MELON,
  PILLOW,
  PLOP,
  WOOD,
} from "../feel";
import { away, band, drum, LONG, stick, type Tool, tapered } from "./handles";
import { balls, bent, drop, INK, type Piece, WHITE } from "./pieces";
import {
  ball,
  block,
  joined,
  lathe,
  moved,
  ring,
  rod,
  type Shape,
  sized,
  tilted,
  well,
} from "./shapes";
import { about } from "./turns";

/** It was in the kitchen, and it was at hand. */
const pin = (): Piece[] => [
  {
    colour: "#e0b479",
    cloth: "rubber",
    shape: rod([0, 0, -13], [0, 0, -39], 3.4, { around: 26 }),
  },
  {
    colour: "#b5502f",
    cloth: "rubber",
    shape: joined([
      rod([0, 0, 2.2], [0, 0, -11], 1.35, { around: 16 }),
      rod([0, 0, -42], [0, 0, -45.5], 1.35, { around: 16 }),
    ]),
  },
];

/** Rubber that sucks itself onto a head, and lets go with a plop. */
const plunger = (): Piece[] => [
  {
    colour: "#c8402f",
    cloth: "rubber",
    shape: away(
      joined([
        lathe([
          [5.9, -3.2],
          [6.1, -2.6],
          [5.5, -0.6],
          [4.1, 1.3],
          [2.4, 2.3],
          [1.7, 3.2],
          [0, 3.4],
        ]),
        lathe([
          [0, -3.1],
          [5.9, -3.2],
        ]),
      ]),
    ),
  },
  { colour: "#a93324", cloth: "rubber", shape: away(moved(ring(5.8, 0.5, 32), [0, -3, 0])) },
  {
    colour: "#e2c08a",
    cloth: "rubber",
    shape: joined([
      rod([0, 0, 2.2], [0, 2.4, -LONG + 2], 1, { around: 14 }),
      ball([0, 0, 2.4], 1.5, 14),
    ]),
  },
];

const chicken = (): Piece[] => {
  const legs = [-1, 1].map((s) =>
    bent(
      [
        [s * 0.8, -0.4, 1.4],
        [s * 1.2, 0, -8],
        [s * 1.7, 0.4, -17],
      ],
      0.62,
      10,
    ),
  );
  const toes = [-1, 1].flatMap((s) =>
    [-1, 0, 1].map((t) =>
      rod([s * 0.8, -0.4, 1.2], [s * 0.8 + t * 1.2, -0.4, 4], 0.4, { around: 7 }),
    ),
  );
  return [
    {
      colour: "#f6d04a",
      cloth: "rubber",
      shape: joined([
        ball([0, 0, -LONG + 4], [3.7, 3.2, 7], 24),
        tapered([
          [[0, 0.3, -LONG], 2.4],
          [[0, 0.8, -LONG - 4], 1.8],
          [[0, 1.4, -LONG - 8], 1.6],
        ]),
        ball([0, 1.7, -LONG - 9], [2.6, 2.6, 2.8], 18),
        ball([-3.6, 0.4, -LONG + 4.5], [0.9, 1.6, 3.8], 12),
        ball([3.6, 0.4, -LONG + 4.5], [0.9, 1.6, 3.8], 12),
      ]),
    },
    {
      colour: "#ee8a2c",
      cloth: "rubber",
      // Its beak is open: it says something at every head.
      shape: joined([
        ...[...legs, ...toes],
        ball([0, 2, -LONG - 12.4], [1.2, 0.5, 2], 10),
        ball([0, 0.7, -LONG - 11.9], [1, 0.45, 1.6], 10),
      ]),
    },
    {
      colour: "#d8322a",
      cloth: "rubber",
      shape: balls(
        [
          [[0, 4.3, -LONG - 7.4], 1.1],
          [[0, 4.8, -LONG - 9.1], 1.3],
          [[0, 4.3, -LONG - 10.7], 1],
          [
            [0, -0.7, -LONG - 10.8],
            [0.7, 1.3, 0.8],
          ],
        ],
        10,
      ),
    },
    {
      colour: WHITE,
      cloth: "rubber",
      shape: balls(
        [
          [[-1.7, 3, -LONG - 9.9], 1],
          [[1.7, 3, -LONG - 9.9], 1],
        ],
        10,
      ),
    },
    {
      colour: INK,
      cloth: "ink",
      shape: balls(
        [
          [[-2, 3.6, -LONG - 10.3], 0.5],
          [[2, 3.6, -LONG - 10.3], 0.5],
        ],
        8,
      ),
    },
  ];
};

const lolly = (): Piece[] => {
  // It goes round from the middle to the edge, on both sides.
  const swirl = (y: number): Point[] =>
    Array.from({ length: 46 }, (_, k) => {
      const a = (k / 45) * Math.PI * 5;
      const r = 0.4 + (k / 45) * 5.6;
      return [Math.cos(a) * r, y, Math.sin(a) * r];
    });
  return [
    { colour: "#f4579b", cloth: "rubber", shape: away(drum(7, 2.6, 1.02)) },
    {
      colour: "#fff3f8",
      cloth: "rubber",
      shape: away(joined([bent(swirl(1.25), 0.5, 7), bent(swirl(-1.05), 0.28, 6)])),
    },
    {
      colour: "#fdfaf4",
      cloth: "rubber",
      shape: rod([0, 0, 2.4], [0, 0, -LONG + 6], 0.8, { around: 12 }),
    },
    {
      colour: "#48c1b8",
      cloth: "rubber",
      shape: joined([
        ball([-1.7, 0.6, -LONG + 7.8], [1.7, 0.9, 1], 10),
        ball([1.7, 0.6, -LONG + 7.8], [1.7, 0.9, 1], 10),
        ball([0, 0.6, -LONG + 7.8], 0.9, 10),
      ]),
    },
  ];
};

const pillow = (): Piece[] => {
  const [wide, high, long] = [7.4, 3.6, 9.4];
  /** How much further a corner is than a side, that way: a ball that is pulled at its four corners. */
  const pulled = (x: number, z: number) => {
    const a = Math.atan2(z, x);
    const square = (Math.cos(a) ** 6 + Math.sin(a) ** 6) ** (-1 / 6);
    return square + 0.1 * Math.abs(Math.sin(a * 2)) ** 9;
  };
  const body = sized(ball([0, 0, 0], 1, 40), [wide, high, long]);
  for (let i = 0; i < body.points.length; i += 6) {
    const [x, z] = [body.points[i] as number, body.points[i + 2] as number];
    const k = pulled(x / wide, z / long);
    body.points[i] = x * k;
    body.points[i + 2] = z * k;
  }
  const thick = (x: number, z: number) =>
    high * Math.sqrt(Math.max(0, 1 - (Math.hypot(x, z) / pulled(x, z)) ** 2));
  return [
    { colour: "#fbf8f1", shape: away(body) },
    {
      colour: "#6f9fd6",
      shape: away(
        joined(
          [-0.75, -0.45, -0.15, 0.15, 0.45, 0.75].map((x) =>
            bent(
              Array.from({ length: 13 }, (_, k): Point => {
                const z = (k / 12 - 0.5) * 1.84;
                return [x * wide, thick(x, z) - 0.1, z * long];
              }),
              0.27,
              6,
            ),
          ),
        ),
      ),
    },
    ...stick("#e2c08a", "#6f9fd6", 9),
  ];
};

const guitar = (): Piece[] => {
  const strings = [-0.7, 0, 0.7].map((x) =>
    rod([x, 1.75, -3], [x, 1.75, -LONG - 6], 0.09, { around: 5 }),
  );
  return [
    {
      colour: "#d9822b",
      cloth: "rubber",
      shape: joined([
        moved(drum(6.6, 2.8, 1), [0, 0, -LONG - 4.4]),
        moved(drum(5.1, 2.79, 1), [0, 0, -LONG + 4]),
      ]),
    },
    {
      colour: "#2a1710",
      cloth: "ink",
      shape: moved(sized(ball([0, 0, 0], 1, 22), [2.1, 0.22, 2.1]), [0, 1.4, -LONG]),
    },
    { colour: "#f3e2bd", cloth: "rubber", shape: moved(ring(2.3, 0.2, 26), [0, 1.35, -LONG]) },
    {
      colour: "#5a3018",
      cloth: "rubber",
      shape: joined([
        block([-1.15, 0.5, -LONG + 8], [1.15, 1.6, -1], 0.4),
        block([-1.7, 0.2, -2], [1.7, 1.4, 4.4], 0.5),
        block([-2.4, 1.3, -LONG - 7.4], [2.4, 1.8, -LONG - 6.2], 0.2),
      ]),
    },
    {
      colour: "#eef1f4",
      cloth: "gold",
      shape: joined([
        ...strings,
        ...[-1, 1].flatMap((s) => [0, 1.7, 3.4].map((z) => ball([s * 2.1, 0.8, z], 0.5, 8))),
      ]),
    },
  ];
};

const boot = (): Piece[] => [
  {
    colour: "#7a4526",
    cloth: "rubber",
    shape: away(
      joined([
        ball([0, -1.7, -3.6], [3.7, 3.1, 6], 22),
        lathe([
          [3.3, -2.6],
          [3.1, 1],
          [3.6, 5],
        ]),
        // You look into it from above.
        moved(well(3.4, 3), [0, 5, 0]),
      ]),
    ),
  },
  {
    colour: "#2b1d16",
    cloth: "rubber",
    shape: away(
      joined(
        [
          moved(sized(drum(1, 1.5, 1), [4, 1, 6.4]), [0, 0, -1.4]),
          block([-3, -0.75, 0.4], [3, 0.75, 5.2], 0.4),
        ].map((s) => moved(s, [0, -4.75, -2])),
      ),
    ),
  },
  { colour: "#e6c79a", shape: away(moved(ring(3.6, 0.9, 26), [0, 4.8, 0])) },
  {
    colour: "#f1ead9",
    cloth: "rubber",
    shape: away(
      joined(
        [0, 1.7, 3.4].map((y) =>
          bent(
            // Around the front, and that gets wider to the top.
            [-0.6, -0.2, 0.2, 0.6].map((a): Point => {
              const r = 3.15 + y * 0.12;
              return [Math.sin(a) * r, 0.7 + y, -Math.cos(a) * r];
            }),
            0.32,
            6,
          ),
        ),
      ),
    ),
  },
  ...stick("#caa06a", "#7a4526", 3),
];

const cactus = (): Piece[] => {
  const arms: Shape[] = [
    bent(
      [
        [3, 0, -LONG + 2],
        [6.2, 0, -LONG + 1],
        [6.6, 0, -LONG - 4.6],
      ],
      1.6,
      14,
    ),
    bent(
      [
        [-3, 0, -LONG - 5],
        [-6, 0, -LONG - 5.6],
        [-6.3, 0, -LONG - 10],
      ],
      1.45,
      14,
    ),
  ];
  const spines: Shape[] = [];
  for (let k = 0; k < 52; k++) {
    // A golden turn further every time: then they are spread evenly.
    const a = k * 2.4;
    const z = -11 - (k / 52) * (LONG - 5);
    const at = (r: number): Point => [Math.cos(a) * r, Math.sin(a) * r, z];
    spines.push(rod(at(3.4), at(4.5), 0.1, { around: 4 }));
  }
  return [
    {
      colour: "#3f9a4c",
      shape: joined([rod([0, 0, -9], [0, 0, -LONG - 7], 3.7, { around: 24 }), ...arms]),
    },
    { colour: "#f7f2da", cloth: "rubber", shape: joined(spines) },
    {
      colour: "#ff6fa8",
      cloth: "rubber",
      shape: balls(
        [0, 1, 2, 3, 4].map((k) => {
          const a = (k / 5) * Math.PI * 2;
          return [[Math.cos(a) * 1.5, 1.8 + Math.sin(a) * 1.5, -LONG - 10], 1.2] as const;
        }),
        10,
      ),
    },
    { colour: "#ffd84a", cloth: "rubber", shape: ball([0, 1.9, -LONG - 10.8], 1.1, 10) },
    // You hold it by its pot.
    {
      colour: "#c4633a",
      shape: tilted(
        joined([
          lathe([
            [0, -3],
            [2.6, -3],
            [3.6, 7],
          ]),
          band(3.8, 7.4, 1),
        ]),
        about(0, -Math.PI / 2),
      ),
    },
  ];
};

const ham = (): Piece[] => {
  // It lies along the handle, and its end is cut off: skin, fat, meat and the bone, one in the other.
  const lies = (line: [r: number, far: number][]) =>
    tilted(lathe(line, 30), about(0, -Math.PI / 2));
  const cut = (r: number, up: number) =>
    lies([
      [r, LONG + 5.4],
      [r * 0.96, LONG + 5.5 + up],
      [0, LONG + 5.6 + up],
    ]);
  return [
    {
      colour: "#b9593f",
      cloth: "rubber",
      shape: joined([
        lies([
          [1.2, 11],
          [2, 12],
          [2.7, 14.5],
          [3.4, 18],
          [4.6, 22],
          [5.2, 26],
          [5.3, 29],
          [5, LONG + 5],
          [4.6, LONG + 5.5],
        ]),
        // Where the knife went over the skin.
        ...[-0.45, 0.45].map((x) =>
          bent(
            [
              [x * 6, 4.1, -LONG + 4],
              [x * 7, 4.65, -LONG],
              [x * 6, 4.7, -LONG - 3.6],
            ],
            0.35,
            7,
          ),
        ),
      ]),
    },
    { colour: "#fbe6d2", cloth: "rubber", shape: cut(4.7, 0) },
    { colour: "#e8837f", cloth: "rubber", shape: cut(3.9, 0.3) },
    {
      colour: "#f7f0e0",
      cloth: "rubber",
      shape: joined([
        cut(1.2, 0.6),
        rod([0, 0, 1], [0, 0, -12], 1.2, { around: 14 }),
        ball([-1.2, 0, 2.2], 1.7, 14),
        ball([1.2, 0, 2.2], 1.7, 14),
      ]),
    },
  ];
};

const bell = (): Piece[] => [
  {
    colour: "#e3a93a",
    cloth: "gold",
    shape: away(
      joined([
        lathe(
          [
            [7, -5.2],
            [6.9, -4.4],
            [5.4, -2.2],
            [4.5, 0.8],
            [3.8, 3.4],
            [2.3, 4.8],
            [0, 5.2],
          ],
          34,
        ),
        lathe(
          [
            [0, -4.4],
            [6.3, -4.9],
            [7, -5.2],
          ],
          34,
        ),
        band(4.7, 0.4, 0.4),
      ]),
    ),
  },
  { colour: "#5b4a2c", cloth: "gold", shape: away(ball([0, -4.4, 0], [1.6, 0.9, 1.6], 14)) },
  ...stick("#7a3b22", "#c8402f", 4, 1.2),
];

const melon = (): Piece[] => {
  const [rx, ry, rz] = [6.1, 5.7, 7.2];
  const stripes = Array.from({ length: 9 }, (_, n) => {
    const a = (n / 9) * Math.PI * 2;
    return bent(
      Array.from({ length: 13 }, (_, k): Point => {
        const t = (k / 12 - 0.5) * Math.PI * 0.9;
        const wobble = a + Math.sin(k * 1.9 + n) * 0.07;
        return [
          Math.cos(wobble) * Math.cos(t) * rx,
          Math.sin(wobble) * Math.cos(t) * ry,
          Math.sin(t) * rz,
        ];
      }),
      0.42,
      6,
    );
  });
  return [
    { colour: "#5fb04a", cloth: "rubber", shape: away(ball([0, 0, 0], [rx, ry, rz], 28)) },
    { colour: "#1f6a35", cloth: "rubber", shape: away(joined(stripes)) },
    ...stick("#e2c08a", "#1f6a35", 6),
  ];
};

const anvil = (): Piece[] => [
  {
    colour: "#4a515b",
    cloth: "gold",
    shape: away(
      joined([
        block([-5, -5, -4.6], [5, -2.6, 4.6], 0.6),
        block([-2.7, -3, -2.6], [2.7, 1.4, 2.6], 0.6),
        block([-3.6, 0.9, -5.4], [3.6, 5, 6], 0.7),
        // The horn.
        tapered([
          [[0, 3.2, -4.8], 2.2],
          [[0, 3.5, -7.4], 1.6],
          [[0, 3.8, -9.6], 0.9],
          [[0, 4, -11], 0.4],
        ]),
      ]),
    ),
  },
  {
    colour: WHITE,
    cloth: "rubber",
    shape: away(
      joined(
        [-1, 0, 1].map((x) => rod([x * 1.7, 5.05, 1.2], [x * 1.7, 5.05, 3.2], 0.3, { around: 6 })),
      ),
    ),
  },
  ...stick("#8a5a34", "#2f3339", 5, 1.5),
];

/** Something light that is slow to come down. */
const feather = (): Piece[] => [{ colour: WHITE, shape: ball([0, 0, 0], [0.7, 0.16, 1.7], 10) }];
const yellowFeather = (): Piece[] => [
  { colour: "#f6d04a", shape: ball([0, 0, 0], [0.65, 0.16, 1.5], 10) },
];
/** A note of the tune. */
const note = (): Piece[] => [
  {
    colour: INK,
    cloth: "ink",
    shape: joined([
      ball([-0.6, -1.2, 0], [0.9, 0.7, 0.5], 10),
      rod([0.15, -1.1, 0], [0.15, 1.5, 0], 0.2, { around: 6 }),
      rod([0.15, 1.5, 0], [1.3, 0.7, 0], 0.26, { around: 6 }),
    ]),
  },
];

export const ODD_HAMMERS = {
  plunger: { name: "Plunger", feel: PLOP, high: 6.6, pieces: plunger },
  pin: { name: "Rolling pin", feel: WOOD, high: 6.8, pieces: pin },
  chicken: {
    name: "Rubber chicken",
    feel: CHICKEN,
    high: 6.4,
    pieces: chicken,
    bit: yellowFeather,
  },
  lolly: { name: "Lollipop", feel: LOLLY, high: 2.6, pieces: lolly },
  pillow: { name: "Pillow", feel: PILLOW, high: 7.2, pieces: pillow, bit: feather },
  boot: { name: "Old boot", feel: BOOT, high: 11, pieces: boot },
  guitar: { name: "Guitar", feel: GUITAR, high: 2.8, pieces: guitar, bit: note },
  cactus: { name: "Cactus", feel: CACTUS, high: 8.2, pieces: cactus },
  ham: { name: "Leg of ham", feel: HAM, high: 10, pieces: ham },
  bell: { name: "Big bell", feel: BELL, high: 10.4, pieces: bell },
  melon: { name: "Watermelon", feel: MELON, high: 11.4, pieces: melon, bit: () => drop("#ee4452") },
  anvil: { name: "Anvil", feel: ANVIL, high: 10, pieces: anvil },
} as const satisfies Record<string, Tool>;

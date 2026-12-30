/** More to put on the head of an ordinary policeman. 0 is where it stands. */
import type { Colour, Point } from "@games/stage";
import { tapered } from "./handles";
import { balls, bent, inside, type Piece, WHITE } from "./pieces";
import {
  ball,
  curled,
  joined,
  lathe,
  moved,
  ring,
  rod,
  type Shape,
  sized,
  star,
  tilted,
} from "./shapes";
import { about } from "./turns";

const around = (
  count: number,
  r: number,
  y: number,
  each: (at: Point, a: number, k: number) => Shape,
) =>
  joined(
    Array.from({ length: count }, (_, k) => {
      const a = (k / count) * Math.PI * 2 + Math.PI / 2;
      return each([Math.cos(a) * r, y, Math.sin(a) * r], a, k);
    }),
  );
/** Half a ball that stands on its flat side. */
const dome = (r: number, high: number, from = 0): Shape =>
  lathe(
    Array.from({ length: 10 }, (_, k) => {
      const a = (k / 9) * (Math.PI / 2);
      return [Math.cos(a) * r, from + Math.sin(a) * high] as const;
    }),
    30,
  );

const bobble = (): Piece[] => [
  inside(4.7, -0.9),
  { colour: "#c93a35", shape: dome(5, 5, -0.8) },
  {
    colour: WHITE,
    shape: joined([
      moved(sized(ring(4.9, 0.9, 30), [1, 1.2, 1]), [0, -0.6, 0]),
      ball([0, 5.4, 0], 1.9, 16),
    ]),
  },
  {
    colour: WHITE,
    // Two rows, and each lies half in the wool.
    shape: joined([
      around(8, 4.45, 1.3, (at) => ball(at, 0.5, 8)),
      around(6, 3.35, 2.9, (at) => ball(at, 0.5, 8)),
    ]),
  },
];

const bucket = (): Piece[] => [
  inside(5, -0.6),
  {
    colour: "#9aa7b4",
    cloth: "gold",
    shape: joined([
      lathe([
        [5.2, -0.7],
        [4, 6.8],
      ]),
      lathe([
        [4, 6.8],
        [0, 6.9],
      ]),
      moved(ring(5.2, 0.4, 30), [0, -0.6, 0]),
      moved(ring(4.6, 0.22, 30), [0, 3, 0]),
    ]),
  },
  // Its handle hangs down in front of his chin.
  {
    colour: "#5b6670",
    cloth: "gold",
    shape: bent(
      Array.from({ length: 11 }, (_, k): Point => {
        const a = (k / 10) * Math.PI;
        return [Math.cos(a) * 5.7, -0.2 + Math.sin(a) * 1.2, Math.sin(a) * 6.6];
      }),
      0.26,
      7,
    ),
  },
];

const egg = (): Piece[] => [
  {
    colour: "#fffdf6",
    cloth: "rubber",
    shape: joined([
      ball([0, 0.7, 0], [5.4, 1.1, 5.2], 26),
      ball([4.4, -0.2, 2.2], [1.6, 1.4, 1.5], 12),
      ball([-3.4, -0.4, 3.8], [1.6, 1.7, 1.2], 12),
      ball([-4.3, 0, -2], [1.7, 1.1, 1.7], 12),
    ]),
  },
  { colour: "#ffb21f", cloth: "rubber", shape: ball([0.2, 1.7, 0.4], [2.4, 1.8, 2.4], 20) },
];

const cowboy = (): Piece[] => {
  const brim = lathe(
    [
      [4.2, -0.3],
      [7.7, 0.1],
      [7.9, 0.35],
      [7.6, 0.55],
      [4.2, 0.4],
    ],
    36,
  );
  return [
    inside(4.3, -0.25),
    {
      colour: "#a8693a",
      shape: joined([
        curled(brim, 0.045),
        lathe([
          [4.4, 0.2],
          [4.2, 3.2],
          [3.7, 5],
          [2.6, 5.5],
          [0, 4.7],
        ]),
      ]),
    },
    {
      colour: "#3b2216",
      cloth: "rubber",
      shape: lathe([
        [4.52, 0.4],
        [4.36, 1.8],
      ]),
    },
    { colour: "#e9b03c", cloth: "gold", shape: moved(star(1.35, 0.5), [0, 1.2, 4.6]) },
  ];
};

const burger = (): Piece[] => [
  inside(4.9, -0.7),
  {
    colour: "#dc9a4b",
    shape: joined([
      lathe([
        [4.9, -0.8],
        [5.4, 0],
        [5.2, 0.9],
        [0, 1],
      ]),
      dome(5.4, 3.7, 3.3),
    ]),
  },
  { colour: "#6b3a22", shape: moved(sized(ring(4, 1.35, 30), [1, 0.62, 1]), [0, 2.3, 0]) },
  {
    colour: "#5a2f1b",
    shape: lathe([
      [5.2, 1.7],
      [5.3, 2.3],
      [5.2, 2.8],
    ]),
  },
  {
    colour: "#6cc04a",
    cloth: "rubber",
    shape: around(14, 5.1, 1.35, (at, _, k) =>
      ball([at[0], 1.25 + (k % 2) * 0.35, at[2]], [1.3, 0.35, 1.3], 8),
    ),
  },
  {
    colour: "#ffc53a",
    cloth: "rubber",
    // A slice of cheese has four corners, and one of them hangs over his forehead.
    shape: lathe(
      [
        [6.9, 1.9],
        [5.6, 3.1],
        [0, 3.2],
      ],
      4,
    ),
  },
  {
    colour: "#d8362c",
    cloth: "rubber",
    shape: moved(sized(ring(4.6, 0.9, 26), [1, 0.4, 1]), [0, 3.1, 0]),
  },
  {
    colour: "#fff0c9",
    cloth: "rubber",
    shape: joined(
      [
        [0, 0],
        [1.8, 0.6],
        [-1.6, 1],
        [0.6, 2.2],
        [-0.8, -1.8],
        [2.4, 2.4],
        [-2.9, 2.4],
        [0.2, 3.7],
        [3.5, 0.6],
        [-3.4, -0.4],
      ].map(([x, z]) => {
        const far = Math.hypot(x as number, z as number) / 5.4;
        return ball(
          [x as number, 3.35 + Math.sqrt(1 - far * far) * 3.7, z as number],
          [0.28, 0.2, 0.42],
          6,
        );
      }),
    ),
  },
];

const wizard = (): Piece[] => {
  // It bends over at the top: it is an old one.
  const line: [Point, number][] = [
    [[0, 0.3, 0], 4.5],
    [[0, 2.8, -0.1], 3.7],
    [[0.2, 5.2, -0.3], 2.8],
    [[0.7, 7.4, -0.5], 1.9],
    [[1.7, 9.3, -0.6], 1.2],
    [[3, 10.7, -0.6], 0.55],
  ];
  const rings = line.slice(1).map(([to, r], i) => {
    const [from, was] = line[i] as [Point, number];
    const part = lathe(
      [
        [was, 0],
        [r, to[1] - from[1]],
      ],
      28,
    );
    // Every piece leans as far as the next one is aside.
    for (let p = 0; p < part.points.length; p += 6) {
      const k = (part.points[p + 1] as number) / (to[1] - from[1]);
      part.points[p] = (part.points[p] as number) + from[0] + (to[0] - from[0]) * k;
      part.points[p + 1] = (part.points[p + 1] as number) + from[1];
      part.points[p + 2] = (part.points[p + 2] as number) + from[2] + (to[2] - from[2]) * k;
    }
    return part;
  });
  return [
    inside(4.4, -0.25),
    {
      colour: "#4a3fa0",
      shape: joined([
        ...rings,
        ball([3, 10.7, -0.6], 0.6, 10),
        lathe(
          [
            [4.3, -0.3],
            [7.4, -0.1],
            [7.5, 0.2],
            [4.3, 0.5],
          ],
          34,
        ),
      ]),
    },
    {
      colour: "#ffd23f",
      cloth: "gold",
      shape: joined([
        moved(star(1.1, 0.4), [0.2, 2.6, 3.8]),
        moved(star(0.75, 0.3), [-2.6, 4.2, 2]),
        moved(star(0.7, 0.3), [1.5, 6, 2]),
        lathe([
          [4.58, 0.4],
          [4.32, 1.3],
        ]),
      ]),
    },
  ];
};

const nest = (): Piece[] => [
  {
    colour: "#8a6238",
    shape: joined([
      moved(sized(ring(4, 1.7, 26), [1, 1.15, 1]), [0, 0.2, 0]),
      lathe([
        [0, 0.2],
        [3.4, 0.4],
      ]),
      // Twigs that stick out everywhere.
      around(17, 4.4, 1, (at, a, k) => {
        const [dx, dz] = [Math.cos(a + 1.35) * 2.6, Math.sin(a + 1.35) * 2.6];
        const y = 0.2 + (k % 4) * 0.55;
        return rod([at[0] - dx, y, at[2] - dz], [at[0] + dx, y + 0.5, at[2] + dz], 0.24, {
          around: 5,
        });
      }),
    ]),
  },
  {
    colour: "#9fd6e0",
    cloth: "rubber",
    shape: joined([
      ball([-1.7, 1.8, -0.8], [1.3, 1.7, 1.3], 14),
      ball([1.7, 1.7, -1.1], [1.3, 1.7, 1.3], 14),
    ]),
  },
  // One of them came out already.
  {
    colour: "#ffd94f",
    shape: joined([ball([0.1, 2.3, 1.2], [1.6, 1.6, 1.5], 14), ball([0.1, 4.2, 1.4], 1.25, 14)]),
  },
  { colour: "#ee8a2c", cloth: "rubber", shape: ball([0.1, 4, 2.8], [0.5, 0.35, 0.7], 8) },
  {
    colour: "#17130f",
    cloth: "ink",
    shape: balls(
      [
        [[-0.5, 4.5, 2.4], 0.24],
        [[0.7, 4.5, 2.4], 0.24],
      ],
      6,
    ),
  },
];

const sombrero = (): Piece[] => {
  const brim = lathe(
    [
      [4, -0.2],
      [6.4, -0.1],
      [7.7, 0.9],
      [8.1, 2],
      [7.8, 2.1],
      [7.3, 1.3],
      [6.2, 0.4],
      [4, 0.3],
    ],
    40,
  );
  return [
    inside(4.2, -0.2),
    {
      colour: "#e8c06a",
      shape: joined([
        brim,
        lathe([
          [4.3, 0.1],
          [3.7, 2.8],
          [2.7, 5.2],
          [1.4, 6.4],
          [0, 6.8],
        ]),
      ]),
    },
    {
      colour: "#d23f34",
      cloth: "rubber",
      shape: joined([
        lathe([
          [4.36, 0.4],
          [4.12, 1.5],
        ]),
        lathe([
          [3.42, 3.7],
          [3.1, 4.5],
        ]),
      ]),
    },
    {
      colour: "#2f9a6a",
      cloth: "rubber",
      shape: lathe([
        [4.1, 1.7],
        [3.86, 2.5],
      ]),
    },
    { colour: "#d23f34", shape: around(14, 8, 2.1, (at) => ball(at, 0.55, 8)) },
  ];
};

const viking = (): Piece[] => {
  const horn = (s: number): Shape =>
    tapered([
      [[s * 4.3, 1.4, 0], 1.45],
      [[s * 6, 2, 0], 1.2],
      [[s * 7.2, 3.6, 0.1], 0.9],
      [[s * 7.5, 5.4, 0.3], 0.55],
      [[s * 7.2, 6.8, 0.5], 0.2],
    ]);
  return [
    inside(4.9, -0.6),
    { colour: "#a9b2bc", cloth: "gold", shape: dome(5, 4.9, -0.6) },
    {
      colour: "#d59a34",
      cloth: "gold",
      shape: joined([
        lathe([
          [5.08, -0.7],
          [5.14, 0.8],
        ]),
        bent(
          Array.from({ length: 9 }, (_, k): Point => {
            const a = (k / 8) * Math.PI;
            return [0, -0.4 + Math.sin(a) * 4.8, Math.cos(a) * 5.05];
          }),
          0.45,
          8,
        ),
        around(8, 5.1, 0, (at) => ball([at[0], 0.05, at[2]], 0.42, 8)),
      ]),
    },
    { colour: "#f3e8cc", cloth: "rubber", shape: joined([horn(-1), horn(1)]) },
  ];
};

const cake = (): Piece[] => {
  const candle = (x: number, z: number) =>
    rod([x, 5.4, z], [x, 8, z], 0.33, { flat: true, around: 9 });
  const places: [number, number][] = [0, 1, 2, 3, 4].map((k) => {
    const a = (k / 5) * Math.PI * 2 + 0.3;
    return [Math.cos(a) * 2.5, Math.sin(a) * 2.5];
  });
  const icing: Colour = "#fbeef2";
  return [
    inside(4.9, -0.5),
    {
      colour: "#c78a4e",
      shape: lathe([
        [5, -0.6],
        [5, 4.6],
      ]),
    },
    {
      colour: "#e8628e",
      cloth: "rubber",
      shape: lathe([
        [5.1, 1.6],
        [5.16, 2],
        [5.1, 2.4],
      ]),
    },
    {
      colour: icing,
      cloth: "rubber",
      shape: joined([
        lathe([
          [5.1, 4],
          [5.2, 4.6],
          [4.8, 5.3],
          [0, 5.5],
        ]),
        // It runs down on all sides.
        around(12, 4.95, 4, (at, _, k) =>
          ball([at[0], 4 - (k % 3) * 0.45, at[2]], [0.75, 1.1, 0.6], 9),
        ),
      ]),
    },
    { colour: "#5fb8e6", cloth: "rubber", shape: joined(places.map(([x, z]) => candle(x, z))) },
    {
      colour: "#ffd75a",
      cloth: "glow",
      shape: joined(places.map(([x, z]) => ball([x, 8.7, z], [0.36, 0.75, 0.36], 8))),
    },
    { colour: "#d8322a", cloth: "rubber", shape: ball([0, 6.1, 0], 0.95, 12) },
  ];
};

const pineapple = (): Piece[] => {
  const bumps: Shape[] = [];
  for (let k = 0; k < 58; k++) {
    const y = -0.85 + (k / 57) * 1.6;
    const [r, a] = [Math.sqrt(Math.max(0, 1 - y * y)), k * 2.4];
    bumps.push(ball([Math.cos(a) * r * 4.25, 3.6 + y * 4.85, Math.sin(a) * r * 4.25], 0.62, 6));
  }
  const leaf = (at: Point): Shape =>
    tapered([
      [[at[0] * 0.25, 8, at[2] * 0.25], 0.95],
      [[at[0] * 0.8, 10, at[2] * 0.8], 0.75],
      [[at[0] * 1.5, 11.6, at[2] * 1.5], 0.15],
    ]);
  return [
    { colour: "#e79a24", cloth: "rubber", shape: ball([0, 3.6, 0], [4.4, 5, 4.4], 22) },
    { colour: "#c47a1a", cloth: "rubber", shape: joined(bumps) },
    {
      colour: "#3f9a4c",
      cloth: "rubber",
      shape: joined([
        around(7, 2, 0, leaf),
        around(4, 0.8, 0, leaf),
        rod([0, 8, 0], [0, 12.6, 0], 0.5, { around: 7 }),
      ]),
    },
  ];
};

/** He was good once. It gives light, and it touches nothing. */
const halo = (): Piece[] => {
  const half = ring(4.7, 0.65, 36);
  // Its back is higher, or you would see it from the side: he looks up at you.
  const whole = tilted(joined([half, sized(half, [1, -1, 1])]), about(0, 0.62));
  return [{ colour: "#ffdc62", cloth: "glow", shape: moved(whole, [0, 5.4, 0.6]) }];
};

export const ODD_HATS = {
  bobble: { name: "Woolly hat", pieces: bobble },
  bucket: { name: "Bucket", pieces: bucket },
  egg: { name: "Fried egg", pieces: egg },
  cowboy: { name: "Cowboy", pieces: cowboy },
  burger: { name: "Burger", pieces: burger },
  wizard: { name: "Wizard", pieces: wizard },
  nest: { name: "Bird's nest", pieces: nest },
  sombrero: { name: "Sombrero", pieces: sombrero },
  viking: { name: "Viking", pieces: viking },
  cake: { name: "Birthday cake", pieces: cake },
  pineapple: { name: "Pineapple", pieces: pineapple },
  halo: { name: "Halo", pieces: halo },
} as const satisfies Record<string, { name: string; pieces: () => Piece[] }>;

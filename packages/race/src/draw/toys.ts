/**
 * What the six crooks and the cop look like. Each of them has to be known by its outline alone: tall, wide, two heads,
 * a barrel, bent over, small. They stand on y = 0 and look along +z. Pure.
 */
import type { Colour, Triangles } from "@games/stage";
import { createTin, type Tin } from "./tin";

export interface Toy {
  /** Everything that does not move by itself. */
  body: Triangles;
  /** The colour you know them by. */
  colour: Colour;
  /** Where the legs hang, and how far apart. */
  hip: { y: number; x: number };
  /** The colours of the left and the right leg. */
  legs: readonly [Colour, Colour];
  /** Where the arms hang, and their colour. */
  arm: { y: number; x: number; z: number; colour: Colour; size: number };
  /** Where the key goes in the back. */
  key: { y: number; z: number };
  /** How high the top of it is. */
  high: number;
}

const [SKIN, INK, WHITE]: Colour[] = ["#e9b48c", "#1d1f26", "#f4efe2"] as const;

/** Two eyes, with a mask around them for a crook. */
const eyes = (
  tin: Tin,
  [x, y, z]: readonly [number, number, number],
  apart: number,
  { mask, size = 0.34 }: { mask?: Colour; size?: number } = {},
) => {
  if (mask) tin.ball([x, y, z - 0.55], [apart * 2.35, 0.62, 0.78], mask, { fine: 10 });
  for (const side of [-1, 1]) {
    tin.ball([x + side * apart, y, z], [size, size * 1.15, 0.24], WHITE as Colour, { fine: 7 });
    tin.ball(
      [x + side * apart * 0.92, y - 0.03, z + 0.17],
      [size * 0.5, size * 0.6, 0.14],
      INK as Colour,
      {
        fine: 6,
      },
    );
  }
  return tin;
};

function lefty(): Toy {
  const red: Colour = "#cf4436";
  const tin = createTin()
    .shell(
      [
        [0.3, 3],
        [1.9, 3.1],
        [2.05, 4.1],
        [2.1, 5.1],
        [2.1, 6.1],
        [2.05, 7.1],
        [1.95, 8.1],
        [1.6, 8.9],
        [0.6, 9.3],
      ],
      ["#2b2f3a", "#2b2f3a", WHITE as Colour, red, WHITE as Colour, red, WHITE as Colour, red],
    )
    .ball([0, 10.7, 0.15], [1.5, 1.75, 1.4], SKIN as Colour)
    .ball([0, 10.4, 1.6], [0.32, 0.3, 0.5], "#dc9470", { fine: 7 });
  eyes(tin, [0, 11, 1.36], 0.58, { mask: INK });
  // A flat cap, a bit to the left.
  tin
    .ball([-0.1, 12.25, -0.45], [1.8, 0.7, 1.65], red)
    .box([-1.2, 11.95, 0.6], [1, 12.18, 1.75], "#8f2a20", { round: 0.1 });
  return {
    body: tin.done(),
    colour: red,
    hip: { y: 3.3, x: 0.95 },
    legs: ["#2b2f3a", "#2b2f3a"],
    arm: { y: 8.3, x: 2.2, z: 0, colour: red, size: 1.05 },
    key: { y: 6, z: -1.6 },
    high: 13,
  };
}

function auntie(): Toy {
  const plum: Colour = "#9a4f9e";
  const tin = createTin()
    .shell(
      [
        [3.3, 1.3],
        [3.35, 1.7],
        [2.9, 3.3],
        [2.4, 4.9],
        [1.75, 6.2],
        [1.95, 7.2],
        [1.75, 8.2],
        [0.7, 8.8],
      ],
      [WHITE as Colour, plum, "#7d3b82", plum, WHITE as Colour, plum, plum],
      { flat: 0.85 },
    )
    .ball([0, 9.9, 0.15], [1.45, 1.5, 1.35], SKIN as Colour)
    .ball([0, 10.4, -0.35], [1.72, 1.45, 1.4], "#b9bcc4")
    .ball([0, 12, -0.5], [0.85, 0.75, 0.85], "#b9bcc4")
    .ball([0, 9.6, 1.5], [0.26, 0.26, 0.34], "#dc9470", { fine: 7 })
    .box([-0.55, 8.95, 1.22], [0.55, 9.13, 1.5], "#b2313a", { round: 0.08 });
  eyes(tin, [0, 10, 1.4], 0.55, { size: 0.3 });
  // Her glasses, and the bag that everybody is afraid of.
  for (const side of [-1, 1]) {
    const ring = Array.from({ length: 13 }, (_, k) => {
      const a = (k / 12) * Math.PI * 2;
      return [side * 0.6 + 0.5 * Math.cos(a), 10 + 0.5 * Math.sin(a), 1.66] as const;
    });
    tin.rod(ring, 0.07, "#c8a24a");
  }
  tin.box([2.5, 3.4, -0.9], [3.6, 5.2, 1.5], "#3b2d22", { round: 0.25 });
  return {
    body: tin.done(),
    colour: plum,
    hip: { y: 2.4, x: 1 },
    legs: ["#5a4a6a", "#5a4a6a"],
    arm: { y: 7.6, x: 2, z: 0, colour: plum, size: 0.9 },
    key: { y: 5.9, z: -1.7 },
    high: 12.9,
  };
}

function twin(): Toy {
  // Two of them in one trench coat. It is light, so they stand out on every track.
  const coat: Colour = "#efe4cb";
  const tin = createTin().shell(
    [
      [0.5, 2.8],
      [3.2, 2.9],
      [3.3, 4.6],
      [3.25, 6.3],
      [3, 7.6],
      [2, 8.4],
      [0.8, 8.6],
    ],
    ["#d9c9a6", coat, "#7a5a38", coat, coat, "#d9c9a6"],
    { flat: 0.55 },
  );
  // One coat, one row of buttons, two heads.
  for (const y of [3.7, 6.6, 7.4]) {
    tin.ball([0, y, y > 7 ? 1.62 : 1.82], [0.3, 0.3, 0.2], "#4a3524", { fine: 7 });
  }
  for (const [side, up] of [
    [-1, 0.25],
    [1, -0.1],
  ] as const) {
    const [x, y] = [side * 1.55, 9.6 + up];
    tin
      .ball([x, y, 0.1], [1.2, 1.35, 1.15], SKIN as Colour)
      .ball([x, y - 0.25, 1.25], [0.24, 0.24, 0.32], "#dc9470", { fine: 7 })
      .ball([x, y + 1.05, -0.05], [1.35, 0.62, 1.3], side < 0 ? "#2f9a94" : "#e2762f");
    eyes(tin, [x, y + 0.2, 1.14], 0.42, { mask: INK, size: 0.25 });
  }
  return {
    body: tin.done(),
    colour: coat,
    hip: { y: 3.1, x: 1.5 },
    legs: ["#2f9a94", "#e2762f"],
    arm: { y: 7.4, x: 3.2, z: 0, colour: coat, size: 0.9 },
    key: { y: 5.6, z: -1.7 },
    high: 11.6,
  };
}

function carl(): Toy {
  const blue: Colour = "#2f62b8";
  const tin = createTin()
    .shell(
      [
        [0.6, 2.4],
        [2.4, 2.5],
        [3.2, 3.9],
        [3.45, 5.6],
        [3.35, 7.2],
        [2.7, 8.6],
        [1.3, 9.4],
        [0.6, 9.5],
      ],
      ["#23344f", "#23344f", blue, blue, blue, blue, "#23344f"],
      { flat: 0.82 },
    )
    // A white shirt with a tie, in a coat that does not close.
    .shell(
      [
        [0.05, 4.2],
        [1.2, 5.4],
        [1.45, 7],
        [1.05, 8.6],
        [0.4, 9.2],
      ],
      WHITE as Colour,
      { at: [0, 1.75], flat: 0.9 },
    )
    .box([-0.3, 5.2, 2.7], [0.3, 8.4, 3.15], "#23344f", { round: 0.12 })
    .ball([0, 10.4, 0.2], [1.2, 1.25, 1.15], SKIN as Colour)
    .ball([0, 10.05, 1.4], [0.27, 0.25, 0.32], "#dc9470", { fine: 7 });
  eyes(tin, [0, 10.45, 1.22], 0.44, { mask: INK, size: 0.25 });
  tin.shell(
    [
      [2.05, 11],
      [2.05, 11.2],
      [1.25, 11.3],
      [1.25, 12.1],
      [0.85, 12.6],
      [0.02, 12.75],
    ],
    ["#1f2530", "#1f2530", "#c8a24a", "#1f2530", "#1f2530"],
    { flat: 0.95 },
  );
  return {
    body: tin.done(),
    colour: blue,
    hip: { y: 2.9, x: 1.3 },
    legs: ["#23344f", "#23344f"],
    arm: { y: 7.9, x: 3.35, z: 0, colour: blue, size: 1.05 },
    key: { y: 6.2, z: -2.7 },
    high: 12.8,
  };
}

function grandpa(): Toy {
  const amber: Colour = "#a85a26";
  // Bent over: what is higher is further to the front.
  const tin = createTin()
    .shell(
      [
        [0.5, 2.8],
        [2.1, 2.9],
        [2.3, 4.3],
        [2.25, 5.8],
        [2, 7],
        [1.1, 7.9],
        [0.4, 8],
      ],
      ["#4e3524", "#4e3524", amber, "#8a4a20", amber, amber],
      { at: [0, -0.9], lean: 0.26 },
    )
    .ball([0, 8.9, 1.9], [1.45, 1.45, 1.4], SKIN as Colour)
    // A beard, eyebrows, and what is left of his hair.
    .ball([0, 7.9, 2.7], [1.15, 1.35, 0.75], WHITE as Colour)
    .ball([-1.3, 9.2, 1.4], [0.5, 0.62, 0.85], WHITE as Colour, { fine: 8 })
    .ball([1.3, 9.2, 1.4], [0.5, 0.62, 0.85], WHITE as Colour, { fine: 8 })
    .ball([0, 8.8, 3.35], [0.32, 0.3, 0.42], "#dc9470", { fine: 7 });
  eyes(tin, [0, 9.2, 3.18], 0.5, { size: 0.29 });
  tin
    .rod(
      [
        [-0.95, 9.75, 3.05],
        [-0.25, 9.6, 3.4],
      ],
      0.16,
      WHITE as Colour,
      { kind: "tin" },
    )
    .rod(
      [
        [0.95, 9.75, 3.05],
        [0.25, 9.6, 3.4],
      ],
      0.16,
      WHITE as Colour,
      { kind: "tin" },
    )
    .rod(
      [
        [2.6, 0.2, 3.6],
        [2.6, 5.4, 3.1],
        [2.6, 5.9, 2.7],
        [2.6, 5.7, 2.2],
      ],
      0.18,
      "#4a2f1b",
      { kind: "tin" },
    );
  return {
    body: tin.done(),
    colour: amber,
    hip: { y: 3, x: 1 },
    legs: ["#6e4a2c", "#6e4a2c"],
    arm: { y: 7.2, x: 2.2, z: 0.9, colour: amber, size: 0.9 },
    key: { y: 5.4, z: -1.7 },
    high: 10.6,
  };
}

function socks(): Toy {
  const yellow: Colour = "#e6b92f";
  const tin = createTin()
    .shell(
      [
        [0.5, 2.3],
        [2.2, 2.4],
        [2.65, 3.6],
        [2.5, 5],
        [1.9, 6],
        [0.8, 6.4],
      ],
      ["#3d6f8f", "#3d6f8f", yellow, yellow, yellow],
    )
    .ball([0, 7.9, 0.2], [1.85, 1.8, 1.7], SKIN as Colour)
    .ball([0, 7.6, 1.95], [0.36, 0.34, 0.45], "#dc9470", { fine: 7 });
  eyes(tin, [0, 8.1, 1.72], 0.68, { mask: INK, size: 0.4 });
  // A woollen hat with a ball on it.
  tin
    .ball([0, 9, 0.05], [1.98, 1.25, 1.85], "#c9503f")
    .shell(
      [
        [2, 8.75],
        [2.05, 9.15],
        [1.9, 9.4],
      ],
      [WHITE as Colour],
      { flat: 0.93 },
    )
    .ball([0, 10.5, 0], 0.66, WHITE as Colour, { fine: 8 });
  return {
    body: tin.done(),
    colour: yellow,
    hip: { y: 2.8, x: 1.1 },
    // That is where the name comes from.
    legs: ["#d84f7a", "#3fa9b5"],
    arm: { y: 5.6, x: 2.4, z: 0, colour: yellow, size: 0.8 },
    key: { y: 4.4, z: -1.9 },
    high: 11.2,
  };
}

function cop(): Toy {
  const navy: Colour = "#26407e";
  const tin = createTin()
    .shell(
      [
        [0.5, 3],
        [2.3, 3.1],
        [2.6, 4.4],
        [2.65, 4.9],
        [2.75, 6.6],
        [2.5, 8.2],
        [1.2, 9.1],
        [0.5, 9.2],
      ],
      [navy, navy, INK as Colour, navy, navy, navy, INK as Colour],
    )
    .ball([1.1, 7.4, 1.95], [0.5, 0.55, 0.2], "#e8c25a", { kind: "metal", fine: 8 })
    .ball([0, 10.4, 0.15], [1.5, 1.55, 1.4], SKIN as Colour)
    .ball([0, 10.3, 1.6], [0.38, 0.36, 0.5], "#dc9470", { fine: 7 })
    .rod(
      [
        [-1.05, 9.6, 1.35],
        [-0.4, 9.9, 1.7],
        [0.4, 9.9, 1.7],
        [1.05, 9.6, 1.35],
      ],
      0.26,
      "#3b2417",
      { kind: "tin" },
    );
  eyes(tin, [0, 10.8, 1.38], 0.55, { size: 0.3 });
  tin
    .shell(
      [
        [1.6, 11.4],
        [1.62, 11.9],
        [2.15, 12.5],
        [1.6, 12.95],
        [0.02, 13.1],
      ],
      [INK as Colour, navy, navy, navy],
      { flat: 0.95 },
    )
    .box([-1.3, 11.35, 1.1], [1.3, 11.55, 2.4], INK as Colour, { round: 0.1 })
    .ball([0, 12.1, 1.85], [0.4, 0.45, 0.2], "#e8c25a", { kind: "metal", fine: 7 });
  return {
    body: tin.done(),
    colour: navy,
    hip: { y: 3.3, x: 1.05 },
    legs: [navy, navy],
    arm: { y: 8.2, x: 2.75, z: 0, colour: navy, size: 1.05 },
    key: { y: 6.2, z: -2 },
    high: 13.2,
  };
}

/** In the order of `CROOKS`, and then the cop. */
export const makeToys = (): readonly Toy[] => [
  lefty(),
  auntie(),
  twin(),
  carl(),
  grandpa(),
  socks(),
  cop(),
];
/** The colours you know the crooks by, for the buttons under the track. */
export const COLOURS: readonly Colour[] = [
  "#cf4436",
  "#9a4f9e",
  "#efe4cb",
  "#2f62b8",
  "#a85a26",
  "#e6b92f",
];

/** A leg hangs down from 0, is 1 long, and has a shoe. It is stretched to the height of the hip. */
export const legShape = (): Triangles =>
  createTin()
    .rod(
      [
        [0, 0.05, 0],
        [0, -0.82, 0],
      ],
      0.17,
      "#ffffff",
      { kind: "dyed" },
    )
    .ball([0, -0.86, 0.14], [0.2, 0.14, 0.36], INK as Colour, { fine: 8 })
    .done();
/** An arm hangs down from 0, is 3.4 long, with a hand. */
export const armShape = (): Triangles =>
  createTin()
    .rod(
      [
        [0, 0, 0],
        [0, -2.8, 0.25],
      ],
      0.5,
      "#ffffff",
      { kind: "dyed" },
    )
    .ball([0, 0, 0], 0.56, "#ffffff", { kind: "dyed", fine: 8 })
    .ball([0, -3.15, 0.3], 0.52, SKIN as Colour, { fine: 8 })
    .done();
/** The key in the back: a rod with two wings. It turns around z. */
export const keyShape = (): Triangles => {
  const tin = createTin().rod(
    [
      [0, 0, 0.3],
      [0, 0, -1.7],
    ],
    0.2,
    "#d9b04e",
  );
  for (const side of [-1, 1]) {
    const ring = Array.from({ length: 15 }, (_, k) => {
      const a = (k / 14) * Math.PI * 2;
      return [side * 0.95 + 0.85 * Math.cos(a), 0.72 * Math.sin(a), -1.7] as const;
    });
    tin.rod(ring, 0.2, "#d9b04e");
  }
  return tin.done();
};

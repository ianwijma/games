/** What the animals of the wild look like from above: a body, a neck, a head, and legs that go. */
import type { Animal, AnimalName } from "../traffic/herds";
import type { Colour, Solids } from "./solids";

interface Shape {
  /** Half the length and half the width of the body, how high its belly and its back are. */
  long: number;
  wide: number;
  low: number;
  high: number;
  /** How far the neck reaches forwards and up. */
  neck: readonly [number, number];
  coats: readonly Colour[];
  legs: Colour;
}
const SHAPES: Record<AnimalName, Shape> = {
  horse: {
    long: 0.95,
    wide: 0.3,
    low: 0.8,
    high: 1.45,
    neck: [0.75, 0.6],
    coats: [
      [124, 76, 46],
      [84, 56, 42],
      [206, 190, 166],
      [52, 44, 46],
    ],
    legs: [58, 44, 40],
  },
  cow: {
    long: 1.05,
    wide: 0.42,
    low: 0.65,
    high: 1.35,
    neck: [0.45, 0],
    coats: [
      [236, 232, 226],
      [136, 78, 48],
      [62, 54, 56],
    ],
    legs: [96, 78, 70],
  },
  sheep: {
    long: 0.55,
    wide: 0.36,
    low: 0.35,
    high: 0.95,
    neck: [0.3, 0],
    coats: [
      [240, 236, 224],
      [226, 220, 206],
    ],
    legs: [60, 54, 54],
  },
  deer: {
    long: 0.75,
    wide: 0.24,
    low: 0.7,
    high: 1.15,
    neck: [0.5, 0.55],
    coats: [
      [162, 104, 60],
      [142, 88, 52],
    ],
    legs: [106, 72, 48],
  },
  heron: {
    long: 0.42,
    wide: 0.2,
    low: 0.75,
    high: 1.05,
    neck: [0.4, 0.5],
    coats: [
      [176, 186, 204],
      [244, 244, 246],
    ],
    legs: [214, 170, 70],
  },
  zebra: {
    long: 0.9,
    wide: 0.3,
    low: 0.7,
    high: 1.35,
    neck: [0.6, 0.45],
    coats: [[240, 238, 234]],
    legs: [70, 66, 70],
  },
  giraffe: {
    long: 1.1,
    wide: 0.36,
    low: 1.9,
    high: 2.7,
    neck: [1.3, 2.1],
    coats: [
      [222, 170, 92],
      [206, 150, 78],
    ],
    legs: [216, 180, 116],
  },
  elephant: {
    long: 1.8,
    wide: 0.9,
    low: 1,
    high: 2.9,
    neck: [0.9, -0.2],
    coats: [
      [138, 134, 140],
      [126, 120, 124],
    ],
    legs: [112, 108, 114],
  },
  kangaroo: {
    long: 0.5,
    wide: 0.24,
    low: 0.3,
    high: 1.1,
    neck: [0.3, 0.4],
    coats: [
      [184, 104, 66],
      [150, 122, 100],
    ],
    legs: [126, 80, 56],
  },
  camel: {
    long: 1.15,
    wide: 0.38,
    low: 1.1,
    high: 1.8,
    neck: [0.95, 0.5],
    coats: [
      [210, 164, 104],
      [190, 142, 88],
    ],
    legs: [172, 130, 84],
  },
};
const by = (c: Colour, k: number): Colour => [c[0] * k, c[1] * k, c[2] * k];

export function drawAnimal(s: Solids, a: Animal) {
  const { long, wide, low, high, neck, coats, legs } = SHAPES[a.what];
  const c = coats[Math.floor(a.dice * 97) % coats.length] as Colour;
  const size = 0.86 + a.dice * 0.28;
  const hop = a.what === "kangaroo" && a.v > 0.3 ? Math.abs(Math.sin(a.steps * 1.5)) * 0.7 : 0;
  const o = s.at(a.x, a.y, a.dx, a.dy, hop);
  const swing = a.v > 0.1 ? Math.sin((a.steps * 2.4) / long) * long * 0.3 : 0;
  const [l, w, z0, z1] = [long * size, wide * size, low * size, high * size];
  for (const [p, q, k] of [
    [0.75, 0.7, 1],
    [0.75, -0.7, -1],
    [-0.75, 0.7, -1],
    [-0.75, -0.7, 1],
  ] as const) {
    const leg = Math.max(0.05, w * 0.24);
    const at = p * l + swing * k;
    o.box([at - leg, at + leg], [q * w - leg, q * w + leg], [0, z0], legs);
  }
  o.box([-l, l], [-w, w], [z0, z1], c);
  o.box([-l * 0.8, l * 0.8], [-w * 0.55, w * 0.55], [z1, z1 + 0.06], by(c, 1.1));
  // Who grazes has its head down.
  const [far, up] = neck;
  const down = a.v < 0.05 && a.what !== "giraffe" && a.what !== "heron" && a.dice > 0.35;
  const [hx, hz] = [l + far * size, down ? Math.max(0.3, z0 * 0.4) : z1 + up * size - 0.1];
  const thick = w * 0.75;
  o.beam([l * 0.8, 0, z1 - 0.2], [hx, 0, hz], thick, by(c, 0.94));
  const head = Math.max(0.12, w * 0.5);
  o.box(
    [hx - head * 0.4, hx + head * 1.5],
    [-head * 0.75, head * 0.75],
    [hz - head, hz + head * 0.7],
    by(c, 0.86),
  );

  switch (a.what) {
    case "cow":
      o.box([-l * 0.5, 0.1], [-w, w * 0.2], [z1 + 0.05, z1 + 0.09], [70, 58, 58]);
      break;
    case "zebra":
      for (let k = -3; k <= 3; k++) {
        const at = (k / 3.6) * l;
        o.box([at - 0.06, at + 0.06], [-w - 0.01, w + 0.01], [z0 + 0.1, z1 + 0.08], [40, 36, 42]);
      }
      break;
    case "giraffe":
      for (let k = 0; k < 8; k++) {
        const [p, q] = [
          (((k * 0.37 + a.dice) % 1) * 1.6 - 0.8) * l,
          (((k * 0.61) % 1) * 1.4 - 0.7) * w,
        ];
        o.box([p - 0.16, p + 0.16], [q - 0.13, q + 0.13], [z1 + 0.06, z1 + 0.09], [150, 92, 48]);
      }
      break;
    case "elephant":
      for (const b of [-1, 1]) {
        o.box([l * 0.8, l * 1.1], [b * w * 0.7, b * w * 1.5], [z1 - 1, z1 - 0.1], by(c, 0.9));
        o.beam(
          [hx + 0.5, b * 0.35, hz - 0.3],
          [hx + 1.2, b * 0.4, hz - 0.5],
          0.13,
          [240, 232, 210],
        );
      }
      o.beam(
        [hx + 0.7, 0, hz],
        [hx + 1.3, Math.sin(a.steps + a.dice * 9) * 0.3, 0.5],
        0.3,
        by(c, 0.85),
      );
      break;
    case "deer":
      if (a.dice > 0.6) {
        for (const b of [-1, 1]) {
          o.beam([hx, b * 0.1, hz + 0.1], [hx - 0.2, b * 0.55, hz + 0.65], 0.07, [214, 190, 150]);
        }
      }
      break;
    case "kangaroo":
      o.beam([-l, 0, z0 + 0.3], [-l - 0.9, 0, 0.15], 0.16, by(c, 0.85));
      break;
    case "camel":
      o.round(-0.1, 0, w * 0.85, [z1, z1 + 0.55 * size], by(c, 1.05));
      break;
    case "horse":
      o.beam([l * 0.7, 0, z1 + 0.05], [hx - 0.1, 0, hz + 0.2], 0.12, by(c, 0.4));
      o.beam([-l, 0, z1 - 0.1], [-l - 0.4, 0, z0], 0.14, by(c, 0.4));
      break;
    default:
  }
}

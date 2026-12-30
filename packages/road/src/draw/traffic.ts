/**
 * Everybody else on the road, and the police. The rules know three sizes: a car, a van and a truck. Each of
 * them has a few models, all as wide and as long as the rules say, and with their lights in the same place.
 */
import { KINDS, type Kind } from "../course";
import {
  AMBER,
  BLUE,
  CREAM,
  c,
  DARK,
  type Kit,
  type Pose,
  type Put,
  RED,
  type Rgb,
  type Signs,
  STEEL,
  WHITE,
  WOOD,
} from "./kit";

const YELLOW = c("#f2c53d");
const PINK = c("#f29ab5");
const BARK = c("#6d4a2e");
const LOG = c("#d9b07a");
const [CAR, VAN, TRUCK] = [KINDS.car, KINDS.van, KINDS.truck];

/** A plain car. The police drives one too. */
function sedan(kit: Kit, put: Put, paint: Rgb) {
  const { wide, long } = CAR;
  put(0, 0.27, 0, [wide, 0.6, long], paint, { round: 0.2, narrow: [0.94, 0.97] });
  put(0, 0.84, 0.25, [wide - 0.2, 0.5, 2.4], kit.glass, { round: 0.12, narrow: [0.8, 0.66] });
  put(0, 1.3, 0.25, [(wide - 0.2) * 0.82, 0.09, 1.55], paint, { round: 0.05 });
  put(0, 0.27, long / 2 - 0.02, [wide - 0.3, 0.17, 0.1], DARK);
  kit.wheels(put, wide / 2, 0.33, [-1.35, 1.35]);
}

type Model = (kit: Kit, put: Put, paint: Rgb, other: Rgb) => void;
/** Each model with how much of the traffic it is. */
const CARS: readonly (readonly [number, Model])[] = [
  [0.4, sedan],
  [
    // One with a steep back.
    0.18,
    (kit, put, paint) => {
      const { wide, long } = CAR;
      put(0, 0.27, 0, [wide, 0.64, long], paint, { round: 0.2, narrow: [0.95, 0.98] });
      put(0, 0.88, 0.65, [wide - 0.18, 0.48, 2.7], kit.glass, { round: 0.1, narrow: [0.84, 0.8] });
      put(0, 1.32, 0.7, [(wide - 0.18) * 0.85, 0.09, 2.1], paint, { round: 0.05 });
      put(0, 0.27, long / 2 - 0.02, [wide - 0.3, 0.17, 0.1], DARK);
      kit.wheels(put, wide / 2, 0.33, [-1.4, 1.45]);
    },
  ],
  [
    // On holiday, with a box and a bag on the roof.
    0.16,
    (kit, put, paint, other) => {
      sedan(kit, put, paint);
      put(0, 0.84, 1.3, [CAR.wide - 0.2, 0.46, 1.5], kit.glass, { narrow: [0.84, 0.86] });
      put(0, 1.28, 1.2, [(CAR.wide - 0.2) * 0.82, 0.09, 1.3], paint, { round: 0.05 });
      put(-0.25, 1.4, 0.5, [0.75, 0.32, 1.9], other, { round: 0.12, narrow: [0.88, 0.94] });
      put(0.42, 1.4, 0.7, [0.42, 0.26, 0.8], WOOD, { round: 0.06 });
    },
  ],
  [
    // With something in the back.
    0.14,
    (kit, put, paint) => {
      const { wide, long } = CAR;
      put(0, 0.32, 0, [wide, 0.5, long], paint, { round: 0.14 });
      put(0, 0.82, -0.55, [wide - 0.14, 0.52, 1.5], kit.glass, { narrow: [0.86, 0.78] });
      put(0, 1.3, -0.55, [(wide - 0.14) * 0.85, 0.09, 1.1], paint, { round: 0.05 });
      put(0, 0.82, long / 2 - 0.08, [wide, 0.24, 0.12], paint, { round: 0.04 });
      for (const side of [-1, 1]) {
        put(side * (wide / 2 - 0.06), 0.82, 1.2, [0.12, 0.24, 1.9], paint, { round: 0.04 });
      }
      put(-0.3, 0.8, 1.1, [0.8, 0.45, 0.9], WOOD, { round: 0.04 });
      put(0.45, 0.8, 1.4, [0.55, 0.32, 0.6], STEEL, { round: 0.04 });
      put(0, 0.27, long / 2 - 0.02, [wide - 0.3, 0.17, 0.1], DARK);
      kit.wheels(put, wide / 2, 0.36, [-1.35, 1.35]);
    },
  ],
  [
    0.12,
    (kit, put) => {
      sedan(kit, put, YELLOW);
      put(0, 1.39, 0.15, [0.7, 0.2, 0.26], WHITE, { glow: 0.5 + kit.night, round: 0.04 });
      for (let k = 0; k < 7; k++) {
        const square = k % 2 ? WHITE : DARK;
        put(-0.72 + k * 0.24, 0.89, CAR.long / 2 - 0.4, [0.24, 0.03, 0.4], square, { round: 0 });
      }
    },
  ],
];
/** What all vans have: how it stands on the road. */
function under(kit: Kit, put: Put) {
  put(0, 0.32, VAN.long / 2 - 0.02, [VAN.wide - 0.1, 0.2, 0.12], DARK);
  kit.wheels(put, VAN.wide / 2, 0.36, [-1.75, 1.75]);
}
const VANS: readonly (readonly [number, Model])[] = [
  [
    0.4,
    (kit, put, paint) => {
      const { wide, long } = VAN;
      put(0, 0.35, 0, [wide, 1.15, long], paint, { round: 0.2 });
      put(0, 1.4, 0.25, [wide - 0.04, 0.85, long - 0.9], paint, {
        round: 0.2,
        narrow: [0.9, 0.95],
      });
      put(0, 1.42, long / 2 - 0.2, [wide - 0.5, 0.58, 0.08], kit.glass, { round: 0.03 });
      under(kit, put);
    },
  ],
  [
    // Brings parcels: a high white box with a stripe.
    0.25,
    (kit, put, paint) => {
      const { wide, long } = VAN;
      put(0, 0.35, -1.9, [wide - 0.1, 1.5, 1.7], paint, { round: 0.2, narrow: [0.94, 0.8] });
      put(0, 0.45, 0.75, [wide, 1.85, 4], WHITE, { round: 0.08 });
      put(0, 1.15, 0.75, [wide + 0.03, 0.34, 4.02], paint, { round: 0.04 });
      put(0, 0.7, long / 2 - 0.04, [0.05, 1.5, 0.03], DARK);
      under(kit, put);
    },
  ],
  [
    // A camper in two colours, with its spare wheel at the back.
    0.22,
    (kit, put, paint) => {
      const { wide, long } = VAN;
      put(0, 0.35, 0, [wide, 0.85, long], paint, { round: 0.2 });
      put(0, 1.2, 0.1, [wide, 0.12, long - 0.1], WHITE, { round: 0.04 });
      put(0, 1.3, 0.1, [wide - 0.04, 0.95, long - 0.3], CREAM, { round: 0.2, narrow: [0.9, 0.95] });
      put(0, 1.5, long / 2 - 0.09, [wide - 0.6, 0.5, 0.08], kit.glass, { round: 0.04 });
      put(0, 0.6, long / 2 + 0.03, [0.66, 0.66, 0.16], kit.tyre, { round: 0.3 });
      put(0, 0.78, long / 2 + 0.09, [0.3, 0.3, 0.1], CREAM, { round: 0.14 });
      under(kit, put);
    },
  ],
  [
    // Ice cream, with a big one on the roof.
    0.13,
    (kit, put) => {
      const { wide, long } = VAN;
      put(0, 0.35, 0, [wide, 0.95, long], PINK, { round: 0.2 });
      put(0, 1.3, 0.2, [wide - 0.02, 0.85, long - 0.6], WHITE, {
        round: 0.2,
        narrow: [0.94, 0.95],
      });
      put(0, 1.42, long / 2 - 0.11, [wide - 0.6, 0.5, 0.08], kit.glass, { round: 0.03 });
      put(0, 2.12, 1.3, [0.3, 0.42, 0.3], LOG, { narrow: [1.7, 1.7] });
      put(0, 2.5, 1.3, [0.56, 0.3, 0.56], PINK, { round: 0.2, soft: true });
      put(0, 2.74, 1.3, [0.36, 0.24, 0.36], WHITE, { round: 0.15, soft: true });
      under(kit, put);
    },
  ],
];
/** The front of a truck, that pulls all the rest. */
function cab(kit: Kit, put: Put, paint: Rgb) {
  put(0, 0.5, -4.2, [TRUCK.wide - 0.15, 2.5, 2.4], paint, { round: 0.25, narrow: [0.94, 0.9] });
  put(0, 0.45, 5.35, [TRUCK.wide - 0.2, 0.18, 0.12], DARK);
  kit.wheels(put, TRUCK.wide / 2, 0.5, [-3.9, 2.9, 4.2]);
}
const TRUCKS: readonly (readonly [number, Model])[] = [
  [
    0.32,
    (kit, put, paint, other) => {
      const { wide, tall } = TRUCK;
      put(0, 0.85, 1.35, [wide, tall - 0.85, 8.3], paint, { round: 0.1 });
      put(0, 0.95, 5.5, [0.05, tall - 1.1, 0.04], DARK);
      cab(kit, put, other);
    },
  ],
  [
    // A container from a ship: ribs, and bars on its doors.
    0.2,
    (kit, put, paint, other) => {
      const { wide, tall } = TRUCK;
      put(0, 0.7, 1.35, [wide - 0.3, 0.2, 8.3], DARK);
      put(0, 0.9, 1.35, [wide - 0.06, tall - 1.05, 8.3], paint, { round: 0.02 });
      for (const y of [0.9, tall - 0.3]) {
        put(0, y, 5.46, [wide, 0.16, 0.12], paint, { round: 0.02, glow: 0.12 });
      }
      for (const x of [-0.75, -0.3, 0.3, 0.75]) {
        put(x, 1.05, 5.5, [0.07, tall - 1.35, 0.06], STEEL, { round: 0.02 });
      }
      for (let k = 0; k < 6; k++) {
        put(0, 0.95, -2.3 + k * 1.45, [wide, tall - 1.15, 0.2], paint, { round: 0.02 });
      }
      cab(kit, put, other);
    },
  ],
  [
    // Milk, or something that you should not drive into.
    0.17,
    (kit, put, paint) => {
      const { wide } = TRUCK;
      put(0, 0.7, 1.35, [wide - 0.3, 0.25, 8.3], DARK);
      put(0, 0.9, 1.35, [wide, 2.3, 8.2], STEEL, { round: 0.85, soft: true });
      for (const z of [-1.6, 1.35, 4.3]) {
        put(0, 0.88, z, [wide + 0.05, 2.34, 0.22], paint, { round: 0.85, soft: true });
      }
      put(0, 1.7, 5.45, [1, 0.8, 0.08], paint, { round: 0.04 });
      cab(kit, put, paint);
    },
  ],
  [
    // A bus: people sit in the light.
    0.19,
    (kit, put, paint) => {
      const { wide, long } = TRUCK;
      put(0, 0.4, 0, [wide, 1.2, long - 0.1], paint, { round: 0.15 });
      const lit = kit.night > 0.3;
      const window = lit ? kit.lamp : kit.glass;
      put(0, 1.6, 0, [wide - 0.06, 0.95, long - 0.2], window, {
        glow: lit ? 0.12 : 0,
        round: 0.05,
      });
      put(0, 2.5, 0, [wide, 0.4, long - 0.1], WHITE, { round: 0.15 });
      for (let k = 0; k < 7; k++) {
        put(0, 1.58, -5.2 + k * 1.73, [wide, 0.98, 0.22], paint, { round: 0.02 });
      }
      put(0, 1.6, long / 2 - 0.06, [wide, 0.2, 0.06], paint, { round: 0.02 });
      put(0, 2.52, long / 2 - 0.05, [1.3, 0.3, 0.08], AMBER, { glow: 0.9, round: 0.03 });
      put(0, 0.45, 5.4, [wide - 0.2, 0.18, 0.12], DARK);
      kit.wheels(put, wide / 2, 0.5, [-3.6, 3.2]);
    },
  ],
  [
    // Trees that were cut.
    0.12,
    (kit, put, paint) => {
      put(0, 0.7, 1.35, [TRUCK.wide - 0.2, 0.25, 8.3], DARK);
      for (const [x, y] of [
        ...[
          [-0.8, 0.95],
          [0, 0.95],
          [0.8, 0.95],
        ],
        ...[
          [-0.4, 1.68],
          [0.4, 1.68],
          [0, 2.4],
        ],
      ] as const) {
        put(x, y, 1.35, [0.76, 0.76, 8.1], BARK, { round: 0.25, soft: true });
        put(x, y + 0.1, 5.4, [0.56, 0.56, 0.1], LOG, { round: 0.2, soft: true });
      }
      for (const side of [-1, 1]) {
        for (const z of [-1.8, 1.4, 4.6]) put(side * 1.18, 0.8, z, [0.1, 1.5, 0.14], STEEL);
      }
      cab(kit, put, paint);
    },
  ],
];
const MODELS = { car: CARS, van: VANS, truck: TRUCKS };
/** Where the lights at the back are, and how big. */
const LIGHTS: Record<Kind, readonly [Rgb, readonly [number, number]]> = {
  car: [
    [CAR.wide / 2, 0.55, CAR.long / 2 - 0.03],
    [0.46, 0.17],
  ],
  van: [
    [VAN.wide / 2, 0.85, VAN.long / 2 - 0.01],
    [0.24, 0.42],
  ],
  truck: [
    [TRUCK.wide / 2, 0.62, 5.46],
    [0.42, 0.2],
  ],
};

/** Somebody in the traffic. `look` and `luck` are from 0 to 1: which colour, and which model. */
export function drawOther(
  kit: Kit,
  kind: Kind,
  [look, luck]: readonly [number, number],
  pose: Pose,
  signs: Signs = {},
) {
  const { wide, long, tall } = KINDS[kind];
  const put = kit.putter(pose, tall);
  const first = Math.floor(look * kit.paints.length);
  const paint = kit.paints[first] as Rgb;
  const other = kit.paints[(first + 2) % kit.paints.length] as Rgb;
  let left = luck;
  const model = MODELS[kind].find(([part]) => {
    left -= part;
    return left < 0;
  });
  (model ?? MODELS[kind][0])?.[1](kit, put, paint, other);
  kit.lights(put, pose, ...LIGHTS[kind], signs);
  kit.shadow(pose, wide, long);
}

export function drawPolice(kit: Kit, pose: Pose, time: number) {
  const { wide, long, tall } = CAR;
  const put = kit.putter(pose, tall);
  sedan(kit, put, WHITE);
  kit.lights(put, pose, ...LIGHTS.car);
  const first = Math.floor(time * 5) % 2 === 0;
  put(-0.32, 1.38, 0.2, [0.56, 0.16, 0.3], RED, { glow: first ? 3 : 0.1 });
  put(0.32, 1.38, 0.2, [0.56, 0.16, 0.3], BLUE, { glow: first ? 0.1 : 3 });
  put(0, 0.45, 0.2, [wide + 0.03, 0.3, 1.9], BLUE, { round: 0.04 });
  const at: Rgb = [pose.x + (first ? -0.4 : 0.4), 1.5, pose.z + 0.2];
  kit.spots.glow(at, 5, first ? RED : BLUE, 0.7);
  kit.shadow(pose, wide, long);
}

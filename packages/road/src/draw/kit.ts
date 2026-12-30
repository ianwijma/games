/** What everything on and along the road is made with: colours, and boxes that belong together. */
import { type Colour, light } from "@games/stage";
import { Boxes, Spots } from "./drawer";
import type { RoadLook } from "./look";

export type Rgb = readonly [number, number, number];
export const c = (colour: Colour): Rgb => light(colour);
/** Always the same number from 0 to 1 for the same place. */
export function hash(a: number, b = 0): number {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

export const RED = c("#ff3b30");
export const AMBER = c("#ffae2b");
export const BLUE = c("#3f7bff");
export const WHITE = c("#f4f1ea");
export const DARK = c("#16141a");
export const WOOD = c("#8a5a34");
export const BRASS = c("#d6a545");
export const CREAM = c("#f3e6c8");
export const GOLD = c("#ffd45a");
export const STEEL = c("#a9b0b8");

/** Where a car stands: beside the middle, in front of you (-z), above the road, and how it is turned. */
export interface Pose {
  x: number;
  z: number;
  y?: number;
  yaw?: number;
  pitch?: number;
  roll?: number;
}
export interface More {
  glow?: number;
  narrow?: readonly [number, number];
  round?: number;
  /** As round as it says in every street, also where everything else is a block. */
  soft?: boolean;
  /** Turned by itself, around the middle of its underside: around y, x and z. */
  turn?: Rgb;
}
/** Puts a box in a car: the middle of its underside, with the back of the car at +z. */
export type Put = (x: number, y: number, z: number, size: Rgb, colour: Rgb, more?: More) => void;
export interface Signs {
  /** Which light at the back blinks. */
  blink?: -1 | 0 | 1;
  brake?: boolean;
}

/** Row by row, as the graphics card turns a box: around z first, then x, then y. */
function matrix([yaw, pitch, roll]: Rgb): number[] {
  const [sy, cy] = [Math.sin(yaw), Math.cos(yaw)];
  const [sx, cx] = [Math.sin(pitch), Math.cos(pitch)];
  const [sz, cz] = [Math.sin(roll), Math.cos(roll)];
  return [
    ...[cy * cz + sy * sx * sz, sy * sx * cz - cy * sz, sy * cx],
    ...[cx * sz, cx * cz, -sx],
    ...[cy * sx * sz - sy * cz, sy * sz + cy * sx * cz, cy * cx],
  ];
}
/** One turn that is the same as `part` inside of something that is turned by `whole`. */
export function turned(whole: Rgb, part: Rgb): Rgb {
  const [a, b] = [matrix(whole), matrix(part)];
  const at = (row: number, column: number) =>
    [0, 1, 2].reduce((sum, k) => sum + (a[row * 3 + k] ?? 0) * (b[k * 3 + column] ?? 0), 0);
  const pitch = Math.asin(Math.max(-1, Math.min(1, -at(1, 2))));
  return [Math.atan2(at(0, 2), at(2, 2)), pitch, Math.atan2(at(1, 0), at(1, 1))];
}

export type Kit = ReturnType<typeof createKit>;
export function createKit(look: RoadLook) {
  const boxes = new Boxes();
  const spots = new Spots();
  const wheel = look.cars.wheel ? c(look.cars.wheel) : null;
  const { night } = look;
  const kit = {
    ...{ look, boxes, spots, night, wheel, lamp: c(look.lamp) },
    ...{ glass: c(look.cars.glass), tyre: c(look.cars.tyre) },
    paints: look.cars.paints.map(c),

    /** From a place in a car to a place on the road. It turns around its middle and not its wheels. */
    placer({ x, z, y = 0, yaw = 0, pitch = 0, roll = 0 }: Pose, tall: number) {
      const [s, co] = [Math.sin(yaw), Math.cos(yaw)];
      const [sp, cp] = [Math.sin(pitch), Math.cos(pitch)];
      const [sr, cr] = [Math.sin(roll), Math.cos(roll)];
      const mid = tall * 0.4;
      return (px: number, py: number, pz: number): Rgb => {
        const [ax, ay] = [px * cr - (py - mid) * sr, px * sr + (py - mid) * cr];
        const [by, bz] = [ay * cp - pz * sp, ay * sp + pz * cp];
        return [x + ax * co + bz * s, y + mid + by, z - ax * s + bz * co];
      };
    },
    /** For all boxes of one car: they turn together. */
    putter(pose: Pose, tall: number): Put {
      const place = kit.placer(pose, tall);
      const whole: Rgb = [pose.yaw ?? 0, pose.pitch ?? 0, pose.roll ?? 0];
      return (px, py, pz, size, colour, more = {}) => {
        const { turn, soft, round = 0.12, glow, narrow } = more;
        boxes.add(
          place(px, py, pz),
          size,
          colour,
          { glow, narrow, round: round * (soft ? 1 : look.round) },
          turn ? turned(whole, turn) : whole,
        );
      };
    },
    wheels(put: Put, half: number, r: number, places: readonly number[], hub = wheel) {
      for (const side of [-1, 1]) {
        for (const at of places) {
          put(side * (half - 0.1), 0, at, [0.3, r * 2, r * 2], kit.tyre, { round: hub ? r : 0.1 });
          if (hub) put(side * (half + 0.03), r * 0.5, at, [0.1, r, r], hub, { round: r * 0.5 });
        }
      }
    },
    /** The two lights at the back: how far aside, how high and how far back, and how big. */
    lights(
      put: Put,
      pose: Pose,
      [half, y, back]: Rgb,
      [w, h]: readonly [number, number],
      { blink = 0, brake = false }: Signs = {},
    ) {
      for (const side of [-1, 1] as const) {
        const on = blink === side;
        const colour = on ? AMBER : RED;
        const glow = on ? 2.4 : brake ? 1.7 : 0.27 + 0.55 * night;
        put(side * (half - w / 2 - 0.08), y, back, [w, h, 0.1], colour, { glow, round: 0.03 });
        if (on) {
          // Around the corner too, so somebody beside it sees it.
          put(side * (half + 0.02), y + 0.05, back - 0.5, [0.12, h + 0.1, 0.5], AMBER, { glow });
        }
        // Far away a car is only a few dots. Its lights stay as big for the eye, so you see which lane it is in.
        const away = Math.max(0, -pose.z);
        if (night > 0.3 || on || away > 35) {
          const at: Rgb = [
            pose.x + side * (half - 0.25),
            (pose.y ?? 0) + y + h / 2,
            pose.z + back + 0.12,
          ];
          const size = Math.max(on ? 2.6 : 1.1, away * (on ? 0.034 : 0.022));
          const much = on ? 0.9 : 0.35 * Math.max(night, 0.6) + Math.min(0.5, away * 0.005);
          // Light on a light sky is nothing: by day it covers what is behind it.
          spots.glow(at, size, colour, much, much * (1 - night) * 0.9);
        }
      }
    },
    shadow({ x, z, y = 0 }: Pose, wide: number, long: number) {
      spots.shadow(x, z, wide * 1.35, long * 1.18, 0.62 * Math.max(0, 1 - y / 3));
    },
  };
  return kit;
}

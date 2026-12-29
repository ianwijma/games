/**
 * Puts a moment of a drive on the road: the cars, what stands along it, and what a crash leaves. It only
 * fills lists of boxes and spots. Everything along the road follows from how far you are, so nothing has to
 * be remembered.
 */
import { type Colour, light } from "@games/stage";
import { EDGE, KINDS, type Kind, LANE, STREAM } from "../course";
import { type Drive, MINE } from "../drive";
import { Boxes, type Frame, Spots } from "./drawer";
import type { CarLook, RoadLook } from "./look";
import { LAMP } from "./shaders";
import type { Show } from "./show";

type Rgb = readonly [number, number, number];
/** Always the same number from 0 to 1 for the same place. */
export function hash(a: number, b = 0): number {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
}
/** Where a car stands: beside the middle, in front of you (-z), above the road, and how it is turned. */
interface Pose {
  x: number;
  z: number;
  y?: number;
  yaw?: number;
  pitch?: number;
  roll?: number;
}
/** Puts a box in a car: the middle of its underside, with the back of the car at +z. */
type Put = (x: number, y: number, z: number, size: Rgb, colour: Rgb, more?: More) => void;
type More = NonNullable<Parameters<Boxes["add"]>[3]>;

/** Metres that the front of what stands along the road has to be behind the camera before it goes. */
const BEHIND = 2;
/** Metres between two arches over the road. */
const ARCH = 480;

const c = (colour: Colour): Rgb => light(colour);
const RED = c("#ff3b30");
const AMBER = c("#ffae2b");
const BLUE = c("#3f7bff");
const WHITE = c("#f4f1ea");
const DARK = c("#16141a");
const WOOD = c("#8a5a34");
const BRASS = c("#d6a545");
const CREAM = c("#f3e6c8");
const GOLD = c("#ffd45a");
const STEEL = c("#a9b0b8");
const LEAF = c("#4f9a46");
const LEAF_DARK = c("#3c7f3f");
const TRUNK = c("#7a5236");
const SIGN = c("#1f6f58");
const CHIPS = (["#b8352c", "#20508a", "#e9dcc0", "#2b2320", "#d08a2a"] as const).map(c);
const NEON = (["#4ff0b8", "#ff6f91", "#ffd36b", "#6fb7ff"] as const).map(c);

export interface Scene {
  /** The car that you drive. */
  own: CarLook;
  /** Where your best run ended, in metres from the start. Null: no line. */
  best: number | null;
  /** One picture. `ahead`: seconds since the last step, so it glides on every screen. */
  fill(drive: Drive, show: Show, ahead: number): Frame;
  /** Only your car on an empty road, from the side of its back: for a picture of it. */
  portrait(): Frame;
}

export function createScene(look: RoadLook, own: CarLook): Scene {
  const boxes = new Boxes();
  const spots = new Spots();
  const paints = look.cars.paints.map(c);
  const walls = (look.walls ?? ["#777777"]).map(c);
  const [glass, tyre] = [c(look.cars.glass), c(look.cars.tyre)];
  const wheel = look.cars.wheel ? c(look.cars.wheel) : null;
  const lamp = c(look.lamp);
  const night = look.night;

  /** For all boxes of one car: they turn together, around the middle of it and not around its wheels. */
  function putter(pose: Pose, tall: number): Put {
    const { x, z, y = 0, yaw = 0, pitch = 0, roll = 0 } = pose;
    const [s, co] = [Math.sin(yaw), Math.cos(yaw)];
    const [sp, cp] = [Math.sin(pitch), Math.cos(pitch)];
    const [sr, cr] = [Math.sin(roll), Math.cos(roll)];
    const mid = tall * 0.4;
    return (px, py, pz, size, colour, more = {}) => {
      const [ax, ay] = [px * cr - (py - mid) * sr, px * sr + (py - mid) * cr];
      const [by, bz] = [ay * cp - pz * sp, ay * sp + pz * cp];
      const at: Rgb = [x + ax * co + bz * s, y + mid + by, z - ax * s + bz * co];
      boxes.add(at, size, colour, { ...more, round: (more.round ?? 0.12) * look.round }, [
        ...[yaw, pitch, roll],
      ] as unknown as Rgb);
    };
  }
  const wheels = (put: Put, half: number, r: number, places: readonly number[], hub = wheel) => {
    for (const side of [-1, 1]) {
      for (const at of places) {
        put(side * (half - 0.1), 0, at, [0.3, r * 2, r * 2], tyre, { round: hub ? r : 0.1 });
        if (hub) put(side * (half + 0.03), r * 0.5, at, [0.1, r, r], hub, { round: r * 0.5 });
      }
    }
  };
  /** The two lights at the back. `blink`: which side, `brake`: brighter. */
  const lights = (
    put: Put,
    pose: Pose,
    [half, y, back]: Rgb,
    [w, h]: readonly [number, number],
    { blink = 0, brake = false }: { blink?: -1 | 0 | 1; brake?: boolean } = {},
  ) => {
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
        const at: Rgb = [pose.x + side * (half - 0.25), (pose.y ?? 0) + y + h / 2, pose.z + back];
        const size = Math.max(on ? 2.6 : 1.1, away * (on ? 0.034 : 0.022));
        const much = on ? 0.9 : 0.35 * Math.max(night, 0.6) + Math.min(0.5, away * 0.005);
        spots.glow([at[0], at[1], at[2] + 0.12], size, colour, much);
      }
    }
  };
  const shadow = ({ x, z, y = 0 }: Pose, wide: number, long: number) =>
    spots.shadow(x, z, wide * 1.35, long * 1.18, 0.62 * Math.max(0, 1 - y / 3));

  /** Somebody in the traffic. */
  function other(
    kind: Kind,
    paint: Rgb,
    pose: Pose,
    signs: { blink?: -1 | 0 | 1; brake?: boolean } = {},
  ) {
    const { wide, long, tall } = KINDS[kind];
    const put = putter(pose, tall);
    if (kind === "truck") {
      const cab = paints[(Math.floor(paint[0] * 97) + 1) % paints.length] as Rgb;
      put(0, 0.85, 1.35, [wide, tall - 0.85, 8.3], paint, { round: 0.1 });
      put(0, 0.5, -4.2, [wide - 0.15, 2.5, 2.4], cab, { round: 0.25, narrow: [0.94, 0.9] });
      put(0, 0.95, 5.5, [0.05, tall - 1.1, 0.04], DARK);
      put(0, 0.45, 5.35, [wide - 0.2, 0.18, 0.12], DARK);
      lights(put, pose, [wide / 2, 0.62, 5.46], [0.42, 0.2], signs);
      wheels(put, wide / 2, 0.5, [-3.9, 2.9, 4.2]);
    } else if (kind === "van") {
      put(0, 0.35, 0, [wide, 1.15, long], paint, { round: 0.2 });
      put(0, 1.4, 0.25, [wide - 0.04, 0.85, long - 0.9], paint, {
        ...{ round: 0.2, narrow: [0.9, 0.95] },
      });
      put(0, 1.42, long / 2 - 0.2, [wide - 0.5, 0.58, 0.08], glass, { round: 0.03 });
      put(0, 0.32, long / 2 - 0.02, [wide - 0.1, 0.2, 0.12], DARK);
      lights(put, pose, [wide / 2, 0.85, long / 2 - 0.01], [0.24, 0.42], signs);
      wheels(put, wide / 2, 0.36, [-1.75, 1.75]);
    } else {
      sedan(put, paint, wide, long);
      lights(put, pose, [wide / 2, 0.55, long / 2 - 0.03], [0.46, 0.17], signs);
    }
    shadow(pose, wide, long);
  }
  function sedan(put: Put, paint: Rgb, wide: number, long: number) {
    put(0, 0.27, 0, [wide, 0.6, long], paint, { round: 0.2, narrow: [0.94, 0.97] });
    put(0, 0.84, 0.25, [wide - 0.2, 0.5, 2.4], glass, { round: 0.12, narrow: [0.8, 0.66] });
    put(0, 1.3, 0.25, [(wide - 0.2) * 0.82, 0.09, 1.55], paint, { round: 0.05 });
    put(0, 0.27, long / 2 - 0.02, [wide - 0.3, 0.17, 0.1], DARK);
    wheels(put, wide / 2, 0.33, [-1.35, 1.35]);
  }
  function police(pose: Pose, time: number) {
    const { wide, long, tall } = KINDS.car;
    const put = putter(pose, tall);
    sedan(put, WHITE, wide, long);
    lights(put, pose, [wide / 2, 0.55, long / 2 - 0.03], [0.46, 0.17]);
    const first = Math.floor(time * 5) % 2 === 0;
    put(-0.32, 1.38, 0.2, [0.56, 0.16, 0.3], RED, { glow: first ? 3 : 0.1 });
    put(0.32, 1.38, 0.2, [0.56, 0.16, 0.3], BLUE, { glow: first ? 0.1 : 3 });
    put(0, 0.45, 0.2, [wide + 0.03, 0.3, 1.9], BLUE, { round: 0.04 });
    const at: Rgb = [pose.x + (first ? -0.4 : 0.4), 1.5, pose.z + 0.2];
    spots.glow(at, 5, first ? RED : BLUE, 0.7);
    shadow(pose, wide, long);
  }

  /** The one that you drive. All of them are as big for the rules, and low: you have to see over it. */
  function yours(car: CarLook, pose: Pose, time: number, brake: boolean) {
    const { wide, long, tall } = MINE;
    const [half, back] = [wide / 2, long / 2];
    const [paint, second] = [c(car.paint), c(car.second)];
    // A bit of light of its own, so you find it back in the dark too.
    const own = 0.16 * night;
    const box = putter(pose, tall);
    const put: Put = (x, y, z, size, colour, more = {}) =>
      box(x, y, z, size, colour, { glow: own, ...more });
    const glow = own + (car.shines ? 0.35 : 0);
    const bumper = () => put(0, 0.27, back - 0.02, [wide - 0.3, 0.17, 0.1], DARK);
    if (car.body === "pickup") {
      put(0, 0.32, 0, [wide, 0.42, long], paint, { round: 0.12 });
      put(0, 0.74, -0.75, [wide - 0.1, 0.52, 1.5], glass, { round: 0.1, narrow: [0.86, 0.74] });
      put(0, 1.22, -0.75, [wide - 0.34, 0.08, 1.05], paint, { round: 0.04 });
      for (const side of [-1, 1]) {
        put(side * (half - 0.07), 0.72, 1.1, [0.14, 0.28, 2.05], paint, { round: 0.04 });
      }
      put(0, 0.72, back - 0.07, [wide, 0.28, 0.12], second, { round: 0.04 });
      put(0, 0.72, 1.05, [wide - 0.3, 0.03, 1.9], DARK);
      put(-0.3, 0.75, 0.75, [0.72, 0.42, 0.72], WOOD, { round: 0.04 });
      put(0.42, 0.75, 1.35, [0.6, 0.3, 0.6], WOOD, { round: 0.04 });
      bumper();
      wheels(put, half, 0.38, [-1.35, 1.35]);
    } else if (car.body === "oldtimer") {
      put(0, 0.36, -0.1, [wide - 0.5, 0.5, long - 0.5], paint, { round: 0.2 });
      put(0, 0.84, 0.35, [wide - 0.42, 0.44, 1.8], paint, { round: 0.18, narrow: [0.86, 0.84] });
      put(0, 0.94, 1.16, [0.86, 0.22, 0.2], glass, { round: 0.05 });
      for (const side of [-1, 1]) {
        // Round mudguards, with a board to step on between them.
        for (const at of [-1.35, 1.35]) {
          put(side * (half - 0.2), 0.42, at, [0.4, 0.36, 1.05], second, { round: 0.18 });
        }
        put(side * (half - 0.2), 0.3, 0, [0.34, 0.07, 1.7], second);
      }
      put(0, 0.42, back - 0.12, [0.66, 0.66, 0.2], tyre, { round: 0.3 });
      put(0, 0.6, back - 0.03, [0.3, 0.3, 0.12], STEEL, { round: 0.15 });
      put(0, 0.28, back + 0.02, [wide - 0.2, 0.09, 0.08], STEEL);
      wheels(put, half, 0.37, [-1.35, 1.35], STEEL);
    } else if (car.body === "buggy") {
      put(0, 0.42, 0, [1.05, 0.3, 3.2], paint, { round: 0.12, narrow: [0.86, 0.9] });
      put(0, 0.72, 1.1, [0.62, 0.36, 0.62], STEEL, { round: 0.06 });
      for (const side of [-1, 1]) {
        put(side * 0.5, 0.7, 0.62, [0.08, 0.6, 0.08], second);
        put(side * 0.5, 0.7, -0.55, [0.08, 0.5, 0.08], second);
        put(side * 0.5, 1.22, 0.05, [0.08, 0.08, 1.25], second);
        put(side * 0.24, 0.7, 0.2, [0.36, 0.42, 0.14], DARK, { round: 0.05 });
      }
      put(0, 1.22, 0.62, [1.08, 0.08, 0.08], second);
      // A little flag that waves.
      put(-0.46, 0.7, 1.35, [0.04, 1.15, 0.04], STEEL);
      const wave = Math.sin(time * 19) * 0.05;
      put(-0.46 + wave, 1.62, 1.6, [0.05, 0.22, 0.44], second, { round: 0.02 });
      wheels(put, half, 0.46, [-1.3, 1.3], second);
    } else if (car.body === "racer") {
      put(0, 0.24, 0, [0.78, 0.42, long], paint, { round: 0.18, narrow: [0.7, 0.92] });
      put(0, 0.2, 0.55, [1.35, 0.32, 1.5], paint, { round: 0.14, narrow: [0.8, 0.8] });
      put(0, 0.62, 0.85, [0.3, 0.42, 1], second, { round: 0.1, narrow: [0.7, 0.6] });
      put(0, 0.62, 0.02, [0.36, 0.34, 0.38], WHITE, { round: 0.16 });
      put(0, 0.24, -back + 0.12, [1.6, 0.07, 0.42], second);
      for (const side of [-1, 1]) put(side * 0.7, 0.5, back - 0.2, [0.06, 0.5, 0.5], second);
      put(0, 0.94, back - 0.2, [1.46, 0.07, 0.46], second);
      put(0, 0.3, back + 0.02, [0.22, 0.24, 0.08], RED, { glow: brake ? 1.7 : 0.7 });
      wheels(put, half, 0.36, [-1.45, 1.4], second);
    } else if (car.body === "toy") {
      put(0, 0.26, 0, [wide - 0.14, 0.58, long - 0.3], paint, { round: 0.28 });
      put(0, 0.8, 0.1, [wide - 0.5, 0.42, 1.9], second, { round: 0.2, narrow: [0.86, 0.8] });
      put(0, 0.9, 1.02, [0.8, 0.2, 0.14], glass, { round: 0.05 });
      // The key that winds it up. It turns, and quicker after a near miss.
      const [s, co] = [Math.sin(time * 5), Math.cos(time * 5)];
      put(0, 0.52, back - 0.1, [0.12, 0.12, 0.5], STEEL, { round: 0.05 });
      for (const side of [-1, 1]) {
        const at = side * 0.27;
        put(at * co, 0.42 + at * s, back + 0.12, [0.34, 0.34, 0.1], BRASS, { round: 0.16 });
      }
      wheels(put, half, 0.36, [-1.25, 1.25], GOLD);
    } else {
      put(0, 0.22, 0, [wide, 0.5, long], paint, { round: 0.2, narrow: [0.94, 0.97], glow });
      put(0, 0.7, 0.25, [wide - 0.2, 0.48, 2.1], glass, { round: 0.12, narrow: [0.8, 0.66] });
      put(0, 1.14, 0.25, [(wide - 0.2) * 0.82, 0.09, 1.4], paint, { round: 0.05, glow });
      bumper();
      wheels(put, half, 0.33, [-1.35, 1.35]);
      if (car.body === "taxi") {
        put(0, 1.23, 0.1, [0.72, 0.22, 0.28], second, { glow: 1.3, round: 0.04 });
        // Checkers along both sides and over the back.
        for (let k = 0; k < 8; k++) {
          const square = k % 2 ? DARK : WHITE;
          for (const side of [-1, 1]) {
            put(side * (half - 0.01), 0.46, -1.4 + k * 0.4, [0.06, 0.14, 0.4], square, {
              round: 0,
            });
          }
          put(-0.77 + k * 0.22, 0.73, back - 0.32, [0.22, 0.03, 0.36], square, { round: 0 });
        }
      } else {
        for (const side of [-1, 1]) put(side * 0.55, 0.7, 1.95, [0.08, 0.24, 0.2], DARK);
        put(0, 0.92, 1.98, [wide - 0.05, 0.07, 0.42], paint, { round: 0.03, glow });
        put(0, 0.72, -1.2, [0.34, 0.02, 1.7], second, { round: 0 });
        put(0, 1.22, 0.25, [0.3, 0.03, 1.36], second, { round: 0 });
      }
    }
    if (car.body !== "racer") {
      const small = car.body === "buggy";
      const place: Rgb = small
        ? [0.62, 0.52, 1.6]
        : [half, car.body === "pickup" ? 0.46 : 0.47, back - 0.03];
      lights(put, pose, place, small ? [0.22, 0.16] : [0.44, 0.17], { brake });
    }
    shadow(pose, wide, long);
  }

  /** What stands along the road, from behind the camera to where the fog is. */
  function side(far: number, eye: number) {
    if (look.side === "none") return;
    const to = look.fog.far * 0.98;
    /**
     * Every place `step` metres apart, with its own number. `long`: so many metres it lies ahead of that
     * place. It only goes when all of it is behind the camera.
     */
    const each = (step: number, long: number, put: (z: number, k: number) => void) => {
      for (let k = Math.ceil((far - eye - BEHIND - long) / step); k * step < far + to; k++) {
        put(far - k * step, k);
      }
    };
    const edge = EDGE + 1.1;
    if (look.side === "table") {
      // A rail of wood, and what lies on a table.
      each(16, 16, (z) => {
        for (const s of [-1, 1]) {
          boxes.add([s * edge, 0, z - 8], [0.35, 0.45, 16], WOOD, { round: 0.1 });
        }
      });
      each(16, 3, (z, k) => {
        const s = k % 2 ? 1 : -1;
        lying(s, s * (EDGE + 4.4 + hash(k) * 1.6), z, k);
      });
    } else {
      // A rail and posts: they come by many times in a second, close to the eye.
      each(24, 24, (z) => {
        for (const s of [-1, 1]) {
          boxes.add([s * edge, 0.45, z - 12], [0.1, 0.3, 24], STEEL, { round: 0.04 });
        }
      });
      each(12, 1, (z) => {
        for (const s of [-1, 1]) {
          boxes.add([s * (edge + 0.08), 0, z], [0.14, 0.85, 0.14], STEEL);
          const at: Rgb = [s * (edge - 0.06), 0.62, z + 0.05];
          boxes.add(at, [0.06, 0.14, 0.12], s < 0 ? WHITE : RED, { glow: 0.3 + night });
        }
      });
    }
    // The middle of a pool of light is halfway between two of these.
    each(LAMP, LAMP / 2 + 1, (place, k) => {
      const z = place - LAMP / 2;
      const s = k % 2 ? 1 : -1;
      const pole = look.side === "table" ? BRASS : STEEL;
      const x = s * (edge + 0.8);
      const glow = 0.3 + night * 1.6;
      boxes.add([x, 0, z], [0.2, 7.4, 0.2], pole, { round: 0.08 });
      boxes.add([x - s * 1.5, 7.3, z], [3.2, 0.16, 0.2], pole, { round: 0.06 });
      boxes.add([x - s * 2.8, 7.1, z], [1.1, 0.18, 0.4], lamp, { glow, round: 0.06 });
      if (night > 0.3) spots.glow([x - s * 2.8, 7.1, z], 5, lamp, 0.55 * night);
    });
    each(ARCH, 1, (z, k) => {
      if (k <= 0) return;
      const wood = look.side === "table";
      for (const s of [-1, 1]) {
        boxes.add([s * (edge + 1), 0, z], [0.5, 8.2, 0.5], wood ? WOOD : STEEL, { round: 0.1 });
      }
      boxes.add([0, 7.6, z], [edge * 2 + 2.4, 0.6, 0.7], wood ? WOOD : STEEL, { round: 0.1 });
      boxes.add([0, 6.2, z + 0.3], [6.4, 1.5, 0.2], wood ? CREAM : SIGN, {
        round: 0.1,
        glow: 0.25,
      });
    });
    if (look.side === "city") {
      each(17, 17, (z, k) => {
        for (const s of [-1, 1]) {
          const h = 13 + hash(k, s) * 30;
          const wall = walls[Math.floor(hash(k, s * 3) * walls.length)] as Rgb;
          const lit = 0.22 + hash(k, s * 5) * 0.3;
          boxes.add([s * (EDGE + 11.5), 0, z - 8.5], [11, h, 16.6], wall, { glow: -lit });
          if (hash(k, s * 7) > 0.45) continue;
          const neon = NEON[Math.floor(hash(k, s * 9) * NEON.length)] as Rgb;
          const y = 4.6 + hash(k, s * 11) * 3;
          boxes.add([s * (EDGE + 4.9), y, z - 5], [1.9, 2.8, 0.3], neon, { glow: 1.1 });
          spots.glow([s * (EDGE + 4.9), y + 1.4, z - 4.6], 6, neon, 0.32);
        }
      });
    } else if (look.side === "trees") {
      each(9, 4, (z, k) => {
        for (const s of [-1, 1]) {
          if (hash(k, s) > 0.72) continue;
          const x = s * (EDGE + 4.5 + hash(k, s * 2) * 13);
          const h = 3.6 + hash(k, s * 3) * 3.4;
          const [wide, top] = [h * 0.62, h * 0.42];
          boxes.add([x, 0, z], [0.45, h * 0.5, 0.45], TRUNK, { round: 0.12 });
          boxes.add([x, h * 0.35, z], [wide, wide, wide], LEAF_DARK, { round: h * 0.2 });
          boxes.add([x + 0.3, h * 0.68, z + 0.2], [top, top, top], LEAF, { round: h * 0.15 });
        }
      });
      each(90, 40, (z, k) => {
        for (const s of [-1, 1]) {
          const wide = 60 + hash(k, s) * 60;
          const at: Rgb = [s * (EDGE + 50 + wide / 2), -8, z];
          const size: Rgb = [wide, 14 + hash(k, s * 4) * 16, 80];
          boxes.add(at, size, LEAF_DARK, { round: 7, narrow: [0.5, 0.6] });
        }
      });
    }
  }
  /** Chips, a die or a card beside the road. */
  function lying(s: number, x: number, z: number, k: number) {
    const what = hash(k, 2);
    if (what < 0.5) {
      const high = 3 + Math.floor(hash(k, 3) * 9);
      const colour = Math.floor(hash(k, 4) * CHIPS.length);
      for (let n = 0; n < high; n++) {
        const other = hash(k, 9 + n) < 0.78 ? colour : Math.floor(hash(k, 40 + n) * CHIPS.length);
        const at: Rgb = [x + (hash(k, n) - 0.5) * 0.25, n * 0.62, z];
        boxes.add(at, [4.2, 0.58, 4.2], CHIPS[other] as Rgb, { round: 0.28 });
      }
    } else if (what < 0.78) {
      const [size, yaw] = [3.4, hash(k, 5) * 1.5];
      const red = hash(k, 6) < 0.5;
      const die = red ? (CHIPS[0] as Rgb) : CREAM;
      boxes.add([x, 0, z], [size, size, size], die, { round: 0.5 }, [yaw, 0, 0]);
      for (const dx of [-0.8, 0.8]) {
        for (const dy of [-0.8, 0.8]) {
          const px = x + dx * Math.cos(yaw) + (size / 2) * Math.sin(yaw);
          const pz = z - dx * Math.sin(yaw) + (size / 2) * Math.cos(yaw);
          const at: Rgb = [px, size / 2 + dy - 0.35, pz];
          boxes.add(at, [0.7, 0.7, 0.12], red ? CREAM : DARK, { round: 0.3 }, [yaw, 0, 0]);
        }
      }
    } else {
      // A card that leans back, with a diamond on it and one in two corners.
      const [yaw, lean] = [s * -0.35, -0.14];
      boxes.add([x, 0, z], [5, 7, 0.14], CREAM, { round: 0.06 }, [yaw, lean, 0]);
      const ink = hash(k, 7) < 0.5 ? (CHIPS[0] as Rgb) : DARK;
      for (const [dx, dy, size] of [
        [0, 2.6, 1.9],
        [-1.8, 5.5, 0.62],
        [1.8, 0.7, 0.62],
      ] as const) {
        const out = dy * Math.sin(lean) + 0.13;
        const px = x + dx * Math.cos(yaw) + out * Math.sin(yaw);
        const pz = z - dx * Math.sin(yaw) + out * Math.cos(yaw);
        boxes.add([px, dy, pz], [size, size, 0.1], ink, { round: 0.05 }, [yaw, lean, 0.785]);
      }
    }
  }
  /** Checkers over the road and an arch of gold: so far you ever came. */
  function finish(z: number) {
    const size = (LANE * 4) / 16;
    for (let k = 0; k < 16; k++) {
      for (const row of [0, 1]) {
        const square = (k + row) % 2 ? DARK : WHITE;
        boxes.add([-EDGE + (k + 0.5) * size, 0, z + row * 1.6], [size, 0.03, 1.6], square, {
          ...{ glow: 0.25 },
        });
      }
    }
    for (const s of [-1, 1]) {
      const x = s * (EDGE + 0.75);
      boxes.add([x, 0, z], [0.45, 5.6, 0.45], GOLD, { glow: 0.5, round: 0.1 });
      spots.glow([x, 5.4, z], 6, GOLD, 0.6);
    }
    const n = 14;
    const wide = (EDGE * 2 + 1.5) / n;
    for (let k = 0; k < n; k++) {
      for (const row of [0, 1]) {
        const square = (k + row) % 2 ? DARK : GOLD;
        const at: Rgb = [-EDGE - 0.75 + (k + 0.5) * wide, 4.6 + row * 0.55, z];
        boxes.add(at, [wide, 0.55, 0.3], square, { glow: 0.45 });
      }
    }
  }

  const scene: Scene = {
    own,
    best: null,
    fill(drive, show, ahead) {
      boxes.clear();
      spots.clear();
      const { wreck } = show;
      const more = drive.over ? 0 : ahead;
      const far = drive.far + drive.speed * more + show.after;
      const u = drive.u + (drive.speed - STREAM) * more + show.after;
      const x = drive.x + drive.vx * more;
      for (const v of drive.traffic) {
        const z = u - v.at;
        if (z - KINDS[v.kind].long / 2 > show.eye.z + BEHIND || z < -look.fog.far) continue;
        const paint = paints[Math.floor(v.look * paints.length)] as Rgb;
        if (wreck?.id === v.id) {
          const { push, side } = wreck;
          const pose = { x: v.x + push * side * 0.5, z: z - push * 5, yaw: push * side * -0.35 };
          other(v.kind, paint, pose, { brake: true });
          continue;
        }
        const on = v.blinks >= 0 && v.lane !== v.to && Math.floor(v.blinks * 6) % 2 === 0;
        other(v.kind, paint, { x: v.x, z }, { blink: on ? (v.to > v.lane ? 1 : -1) : 0 });
      }
      if (wreck) {
        const { y, yaw, pitch, roll } = wreck;
        yours(scene.own, { x: x + wreck.x, z: 0, y, yaw, pitch, roll }, show.time, true);
      } else {
        const lean = Math.max(-1, Math.min(1, drive.vx / 20));
        const pose = { x, z: 0, yaw: -lean * 0.2, roll: lean * 0.09, pitch: show.squat };
        yours(scene.own, pose, show.time, false);
      }
      if (show.police < 0.98) {
        const pose = { x: show.policeX, z: 5.6 + show.police * 28, yaw: -show.policeV * 0.02 };
        police(pose, show.time);
      }
      const mine = c(scene.own.paint);
      for (const p of show.bits) {
        const at: Rgb = [p.x, p.y, p.z];
        if (p.spark) {
          spots.glow(at, 0.7 * p.left + 0.15, AMBER, 1.6 * Math.min(1, p.left * 3));
        } else {
          const size: Rgb = [p.size, p.size * 0.5, p.size * 0.8];
          const turn: Rgb = [p.turn, p.turn * 1.3, 0];
          boxes.add(at, size, p.paint ? mine : DARK, { round: 0.03 }, turn);
        }
      }
      for (const s of show.streaks) spots.streak([s.x, s.y, s.z], 0.07, s.long, WHITE, s.much);
      if (scene.best !== null) {
        const z = far - scene.best;
        if (z < show.eye.z + BEHIND + 4 && z > -look.fog.far) finish(z);
      }
      side(far, show.eye.z);
      return { boxes, spots, eye: show.eye, far, mine: x };
    },
    portrait() {
      boxes.clear();
      spots.clear();
      // Between two lines of the road, where the light of a lamp is.
      yours(scene.own, { x: LANE / 2, z: 0, yaw: 0.62 }, 0.4, false);
      const eye = { x: LANE / 2, y: 2.35, z: 6.6, down: 0.27, roll: 0, wide: 0.66 };
      return { boxes, spots, eye, far: LAMP / 2 + 4, mine: LANE / 2 };
    },
  };
  return scene;
}

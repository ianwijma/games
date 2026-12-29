/**
 * Puts a moment of a drive on the road: the cars, what stands along it, and what a crash leaves. It only
 * fills lists of boxes and spots. Everything along the road follows from how far you are, so nothing has to
 * be remembered.
 */
import { type Colour, light } from "@games/stage";
import { EDGE, KINDS, type Kind, STREAM } from "../course";
import { type Drive, MINE } from "../drive";
import { Boxes, type Frame, Spots } from "./drawer";
import type { RoadLook } from "./look";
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

export function createScene(look: RoadLook) {
  const boxes = new Boxes();
  const spots = new Spots();
  const c = (colour: Colour): Rgb => light(colour);
  const paints = look.cars.paints.map(c);
  const walls = (look.walls ?? ["#777777"]).map(c);
  const [mine, glass, tyre] = [c(look.cars.mine), c(look.cars.glass), c(look.cars.tyre)];
  const wheel = look.cars.wheel ? c(look.cars.wheel) : null;
  const lamp = c(look.lamp);
  const [red, amber, blue, white, dark] = [
    ...[c("#ff3b30"), c("#ffae2b"), c("#3f7bff"), c("#f4f1ea"), c("#16141a")],
  ] as [Rgb, Rgb, Rgb, Rgb, Rgb];
  const [wood, brass, cream] = [c("#8a5a34"), c("#d6a545"), c("#f3e6c8")];
  const chips = (["#b8352c", "#20508a", "#e9dcc0", "#2b2320", "#d08a2a"] as const).map(c);
  const [leaf, leafDark, trunk, steel] = [c("#4f9a46"), c("#3c7f3f"), c("#7a5236"), c("#a9b0b8")];

  /** Boxes of one car, turned together. `z` in the car runs to its back. */
  function car(
    kind: Kind,
    paint: Rgb,
    pose: Pose,
    more: { own?: boolean; police?: number; blink?: -1 | 0 | 1; brake?: boolean } = {},
  ) {
    const { x, z, y = 0, yaw = 0, pitch = 0, roll = 0 } = pose;
    const [s, co, sp, cp, sr, cr] = [
      Math.sin(yaw),
      Math.cos(yaw),
      Math.sin(pitch),
      Math.cos(pitch),
      Math.sin(roll),
      Math.cos(roll),
    ];
    const size = more.own ? MINE : KINDS[kind];
    // Around the middle of the car, not around its wheels.
    const mid = size.tall * 0.4;
    const put = (
      px: number,
      py: number,
      pz: number,
      sizes: Rgb,
      colour: Rgb,
      extra: Parameters<Boxes["add"]>[3] = {},
    ) => {
      const [ax, ay] = [px * cr - (py - mid) * sr, px * sr + (py - mid) * cr];
      const [by, bz] = [ay * cp - pz * sp, ay * sp + pz * cp];
      const round = (extra.round ?? 0.12) * look.round;
      boxes.add(
        [x + ax * co + bz * s, y + mid + by, z - ax * s + bz * co],
        sizes,
        colour,
        { ...extra, round },
        [yaw, pitch, roll],
      );
    };
    const { wide, long } = size;
    const night = 0.5 + look.night;
    const lights = (py: number, w: number, h: number, back: number) => {
      const on = more.brake ? 1.7 : 0.55 * night;
      for (const side of [-1, 1] as const) {
        const blinks = more.blink === side;
        put(side * (wide / 2 - w / 2 - 0.08), py, back, [w, h, 0.1], blinks ? amber : red, {
          glow: blinks ? 2.4 : on,
          round: 0.03,
        });
        if (blinks)
          put(side * (wide / 2 + 0.02), py + 0.05, back - 0.5, [0.12, h + 0.1, 0.5], amber, {
            glow: 2.4,
            round: 0.03,
          });
        if (look.night > 0.3 || blinks)
          spots.glow(
            [x + side * (wide / 2 - 0.25), y + py + h / 2, z + back + 0.12],
            blinks ? 2.6 : 1.1,
            blinks ? amber : red,
            blinks ? 0.8 : 0.35 * look.night,
          );
      }
    };
    const wheels = (r: number, front: number, back: number) => {
      for (const side of [-1, 1])
        for (const at of [front, back]) {
          put(side * (wide / 2 - 0.1), 0, at, [0.3, r * 2, r * 2], tyre, {
            round: wheel ? r : 0.1,
          });
          if (wheel)
            put(side * (wide / 2 + 0.03), r * 0.5, at, [0.1, r, r], wheel, { round: r * 0.5 });
        }
    };
    if (kind === "truck") {
      put(0, 0.85, 1.35, [wide, size.tall - 0.85, 8.3], paint, { round: 0.1 });
      put(
        0,
        0.5,
        -4.2,
        [wide - 0.15, 2.5, 2.4],
        mine === paint ? white : (paints[(Math.floor(paint[0] * 97) + 1) % paints.length] as Rgb),
        { round: 0.25, narrow: [0.94, 0.9] },
      );
      put(0, 0.95, 5.5, [0.05, size.tall - 1.1, 0.04], dark);
      put(0, 0.45, 5.35, [wide - 0.2, 0.18, 0.12], dark);
      for (const side of [-1, 1])
        put(side * 0.75, 0.95, 5.5, [0.7, 0.16, 0.05], red, { glow: 0.25 });
      lights(0.62, 0.42, 0.2, 5.46);
      wheels(0.5, -3.9, 4.2);
      wheels(0.5, 2.9, 2.9);
    } else if (kind === "van") {
      put(0, 0.35, 0, [wide, 1.15, long], paint, { round: 0.2 });
      put(0, 1.4, 0.25, [wide - 0.04, 0.85, long - 0.9], paint, {
        round: 0.2,
        narrow: [0.9, 0.95],
      });
      put(0, 1.42, long / 2 - 0.2, [wide - 0.5, 0.58, 0.08], glass, { round: 0.03 });
      put(0, 0.32, long / 2 - 0.02, [wide - 0.1, 0.2, 0.12], dark);
      lights(0.85, 0.24, 0.42, long / 2 - 0.01);
      wheels(0.36, -1.75, 1.75);
    } else {
      const low = more.own ? -0.1 : 0;
      put(0, 0.27 + low / 2, 0, [wide, 0.6 + low, long], paint, {
        round: 0.2,
        narrow: [0.94, 0.97],
      });
      put(0, 0.84 + low, 0.25, [wide - 0.2, 0.5, more.own ? 2.1 : 2.4], glass, {
        round: 0.12,
        narrow: [0.8, 0.66],
      });
      put(0, 1.3 + low, 0.25, [(wide - 0.2) * 0.82, 0.09, 1.55], paint, { round: 0.05 });
      put(0, 0.27, long / 2 - 0.02, [wide - 0.3, 0.17, 0.1], dark);
      lights(0.55 + low, 0.46, 0.17, long / 2 - 0.03);
      wheels(0.33, -1.35, 1.35);
      if (more.own) {
        for (const side of [-1, 1]) put(side * 0.55, 0.78, 1.95, [0.08, 0.24, 0.2], dark);
        put(0, 1, 1.98, [wide - 0.05, 0.07, 0.42], paint, { round: 0.03 });
        put(0, 0.87, -1.2, [0.34, 0.02, 1.7], white, { round: 0 });
        put(0, 1.3, 0.25, [0.3, 0.1, 1.5], white, { round: 0 });
      }
      if (more.police !== undefined) {
        const first = Math.floor(more.police * 5) % 2 === 0;
        put(-0.32, 1.38, 0.2, [0.56, 0.16, 0.3], red, { glow: first ? 3 : 0.1 });
        put(0.32, 1.38, 0.2, [0.56, 0.16, 0.3], blue, { glow: first ? 0.1 : 3 });
        put(0, 0.45, 0.2, [wide + 0.03, 0.3, 1.9], blue, { round: 0.04 });
        spots.glow([x + (first ? -0.4 : 0.4), y + 1.5, z + 0.2], 5, first ? red : blue, 0.7);
      }
    }
    const lift = Math.max(0, 1 - y / 3);
    spots.shadow(x, z, wide * 1.35, long * 1.18, 0.62 * lift);
  }

  /** What stands along the road, between here and where the fog is. */
  function side(far: number) {
    if (look.side === "none") return;
    const from = -14;
    const to = look.fog.far * 0.98;
    /** Every place `step` metres apart, with its own number. */
    const each = (step: number, put: (z: number, k: number) => void) => {
      for (let k = Math.ceil((far + from) / step); k * step < far + to; k++) put(far - k * step, k);
    };
    const edge = EDGE + 1.1;
    if (look.side === "table") {
      // A rail of wood, and what lies on a table.
      each(16, (z, k) => {
        for (const s of [-1, 1])
          boxes.add([s * edge, 0, z - 8], [0.35, 0.45, 15.7], wood, { round: 0.15 });
        const s = k % 2 ? 1 : -1;
        const x = s * (EDGE + 4.4 + hash(k) * 1.6);
        const what = hash(k, 2);
        if (what < 0.5) {
          const high = 3 + Math.floor(hash(k, 3) * 9);
          const colour = chips[Math.floor(hash(k, 4) * chips.length)] as Rgb;
          for (let n = 0; n < high; n++) {
            const paint =
              hash(k, 9 + n) < 0.78
                ? colour
                : (chips[Math.floor(hash(k, 40 + n) * chips.length)] as Rgb);
            boxes.add([x + (hash(k, n) - 0.5) * 0.25, n * 0.62, z], [4.2, 0.58, 4.2], paint, {
              round: 0.28,
            });
          }
        } else if (what < 0.78) {
          const size = 3.4;
          const turn: Rgb = [hash(k, 5) * 1.5, 0, 0];
          boxes.add(
            [x, 0, z],
            [size, size, size],
            hash(k, 6) < 0.5 ? cream : (chips[0] as Rgb),
            { round: 0.5 },
            turn,
          );
          for (const dx of [-0.8, 0.8])
            for (const dy of [-0.8, 0.8]) {
              const [s1, c1] = [Math.sin(turn[0]), Math.cos(turn[0])];
              boxes.add(
                [
                  x + dx * c1 + (size / 2) * s1,
                  size / 2 + dy - 0.35,
                  z - dx * s1 + (size / 2) * c1,
                ],
                [0.7, 0.7, 0.12],
                dark,
                { round: 0.3 },
                turn,
              );
            }
        } else {
          // A card that leans back, with a diamond on it and one in two corners.
          const [yaw, lean] = [s * -0.35, -0.14];
          boxes.add([x, 0, z], [5, 7, 0.14], cream, { round: 0.06 }, [yaw, lean, 0]);
          const ink = hash(k, 7) < 0.5 ? (chips[0] as Rgb) : dark;
          for (const [dx, dy, size] of [
            [0, 2.6, 1.9],
            [-1.8, 5.5, 0.62],
            [1.8, 0.7, 0.62],
          ] as const) {
            const back = dy * Math.sin(lean) + 0.13;
            boxes.add(
              [
                x + dx * Math.cos(yaw) + back * Math.sin(yaw),
                dy,
                z - dx * Math.sin(yaw) + back * Math.cos(yaw),
              ],
              [size, size, 0.1],
              ink,
              { round: 0.05 },
              [yaw, lean, 0.785],
            );
          }
        }
      });
    } else {
      // A rail and posts: they come by many times in a second, close to the eye.
      each(24, (z) => {
        for (const s of [-1, 1])
          boxes.add([s * edge, 0.45, z - 12], [0.1, 0.3, 24], steel, { round: 0.04 });
      });
      each(12, (z) => {
        for (const s of [-1, 1]) {
          boxes.add([s * (edge + 0.08), 0, z], [0.14, 0.85, 0.14], steel);
          boxes.add([s * (edge - 0.06), 0.62, z + 0.05], [0.06, 0.14, 0.12], s < 0 ? white : red, {
            glow: 0.3 + look.night,
          });
        }
      });
    }
    each(LAMP, (z, k) => {
      // The middle of a pool of light is halfway between two of these.
      const at = z - LAMP / 2;
      const s = k % 2 ? 1 : -1;
      const pole = look.side === "table" ? brass : steel;
      const x = s * (edge + 0.8);
      boxes.add([x, 0, at], [0.2, 7.4, 0.2], pole, { round: 0.08 });
      boxes.add([x - s * 1.5, 7.3, at], [3.2, 0.16, 0.2], pole, { round: 0.06 });
      boxes.add([x - s * 2.8, 7.1, at], [1.1, 0.18, 0.4], lamp, {
        glow: 0.3 + look.night * 1.6,
        round: 0.06,
      });
      if (look.night > 0.3) spots.glow([x - s * 2.8, 7.1, at], 5, lamp, 0.55 * look.night);
    });
    each(480, (z, k) => {
      if (k === 0) return;
      const pole = look.side === "table" ? wood : steel;
      for (const s of [-1, 1])
        boxes.add([s * (edge + 1), 0, z], [0.5, 8.2, 0.5], pole, { round: 0.1 });
      boxes.add([0, 7.6, z], [edge * 2 + 2.4, 0.6, 0.7], pole, { round: 0.1 });
      boxes.add([0, 6.2, z + 0.3], [6.4, 1.5, 0.2], look.side === "table" ? cream : c("#1f6f58"), {
        round: 0.1,
        glow: 0.25,
      });
    });
    if (look.side === "city") {
      each(17, (z, k) => {
        for (const s of [-1, 1]) {
          const h = 13 + hash(k, s) * 30;
          const wall = walls[Math.floor(hash(k, s * 3) * walls.length)] as Rgb;
          boxes.add([s * (EDGE + 11.5), 0, z - 8.5], [11, h, 16.6], wall, {
            glow: -(0.22 + hash(k, s * 5) * 0.3),
          });
          if (hash(k, s * 7) > 0.45) continue;
          const neon = [c("#4ff0b8"), c("#ff6f91"), c("#ffd36b"), c("#6fb7ff")][
            Math.floor(hash(k, s * 9) * 4)
          ] as Rgb;
          const y = 4.6 + hash(k, s * 11) * 3;
          boxes.add([s * (EDGE + 4.9), y, z - 5], [1.9, 2.8, 0.3], neon, { glow: 1.1 });
          spots.glow([s * (EDGE + 4.9), y + 1.4, z - 4.6], 6, neon, 0.32);
        }
      });
    } else if (look.side === "trees") {
      each(9, (z, k) => {
        for (const s of [-1, 1]) {
          if (hash(k, s) > 0.72) continue;
          const x = s * (EDGE + 4.5 + hash(k, s * 2) * 13);
          const h = 3.6 + hash(k, s * 3) * 3.4;
          boxes.add([x, 0, z], [0.45, h * 0.5, 0.45], trunk, { round: 0.12 });
          boxes.add([x, h * 0.35, z], [h * 0.62, h * 0.62, h * 0.62], leafDark, { round: h * 0.2 });
          boxes.add([x + 0.3, h * 0.68, z + 0.2], [h * 0.42, h * 0.42, h * 0.42], leaf, {
            round: h * 0.15,
          });
        }
      });
      each(90, (z, k) => {
        for (const s of [-1, 1]) {
          const wide = 60 + hash(k, s) * 60;
          boxes.add(
            [s * (EDGE + 50 + wide / 2), -8, z],
            [wide, 14 + hash(k, s * 4) * 16, 80],
            leafDark,
            { round: 7, narrow: [0.5, 0.6] },
          );
        }
      });
    }
  }

  return {
    /** One picture. `ahead`: seconds since the last step, so it glides on every screen. */
    fill(drive: Drive, show: Show, ahead: number): Frame {
      boxes.clear();
      spots.clear();
      const { wreck } = show;
      const more = drive.over ? 0 : ahead;
      const far = drive.far + drive.speed * more + show.after;
      const u = drive.u + (drive.speed - STREAM) * more + show.after;
      const x = drive.x + drive.vx * more;
      for (const v of drive.traffic) {
        const z = -(v.at - u);
        if (z > 24 || z < -look.fog.far) continue;
        const paint = paints[Math.floor(v.look * paints.length)] as Rgb;
        const blinks = v.blinks >= 0 && v.lane !== v.to && Math.floor(v.blinks * 6) % 2 === 0;
        const hit = wreck && wreck.id === v.id ? wreck : null;
        car(
          v.kind,
          paint,
          hit
            ? {
                x: v.x + hit.push * hit.side * 0.5,
                z: z - hit.push * 5,
                yaw: hit.push * hit.side * -0.35,
              }
            : { x: v.x, z },
          {
            blink: blinks ? (v.to > v.lane ? 1 : -1) : 0,
            brake: hit !== null,
          },
        );
      }
      const lean = Math.max(-1, Math.min(1, drive.vx / 20));
      if (wreck) {
        car(
          "car",
          mine,
          {
            x: x + wreck.x,
            z: 0,
            y: wreck.y,
            yaw: wreck.yaw,
            pitch: wreck.pitch,
            roll: wreck.roll,
          },
          { own: true, brake: true },
        );
      } else {
        car(
          "car",
          mine,
          { x, z: 0, yaw: -lean * 0.2, roll: lean * 0.09, pitch: show.squat },
          { own: true },
        );
      }
      if (show.police < 0.98) {
        const behind = 5.6 + show.police * 28;
        car(
          "car",
          white,
          { x: show.policeX, z: behind, yaw: -show.policeV * 0.02 },
          { police: show.time },
        );
      }
      for (const p of show.bits) {
        if (p.spark)
          spots.glow([p.x, p.y, p.z], 0.7 * p.left + 0.15, amber, 1.6 * Math.min(1, p.left * 3));
        else
          boxes.add(
            [p.x, p.y, p.z],
            [p.size, p.size * 0.5, p.size * 0.8],
            p.paint ? mine : dark,
            { round: 0.03 },
            [p.turn, p.turn * 1.3, 0],
          );
      }
      for (const s of show.streaks) spots.streak([s.x, s.y, s.z], 0.07, s.long, white, s.much);
      side(far);
      return { boxes, spots, eye: show.eye, far, mine: x };
    },
  };
}

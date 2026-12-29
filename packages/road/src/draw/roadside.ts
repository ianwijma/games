/**
 * What stands along the road. It follows from how far you are, so nothing has to be remembered. A new place
 * is a function in `PLACES` and its name in `RoadLook.side`.
 */
import { EDGE, LANE } from "../course";
import type { Eye } from "./drawer";
import {
  BRASS,
  CREAM,
  c,
  DARK,
  GOLD,
  hash,
  type Kit,
  RED,
  type Rgb,
  STEEL,
  WHITE,
  WOOD,
} from "./kit";
import type { RoadLook } from "./look";
import { LAMP } from "./shaders";

/** Metres that the front of something has to be behind the camera before it goes. */
export const BEHIND = 2;
/** Metres between two arches over the road. */
const ARCH = 480;
/** Where the rail is. */
const RAIL = EDGE + 1.1;
const SIDES = [-1, 1] as const;

const LEAF = c("#4f9a46");
const LEAF_DARK = c("#3c7f3f");
const TRUNK = c("#7a5236");
const SIGN = c("#1f6f58");
const CHIPS = (["#b8352c", "#20508a", "#e9dcc0", "#2b2320", "#d08a2a"] as const).map(c);
const NEON = (["#4ff0b8", "#ff6f91", "#ffd36b", "#6fb7ff"] as const).map(c);
const CACTUS = c("#4f8a4a");
const PLANK = c("#b98a5c");
const ROCKS = (["#b5603c", "#9c4a34", "#cf8450"] as const).map(c);
const DINO = c("#6fb04f");
const DINO_DARK = c("#4f8f3f");
const BUN = c("#d9963f");
const MEAT = c("#6b3a24");
const SNOW = c("#f6fbff");
const PINE = c("#2f6b55");
const STONE = c("#7d8fb0");
const ORANGE = c("#ff7a2b");
/** Where the flakes of snow are, in a block of air that comes back again and again. */
const AIR = { wide: 26, high: 10, deep: 40 };
const FLAKES = Array.from({ length: 260 }, (_, k) => [hash(k, 1), hash(k, 2), hash(k, 3)] as const);
const wrap = (n: number, size: number) => ((n % size) + size) % size;

export function createRoadside(kit: Kit) {
  const { boxes, spots, look, night, lamp } = kit;
  const walls = (look.walls ?? ["#777777"]).map(c);
  const to = look.fog.far * 0.98;
  let [far, behind, time] = [0, 0, 0];
  /**
   * Every place `step` metres apart, with its own number. `long`: so many metres it lies ahead of that
   * place. It only goes when all of it is behind the camera.
   */
  const each = (step: number, long: number, put: (z: number, k: number) => void) => {
    for (let k = Math.ceil((far - behind - BEHIND - long) / step); k * step < far + to; k++) {
      put(far - k * step, k);
    }
  };
  /** The same at both sides, for a part of the places. `s` is the side. */
  const some = (
    [step, long, part]: Rgb,
    put: (s: -1 | 1, z: number, luck: (n: number) => number) => void,
  ) =>
    each(step, long, (z, k) => {
      for (const s of SIDES) if (hash(k, s) < part) put(s, z, (n) => hash(k, s * (n + 1)));
    });

  /** A rail and posts: they come by many times in a second, close to the eye. */
  const rail = () => {
    each(24, 24, (z) => {
      for (const s of SIDES)
        boxes.add([s * RAIL, 0.45, z - 12], [0.1, 0.3, 24], STEEL, { round: 0.04 });
    });
    each(12, 1, (z) => {
      for (const s of SIDES) {
        boxes.add([s * (RAIL + 0.08), 0, z], [0.14, 0.85, 0.14], STEEL);
        const at: Rgb = [s * (RAIL - 0.06), 0.62, z + 0.05];
        boxes.add(at, [0.06, 0.14, 0.12], s < 0 ? WHITE : RED, { glow: 0.3 + night });
      }
    });
  };
  /** The middle of a pool of light is halfway between two of these. */
  const lamps = (pole = STEEL) =>
    each(LAMP, LAMP / 2 + 1, (place, k) => {
      const z = place - LAMP / 2;
      const s = k % 2 ? 1 : -1;
      const x = s * (RAIL + 0.8);
      const glow = 0.3 + night * 1.6;
      boxes.add([x, 0, z], [0.2, 7.4, 0.2], pole, { round: 0.08 });
      boxes.add([x - s * 1.5, 7.3, z], [3.2, 0.16, 0.2], pole, { round: 0.06 });
      boxes.add([x - s * 2.8, 7.1, z], [1.1, 0.18, 0.4], lamp, { glow, round: 0.06 });
      if (night > 0.3) spots.glow([x - s * 2.8, 7.1, z], 5, lamp, 0.55 * night);
    });
  const arches = (pole = STEEL, sign = SIGN) =>
    each(ARCH, 1, (z, k) => {
      if (k <= 0) return;
      for (const s of SIDES)
        boxes.add([s * (RAIL + 1), 0, z], [0.5, 8.2, 0.5], pole, { round: 0.1 });
      boxes.add([0, 7.6, z], [RAIL * 2 + 2.4, 0.6, 0.7], pole, { round: 0.1 });
      boxes.add([0, 6.2, z + 0.3], [6.4, 1.5, 0.2], sign, { round: 0.1, glow: 0.25 });
    });

  const houses = () =>
    each(17, 17, (z, k) => {
      for (const s of SIDES) {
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

  const trees = () => {
    some([9, 4, 0.72], (s, z, luck) => {
      const x = s * (EDGE + 4.5 + luck(1) * 13);
      const h = 3.6 + luck(2) * 3.4;
      const [wide, top] = [h * 0.62, h * 0.42];
      boxes.add([x, 0, z], [0.45, h * 0.5, 0.45], TRUNK, { round: 0.12 });
      boxes.add([x, h * 0.35, z], [wide, wide, wide], LEAF_DARK, { round: h * 0.2 });
      boxes.add([x + 0.3, h * 0.68, z + 0.2], [top, top, top], LEAF, { round: h * 0.15 });
    });
    some([90, 40, 1], (s, z, luck) => {
      const wide = 60 + luck(0) * 60;
      const size: Rgb = [wide, 14 + luck(3) * 16, 80];
      const at: Rgb = [s * (EDGE + 50 + wide / 2), -8, z];
      boxes.add(at, size, LEAF_DARK, { round: 7, narrow: [0.5, 0.6] });
    });
  };

  // ---- the desert

  /** A fence of planks, and poles with wires instead of lamps. */
  const fence = () => {
    each(24, 24, (z) => {
      for (const s of SIDES) {
        for (const y of [0.32, 0.7]) boxes.add([s * RAIL, y, z - 12], [0.1, 0.17, 24], PLANK);
      }
    });
    each(8, 1, (z, k) => {
      for (const s of SIDES) {
        const lean = (hash(k, s) - 0.5) * 0.24;
        boxes.add([s * (RAIL + 0.1), 0, z], [0.18, 1.12, 0.18], WOOD, {}, [0, 0, lean]);
      }
    });
    each(LAMP, 1, (z, k) => {
      const lean = (hash(k, 5) - 0.5) * 0.08;
      boxes.add([RAIL + 3, 0, z], [0.26, 8, 0.26], WOOD, {}, [0, 0, lean]);
      for (const y of [6.7, 7.4]) boxes.add([RAIL + 3, y, z], [2.6 - (y - 6.7), 0.18, 0.2], WOOD);
    });
  };
  const cacti = () =>
    some([12, 2, 0.5], (s, z, luck) => {
      const x = s * (EDGE + 4 + luck(1) * 15);
      const h = 2.4 + luck(2) * 3;
      boxes.add([x, 0, z], [0.7, h, 0.7], CACTUS, { round: 0.24 });
      for (const arm of SIDES) {
        if (luck(4 + arm) < 0.25) continue;
        const y = h * (0.28 + luck(6 + arm) * 0.25);
        boxes.add([x + arm * 0.7, y, z], [0.9, 0.44, 0.46], CACTUS, { round: 0.16 });
        boxes.add([x + arm * 1.0, y, z], [0.46, h * 0.42, 0.46], CACTUS, { round: 0.16 });
      }
    });
  const rocks = () => {
    some([15, 3, 0.55], (s, z, luck) => {
      const [x, size] = [s * (EDGE + 3.4 + luck(1) * 20), 0.7 + luck(2) * 1.8];
      const rock = ROCKS[Math.floor(luck(3) * ROCKS.length)] as Rgb;
      const turn: Rgb = [luck(4) * 3, 0, 0];
      boxes.add([x, -0.1, z], [size * 1.4, size, size], rock, { narrow: [0.7, 0.7] }, turn);
    });
    // Flat mountains in layers, far away.
    some([110, 60, 0.85], (s, z, luck) => {
      const wide = 46 + luck(0) * 70;
      const x = s * (EDGE + 48 + luck(1) * 50 + wide / 2);
      let [y, w, l] = [-1, wide, 80];
      for (let n = 0; n < 4; n++) {
        const h = [9, 5, 8, 4][n] ?? 5;
        boxes.add([x, y, z], [w, h, l], ROCKS[(n + 1) % 3] as Rgb, { narrow: [0.9, 0.9] });
        [y, w, l] = [y + h, w * (n === 0 ? 0.72 : 0.9), l * (n === 0 ? 0.72 : 0.9)];
        if (n === 2 && luck(6) < 0.4) break;
      }
    });
  };
  /** Something to look at: a giant burger, a dinosaur or a mill. */
  const sights = () =>
    each(170, 8, (z, k) => {
      const s = hash(k, 1) < 0.5 ? -1 : 1;
      const what = wrap(k, 3);
      if (what === 0) {
        const x = s * (EDGE + 9);
        for (const d of [-2.4, 2.4]) boxes.add([x + d, 0, z - 0.2], [0.3, 3, 0.3], WOOD);
        boxes.add([x, 2.6, z], [7.4, 4.6, 0.2], CREAM, { glow: 0.12 });
        for (const [y, h, w, colour] of [
          [3.3, 0.7, 4.4, BUN],
          [4.0, 0.32, 4.8, LEAF],
          [4.3, 0.55, 4.5, MEAT],
          [4.85, 0.25, 4.7, GOLD],
          [5.1, 1.2, 4.4, BUN],
        ] as const) {
          boxes.add([x, y, z + 0.12], [w, h, 0.16], colour, { glow: 0.12, round: 0.05 });
        }
        return;
      }
      if (what === 1) {
        // It looks at the road.
        const x = s * (EDGE + 12);
        const put = (dx: number, y: number, dz: number, size: Rgb, colour = DINO) =>
          boxes.add([x - s * dx, y, z + dz], size, colour, { round: 0.3 });
        put(0, 2, 0, [5.4, 2.6, 2.4]);
        put(-0.2, 4.4, 0, [3.4, 0.6, 1.6], DINO_DARK);
        for (const dx of [-1.8, 1.8]) for (const dz of [-0.8, 0.8]) put(dx, 0, dz, [0.9, 2.4, 0.9]);
        for (let n = 0; n < 5; n++) put(2.7 + n * 0.34, 3.4 + n * 0.95, 0, [1.1, 1.2, 1.1]);
        put(4.9, 8.0, 0, [2.2, 1.1, 1.3]);
        put(5.2, 8.5, 0.66, [0.3, 0.3, 0.1], DARK);
        for (let n = 0; n < 4; n++) put(-3.1 - n * 0.9, 2.5 - n * 0.55, 0, [1.3, 1.5 - n * 0.3, 1]);
        return;
      }
      const x = s * (EDGE + 11);
      for (const d of [-1, 1]) {
        boxes.add([x + d * 0.9, 0, z], [0.22, 9.2, 0.22], WOOD, {}, [0, 0, d * 0.09]);
      }
      for (const y of [2.4, 4.8, 7]) boxes.add([x, y, z], [1.7 - y * 0.16, 0.16, 0.16], WOOD);
      for (let n = 0; n < 8; n++) {
        const turn: Rgb = [0, 0, time * 1.4 + (n * Math.PI) / 4];
        boxes.add([x, 9.2, z + 0.3], [0.75, 2.5, 0.08], n % 2 ? WHITE : RED, {}, turn);
      }
      boxes.add([x, 8.9, z + 0.4], [0.6, 0.6, 0.2], STEEL);
    });

  // ---- the snow

  const pines = () => {
    some([8, 4, 0.62], (s, z, luck) => {
      const x = s * (EDGE + 5 + luck(1) * 16);
      const h = 4.6 + luck(2) * 5;
      const w = h * 0.55;
      boxes.add([x, 0, z], [0.5, h * 0.2, 0.5], TRUNK);
      // Far away two pieces are enough.
      const pieces = z > -130 ? 3 : 1;
      const tall = (h * 0.86) / (pieces === 1 ? 1 : 2.1);
      for (let n = 0; n < pieces; n++) {
        const [y, wide] = [h * 0.14 + n * tall * 0.55, w * (1 - n * 0.24)];
        boxes.add([x, y, z], [wide, tall, wide], PINE, { narrow: [0.2, 0.2] });
        const top: Rgb = [wide * 0.7, tall * 0.52, wide * 0.7];
        boxes.add([x, y + tall * 0.5, z], top, SNOW, { narrow: [0.22, 0.22] });
      }
    });
    some([100, 50, 0.9], (s, z, luck) => {
      const [wide, h] = [80 + luck(0) * 70, 34 + luck(3) * 40];
      const x = s * (EDGE + 46 + luck(1) * 40 + wide / 2);
      boxes.add([x, -4, z], [wide, h, 90], STONE, { narrow: [0.12, 0.2] });
      const top: Rgb = [wide * 0.57, h * 0.52, 90 * 0.62];
      boxes.add([x, -4 + h * 0.52, z], top, SNOW, { narrow: [0.16, 0.24] });
    });
  };
  const drifts = () => {
    // Snow on the rail, and what the plough left next to it.
    each(24, 24, (z) => {
      for (const s of SIDES) boxes.add([s * RAIL, 0.74, z - 12], [0.24, 0.13, 24], SNOW);
    });
    some([10, 10, 0.8], (s, z, luck) => {
      const size: Rgb = [1.6 + luck(1) * 1.8, 0.5 + luck(2) * 0.9, 10];
      const at: Rgb = [s * (RAIL + 1.7 + luck(3)), -0.05, z - 5];
      boxes.add(at, size, SNOW, { round: 0.4, narrow: [0.45, 0.8] });
    });
    // Poles, so you know where the road is.
    each(24, 1, (z) => {
      for (const s of SIDES) {
        boxes.add([s * (RAIL + 0.35), 0, z - 6], [0.12, 2.3, 0.12], ORANGE, { glow: 0.2 });
        boxes.add([s * (RAIL + 0.35), 1.75, z - 6], [0.14, 0.28, 0.14], DARK);
      }
    });
  };
  /** Somebody lives here: a house with light in it, and a snowman. */
  const homes = () => {
    each(150, 10, (z, k) => {
      const s = hash(k, 4) < 0.5 ? -1 : 1;
      const x = s * (EDGE + 13);
      boxes.add([x, 0, z], [7, 3, 8], WOOD);
      for (const d of [-1.9, 1.9]) {
        boxes.add([x + d, 1.1, z + 4.02], [1.3, 1.2, 0.08], lamp, { glow: 0.9 });
        boxes.add([x - s * 3.52, 1.1, z + d], [0.08, 1.2, 1.3], lamp, { glow: 0.9 });
      }
      boxes.add([x, 0, z + 4.02], [1.1, 2.1, 0.08], DARK);
      boxes.add([x, 3, z], [8.6, 3, 9.4], SNOW, { narrow: [0.06, 1] });
      boxes.add([x + 1.9, 3.8, z - 2], [0.9, 2.4, 0.9], ROCKS[1] as Rgb);
      spots.glow([x, 1.7, z + 4.4], 8, lamp, 0.25);
    });
    each(110, 2, (z, k) => {
      const s = hash(k, 6) < 0.5 ? -1 : 1;
      const x = s * (EDGE + 3.9);
      for (const [y, size] of [
        [0.1, 1.5],
        [1.35, 1.1],
        [2.25, 0.8],
      ] as const) {
        boxes.add([x, y, z], [size, size, size], SNOW, { round: size * 0.4 });
      }
      boxes.add([x, 2.15, z], [0.95, 0.2, 0.95], RED, { round: 0.08 });
      boxes.add([x, 2.55, z + 0.6], [0.16, 0.16, 0.6], ORANGE);
      for (const d of [-0.2, 0.2]) boxes.add([x + d, 2.75, z + 0.4], [0.12, 0.12, 0.06], DARK);
      boxes.add([x, 3.0, z], [1, 0.1, 1], DARK);
      boxes.add([x, 3.05, z], [0.62, 0.6, 0.62], DARK);
      for (const d of SIDES) {
        boxes.add([x + d * 0.45, 1.7, z], [0.09, 1.2, 0.09], TRUNK, {}, [0, 0, d * -1.1]);
      }
    });
  };

  // ---- the table

  const things = () => {
    each(16, 16, (z) => {
      for (const s of SIDES)
        boxes.add([s * RAIL, 0, z - 8], [0.35, 0.45, 16], WOOD, { round: 0.1 });
    });
    each(16, 3, (z, k) => {
      const s = k % 2 ? 1 : -1;
      lying(s, s * (EDGE + 4.4 + hash(k) * 1.6), z, k);
    });
  };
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

  const PLACES: Record<RoadLook["side"], readonly (() => void)[]> = {
    none: [],
    plain: [rail, lamps, arches],
    city: [rail, lamps, arches, houses],
    trees: [rail, lamps, arches, trees],
    table: [things, () => lamps(BRASS), () => arches(WOOD, CREAM)],
    desert: [fence, () => arches(WOOD), cacti, rocks, sights],
    snow: [rail, lamps, arches, drifts, pines, homes],
  };

  return {
    /** From behind the camera to where the fog is. */
    fill(metres: number, eye: Eye, now: number) {
      [far, behind, time] = [metres, eye.z, now];
      for (const put of PLACES[look.side]) put();
    },
    /** It snows. The flakes hang in the air: it is you who goes so fast. */
    snow(metres: number, eye: Eye, speed: number, now: number) {
      const { wide, high, deep } = AIR;
      const long = 0.16 + speed * 0.007;
      for (const [a, b, d] of FLAKES) {
        const x = eye.x + wrap(a * wide - eye.x + Math.sin(now + b * 9) * 0.6, wide) - wide / 2;
        const z = eye.z - wrap(d * deep - metres, deep);
        const y = high - wrap(b * high + now * 1.7, high);
        spots.streak([x, y, z], 0.14, long, SNOW, 0.9, 0.9);
      }
    },
    /** Checkers over the road and an arch of gold: so far you ever came. */
    finish(z: number) {
      const size = (LANE * 4) / 16;
      for (let k = 0; k < 16; k++) {
        for (const row of [0, 1]) {
          const at: Rgb = [-EDGE + (k + 0.5) * size, 0, z + row * 1.6];
          boxes.add(at, [size, 0.03, 1.6], (k + row) % 2 ? DARK : WHITE, { glow: 0.25 });
        }
      }
      for (const s of SIDES) {
        const x = s * (EDGE + 0.75);
        boxes.add([x, 0, z], [0.45, 5.6, 0.45], GOLD, { glow: 0.5, round: 0.1 });
        spots.glow([x, 5.4, z], 6, GOLD, 0.6);
      }
      const n = 14;
      const wide = (EDGE * 2 + 1.5) / n;
      for (let k = 0; k < n; k++) {
        for (const row of [0, 1]) {
          const at: Rgb = [-EDGE - 0.75 + (k + 0.5) * wide, 4.6 + row * 0.55, z];
          boxes.add(at, [wide, 0.55, 0.3], (k + row) % 2 ? DARK : GOLD, { glow: 0.45 });
        }
      }
    },
  };
}

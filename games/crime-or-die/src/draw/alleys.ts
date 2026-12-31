/** What stands in the alleys, and what moves there: flames in a drum, steam, washing, and rats. */
import type { AlleyItem } from "../traffic/alleys";
import type { Packer } from "./gl";
import type { Layers } from "./layers";
import { type Colour, PATTERN, type Solids } from "./solids";

const DARK: Colour = [48, 46, 58];
const STEEL: Colour = [150, 154, 166];
const CARD: Colour = [186, 142, 92];
const LAMP: Colour = [255, 214, 140];
const CLOTHES: Colour[] = [
  [204, 74, 74],
  [232, 226, 214],
  [84, 122, 178],
  [226, 178, 84],
  [120, 168, 120],
];
const pickOf = <T>(list: readonly T[], dice: number, k: number): T =>
  list[Math.floor(Math.abs(dice * 97 + k * 0.37) * list.length) % list.length] as T;

/** `a` runs from the wall into the alley, `b` along the wall. */
export function drawAlleyItem(s: Solids, glows: Packer, i: AlleyItem) {
  const { what, x, y, dx, dy, dice, wide } = i;
  const o = s.at(x, y, dx, dy);
  const glow = (a: number, b: number, size: number, c: Colour, much: number) => {
    glows.f(x + dx * a - dy * b, y + dy * a + dx * b, 1, 0, size, size, 0);
    glows.b(c[0], c[1], c[2], much);
  };
  switch (what) {
    case "door": {
      // A step, a door in its frame, and a lamp over it that says somebody uses it.
      o.box([-0.55, 0.15], [-0.7, 0.7], [0, 0.16], [120, 114, 122]);
      o.box([-0.62, -0.5], [-0.58, 0.58], [0, 2.3], pickOf(CLOTHES, dice, 1), PATTERN.ribs);
      o.box([-0.62, -0.42], [-0.68, -0.58], [0, 2.4], DARK);
      o.box([-0.62, -0.42], [0.58, 0.68], [0, 2.4], DARK);
      o.box([-0.6, 0.1], [-0.75, 0.75], [2.4, 2.48], DARK);
      o.box([-0.2, 0.1], [-0.12, 0.12], [2.2, 2.34], LAMP, PATTERN.light);
      glow(0.4, 0, 6.5, LAMP, 200);
      break;
    }
    case "drum":
      o.round(0, 0, 0.32, [0, 0.9], [112, 66, 44]);
      o.round(0, 0, 0.26, [0.9, 0.93], [30, 22, 24]);
      glow(0, 0, 9, [255, 140, 50], 230);
      break;
    case "vent":
      o.box([-0.4, 0.4], [-0.5, 0.5], [0, 0.06], DARK);
      for (let k = 0; k < 4; k++)
        o.box([-0.32, 0.32], [-0.4 + k * 0.23, -0.32 + k * 0.23], [0.06, 0.09], STEEL);
      break;
    case "washing": {
      // From wall to wall, high enough to walk under.
      const far = wide - 1.2;
      o.beam([-0.5, 0, 3.4], [far + 0.5, 0, 3.4], 0.05, STEEL);
      for (let k = 0; k * 0.62 < far - 0.3; k++) {
        const a = 0.1 + k * 0.62;
        o.box([a, a + 0.46], [-0.05, 0.16], [2.6, 3.36], pickOf(CLOTHES, dice, k));
      }
      break;
    }
    case "lights": {
      const far = wide - 1.2;
      o.beam([-0.5, 0, 3.2], [far + 0.5, 0, 3.2], 0.04, DARK);
      for (let k = 0; k * 0.55 < far; k++) {
        const c = pickOf([LAMP, [255, 120, 120], [130, 220, 255]] as Colour[], dice, k);
        o.box([k * 0.55, k * 0.55 + 0.14], [-0.07, 0.07], [3.02, 3.16], c, PATTERN.light);
      }
      glow(far / 2, 0, 8, LAMP, 130);
      break;
    }
    case "toilet": {
      const c: Colour = dice < 0.5 ? [52, 112, 168] : [70, 140, 96];
      o.box([-0.55, 0.55], [-0.55, 0.55], [0, 2.2], c, PATTERN.ribs);
      o.box([-0.6, 0.6], [-0.6, 0.6], [2.2, 2.34], [226, 228, 232]);
      o.box([0.55, 0.6], [-0.36, 0.36], [0.1, 2], [226, 228, 232]);
      break;
    }
    case "crates":
      for (let k = 0; k < 4; k++) {
        const [a, b] = [-0.25 + (k % 2) * 0.42, -0.4 + Math.floor(k / 2) * 0.55];
        const high = 0.36 * (1 + ((k + Math.floor(dice * 9)) % 3));
        const c: Colour =
          k % 2
            ? CARD
            : pickOf(
                [
                  [186, 60, 56],
                  [62, 104, 160],
                ] as Colour[],
                dice,
                k,
              );
        o.box([a - 0.2, a + 0.2], [b - 0.24, b + 0.24], [0, high], c);
        o.box([a - 0.14, a + 0.14], [b - 0.18, b + 0.18], [high, high + 0.02], DARK);
      }
      break;
    case "bins":
      for (const b of [-0.5, 0.1]) {
        const c = pickOf(
          [
            [62, 108, 82],
            [92, 92, 102],
            [48, 70, 118],
          ] as Colour[],
          dice,
          b * 7,
        );
        o.box([-0.35, 0.28], [b - 0.24, b + 0.26], [0, 1], c);
        o.box([-0.38, 0.33], [b - 0.26, b + 0.28], [1, 1.08], DARK);
      }
      o.round(0.25, 0.6, 0.26, [0, 0.4], [40, 40, 50]);
      break;
    case "mattress":
      o.box([-0.4, 0.45], [-0.95, 0.95], [0, 0.2], [186, 176, 158], PATTERN.stripes);
      o.box([-0.3, 0.3], [0.5, 0.9], [0.2, 0.32], [214, 206, 194]);
      o.box([-0.38, 0.42], [-0.9, 0.2], [0.2, 0.26], [92, 84, 116]);
      break;
    case "gas":
      for (const b of [-0.28, 0.12, 0.5]) {
        o.round(-0.1, b, 0.17, [0, 1.15], b > 0.3 ? [204, 80, 50] : [92, 130, 160]);
        o.round(-0.1, b, 0.07, [1.15, 1.3], STEEL);
      }
      break;
    case "cooler":
      o.box([-0.5, 0.3], [-0.55, 0.55], [0, 1.05], [190, 190, 198]);
      o.round(-0.1, 0, 0.36, [1.05, 1.08], DARK);
      break;
  }
}

/** What moves there. The rest stands still and is drawn once. */
export function drawAlleyLife(life: Layers, i: AlleyItem, clock: number) {
  const { what, x, y, dx, dy, dice } = i;
  const s = life.solids;
  if (what === "drum") {
    for (let k = 0; k < 5; k++) {
      const t = (clock * 2.2 + k * 0.41 + dice) % 1;
      const [a, b] = [Math.sin(k * 2.4) * 0.14, Math.cos(k * 2.4) * 0.14];
      const r = 0.12 * (1.15 - t);
      const c: Colour = k % 2 ? [255, 200, 80] : [255, 130, 40];
      s.at(x, y).box(
        [a - r, a + r],
        [b - r, b + r],
        [0.9 + t * 0.7, 1.05 + t * 0.7],
        c,
        PATTERN.light,
      );
    }
  } else if (what === "vent") {
    for (let k = 0; k < 4; k++) {
      const t = (clock * 0.35 + k / 4 + dice) % 1;
      const r = 0.16 + t * 0.42;
      const pale = 150 + 60 * t;
      const o = s.at(x + dx * t * 0.7 + t * 0.5, y + dy * t * 0.7);
      o.round(0, 0, r * (1 - t * 0.35), [0.2 + t * 2, 0.35 + t * 2.2], [pale, pale, pale + 8]);
    }
  } else if (what === "cooler") {
    const turn = clock * 7 + dice * 6;
    const o = s.at(x - dx * 0.1, y - dy * 0.1, Math.cos(turn), Math.sin(turn));
    o.box([-0.3, 0.3], [-0.05, 0.05], [1.09, 1.12], STEEL);
    o.box([-0.05, 0.05], [-0.3, 0.3], [1.09, 1.12], STEEL);
  } else if (what === "bins" || what === "mattress") {
    // A rat runs along the wall now and then.
    const t = (clock * 0.16 + dice * 3) % 1;
    if (t > 0.42) return;
    const b = (t / 0.42 - 0.5) * 6;
    const o = s.at(x - dy * b + dx * 0.55, y + dx * b + dy * 0.55, -dy, dx);
    const hop = Math.abs(Math.sin(clock * 22)) * 0.03;
    o.box([-0.14, 0.12], [-0.05, 0.05], [0.02 + hop, 0.13 + hop], [96, 84, 82]);
    o.box([0.12, 0.2], [-0.03, 0.03], [0.03 + hop, 0.1 + hop], [112, 98, 94]);
    o.beam([-0.14, 0, 0.06], [-0.36, Math.sin(clock * 18) * 0.05, 0.05], 0.025, [190, 140, 140]);
  }
}

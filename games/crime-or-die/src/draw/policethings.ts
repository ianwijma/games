/**
 * What stands in a police station, from above: beds and bars, a high desk with a yellow line before it, boards full of
 * faces, racks with brown boxes. Sizes are in `THING_SIZE`, the ideas in research 49.
 */
import { VEHICLES } from "../drive/vehicles";
import type { Ask } from "./gamethings";
import { type Colour, PATTERN, type Solids } from "./solids";
import { drawVehicle } from "./vehicles";

type Drawing = (ask: Ask) => void;
const WOOD: Colour = [150, 104, 68];
const OAK: Colour = [112, 74, 48];
const DARK: Colour = [36, 38, 50];
const IRON: Colour = [84, 88, 102];
const STEEL: Colour = [170, 176, 190];
const WHITE: Colour = [240, 242, 246];
const PAPER: Colour = [248, 246, 238];
const CORK: Colour = [186, 140, 88];
const RED: Colour = [214, 44, 48];
const NAVY: Colour = [30, 46, 104];
const CARD: Colour = [190, 146, 96];
const SKINS: Colour[] = [
  [236, 196, 162],
  [198, 144, 102],
  [120, 78, 54],
];
const FURS: Colour[] = [
  [150, 104, 62],
  [70, 54, 46],
  [214, 180, 130],
];
const vehicle = (name: string) =>
  VEHICLES.find((v) => v.name === name) as (typeof VEHICLES)[number];
const [PATROL, VAN] = [vehicle("patrol"), vehicle("patrol-van")];

const roll = (dice: number, k: number): number => {
  const v = Math.sin(dice * 917.3 + k * 78.233) * 43758.5453;
  return v - Math.floor(v);
};
const pick = <T>(list: readonly T[], k: number): T =>
  list[Math.floor(Math.abs(k)) % list.length] as T;

/** A chair on wheels, its back to the street side of `b`. */
function officeChair(o: Solids, a: number, b: number) {
  o.round(a, b, 0.2, [0.4, 0.5], [52, 56, 72]);
  o.box([a - 0.2, a + 0.2], [b - 0.22, b - 0.14], [0.5, 0.95], [40, 44, 58]);
  o.box([a - 0.03, a + 0.03], [b - 0.03, b + 0.03], [0, 0.4], STEEL);
}
/** A board against a wall that leans out a bit, so you see from above what hangs on it. */
function board({ o, l, d }: Ask, face: Colour) {
  o.box([-l, l], [d - 0.12, d], [0, 1.95], OAK);
  o.box([-l, l], [-d + 0.04, d - 0.12], [1.1, 1.2], face);
  o.box([-l, l], [-d, -d + 0.05], [1.1, 1.26], OAK);
}
/** A flat square on a board or a desk. */
const sheet = (o: Solids, a: number, b: number, w: number, h: number, z: number, c: Colour) =>
  o.box([a - w, a + w], [b - h, b + h], [z, z + 0.02], c);

export const POLICE = {
  /** Paper everywhere. The chair stands before it. */
  workdesk({ o, l, d, dice }) {
    o.box([-l, l], [-d + 0.04, d], [0.67, 0.75], WOOD);
    for (const a of [-l + 0.04, l - 0.4])
      o.box([a, a + 0.36], [-d + 0.12, d - 0.06], [0, 0.67], OAK);
    // A screen, and a keyboard before it.
    o.box([-0.32, 0.32], [d - 0.26, d - 0.18], [0.75, 1.2], DARK);
    o.box([-0.29, 0.29], [d - 0.3, d - 0.26], [0.82, 1.18], [130, 190, 255], PATTERN.light);
    o.box([-0.26, 0.26], [-0.12, 0.04], [0.75, 0.78], [58, 62, 76]);
    for (let k = 0; k < 5; k++) {
      const a = (k % 2 ? 1 : -1) * (0.52 + roll(dice, k) * 0.3);
      const b = -0.28 + roll(dice, k + 9) * 0.55;
      sheet(o, a, b, 0.1, 0.13, 0.75 + k * 0.012, k === 3 ? [250, 226, 130] : PAPER);
    }
    // A mug, or a doughnut.
    if (dice > 0.5) o.round(-l + 0.22, d - 0.24, 0.07, [0.75, 0.87], RED);
    else {
      o.round(l - 0.24, d - 0.26, 0.1, [0.75, 0.81], [240, 130, 170]);
      o.round(l - 0.24, d - 0.26, 0.035, [0.81, 0.82], WOOD);
    }
    officeChair(o, 0, -d - 0.2);
  },
  /** Three light screens in a bow round whoever sits there. */
  console({ o, l, d, dice, clock }) {
    o.box([-l, l], [-d + 0.1, d], [0, 0.74], [52, 58, 76]);
    o.box([-l, l], [-d + 0.04, d], [0.74, 0.78], [82, 90, 112]);
    const lit: Colour[] = [
      [90, 190, 255],
      [110, 255, 190],
      [255, 190, 100],
    ];
    for (const s of [-1, 0, 1]) {
      const b = d - 0.2 - Math.abs(s) * 0.14;
      const busy = Math.floor(clock * 0.8 + dice * 9 + s * 2.3) % 7 === 0;
      o.box([s * 0.62 - 0.28, s * 0.62 + 0.28], [b, b + 0.08], [0.78, 1.3], DARK);
      // Leaning back, so you see from above what is on it.
      o.box(
        [s * 0.62 - 0.26, s * 0.62 + 0.26],
        [b - 0.12, b],
        [1.2, 1.24],
        busy ? RED : pick(lit, s + 1 + dice * 5),
        PATTERN.light,
      );
    }
    o.box([-0.3, 0.3], [-0.34, -0.16], [0.78, 0.81], [40, 44, 58]);
    o.round(l - 0.2, -0.24, 0.06, [0.78, 0.9], WHITE);
    officeChair(o, 0, -d - 0.2);
  },
  lectern({ o }) {
    o.box([-0.3, 0.3], [-0.2, 0.24], [0, 1.02], OAK);
    o.box([-0.38, 0.38], [-0.28, 0.3], [1.02, 1.08], WOOD);
    sheet(o, 0, 0.06, 0.16, 0.12, 1.08, PAPER);
    for (const a of [-0.14, 0, 0.14]) {
      o.beam([a, -0.16, 1.08], [a * 1.4, -0.24, 1.34], 0.03, STEEL);
      o.round(a * 1.4, -0.26, 0.055, [1.3, 1.42], DARK);
    }
  },
  /** Rows of drawers, back to back. One stands open. */
  cabinets({ o, l, d, dice }) {
    o.box([-l, l], [-d, d], [0, 1.35], [126, 104, 82]);
    const [along, across] = [Math.max(1, Math.round(l * 2)), Math.max(1, Math.round(d * 2))];
    for (let i = 0; i < along; i++) {
      for (let j = 0; j < across; j++) {
        const [a, b] = [-l + ((i + 0.5) * 2 * l) / along, -d + ((j + 0.5) * 2 * d) / across];
        const open = roll(dice, i * 7 + j) > 0.86;
        const [w, h] = [l / along - 0.05, d / across - 0.05];
        o.box([a - w, a + w], [b - h, b + h], [1.35, 1.4], open ? [84, 68, 54] : [154, 130, 104]);
        if (!open) o.box([a - 0.1, a + 0.1], [b - 0.03, b + 0.03], [1.4, 1.43], STEEL);
        for (let k = 0; open && k < 5; k++) {
          const c: Colour = k % 2 ? PAPER : [240, 214, 140];
          sheet(o, a - w + 0.12 + k * 0.16, b, 0.04, h - 0.06, 1.4, c);
        }
      }
    }
  },
  /** Brown boxes with red tape, and now and then something that did not fit in one. */
  evidencerack({ o, l, d, dice }) {
    const [along, across] = [Math.max(1, Math.round(l * 2.4)), Math.max(1, Math.round(d * 2.4))];
    o.box([-l, l], [-d, d], [0, 0.1], IRON);
    for (const a of [-l + 0.05, l - 0.05])
      for (const b of [-d + 0.05, d - 0.05])
        o.box([a - 0.05, a + 0.05], [b - 0.05, b + 0.05], [0, 1.9], IRON);
    o.box([-l + 0.02, l - 0.02], [-d + 0.02, d - 0.02], [1.2, 1.26], STEEL);
    for (let i = 0; i < along; i++) {
      for (let j = 0; j < across; j++) {
        const t = roll(dice, i * 13 + j);
        const [a, b] = [-l + ((i + 0.5) * 2 * l) / along, -d + ((j + 0.5) * 2 * d) / across];
        const [w, h] = [l / along - 0.05, d / across - 0.05];
        const k = 0.8 + t * 0.35;
        const c: Colour = [CARD[0] * k, CARD[1] * k, CARD[2] * k];
        o.box([a - w, a + w], [b - h, b + h], [0.1, 1.1], c);
        if (t < 0.12) continue;
        if (t > 0.9) {
          // A duck.
          o.round(a, b, 0.13, [1.26, 1.42], [250, 214, 60]);
          o.round(a + 0.08, b, 0.07, [1.42, 1.54], [250, 214, 60]);
          o.box([a + 0.13, a + 0.2], [b - 0.03, b + 0.03], [1.46, 1.49], [240, 120, 40]);
          continue;
        }
        const high = 1.5 + t * 0.35;
        o.box([a - w, a + w], [b - h, b + h], [1.26, high], c);
        o.box([a - 0.03, a + 0.03], [b - h, b + h], [high, high + 0.015], RED);
        if (t > 0.5) sheet(o, a + w * 0.55, b, 0.06, 0.08, high, PAPER);
      }
    }
  },
  /** One wall of pictures that change. */
  screenwall({ o, l, d, dice, clock }) {
    o.box([-l, l], [d - 0.1, d], [0, 1.95], DARK);
    const count = Math.max(1, Math.round(l * 1.5));
    const each = (2 * l) / count;
    for (let k = 0; k < count; k++) {
      const a = -l + (k + 0.5) * each;
      const t = Math.floor(clock * 0.35 + roll(dice, k) * 9);
      const night = roll(dice, k + t) * 60;
      o.box([a - each / 2 + 0.03, a + each / 2 - 0.03], [-d, d - 0.1], [1.24, 1.32], DARK);
      const w = each / 2 - 0.07;
      const lit = (p: [number, number], q: [number, number], z: number, c: Colour) =>
        o.box(p, q, [z, z + 0.02], c, PATTERN.light);
      const across: [number, number] = [-d + 0.05, d - 0.13];
      lit([a - w, a + w], across, 1.32, [40 + night, 96 + night, 170 + night]);
      // Two streets, and somebody who drives there.
      const x = a - w + ((clock * 0.12 + roll(dice, k + 5)) % 1) * 2 * w;
      lit([a - w, a + w], [-0.02, 0.03], 1.34, [130, 170, 220]);
      lit([a - 0.03, a + 0.03], across, 1.34, [130, 170, 220]);
      lit([x - 0.04, x + 0.04], [-0.04, 0.05], 1.36, k % 3 ? [255, 236, 150] : RED);
    }
  },
  /** Photos with red thread. It all leads to one of them. */
  caseboard(ask) {
    const { o, l, d, dice } = ask;
    board(ask, CORK);
    const spots: [number, number][] = [];
    for (let k = 0; k < 6; k++) {
      const a = -l + 0.2 + ((k + 0.2 + roll(dice, k) * 0.6) * (2 * l - 0.4)) / 6;
      const b = -d + 0.12 + roll(dice, k + 9) * (2 * d - 0.34);
      spots.push([a, b]);
      sheet(o, a, b, 0.08, 0.07, 1.2, PAPER);
      sheet(o, a, b, 0.045, 0.045, 1.22, pick(SKINS, roll(dice, k + 20) * 3));
    }
    const [ca, cb] = spots[Math.floor(dice * 6)] as [number, number];
    for (const [a, b] of spots) o.beam([a, b, 1.25], [ca, cb, 1.25], 0.022, RED);
    o.round(ca, cb, 0.1, [1.24, 1.26], RED);
  },
  /** Faces in two rows, with what each of them would bring you. */
  wantedboard(ask) {
    const { o, l, d, dice } = ask;
    board(ask, [206, 178, 130]);
    const count = Math.max(2, Math.round(l * 3));
    for (let k = 0; k < count; k++) {
      const a = -l + ((k + 0.5) * 2 * l) / count;
      sheet(o, a, -0.02, 0.13, d - 0.12, 1.2, PAPER);
      sheet(o, a, 0.05, 0.07, 0.07, 1.22, pick(SKINS, roll(dice, k) * 3));
      sheet(o, a, 0.12, 0.075, 0.03, 1.24, DARK);
      sheet(o, a, -0.13, 0.1, 0.025, 1.22, RED);
    }
  },
  /** Blue cloth with a white star, for who says "no comment". */
  presswall({ o, l, d }) {
    o.box([-l, l], [d - 0.14, d], [0, 2.3], NAVY);
    o.box([-l, l], [-d + 0.1, d - 0.14], [1.6, 1.66], [44, 70, 150]);
    for (let a = -l + 0.5; a < l; a += 1) {
      for (const turn of [0, Math.PI / 4]) {
        const [c, s] = [Math.cos(turn) * 0.15, Math.sin(turn) * 0.15];
        o.beam([a - c, -0.04 - s, 1.68], [a + c, -0.04 + s, 1.68], 0.07, WHITE);
        o.beam([a + s, -0.04 - c, 1.68], [a - s, -0.04 + c, 1.68], 0.07, WHITE);
      }
    }
  },
  /** Higher than any counter, on a step, so whoever is brought in has to look up. */
  custodydesk({ o, l, d, dice }) {
    o.box([-l, l], [-d + 0.3, d], [0, 0.18], [96, 80, 60]);
    o.box([-l, l], [-d, -d + 0.34], [0, 1.24], OAK);
    o.box([-l - 0.02, l + 0.02], [-d - 0.03, -d + 0.42], [1.24, 1.3], WOOD);
    o.box([-l, l], [-d + 0.42, d - 0.06], [0.18, 0.95], [134, 96, 62]);
    for (const a of [-l * 0.45, l * 0.45]) {
      o.box([a - 0.26, a + 0.26], [-0.06, 0.02], [0.95, 1.42], DARK);
      o.box([a - 0.23, a + 0.23], [0.02, 0.1], [1.34, 1.38], [140, 200, 255], PATTERN.light);
    }
    // What came out of somebody's pockets: a spoon, a duck, a second spoon.
    for (const [k, a] of [-0.42, 0.1].entries()) {
      o.round(a, -d + 0.2, 0.05, [1.3, 1.32], STEEL);
      const c = k + dice > 0.4 ? STEEL : WHITE;
      o.box([a + 0.04, a + 0.24], [-d + 0.185, -d + 0.215], [1.3, 1.315], c);
    }
    o.round(-0.14, -d + 0.2, 0.06, [1.3, 1.4], [250, 214, 60]);
    o.box([l - 0.36, l - 0.14], [-d + 0.08, -d + 0.3], [1.3, 1.33], PAPER);
    const lamp: Colour = [255, 230, 160];
    o.box([-l + 0.12, -l + 0.2], [-d + 0.14, -d + 0.22], [1.3, 1.62], lamp, PATTERN.light);
  },
  /** A bench with a rail over it, to cuff somebody to. */
  cuffbench({ o, l, d }) {
    o.box([-l + 0.04, l - 0.04], [-d + 0.06, d - 0.06], [0.38, 0.46], [120, 126, 142]);
    for (const a of [-l + 0.2, l - 0.2])
      o.box([a - 0.05, a + 0.05], [-0.14, 0.14], [0, 0.38], IRON);
    o.beam([-l + 0.1, d - 0.08, 0.95], [l - 0.1, d - 0.08, 0.95], 0.06, STEEL);
    for (const a of [-l * 0.5, l * 0.5]) {
      o.round(a, d - 0.1, 0.07, [0.8, 0.86], [220, 224, 234]);
      o.round(a + 0.12, d - 0.14, 0.07, [0.74, 0.8], [220, 224, 234]);
    }
  },
  /** A cabinet with a glass that glows green under your fingers. */
  fingerprinter({ o, dice }) {
    o.box([-0.34, 0.34], [-0.1, 0.42], [0, 1.5], WHITE);
    o.box([-0.34, 0.34], [-0.38, -0.1], [0, 1.02], [206, 210, 220]);
    o.box([-0.18, 0.18], [-0.33, -0.15], [1.02, 1.06], [90, 255, 160], PATTERN.light);
    for (let k = 0; k < 4; k++)
      o.box([-0.13 + k * 0.08, -0.09 + k * 0.08], [-0.28, -0.2], [1.06, 1.07], [30, 110, 70]);
    o.box([-0.28, 0.28], [0, 0.1], [1.5, 1.54], [120, 190, 255], PATTERN.light);
    void dice;
  },
  /** Black lines for how tall you are, that go on over the floor, and a camera on legs. */
  heightwall({ o, l, d }) {
    o.box([-l, l], [d - 0.12, d], [0, 2.1], [206, 208, 216]);
    for (let k = 0; k < 6; k++) {
      const b = d - 0.18 - k * 0.12;
      const w = k % 2 ? l * 0.7 : l - 0.05;
      o.box([-w, w], [b - 0.015, b + 0.015], [0.02, 0.035], DARK);
    }
    o.box([-l, l], [d - 0.1, d - 0.02], [2.1, 2.14], WHITE);
    for (let a = -l + 0.15; a < l; a += 0.3)
      o.box([a, a + 0.04], [d - 0.1, d - 0.02], [2.14, 2.15], DARK);
  },
  /** A block of concrete with a blue mattress, a pillow and half a blanket. */
  cellbed({ o, l, d, dice }) {
    o.box([-l, l], [-d + 0.04, d - 0.04], [0, 0.36], [138, 140, 150]);
    o.box([-l + 0.06, l - 0.06], [-d + 0.1, d - 0.1], [0.36, 0.48], [70, 110, 176]);
    o.box([-l + 0.12, -l + 0.46], [-0.24, 0.24], [0.48, 0.58], [226, 230, 238]);
    // Folded, when nobody is in it.
    const c: Colour = dice > 0.5 ? [120, 96, 80] : [104, 112, 124];
    o.box([l - 0.6, l - 0.1], [-0.3, 0.3], [0.48, 0.56], c);
    o.box([l - 0.6, l - 0.1], [-0.05, 0], [0.56, 0.57], WHITE);
  },
  steeltoilet({ o }) {
    o.box([-0.3, 0.3], [0.12, 0.44], [0, 0.95], STEEL);
    o.round(0, 0.28, 0.12, [0.95, 0.96], [96, 104, 118]);
    o.beam([0, 0.42, 1.08], [0, 0.28, 1.06], 0.05, WHITE);
    o.round(0, -0.12, 0.25, [0, 0.42], [150, 156, 170]);
    o.round(0, -0.12, 0.15, [0.42, 0.43], [70, 92, 110]);
  },
  // --- Only in a prison ---
  /** A shelf of steel with a stool on an arm. Somebody counts the days on it. */
  celltable({ o, l, d, dice }) {
    o.box([-l + 0.08, l - 0.08], [0, d - 0.02], [0.68, 0.74], STEEL);
    o.box([-0.06, 0.06], [d - 0.2, d - 0.08], [0, 0.68], IRON);
    o.round(0, -0.24, 0.17, [0.4, 0.46], [150, 156, 170]);
    o.box([-0.03, 0.03], [-0.24, 0.1], [0.3, 0.36], IRON);
    for (let k = 0; k < 4; k++) {
      o.box([-0.24 + k * 0.05, -0.22 + k * 0.05], [0.16, 0.3], [0.74, 0.75], DARK);
    }
    if (dice > 0.4) o.round(0.2, 0.2, 0.05, [0.74, 0.84], WHITE);
  },
  /** A press as big as a car, a roll of steel on the left, and yellow plates in a pile on the right. */
  platepress({ o, l, d, dice }) {
    o.box([-l + 0.1, l - 0.1], [-d + 0.3, d - 0.2], [0, 0.8], IRON);
    o.round(-l + 0.6, 0.05, 0.45, [0.8, 1.3], STEEL);
    o.round(-l + 0.6, 0.05, 0.14, [1.3, 1.32], DARK);
    o.box([-0.7, 0.6], [-0.5, d - 0.25], [0.8, 1.6], [70, 104, 92]);
    o.box([-0.5, 0.4], [-0.3, 0.3], [1.6, 1.66], [54, 82, 74]);
    o.box([-0.7, 0.6], [-0.62, -0.5], [0.95, 1.05], [250, 206, 60]);
    const high = 0.86 + dice * 0.3;
    o.box([l - 1.2, l - 0.4], [-0.2, 0.2], [0.8, high], [226, 190, 70]);
    o.box([l - 1.1, l - 0.5], [-0.05, 0.05], [high, high + 0.01], DARK);
    o.round(0.48, -0.3, 0.06, [1.6, 1.68], RED, PATTERN.light);
  },
  /** A table with a white cloth, two candles and an open book: for whoever believes in something. */
  altar({ o, l, d }) {
    o.box([-l + 0.1, l - 0.1], [-d + 0.14, d - 0.1], [0, 0.94], WHITE);
    o.box([-0.2, 0.2], [-d + 0.12, d - 0.08], [0.94, 0.96], [150, 70, 60]);
    o.box([-0.17, 0.17], [-0.12, 0.12], [0.96, 1.0], PAPER);
    o.box([-0.01, 0.01], [-0.12, 0.12], [1.0, 1.01], DARK);
    for (const a of [-l + 0.3, l - 0.3]) {
      o.round(a, 0, 0.05, [0.94, 1.16], PAPER);
      o.round(a, 0, 0.03, [1.16, 1.22], [255, 206, 110], PATTERN.light);
    }
  },
  /** Bolted to the floor, with a bar for the cuffs. One of the chairs is red, and nobody says why. */
  steeltable({ o, dice }) {
    o.box([-0.5, 0.5], [-0.42, 0.42], [0.7, 0.76], STEEL);
    o.box([-0.08, 0.08], [-0.08, 0.08], [0, 0.7], IRON);
    o.beam([-0.36, -0.12, 0.86], [-0.36, 0.12, 0.86], 0.05, [220, 224, 234]);
    sheet(o, 0.2, 0.1, 0.12, 0.09, 0.76, PAPER);
    o.round(0.3, -0.26, 0.06, [0.76, 0.86], WHITE);
    const seat = (a: number, b: number, back: [number, number], c: Colour) => {
      o.box([a - 0.19, a + 0.19], [b - 0.19, b + 0.19], [0.38, 0.45], c);
      const [p, q] = [a + back[0] * 0.2, b + back[1] * 0.2];
      const [w, h] = back[0] ? [0.03, 0.19] : [0.19, 0.03];
      o.box([p - w, p + w], [q - h, q + h], [0.45, 0.88], c);
    };
    seat(-0.74, 0, [-1, 0], RED);
    seat(0.76, 0, [1, 0], [92, 98, 112]);
    seat(0.1 + dice * 0.1, 0.72, [0, 1], [92, 98, 112]);
  },
  /** A white bench with a blue lamp, a microscope and small bottles. */
  labbench({ o, l, d, dice }) {
    o.box([-l, l], [-d + 0.06, d], [0, 0.88], [190, 198, 210]);
    o.box([-l, l], [-d + 0.02, d], [0.88, 0.94], WHITE);
    const at = -l * 0.45;
    o.box([at - 0.12, at + 0.12], [-0.12, 0.14], [0.94, 0.98], DARK);
    o.beam([at, 0.12, 0.98], [at, -0.02, 1.34], 0.07, DARK);
    o.round(at, -0.05, 0.05, [1.05, 1.42], STEEL);
    o.beam([l * 0.5, d - 0.1, 0.94], [l * 0.34, 0, 1.36], 0.04, IRON);
    o.round(l * 0.32, -0.04, 0.16, [1.3, 1.38], [90, 130, 255], PATTERN.light);
    const bottles: Colour[] = [RED, [90, 200, 130], [250, 210, 80], [120, 170, 250]];
    for (let k = 0; k < 6; k++) {
      const c = pick(bottles, roll(dice, k) * 4);
      o.round(-0.14 + k * 0.09, d - 0.18, 0.03, [0.94, 1.08], c);
    }
  },
  /** By dice: a bench with weights, a punching bag, or something to run on without getting anywhere. */
  gymbench({ o, dice }) {
    const mat: Colour = [44, 60, 118];
    o.box([-0.94, 0.94], [-0.94, 0.94], [0, 0.03], mat);
    if (dice < 0.6) {
      o.box([-0.2, 0.2], [-0.78, 0.5], [0.36, 0.46], [178, 40, 44]);
      for (const a of [-0.46, 0.46]) o.box([a - 0.04, a + 0.04], [0.32, 0.4], [0, 1.05], STEEL);
      o.beam([-0.86, 0.36, 1.08], [0.86, 0.36, 1.08], 0.05, [222, 226, 236]);
      for (const s of [-1, 1])
        for (const [k, r] of [0.27, 0.21].entries()) {
          const a = s * (0.6 + k * 0.1);
          o.box([a - 0.035, a + 0.035], [0.36 - r, 0.36 + r], [1.08 - r, 1.08 + r], DARK);
        }
    } else if (dice < 0.8) {
      o.beam([0, 0.8, 0], [0, 0.8, 2.2], 0.12, IRON);
      o.beam([0, 0.8, 2.2], [0, 0, 2.2], 0.1, IRON);
      o.round(0, 0, 0.24, [0.8, 1.9], [190, 44, 48]);
      o.round(0, 0, 0.12, [1.9, 1.94], DARK);
    } else {
      o.box([-0.38, 0.38], [-0.86, 0.6], [0.03, 0.2], [60, 62, 74]);
      o.box([-0.28, 0.28], [-0.82, 0.5], [0.2, 0.22], DARK);
      o.box([-0.38, 0.38], [0.6, 0.72], [0.03, 1.2], IRON);
      o.box([-0.2, 0.2], [0.5, 0.6], [1.12, 1.18], [120, 255, 170], PATTERN.light);
    }
  },
  /** One of our own cars, standing still. In a longer place there is a van. */
  parked({ o, l, dice }) {
    if (l > 3) drawVehicle(o, VAN, { colour: [38, 52, 96], dice });
    else drawVehicle(o, PATROL, { colour: [236, 238, 246], dice });
  },
  /** A low cage with straw, and somebody asleep in it. */
  kennel({ o, dice, clock }) {
    o.box([-0.94, 0.94], [-0.94, 0.94], [0, 0.06], [118, 112, 108]);
    o.box([-0.7, 0.3], [-0.1, 0.8], [0.06, 0.14], [226, 196, 112]);
    const fur = pick(FURS, dice * 9);
    const breath = Math.sin(clock * 1.6 + dice * 9) * 0.015;
    o.round(-0.2, 0.32, 0.3, [0.14, 0.38 + breath], fur);
    o.round(0.12, 0.2, 0.16, [0.14, 0.44], fur);
    o.box([0.2, 0.36], [0.12, 0.24], [0.2, 0.32], fur);
    o.box([-0.52, -0.42], [0.1, 0.3], [0.14, 0.24], fur);
    o.round(0.6, -0.6, 0.16, [0.06, 0.18], [190, 60, 60]);
    o.round(0.6, -0.6, 0.11, [0.18, 0.19], [120, 180, 220]);
    for (const s of [-0.94, 0.94]) {
      o.beam([-0.94, s, 1.1], [0.94, s, 1.1], 0.05, STEEL);
      o.beam([s, -0.94, 1.1], [s, 0.94, 1.1], 0.05, STEEL);
    }
    for (let k = 0; k <= 8; k++) {
      const p = -0.94 + k * 0.235;
      for (const s of [-0.94, 0.94]) {
        o.box([p - 0.015, p + 0.015], [s - 0.015, s + 0.015], [0, 1.1], STEEL);
        o.box([s - 0.015, s + 0.015], [p - 0.015, p + 0.015], [0, 1.1], STEEL);
      }
    }
  },
  /** Two low walls and a shelf with ears on it, for who shoots. */
  rangebooth({ o, l, d }) {
    for (const a of [-l, l - 0.08]) o.box([a, a + 0.08], [-d, d], [0, 1.35], [70, 76, 94]);
    o.box([-l, l], [d - 0.4, d - 0.1], [0.92, 0.98], [150, 156, 172]);
    o.box([-0.1, 0.1], [d - 0.34, d - 0.16], [0.98, 1.05], [240, 190, 50]);
    o.box([l - 0.36, l - 0.14], [d - 0.34, d - 0.18], [0.98, 1.1], [190, 146, 96]);
  },
  /** A man of paper on black rubber, with holes everywhere but in the middle. */
  targets({ o, l, d, dice }) {
    o.box([-l, l], [0.1, d], [0, 1.7], [38, 38, 46]);
    o.box([-0.3, 0.3], [-0.24, 0.1], [1.5, 1.54], WHITE);
    o.box([-0.18, 0.18], [-0.2, -0.02], [1.54, 1.56], DARK);
    o.round(0, 0.04, 0.08, [1.54, 1.56], DARK);
    for (let k = 0; k < 5; k++) {
      const a = (k % 2 ? 1 : -1) * (0.2 + roll(dice, k) * 0.08);
      o.round(a, -0.2 + roll(dice, k + 5) * 0.24, 0.02, [1.56, 1.57], RED);
    }
  },
  sink({ o, l, d }) {
    o.box([-l + 0.06, l - 0.06], [-0.1, d], [0, 0.84], WHITE);
    o.box([-l + 0.16, l - 0.16], [0, d - 0.14], [0.84, 0.86], [160, 206, 226]);
    o.beam([0, d - 0.06, 1.06], [0, d - 0.26, 1.02], 0.05, STEEL);
  },
} satisfies Record<string, Drawing>;

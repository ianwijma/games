/** Tractors with the machine they pull, and boats with the water they push aside. */
import { colourOf, vehicleOf } from "../drive/vehicles";
import { BOATS, type BoatName, type Implement, type Rounder } from "../traffic/rounds";
import type { Life } from "./life";
import { type Colour, PATTERN, type Solids } from "./solids";
import { drawVehicle } from "./vehicles";

const STEEL: Colour = [150, 154, 166];
const IRON: Colour = [70, 72, 84];
const WHITE: Colour = [234, 234, 238];
const WOOD: Colour = [168, 120, 76];
const RED: Colour = [196, 60, 50];
const FOAM: Colour = [120, 156, 190];
const TRACTOR = vehicleOf("clodhopper");

/** What hangs behind a tractor. `o` stands in the middle of the tractor. */
function implement(o: Solids, kind: Implement, clock: number) {
  switch (kind) {
    case "plough":
      o.beam([-2.4, 0, 0.7], [-3.2, 0, 0.7], 0.24, IRON);
      for (let k = 0; k < 5; k++) {
        const [a, b] = [-3.2 - k * 0.62, -1.9 + k * 0.95];
        o.box([a - 0.4, a + 0.4], [b - 0.14, b + 0.14], [0.05, 0.6], STEEL);
      }
      o.beam([-3, -2, 0.8], [-5.9, 2.2, 0.8], 0.26, RED);
      return;
    case "drill":
      o.box([-4.6, -3.4], [-3, 3], [0.6, 1.5], [56, 120, 80]);
      o.box([-4.4, -3.6], [-2.8, 2.8], [1.5, 1.55], [196, 170, 96]);
      for (let b = -2.8; b <= 2.8; b += 0.56) {
        o.box([-5.2, -4.6], [b - 0.05, b + 0.05], [0.1, 0.5], IRON);
      }
      o.beam([-2.4, 0, 0.7], [-3.4, 0, 0.7], 0.24, IRON);
      return;
    case "sprayer":
      o.box([-5.2, -2.9], [-1.1, 1.1], [0.6, 2], [226, 226, 214]);
      o.box([-5.6, -5.4], [-9, 9], [1.1, 1.25], RED);
      for (let b = -8.6; b <= 8.7; b += 1.6) {
        // Mist under the arms.
        const t = (clock * 1.7 + b * 0.31) % 1;
        const a = -6 - t * 1.8;
        o.box([a - 0.5, a + 0.5], [b - 0.5, b + 0.5], [0.4, 0.45], [150, 176, 150]);
      }
      return;
    case "mower":
      o.box([-4.4, -3], [-3.4, 3.4], [0.35, 0.8], [220, 160, 50]);
      for (const b of [-2.3, 0, 2.3]) o.round(-3.7, b, 0.9, [0.8, 0.86], [200, 140, 40]);
      o.beam([-2.4, 0, 0.7], [-3, 0, 0.7], 0.24, IRON);
      return;
    case "cart":
      o.beam([-2.4, 0, 0.7], [-3.1, 0, 0.7], 0.2, IRON);
      o.box([-6.6, -3.1], [-1.1, 1.1], [0.6, 1.3], WOOD, PATTERN.planks);
      for (let k = 0; k < 8; k++) {
        const [a, b] = [-6.1 + (k % 4) * 0.85, k < 4 ? -0.5 : 0.5];
        const c: Colour =
          k % 3 === 0 ? [214, 70, 110] : k % 3 === 1 ? [240, 190, 70] : [150, 90, 180];
        o.box([a - 0.34, a + 0.34], [b - 0.38, b + 0.38], [1.3, 1.55], c);
      }
  }
}

/** Gulls that follow a plough. */
function gulls(o: Solids, clock: number, dice: number) {
  for (let k = 0; k < 6; k++) {
    const t = clock * (0.5 + 0.1 * k) + k * 1.9 + dice * 9;
    const [a, b] = [-9 + Math.cos(t) * (2.5 + k * 0.5), Math.sin(t * 1.3) * 4];
    const z = 3 + Math.sin(t * 2.1) * 1.4;
    const flap = Math.sin(clock * 9 + k * 2) * 0.16;
    o.beam([a, b - 0.4, z + flap], [a, b, z], 0.14, WHITE);
    o.beam([a, b, z], [a, b + 0.4, z + flap], 0.14, WHITE);
  }
}

/** Two lines of foam that fan out behind a boat. */
function wake(o: Solids, long: number, wide: number, v: number, clock: number) {
  const steps = Math.min(9, 3 + Math.round(v));
  for (let k = 0; k < steps; k++) {
    const t = (k + ((clock * 1.2) % 1)) / steps;
    const a = -long / 2 - t * (long * 0.9 + v * 2);
    const b = wide * 0.4 + t * (wide * 0.6 + v * 0.35);
    const size = (0.28 + 0.03 * long) * (1.2 - t);
    for (const s of [-1, 1]) {
      o.box([a - size * 2, a + size], [s * b - size, s * b + size], [0.02, 0.05], FOAM);
    }
  }
  o.box([-long / 2 - 2.4, -long / 2], [-wide * 0.3, wide * 0.3], [0.02, 0.05], [150, 180, 206]);
}

/** A hull: a box with a bow of ever smaller ones. */
function hull(o: Solids, long: number, wide: number, high: number, c: Colour) {
  const [l, w] = [long / 2, wide / 2];
  // In pieces, so half of it can lie under a bridge.
  const parts = Math.ceil((l * 1.45) / 2.6);
  for (let k = 0; k < parts; k++) {
    const [t0, t1] = [k / parts, (k + 1) / parts];
    o.box([-l + l * 1.45 * t0, -l + l * 1.45 * t1], [-w, w], [0, high], c);
  }
  const steps = long > 20 ? 6 : 4;
  for (let k = 0; k < steps; k++) {
    const [t0, t1] = [k / steps, (k + 1) / steps];
    const half = w * Math.sqrt(1 - t1 * t1 * 0.94);
    o.box([l * (0.45 + 0.55 * t0), l * (0.45 + 0.55 * t1)], [-half, half], [0, high], c);
  }
}

const HULLS: Colour[] = [
  [226, 228, 234],
  [44, 82, 142],
  [186, 54, 50],
  [40, 104, 100],
  [232, 176, 66],
];

const BOAT: Record<BoatName, (o: Solids, dice: number, clock: number) => void> = {
  speedboat(o, dice) {
    const c = HULLS[Math.floor(dice * 5)] as Colour;
    hull(o, 7, 2.5, 0.8, c);
    o.box([-3.1, 0.6], [-0.9, 0.9], [0.8, 0.84], WOOD, PATTERN.planks);
    o.box([0.5, 0.9], [-1, 1], [0.8, 1.3], [90, 130, 160]);
    for (const b of [-0.5, 0.5]) o.box([-0.9, -0.3], [b - 0.28, b + 0.28], [0.84, 1.1], WHITE);
    o.round(-0.5, -0.5, 0.17, [1.1, 1.75], [226, 160, 60]);
    o.box([-3.8, -3.2], [-0.3, 0.3], [0.3, 1.2], IRON);
  },
  sailboat(o, dice, clock) {
    hull(o, 10, 3.2, 0.9, WHITE);
    o.box([-3.6, 2.2], [-1.1, 1.1], [0.9, 0.94], WOOD, PATTERN.planks);
    o.box([-0.8, 1.6], [-0.8, 0.8], [0.94, 1.4], WHITE);
    o.box([0.95, 1.1], [-0.08, 0.08], [0.9, 12], [206, 206, 214]);
    // The sail leans to one side, or from above you would only see a line.
    const swing = 0.9 + 0.12 * Math.sin(clock * 0.7 + dice * 9);
    const c = dice > 0.6 ? WHITE : (HULLS[1 + Math.floor(dice * 6)] ?? WHITE);
    for (let k = 0; k < 6; k++) {
      const z = 2 + k * 1.6;
      const deep = 4.4 * (1 - k / 6.4);
      o.beam(
        [0.9, 0, z],
        [0.9 - deep, deep * 0.34 * swing, z],
        0.62 - k * 0.05,
        c,
        PATTERN.plain,
        1.5,
      );
    }
    o.beam([4.7, 0, 1.2], [1.2, 0.5 * swing, 7], 0.5, WHITE, PATTERN.plain, 0.3);
  },
  trawler(o, dice) {
    hull(o, 16, 5, 1.7, dice > 0.5 ? [44, 92, 130] : [150, 52, 46]);
    o.box([-7.4, 5], [-2.1, 2.1], [1.7, 1.74], WOOD, PATTERN.planks);
    o.box([1.4, 4.4], [-1.6, 1.6], [1.7, 4.4], WHITE);
    o.box([1.8, 4.1], [-1.2, 1.2], [4.4, 4.5], [120, 126, 140]);
    o.box([-3.4, -3.1], [-0.15, 0.15], [1.7, 7], GOLD);
    o.beam([-3.2, 0, 6.4], [-7.2, 0, 4.2], 0.16, GOLD);
    for (const b of [-1.2, 1.2]) o.round(-5.6, b, 0.7, [1.74, 2.5], [70, 130, 110]);
    o.box([-2.4, -0.6], [-1.2, 1.2], [1.74, 2.3], [206, 150, 70]);
  },
  ferry(o, _dice, clock) {
    hull(o, 34, 10, 2.6, WHITE);
    o.box([-15.5, 8], [-4.4, 4.4], [2.6, 2.65], [110, 122, 138]);
    for (let k = 0; k < 8; k++) {
      const [a, b] = [-13.6 + (k % 4) * 5, k < 4 ? -2.2 : 2.2];
      o.box([a - 2, a + 2], [b - 0.9, b + 0.9], [2.65, 4], HULLS[k % 5] as Colour);
      o.box([a - 0.9, a + 0.7], [b - 0.8, b + 0.8], [4, 4.05], [40, 48, 66]);
    }
    o.box([8, 13], [-4, 4], [2.6, 5.4], WHITE);
    o.box([9.4, 12], [-3.4, 3.4], [5.4, 7.4], [44, 92, 150]);
    o.round(7, 0, 1, [5.4, 8], RED);
    const t = (clock * 0.3) % 1;
    o.round(7 - t * 6, t, 0.8 + t, [8 + t * 3, 8.4 + t * 3], [120, 118, 126]);
  },
  barge(o, dice) {
    hull(o, 38, 7.5, 1.6, [62, 58, 70]);
    const c: Colour = dice > 0.66 ? [60, 58, 66] : dice > 0.33 ? [206, 178, 120] : [150, 86, 62];
    for (let a = -11; a < 14; a += 2.5) o.box([a, a + 2.5], [-3, 3], [1.6, 1.7], IRON);
    for (let k = 0; k < 5; k++) o.heap(-8.4 + k * 4.9, 0, 2.7, 1.7, c);
    o.box([-17.6, -13], [-2.7, 2.7], [1.6, 4.4], WHITE);
    o.box([-17, -13.6], [-2.1, 2.1], [4.4, 4.5], RED);
  },
  tug(o) {
    hull(o, 13, 5, 1.8, [40, 44, 62]);
    for (let k = -3; k <= 3; k++) {
      for (const b of [-2.6, 2.6]) o.round(k * 1.4 - 1, b, 0.4, [0.9, 1.5], [30, 28, 36]);
    }
    o.box([-1, 3], [-1.6, 1.6], [1.8, 4.6], [222, 120, 50]);
    o.box([-0.6, 2.6], [-1.2, 1.2], [4.6, 4.7], WHITE);
    o.round(-2, 0, 0.7, [1.8, 5.4], [220, 70, 50]);
  },
};
const GOLD: Colour = [226, 178, 70];

/** A machine without its tractor. */
export function drawLeft(life: Life, r: Rounder) {
  if (r.tractor) implement(life.solids.at(r.x, r.y, r.dx, r.dy), r.tractor, 0);
}

export function drawRound(
  life: Life,
  r: Rounder,
  clock: number,
  plain: boolean,
  under: ((x: number, y: number) => boolean) | null,
) {
  const o = life.solids.at(r.x, r.y, r.dx, r.dy);
  if (r.boat) {
    const { long, wide } = BOATS[r.boat];
    // The sea lies a little below the ground, and it rolls.
    o.covered = under;
    if (!plain) wake(o, long, wide, r.v, clock);
    BOAT[r.boat](o, r.dice, clock);
    o.covered = null;
    if (life.dark > 0.2) {
      life.glow(r.x + r.dx * long * 0.4, r.y + r.dy * long * 0.4, long * 0.7 + 4, [
        255,
        230,
        170,
        90 * life.dark,
      ]);
    }
    return;
  }
  if (!r.tractor) return;
  drawVehicle(o, TRACTOR, {
    colour: colourOf(TRACTOR, r.dice),
    dice: r.dice,
    braking: false,
    clock,
    rider: true,
  });
  implement(life.solids.at(r.x, r.y, r.dx, r.dy), r.tractor, clock);
  if (plain) return;
  if (r.tractor === "plough") gulls(life.solids.at(r.x, r.y, r.dx, r.dy), clock, r.dice);
  life.beams(r.x, r.y, r.dx, r.dy, TRACTOR.long, false);
}

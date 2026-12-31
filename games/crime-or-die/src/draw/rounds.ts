/** Tractors with the machine they pull, and boats with the water they push aside. */
import { colourOf, ON_ROUND, vehicleOf } from "../drive/vehicles";
import { matesOn } from "../play/riders";
import {
  BOATS,
  type BoatName,
  type Implement,
  PAINTS,
  paintOf,
  type Rounder,
} from "../traffic/rounds";
import { hull, wake } from "./boats";
import { drawCrew } from "./crews";
import type { Layers } from "./layers";
import { drawRailing } from "./rails";
import { drawShip } from "./ship";
import { type Colour, PATTERN, type Solids } from "./solids";
import { drawVehicle } from "./vehicles";
import { lay, liesAt } from "./water";

const STEEL: Colour = [150, 154, 166];
const IRON: Colour = [70, 72, 84];
const WHITE: Colour = [234, 234, 238];
const WOOD: Colour = [168, 120, 76];
const RED: Colour = [196, 60, 50];
const TRACTOR = vehicleOf("clodhopper");
const [BOXSHIP, SPLASHBACK] = [vehicleOf("debtor"), vehicleOf("splashback")];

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

/** The hulls of those that work, those that sail, and their second colours (feedback 298). */
const [WORKS, SAILS, CLOTHS, HOUSES]: readonly (readonly Colour[])[] = [
  [
    [44, 92, 130],
    [150, 52, 46],
    [48, 104, 78],
    [206, 200, 186],
    [52, 56, 70],
    [204, 118, 48],
    [58, 130, 134],
  ],
  [
    [234, 234, 238],
    [42, 62, 112],
    [240, 226, 190],
    [130, 44, 58],
    [46, 118, 112],
    [60, 92, 66],
    [40, 42, 52],
  ],
  [
    [234, 234, 238],
    [234, 234, 238],
    [196, 74, 60],
    [226, 190, 120],
    [60, 100, 160],
    [70, 140, 130],
    [232, 140, 70],
  ],
  [
    [234, 234, 238],
    [222, 120, 50],
    [232, 196, 90],
    [204, 214, 224],
  ],
];
/** One of a list, always the same one for the same dice. `salt` makes it another roll than the last one. */
const one = (list: readonly Colour[] | undefined, dice: number, salt: number): Colour =>
  list?.[Math.floor(((dice * 7919 * salt) % 1) * list.length)] ?? WHITE;
/** `moored`: it lies at a quay, and nobody took it yet. */
type DrawBoat = (o: Solids, dice: number, clock: number, moored?: boolean) => void;

const BOAT: Record<BoatName, DrawBoat> = {
  // The same one as at a pier. Who is on it: see `crews.ts`.
  speedboat(o, dice, clock) {
    drawVehicle(o, SPLASHBACK, { colour: paintOf({ dice }), dice, clock });
  },
  sailboat(o, dice, clock, moored = false) {
    const paint = one(SAILS, dice, 2);
    hull(o, 10, 3.2, 0.9, paint);
    hull(o, 10.05, 3.26, 0.78, one(CLOTHS, dice, 11), 0.62);
    o.box([-3.6, 2.2], [-1.1, 1.1], [0.9, 0.94], WOOD, PATTERN.planks);
    o.box([-0.8, 1.6], [-0.8, 0.8], [0.94, 1.4], WHITE);
    o.box([0.95, 1.1], [-0.08, 0.08], [0.9, 12], [206, 206, 214]);
    const c = one(CLOTHS, dice, 7);
    if (moored) {
      // Rolled up on its boom, and the small one along the wire at the front.
      o.beam([0.9, 0, 2.1], [-3.5, 0, 2.1], 0.34, c);
      o.beam([4.7, 0, 1.2], [1.3, 0, 10.6], 0.14, WHITE);
      return;
    }
    // The sail leans to one side, or from above you would only see a line.
    const swing = 0.9 + 0.12 * Math.sin(clock * 0.7 + dice * 9);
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
    hull(o, 16, 5, 1.7, one(WORKS, dice, 2));
    hull(o, 16.06, 5.06, 1.62, one(HOUSES, dice, 11), 1.4);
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
      o.box([a - 2, a + 2], [b - 0.9, b + 0.9], [2.65, 4], PAINTS[k % 5] as Colour);
      o.box([a - 0.9, a + 0.7], [b - 0.8, b + 0.8], [4, 4.05], [40, 48, 66]);
    }
    // Narrow enough to walk past it on both sides (feedback 330).
    o.box([8, 13], [-2.7, 2.7], [2.6, 5.4], WHITE);
    o.box([9.4, 12], [-2.5, 2.5], [5.4, 7.4], [44, 92, 150]);
    o.round(7, 0, 1, [5.4, 8], RED);
    drawRailing(o, "ferrywell", STEEL);
    const t = (clock * 0.3) % 1;
    o.round(7 - t * 6, t, 0.8 + t, [8 + t * 3, 8.4 + t * 3], [120, 118, 126]);
  },
  barge(o, dice) {
    hull(o, 38, 7.5, 1.6, [62, 58, 70]);
    const c: Colour = dice > 0.66 ? [60, 58, 66] : dice > 0.33 ? [206, 178, 120] : [150, 86, 62];
    for (let a = -11; a < 14; a += 2.5) o.box([a, a + 2.5], [-3, 3], [1.6, 1.7], IRON);
    // On top of its deck, and not below it: there you only saw the tips. With room to walk past on both sides.
    for (let k = 0; k < 5; k++) {
      for (let n = 0; n < 4; n++) {
        const shade = 0.82 + n * 0.1;
        const own: Colour = [c[0] * shade, c[1] * shade, c[2] * shade];
        const up = 1.7 + n * 0.4;
        o.round(-8.2 + k * 4.8, 0, 2.3 * (1 - n * 0.24), [up, up + 0.4], own);
      }
    }
    o.box([-17.6, -13], [-2.7, 2.7], [1.6, 4.4], WHITE);
    o.box([-17, -13.6], [-2.1, 2.1], [4.4, 4.5], RED);
    drawRailing(o, "dead-weight", IRON);
  },
  tug(o, dice) {
    hull(o, 13, 5, 1.8, one(WORKS, dice, 4));
    for (let k = -3; k <= 3; k++) {
      for (const b of [-2.6, 2.6]) o.round(k * 1.4 - 1, b, 0.4, [0.9, 1.5], [30, 28, 36]);
    }
    o.box([-1, 3], [-1.6, 1.6], [1.8, 4.6], one(HOUSES, dice, 13));
    o.box([-0.6, 2.6], [-1.2, 1.2], [4.6, 4.7], WHITE);
    o.round(-2, 0, 0.7, [1.8, 5.4], [220, 70, 50]);
  },
  boxship(o, dice) {
    // From this far you do not see its railing. Close by it is a real one: see `draw/loose.ts`.
    drawShip(o, { colour: colourOf(BOXSHIP, dice), dice, plain: true });
  },
};
const GOLD: Colour = [226, 178, 70];
/** The same one, once somebody took it: by the name of that vehicle. */
const TAKEN = new Map(Object.entries(ON_ROUND).map(([round, name]) => [name, round as BoatName]));
/** Draws one that came off its round, or that lies at a quay: `moored`. False: this is no boat of those. */
export function drawOffRound(
  o: Solids,
  name: string,
  dice: number,
  clock: number,
  moored = false,
): boolean {
  const round = name === "splashback" ? undefined : TAKEN.get(name);
  if (round) BOAT[round](o, dice, clock, moored);
  return round !== undefined;
}

/** A machine without its tractor. */
export function drawLeft(life: Layers, r: Rounder) {
  if (r.tractor) implement(life.solids.at(r.x, r.y, r.dx, r.dy), r.tractor, 0);
}

export function drawRound(
  life: Layers,
  r: Rounder,
  clock: number,
  plain: boolean,
  under: ((x: number, y: number) => boolean) | null,
) {
  const o = life.solids.at(r.x, r.y, r.dx, r.dy);
  if (r.boat) {
    const { long, wide } = BOATS[r.boat];
    const { sea } = life;
    if (sea && !under && !plain && r.boat !== "boxship") {
      const dir = Math.atan2(r.dy, r.dx);
      const at = { x: r.x, y: r.y, dir };
      const lies = liesAt(sea, { ...at, long, wide });
      const own = lay(o, r.x, r.y, dir, lies);
      BOAT[r.boat](own, r.dice, clock);
      own.straight();
      const v = vehicleOf(ON_ROUND[r.boat] ?? "splashback");
      const { dice } = r;
      drawCrew(life.solids, at, v, { dice, clock, steers: true, mates: matesOn(v, dice) }, lies);
    } else {
      o.covered = under;
      if (!plain && !sea) wake(o, long, wide, r.v, clock);
      BOAT[r.boat](o, r.dice, clock);
      o.covered = null;
    }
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

/**
 * What every weapon looks like, and how somebody holds it: the sister of the list in `people/arms.ts`. The compiler says when one is missing
 * here. `gun.ts` draws one, and the arms of who holds it are in `gunner` of `folk/armed.ts`. How it looks while it flies is in `FLIES` of
 * `features/shells/draw.ts`: that goes by its shot, and the compiler asks for that too.
 */
import type { ArmId } from "../people/arms";
import { type Colour, PATTERN, type Solids } from "./solids";

export const STEEL: Colour = [186, 190, 204];
export const DARK: Colour = [44, 42, 54];
const WOOD: Colour = [150, 96, 56];
export const BRASS: Colour = [255, 206, 90];
export const OLIVE: Colour = [98, 110, 66];
const GLASS: Colour = [70, 150, 92];
export const RED: Colour = [214, 58, 48];
const FUR: Colour = [160, 104, 178];
const SNOUT: Colour = [236, 214, 244];

/** Where one is drawn: it begins `a` metres ahead and `b` to the side, `z` high, and is `k` times as big as it really is. */
export interface GunAt {
  readonly o: Solids;
  readonly a: number;
  readonly b: number;
  readonly z: number;
  readonly k: number;
  /** Half as wide as it is there. */
  readonly half: number;
  /** Of barrels that go round, in radians. */
  readonly turn: number;
  /** A piece of it: from where to where along it, how wide compared with all of it, and how high. */
  part(from: number, to: number, wide: number, high: number, c: Colour, light?: boolean): void;
}
export interface ArmLook {
  /** How long it is, and how wide. */
  size: readonly [long: number, wide: number];
  /** Of the box that it is made on. */
  colour: Colour;
  /** All that is on that box. */
  more?: (at: GunAt) => void;
  /**
   * `short`: before them, in both hands. `long`: against the shoulder, with one hand further along it. `shoulder`: on top of it. `hip`: with
   * one hand behind it and one on top. `throws`: in one hand, back over the shoulder and then forwards.
   */
  held: "short" | "long" | "shoulder" | "hip" | "throws";
  /** It does not jump back with a shot. What somebody `throws` never does, so there this says nothing. */
  steady?: true;
  /** What they have on their back for it, however they hold it. */
  worn?: (o: Solids) => void;
}

/** Null: there is nothing of it to hold. Fists and a bat are arms and hands (`boxer` and `batter` in `folk/armed.ts`), and a cannon is on its tank. */
export const LOOKS: { readonly [A in ArmId]: ArmLook | null } = {
  fists: null,
  bat: null,
  pistol: { size: [0.36, 0.1], colour: STEEL, held: "short" },
  smg: {
    ...{ size: [0.58, 0.13], colour: DARK, held: "long" },
    more({ o, a, b, z, k, part }) {
      // Its magazine sticks out to the side, so you can tell it from above.
      o.box([a + 0.2 * k, a + 0.3 * k], [b, b + 0.26 * k], [z, z + 0.08 * k], STEEL);
      part(0.58, 0.68, 0.5, 0.08, STEEL);
    },
  },
  shotgun: {
    ...{ size: [0.95, 0.12], colour: DARK, held: "long" },
    more({ part }) {
      part(-0.12, 0.26, 1, 0.14, WOOD);
      part(0.45, 0.7, 1.4, 0.13, WOOD);
    },
  },
  molotov: {
    ...{ size: [0.34, 0.15], colour: GLASS, held: "throws" },
    more({ part }) {
      // The neck, and a rag that burns.
      part(0.34, 0.46, 0.5, 0.1, GLASS);
      part(0.46, 0.56, 0.7, 0.13, [255, 176, 70], true);
    },
  },
  rocket: {
    ...{ size: [1.35, 0.22], colour: OLIVE, held: "shoulder" },
    more({ part }) {
      // A wide mouth behind, and the red nose of what is in it.
      part(-0.1, 0.12, 1.5, 0.16, DARK);
      part(0.6, 0.72, 1.2, 0.2, DARK);
      part(1.35, 1.56, 0.7, 0.14, RED);
    },
  },
  flamer: {
    ...{ size: [0.8, 0.13], colour: DARK, held: "long" },
    steady: true,
    more({ part }) {
      part(0.1, 0.4, 1.6, 0.15, RED);
      part(0.8, 0.9, 0.6, 0.13, [120, 190, 255], true);
    },
    worn(o) {
      // Two bottles.
      for (const s of [0.16, -0.16]) o.round(-0.34, s, 0.15, [0.8, 1.5], [206, 66, 52]);
    },
  },
  grenade: {
    ...{ size: [0.24, 0.2], colour: OLIVE, held: "throws" },
    more({ part }) {
      // A band round it, and the lever and the ring on top.
      part(0.09, 0.14, 1.12, 0.14, DARK);
      part(0.24, 0.33, 0.5, 0.13, STEEL);
      part(0.3, 0.38, 0.9, 0.08, BRASS);
    },
  },
  minigun: {
    ...{ size: [0.5, 0.38], colour: DARK, held: "hip" },
    more({ o, a, b, z, k, half, turn, part }) {
      // Six barrels in a ring, a plate that holds them together, and a box with the belt beside it.
      for (let n = 0; n < 6; n++) {
        const way = turn + (n / 6) * Math.PI * 2;
        const [side, up] = [b + Math.cos(way) * 0.14 * k, z + (0.1 + Math.sin(way) * 0.1) * k];
        o.beam([a + 0.45 * k, side, up], [a + 1.4 * k, side, up], 0.11 * k, n % 2 ? STEEL : DARK);
      }
      part(1.12, 1.24, 1, 0.26, BRASS);
      part(0.04, 0.24, 1.2, 0.22, STEEL);
      const box = b + half;
      o.box([a + 0.04 * k, a + 0.46 * k], [box, box + 0.3 * k], [z, z + 0.2 * k], OLIVE);
      o.box([a + 0.2 * k, a + 0.32 * k], [b, box + 0.12 * k], [z + 0.2 * k, z + 0.27 * k], BRASS);
    },
  },
  launcher: {
    ...{ size: [0.86, 0.15], colour: DARK, held: "long" },
    more({ part }) {
      // A drum with six in it.
      part(-0.14, 0.12, 1.1, 0.13, WOOD);
      part(0.24, 0.5, 2.1, 0.2, OLIVE);
      part(0.34, 0.4, 2.2, 0.21, BRASS);
      part(0.78, 0.88, 1.3, 0.14, STEEL);
    },
  },
  fireworks: {
    ...{ size: [0.8, 0.22], colour: RED, held: "long" },
    more({ part }) {
      // A tube with stripes, and one that looks out of it.
      part(0.14, 0.26, 1.06, 0.14, BRASS);
      part(0.4, 0.52, 1.06, 0.14, [96, 182, 255]);
      part(0.66, 0.76, 1.06, 0.14, BRASS);
      part(0.8, 0.96, 0.6, 0.13, [255, 246, 214], true);
    },
  },
  revolver: {
    ...{ size: [0.44, 0.09], colour: BRASS, held: "short" },
    more({ part }) {
      // A round drum in the middle, and a grip of wood.
      part(-0.1, 0.06, 1.1, 0.12, WOOD);
      part(0.1, 0.24, 2.1, 0.15, STEEL);
    },
  },
  rifle: {
    ...{ size: [0.92, 0.13], colour: DARK, held: "long" },
    more({ o, a, b, z, k, part }) {
      // Green, with a bent magazine and a thin barrel.
      part(-0.14, 0.12, 1.15, 0.13, OLIVE);
      o.box([a + 0.3 * k, a + 0.42 * k], [b, b + 0.28 * k], [z, z + 0.09 * k], BRASS);
      part(0.48, 0.74, 1.35, 0.14, OLIVE);
      part(0.92, 1.12, 0.45, 0.09, STEEL);
    },
  },
  sniper: {
    ...{ size: [1.42, 0.09], colour: DARK, held: "long" },
    more({ o, a, b, z, k, part }) {
      // Long and thin, with a scope on top that shines and two feet in front.
      part(-0.16, 0.34, 1.7, 0.13, WOOD);
      part(0.24, 0.62, 1.5, 0.22, DARK);
      part(0.62, 0.67, 1.5, 0.23, [120, 210, 255], true);
      part(1.42, 1.54, 1.7, 0.12, STEEL);
      for (const side of [1, -1]) {
        const foot: [number, number, number] = [a + 1.2 * k, b + side * 0.16 * k, z];
        o.beam([a + 1.02 * k, b, z + 0.05 * k], foot, 0.05 * k, STEEL);
      }
    },
  },
  cannon: null,
  teddy: {
    ...{ size: [0.42, 0.36], colour: FUR, held: "throws" },
    more({ o, a, b, z, k }) {
      // It lies on its back: a belly with a light in it, four paws, a head with ears, and one eye.
      const spot = (at: number, side: number, r: number, high: number, c: Colour, light = false) =>
        o.box(
          [a + (at - r) * k, a + (at + r) * k],
          [b + (side - r) * k, b + (side + r) * k],
          [z, z + high * k],
          c,
          light ? PATTERN.light : 0,
        );
      for (const side of [1, -1]) {
        spot(0, side * 0.14, 0.09, 0.14, FUR);
        spot(0.34, side * 0.24, 0.08, 0.13, FUR);
        spot(0.68, side * 0.16, 0.075, 0.2, FUR);
      }
      spot(0.2, 0, 0.12, 0.17, SNOUT);
      spot(0.2, 0, 0.05, 0.2, RED, true);
      spot(0.54, 0, 0.16, 0.24, FUR);
      spot(0.48, 0, 0.075, 0.28, SNOUT);
      spot(0.58, 0.08, 0.03, 0.29, DARK);
    },
  },
};

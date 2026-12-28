/**
 * The hospitals as drawings: see `plan.ts`, and docs/crime-or-die/research/48-inside-a-full-hospital.md for why they are
 * like this. Each is drawn whole for the building it belongs to, with the street at the bottom, and a space is outside.
 *
 * `#` wall, `=` window or glass wall, `D` the front door, `B` another way out, `Q` the gate for the ambulance. `e` a door for
 * everybody, `d` for who works there, `z` stairs, `L` lift, `x` a room that stays shut. `Y` a bed you wake up in, `b` a bed
 * that is taken, `f` a trolley, `Z` an empty one in a bay, `i` drip, `v` cart, `R` red crash cart, `a` machine, `r` curtain,
 * `6` wheelchair. `O` operating table, `y` tools, `A` arm with X-rays, `w` basin, `X` X-ray table, `H` CT scanner, `j`
 * screens, `l` analyser, `E` fridge with blood, `S` sterile packs, `q` washer. `U` medicine, `P` medicine robot, `K` worktop,
 * `M` cold wall, `F` line with trays, `h` stove, `5` laundry washer, `I` ironing roll, `g` cage on wheels, `n` bins, `8` steel
 * table, `7` ambulance. `C` counter where you can ask for a bed, `N` nurses, `o` and `0` a desk with the chair on the side of
 * the street or on the other side, `c` seats, `s` sofa, `k` table with chairs, `p` plant, `u` coffee, `9` number machine, `4`
 * television, `1` bear, `2` mirrors, `3` fish tank, `t` lockers, `W` toilet. `*` a hole you look down through, `%` presents,
 * `!` flowers, `+` piano, `@` skeleton, `$` safe, `^` the saint, `?` what they found inside somebody, `&` a chair that leans
 * back, `<` treadmill, `>` bars to hold on to, `|` letters to read.
 */
import type { CivicPlan } from "./civicsite";
import { CROSS_GROUND } from "./hospitalcross";
import { CROSS_ABOVE } from "./hospitalcrossup";
import { HOSPITAL } from "./hospitalkit";
import { PARK_GROUND } from "./hospitalpark";
import { PARK_ABOVE } from "./hospitalparkup";
import { SMALL_GROUND } from "./hospitalsmall";
import { SMALLEST_FLOOR } from "./hospitalsmallest";
import { SMALL_ABOVE } from "./hospitalsmallup";
import { TOWER_GROUND } from "./hospitaltower";
import { TOWER_ONE } from "./hospitaltowerone";
import { TOWER_TWO } from "./hospitaltowertwo";

export const PARK: CivicPlan = {
  id: "park",
  what: "hospital",
  design: "hospital-park",
  name: "Back Again General",
  slogan: "We kept your bed warm.",
  sign: "HOSPITAL",
  kit: HOSPITAL,
  // Two flights beside the lift, and both go to the same floor.
  stairs: [{ line: 7, from: 0 }],
  floors: [PARK_GROUND, PARK_ABOVE],
};

export const CROSS: CivicPlan = {
  id: "cross",
  what: "hospital",
  design: "hospital-cross",
  name: "Crossed Fingers",
  slogan: "We hope so too.",
  sign: "HOSPITAL",
  kit: HOSPITAL,
  // One flight beside the lift, and one between the wards and the doctors.
  stairs: [
    { line: 27, from: 0 },
    { line: 29, from: 0 },
  ],
  floors: [CROSS_GROUND, CROSS_ABOVE],
};

export const TOWER: CivicPlan = {
  id: "tower",
  what: "hospital",
  design: "hospital-tower",
  name: "Saint Relapse",
  slogan: "See you again soon.",
  sign: "HOSPITAL",
  kit: HOSPITAL,
  // Two strips of rooms from the back to the front, on every floor.
  narrow: [
    [21, 30],
    [65, 74],
  ],
  // On the ground the kitchen and everything beside it, and above it the rooms between the two corridors.
  shallow: [
    [[0, 17]],
    [
      [12, 12],
      [14, 30],
    ],
    [
      [12, 12],
      [14, 30],
    ],
  ],
  // To the left of the lift you go to the first floor, and to the right of it from there to the second.
  stairs: [
    { line: 31, column: 36, from: 0 },
    { line: 31, column: 53, from: 1 },
  ],
  floors: [TOWER_GROUND, TOWER_ONE, TOWER_TWO],
};

/** The two for a hospital without a block of its own. Both are called the same, and have the same porch. */
const CORNER = {
  what: "hospital",
  design: "hospital",
  name: "Take Two and Stay",
  slogan: "And call nobody in the morning.",
  sign: "HOSPITAL",
  porch: { x0: 0.3, x1: 0.7, deep: 0.12 },
  kit: HOSPITAL,
} as const;
export const SMALL: CivicPlan = {
  id: "small",
  ...CORNER,
  narrow: [
    [4, 9],
    [36, 41],
  ],
  // On the ground everything behind the corridor, and above it too.
  shallow: [[[0, 11]], [[1, 12]]],
  stairs: [{ line: 17, from: 0 }],
  floors: [SMALL_GROUND, SMALL_ABOVE],
};
export const SMALLEST: CivicPlan = {
  id: "smallest",
  ...CORNER,
  // The operating room, X-ray and the medicine.
  shallow: [[[0, 6]]],
  stairs: [],
  floors: [SMALLEST_FLOOR],
};

/** Every hospital there is a drawing of. Of those for the same building the first that fits. */
export const HOSPITAL_PLANS: readonly CivicPlan[] = [PARK, CROSS, TOWER, SMALL, SMALLEST];

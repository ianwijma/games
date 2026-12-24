/**
 * What you only find through a back door in an alley, and which ordinary shops have one there. These never
 * open on a street, so whoever keeps to the pavement does not know them.
 */
import type { Fixture, ShopKind } from "./kinds";
import { bag, cure, drink, snack, type Variant, WHITE } from "./variant";

export const BACK: Variant[] = [
  {
    // Somebody at a little table with a dish of coins, as at a station.
    like: "laundry",
    id: "toilet",
    name: "The Public Inconvenience",
    slogan: "Fifty cents. Have it ready.",
    sign: "TOILET",
    colours: [[28, 92, 150], WHITE],
    floor: { colour: [176, 190, 192], pattern: "check" },
    wall: [150, 196, 196],
    tones: [[70, 140, 160], WHITE, [214, 220, 222]],
    light: [0.86, 0.95, 0.96],
    wide: [5.5, 9],
    deep: [6.5, 11],
    only: true,
    fits: {},
    back: [0, 0],
    till: "side",
    staffRoom: 1,
    staff: [1, 1],
    guests: [0, 3],
    things: [
      { thing: "stall", rule: "wall", count: [2, 5] },
      { thing: "basins", rule: "wall", count: [1, 2] },
    ] satisfies Fixture[],
    // What is lighter walks faster.
    goods: [
      drink("Use the toilet", 0.5),
      drink("Use the clean one", 5),
      snack("Mint from the dish", 0.2),
    ],
  },
  {
    like: "pawn",
    id: "offatruck",
    name: "Fell Off A Truck",
    slogan: "It was like that when we found it.",
    sign: "PSST",
    colours: [
      [40, 36, 34],
      [255, 198, 60],
    ],
    floor: { colour: [92, 88, 84], pattern: "plain" },
    wall: [96, 88, 78],
    light: [0.95, 0.82, 0.66],
    wide: [7, 14],
    deep: [8, 16],
    only: true,
    fits: {},
    things: [
      { thing: "tvwall", rule: "wall", count: [1, 2] },
      { thing: "crates", rule: "island", count: [3, 7] },
      { thing: "pallet", rule: "corner", count: [1, 2] },
      { thing: "tyres", rule: "wall", count: [1, 3] },
      { thing: "bikes", rule: "wall", count: [0, 1] },
      { thing: "crates", rule: "back", count: [3, 6] },
    ] satisfies Fixture[],
    goods: [
      bag("Television, still in the wall bracket", 60),
      bag("Watch, a bit warm", 35),
      bag("Bicycle with a cut lock", 25),
    ],
  },
  {
    like: "bar",
    id: "blindeye",
    name: "The Blind Eye",
    slogan: "You were never here.",
    sign: "KNOCK",
    colours: [
      [34, 16, 24],
      [255, 84, 92],
    ],
    wide: [7, 16],
    deep: [8, 18],
    only: true,
    fits: {},
    goods: [
      drink("Something from the bathtub", 4),
      drink("The good stuff", 18),
      snack("Olives, as an alibi", 3),
    ],
  },
  {
    like: "tattoo",
    id: "drmaybe",
    name: "Dr. Maybe",
    slogan: "Probably sterile.",
    sign: "DR.MAYBE",
    colours: [WHITE, [214, 40, 48]],
    floor: { colour: [196, 206, 202], pattern: "tiles" },
    wall: [168, 188, 174],
    tones: [WHITE, [120, 176, 160], [206, 60, 60]],
    light: [0.84, 0.96, 0.88],
    wide: [7, 13],
    deep: [8, 16],
    only: true,
    fits: {},
    guests: [0, 3],
    things: [
      { thing: "bed", rule: "wall", count: [1, 3], tone: 0 },
      { thing: "screen", rule: "island", count: [0, 2], tone: 1 },
      { thing: "pills", rule: "staff", fill: 0.9 },
      { thing: "chairs", rule: "wall", count: [1, 2] },
      { thing: "plant", rule: "corner", count: [0, 1] },
      { thing: "freezer", rule: "back", count: [1, 2] },
    ] satisfies Fixture[],
    goods: [
      cure("Six stitches, mostly straight", 40),
      drink("Vitamin shot, unlabelled", 25),
      bag("Spare kidney, not yours", 2000),
    ],
  },
];

/** How often each opens at a back door. The rest of the list never does. */
const AT_THE_BACK: Record<string, number> = {
  toilet: 1.6,
  offatruck: 2,
  blindeye: 2.4,
  drmaybe: 1.6,
  pawn: 0.8,
  tattoo: 1,
  liquor: 0.7,
  video: 0.6,
  bar: 0.6,
  barber: 0.5,
  dumplings: 1,
  noodles: 0.8,
  kebab: 0.6,
  laundry: 0.5,
  jointaccount: 0.5,
  highcourt: 0.5,
  potluck: 0.5,
};
export const backWish = (k: ShopKind): number => AT_THE_BACK[k.id] ?? 0;

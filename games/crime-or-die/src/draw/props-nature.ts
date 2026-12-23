/** What grows and lies in each kind of nature, from the jungle to the snow. */
import { ZONES, type ZoneName } from "../map/index";
import { flat, LEAVES, type Prop } from "./palette";
import { type Colour, PATTERN } from "./solids";

const crown = (
  picture: Parameters<typeof flat>[0],
  size: number,
  height: number,
  colours: Colour[] = LEAVES,
): Prop => ({
  sprites: [flat(picture, size, size, { height, vary: 0.3, shadow: true, colours })],
});
const low = (picture: Parameters<typeof flat>[0], size: number, colours: Colour[]): Prop => ({
  sprites: [flat(picture, size, size, { height: 0.6, vary: 0.4, colours })],
});

const PALM: Prop = {
  sprites: [flat("palm", 7, 7, { height: 8, vary: 0.25, shadow: true, colours: LEAVES })],
  solids: (s) => s.beam([0.8, 0.2, 0], [0, 0, 7.8], 0.4, [112, 80, 54], PATTERN.plain, 0.6),
};
const CANOPY = crown("canopy", 12, 11);
const TREE = crown("tree", 8.5, 6);
const PINE = crown("pine", 6.5, 9);
const WHITE_PINE = crown("pine", 6, 8, [
  [236, 244, 255],
  [214, 228, 248],
]);
const ACACIA = crown("acacia", 10, 5);
const GUM = crown("gum", 8.5, 7);
const BANANA = crown("banana", 4.6, 3);
const CACTUS: Prop = { sprites: [flat("cactus", 3, 3, { height: 2.4, vary: 0.3, shadow: true })] };

const BUSH = low("bush", 2.6, LEAVES);
const TUFT = low("tuft", 1.8, [
  [255, 246, 214],
  [236, 226, 170],
]);
const DARK_ROCK = low("rock", 3, [
  [92, 82, 88],
  [120, 104, 104],
]);
const ROCK = low("rock", 3, [
  [236, 230, 236],
  [206, 200, 210],
]);
const RED_ROCK = low("rock", 3, [
  [236, 132, 86],
  [206, 104, 70],
]);
const SAND_ROCK = low("rock", 2.6, [
  [246, 214, 164],
  [226, 190, 140],
]);

/** Each with how much of it there is, up to 1. The last one takes what is left. */
type Mix = [Prop, number][];
const TALL: Partial<Record<ZoneName, Mix>> = {
  jungle: [
    [CANOPY, 0.72],
    [PALM, 0.9],
    [BANANA, 1],
  ],
  savanna: [[ACACIA, 1]],
  desert: [
    [CACTUS, 0.6],
    [PALM, 1],
  ],
  "red-desert": [[GUM, 1]],
  bushland: [
    [GUM, 0.8],
    [ACACIA, 1],
  ],
  "pine-forest": [[PINE, 1]],
  tundra: [[PINE, 1]],
  snow: [[WHITE_PINE, 1]],
  mangrove: [[TREE, 1]],
  "rice-fields": [[PALM, 1]],
  plantation: [
    [BANANA, 0.7],
    [PALM, 1],
  ],
  village: [
    [PALM, 0.6],
    [ACACIA, 1],
  ],
};
const SMALL: Partial<Record<ZoneName, Mix>> = {
  savanna: [
    [TUFT, 0.8],
    [BUSH, 1],
  ],
  desert: [
    [SAND_ROCK, 0.6],
    [TUFT, 1],
  ],
  "red-desert": [
    [TUFT, 0.8],
    [RED_ROCK, 1],
  ],
  bushland: [
    [BUSH, 0.6],
    [TUFT, 1],
  ],
  tundra: [
    [TUFT, 0.5],
    [ROCK, 1],
  ],
  snow: [[ROCK, 1]],
  rock: [[ROCK, 1]],
  lava: [[DARK_ROCK, 1]],
};

/** The tree or the bush of a zone, or nothing special. */
export function plantOf(zone: number, tall: boolean, dice: number): Prop | undefined {
  const mix = (tall ? TALL : SMALL)[ZONES[zone] as ZoneName];
  const roll = (dice * 769) % 1;
  return mix?.find(([, upTo]) => roll < upTo)?.[0];
}

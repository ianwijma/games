/** Small counters with something to eat in your hand. */
import type { Goods, Rgb } from "../kind";
import { drink, snack, type Variant } from "../variant";
import { CREAM, FEW, INK, type Short, shop, WHITE, type Zones } from "./parts";

/** Small counters. They fit in a street, and all of them can turn up in a food court. */
const quick = (
  id: string,
  name: string,
  slogan: string,
  sign: string,
  colours: readonly [Rgb, Rgb],
  zones: Zones,
  goods: readonly Goods[],
  list: readonly Short[] = [],
) =>
  shop(
    "noodles",
    id,
    name,
    slogan,
    sign,
    colours,
    zones,
    [7, 12],
    [["fryer", "staff", 0.7], ["cafe", "rows", 0.6, 0], ["drinks", "wall", FEW], ...list],
    goods,
  );

export const QUICK: Variant[] = [
  quick(
    "salads",
    "Sue-Me Salad",
    "Dressed to settle.",
    "SALADS",
    [[70, 150, 60], WHITE],
    { downtown: 1.4, "rich-side": 1.2 },
    [snack("Bowl", 14), snack("Extra egg", 2), drink("Water with a leaf", 4)],
    [["traybar", "wall", [1, 1]]],
  ),
  quick(
    "oportunist",
    "Oportunist",
    "Grilled for hours. Said nothing.",
    "OPORTUNIST",
    [[230, 90, 20], INK],
    { suburbs: 1.4, downtown: 1.2 },
    [snack("Chicken burger", 12), snack("Chips", 5), snack("Chilli sauce", 1)],
  ),
  quick(
    "roasts",
    "Roast Mortem",
    "Cause of death: gravy.",
    "ROASTS",
    [[110, 56, 30], CREAM],
    { suburbs: 1.4, "poor-side": 1.4 },
    [snack("Roast roll", 13), snack("Crackling", 4), snack("Gravy", 2)],
    [["hams", "wall", FEW]],
  ),
  quick(
    "wokrobbers",
    "Wok & Robbers",
    "Two mains, one rice, no witnesses.",
    "WOK",
    [
      [196, 30, 30],
      [255, 226, 120],
    ],
    { downtown: 1, "poor-side": 1.6 },
    [snack("Any three", 14), snack("Spring roll", 3), drink("Jasmine tea", 2)],
    [["traybar", "wall", [1, 1]]],
  ),
  quick(
    "naan",
    "Naan Disclosure",
    "We cannot say what's in it.",
    "NAAN",
    [
      [240, 130, 30],
      [70, 24, 60],
    ],
    { suburbs: 1.4, downtown: 1.2 },
    [snack("Butter chicken", 14), snack("Naan", 4), drink("Mango drink", 5)],
  ),
  quick(
    "spuds",
    "Spud Suspect",
    "Baked under questioning.",
    "SPUDS",
    [
      [122, 84, 50],
      [255, 236, 150],
    ],
    { "poor-side": 1.4, waterfront: 1.2 },
    [snack("Loaded potato", 11), snack("Extra cheese", 2), snack("The skin", 1)],
  ),
  quick(
    "banhmi",
    "Banh to Rights",
    "Caught with a fresh roll.",
    "BANH MI",
    [
      [30, 120, 90],
      [255, 240, 190],
    ],
    { downtown: 1.4, waterfront: 1.2, "poor-side": 0.8 },
    [snack("Pork roll", 11), snack("Rice paper rolls", 9), drink("Iced coffee", 6)],
  ),
  quick(
    "fleebo",
    "Fleebo",
    "Coin in. Croquette out. Nobody saw.",
    "FLEEBO",
    [
      [250, 210, 30],
      [190, 30, 30],
    ],
    { downtown: 1.2, waterfront: 2.2 },
    [snack("Croquette", 3), snack("Hot slaw burger", 4), snack("Second croquette", 3)],
    [["lockers", "wall", [2, 4]]],
  ),
  quick(
    "dreggs",
    "Dreggs",
    "Flaky since the first arrest.",
    "DREGGS",
    [
      [22, 60, 130],
      [255, 190, 50],
    ],
    { "poor-side": 1.8, industry: 3, suburbs: 0.6 },
    [snack("Sausage roll", 2), snack("Steak bake", 3), drink("Tea", 2)],
  ),
  quick(
    "seoul",
    "Seoul Suspect",
    "Double fried. Double jeopardy.",
    "SEOUL",
    [
      [244, 150, 180],
      [40, 90, 90],
    ],
    { downtown: 1.4, "leisure-coast": 1.4 },
    [snack("Chicken", 15), snack("Corn dog", 7), snack("Rice cakes", 9)],
  ),
  quick(
    "laksa",
    "Laksa Alarm",
    "It goes off at the third spoon.",
    "LAKSA",
    [[232, 96, 30], WHITE],
    { downtown: 1.2, suburbs: 1.4 },
    [snack("Laksa", 15), snack("Satay", 9), drink("Iced tea", 5)],
  ),
  quick(
    "cinnabonded",
    "Cinnabonded",
    "You are free to go. You won't.",
    "CINNABONDED",
    [
      [96, 52, 34],
      [250, 226, 196],
    ],
    { suburbs: 1.2, "leisure-coast": 1.4, downtown: 0.6 },
    [snack("Bun", 7), snack("Box of six", 35), snack("Extra icing", 1)],
  ),
];

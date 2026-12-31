/** Arcades, from six cabinets in a black room to a hall full of them. */
import type { Goods } from "../kind";
import { bag, drink, snack, type Variant } from "../variant";
import { all, FEW, LOUD, place, RARE, SOME } from "./parts";
import { first, more, one, PLAYED } from "./played";

const COINS: readonly Goods[] = [
  bag("Bucket of tokens", 10),
  drink("Blue slush", 4),
  snack("Hot dog", 5),
];
// A long table does not fit in every room. In the smallest one the walls are full before the last game, and then it stands free.
const arcade = (...args: Parameters<typeof all>): Variant[] =>
  all(...args).map((v) => {
    const own = first(v, [...one(PLAYED, "wall"), ...one(PLAYED, "island")]);
    // What it is known for comes first. In a big one there is still a lot of floor after that.
    const extra = [...more(PLAYED, "wall", 75, 4), ...more(PLAYED, "rows", 75, 4)];
    return { ...own, things: [...(own.things ?? []), ...extra] };
  });

export const ARCADES: Variant[] = [
  ...arcade(
    {
      list: [
        ["arcadegame", "rows", 0.8],
        ["fighter", "wall", [2, 5]],
        ["lightgun", "wall", FEW],
        ["changer", "wall", FEW],
        ["pinball", "wall", FEW],
        ["crates", "back", SOME],
      ],
      goods: COINS,
      zones: { "poor-side": 2, industry: 2.6, waterfront: 0.8, downtown: 0.4 },
      wide: [9, 16],
      deep: [11, 20],
      floor: { colour: [34, 28, 54], pattern: "stars" },
      wall: [58, 40, 92],
      light: [0.78, 0.7, 1.05],
      tones: LOUD,
      staff: [1, 1],
      guests: [3, 9],
    },
    [
      {
        ...place(
          "joystickup",
          "The Joystick-Up",
          "Hands where the buttons are.",
          "JOYSTICK-UP",
          [40, 20, 70],
          [120, 255, 160],
        ),
        more: [
          ["evidence", "corner", RARE],
          ["moto", "wall", FEW],
          ["cocktail", "island", FEW],
        ],
      },
      {
        ...place(
          "confess",
          "Press Start to Confess",
          "Everybody talks after three lives.",
          "CONFESS",
          [20, 20, 30],
          [255, 80, 90],
        ),
        more: [
          ["picklock", "corner", RARE],
          ["boxer", "wall", FEW],
          ["pusher", "wall", SOME],
        ],
      },
      {
        ...place(
          "tokeneffort",
          "Token Effort",
          "We tried. Slightly.",
          "TOKENS",
          [80, 50, 20],
          [255, 214, 80],
        ),
        more: [
          ["pusher", "rows", 0.5],
          ["foosball", "island", FEW],
          ["racer", "wall", FEW],
        ],
      },
    ],
  ),
  ...arcade(
    {
      list: [
        ["prizewall", "staff", 0.9],
        ["claw", "wall", [3, 7]],
        ["hoops", "wall", FEW],
        ["roller", "wall", [1, 3]],
        ["hammer", "wall", FEW],
        ["hockey", "island", FEW],
        ["changer", "wall", [1, 1]],
        ["crates", "back", SOME],
      ],
      goods: [bag("Card with 20 dollars on it", 20), drink("Red slush", 4), snack("Popcorn", 6)],
      zones: { suburbs: 1.8, downtown: 1.4, "rich-side": 0.8 },
      wide: [15, 32],
      deep: [14, 26],
      floor: { colour: [70, 40, 120], pattern: "stars" },
      wall: [230, 90, 60],
      light: [0.98, 0.9, 1.0],
      tones: LOUD,
      staff: [1, 3],
      guests: [6, 16],
    },
    [
      {
        ...place(
          "prizesuspect",
          "Prize Suspect",
          "The bear did it.",
          "SUSPECT",
          [220, 60, 110],
          [255, 240, 110],
        ),
        more: [
          ["giantclaw", "island", [1, 1]],
          ["bigwheel", "wall", FEW],
          ["dance", "island", RARE],
        ],
      },
      {
        ...place(
          "tickettolie",
          "Ticket to Lie",
          "Four hundred tickets. One rubber spider.",
          "TICKETS",
          [30, 110, 190],
          [255, 230, 80],
        ),
        more: [
          ["racers", "island", [1, 1]],
          ["stopper", "island", FEW],
          ["gunbooth", "corner", RARE],
        ],
      },
      {
        ...place(
          "scorelosers",
          "Score Losers",
          "Second place pays too.",
          "LOSERS",
          [250, 160, 30],
          [50, 30, 90],
        ),
        more: [
          ["dance", "island", [1, 1]],
          ["jetski", "wall", FEW],
          ["bigwheel", "wall", FEW],
        ],
      },
    ],
  ),
  ...arcade(
    {
      list: [
        ["pusher", "wall", [3, 8]],
        ["claw", "wall", SOME],
        ["bandit", "wall", SOME],
        ["prizewall", "staff", 0.8],
        ["capsules", "wall", FEW],
        ["changer", "wall", [1, 1]],
        ["crates", "back", SOME],
      ],
      goods: [
        bag("Cup of pennies", 5),
        snack("Candy floss", 4),
        snack("Rock with a name in it", 3),
      ],
      zones: { "leisure-coast": 3, waterfront: 1.4 },
      fits: { arcade: 3 },
      wide: [13, 34],
      deep: [13, 26],
      floor: { colour: [170, 44, 52], pattern: "check" },
      wall: [246, 224, 180],
      light: [1.06, 0.98, 0.86],
      tones: LOUD,
      staff: [1, 2],
      guests: [5, 16],
    },
    [
      {
        ...place(
          "pennydropped",
          "The Penny Dropped",
          "And stayed on the edge.",
          "PENNY DROP",
          [200, 40, 50],
          [255, 236, 170],
        ),
        more: [
          ["roundpusher", "island", [1, 3]],
          ["horserace", "island", RARE],
        ],
      },
      {
        ...place(
          "pushover",
          "Pushover Palace",
          "One more coin will do it.",
          "PUSHOVER",
          [40, 60, 150],
          [255, 214, 90],
        ),
        more: [
          ["pennycarousel", "island", [1, 1]],
          ["hammer", "wall", FEW],
        ],
      },
      {
        ...place(
          "tuppence",
          "Tuppence Worse Off",
          "Sun, sand and small losses.",
          "TUPPENCE",
          [250, 200, 90],
          [150, 30, 60],
        ),
        more: [
          ["horserace", "island", [1, 1]],
          ["roundpusher", "island", FEW],
          ["hoops", "wall", FEW],
        ],
      },
    ],
  ),
  ...arcade(
    {
      list: [
        ["claw", "rows", 0.95],
        ["claws", "wall", SOME],
        ["capsules", "wall", [2, 5]],
        ["changer", "wall", FEW],
      ],
      goods: [bag("Twenty tokens", 18), drink("Melon soda", 4), bag("Mystery capsule", 5)],
      zones: { downtown: 1.8, "leisure-coast": 1 },
      fits: { "karaoke-tower": 3, "screen-corner": 3, "pencil-row": 2 },
      wide: [8, 18],
      deep: [12, 24],
      floor: { colour: [236, 236, 244], pattern: "tiles" },
      wall: [250, 170, 206],
      light: [1.0, 1.0, 1.06],
      tones: LOUD,
      staff: [1, 1],
      guests: [4, 12],
    },
    [
      {
        ...place(
          "catch",
          "Catch & No Release",
          "The claw is only shy.",
          "CATCH!",
          [255, 110, 170],
          [255, 255, 255],
        ),
        more: [
          ["drums", "island", FEW],
          ["photobooth", "wall", FEW],
        ],
      },
      {
        ...place(
          "evidencecrane",
          "Crane of Evidence",
          "Do not touch. Grab.",
          "EVIDENCE",
          [60, 200, 220],
          [30, 30, 70],
        ),
        more: [
          ["evidence", "wall", FEW],
          ["dance", "island", [1, 1]],
        ],
      },
      {
        ...place(
          "grabbed",
          "Grabbed & Bagged",
          "Seven floors. No refunds.",
          "GRABBED",
          [250, 220, 60],
          [220, 30, 90],
        ),
        more: [
          ["giantclaw", "island", RARE],
          ["fighter", "wall", [2, 5]],
          ["photobooth", "wall", FEW],
        ],
      },
    ],
  ),
  ...all(
    {
      list: [
        ["bottles", "staff", 0.95],
        ["pinball", "wall", [3, 7]],
        ["highbar", "wall", FEW],
        ["pool", "island", [1, 1]],
        ["cocktail", "island", FEW],
        ["cafe", "island", FEW],
      ],
      goods: [drink("Beer", 7), snack("Nachos", 11), bag("Four quarters", 1)],
      zones: { downtown: 1.6, waterfront: 1.6, "poor-side": 0.4 },
      wide: [11, 20],
      deep: [12, 22],
      floor: { colour: [96, 66, 48], pattern: "planks" },
      wall: [70, 48, 60],
      light: [0.98, 0.84, 0.74],
      tones: LOUD,
      staff: [1, 2],
      guests: [5, 14],
    },
    [
      {
        ...place(
          "pints",
          "Pints & Penalties",
          "Drink up. Level down.",
          "PINTS",
          [90, 40, 30],
          [255, 190, 70],
        ),
        more: [
          ["foosball", "island", FEW],
          ["darts", "wall", FEW],
        ],
      },
      {
        ...place(
          "reloaded",
          "Drunk & Reloaded",
          "Same again. And another beer.",
          "RELOADED",
          [30, 50, 60],
          [110, 255, 220],
        ),
        more: [
          ["arcadegame", "wall", [2, 5]],
          ["boxer", "wall", [1, 1]],
          ["hockey", "island", RARE],
        ],
      },
    ],
  ),
];

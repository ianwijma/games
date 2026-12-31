/** Casinos, from a back room below bare lamps to a palace. */
import type { Goods, Rgb } from "../kind";
import { bag, drink, snack, type Variant } from "../variant";
import { all, FEW, LOUD, place, RARE, SOME } from "./parts";
import { ALONE, BETS, DEALT, first, more, one } from "./played";

const CLOTHS: Rgb[] = [
  [30, 116, 76],
  [30, 70, 140],
  [96, 40, 120],
  [24, 128, 130],
  [176, 100, 30],
  [150, 130, 40],
];
const casino = (...args: Parameters<typeof all>): Variant[] =>
  all(...args).map((v) => {
    const { casino: floor } = v;
    if (!floor) return v;
    return {
      ...first(v, [
        ...one([["moneywheel"]], "corner"),
        ...one(ALONE, "wall"),
        // Before the bar and more pushers: also the smallest stays a place full of slots.
        { thing: floor.machine, rule: "wall", count: [8, 8], same: [floor.machine], least: 6 },
        ...one(BETS, "island"),
        // Of the tables there are more in the pits, and more pushers and slots in the list of the house itself.
        ...more([["moneywheel"], ["derby", "horserace"]], "wall", 300, 3),
      ]),
      casino: { ...floor, every: DEALT.map(([table]) => table) },
    };
  });

const SEAT: readonly Goods[] = [
  bag("Chips, for later", 50),
  drink("Free drink, one dollar", 1),
  snack("Club sandwich", 14),
];

/** You change your money at the back, behind bars, so you pass all the games on the way. */
const CAGE = { till: "back", staffRoom: 2, back: [3, 5] } as const;

export const CASINOS: Variant[] = [
  ...casino(
    {
      // Tables below bare lamps, behind a dull front. In three sizes, and every name has its own (row 492).
      ...CAGE,
      casino: {
        tables: ["poker", "blackjack", "poker", "roulette"],
        machine: "bandit",
        also: [],
        rug: [52, 74, 58],
      },
      list: [
        ["bandit", "wall", 0.75],
        ["chairs", "wall", FEW],
        ["crates", "back", SOME],
        ["safe", "back", FEW],
      ],
      goods: [
        bag("A seat at the table", 100),
        drink("Beer from a crate", 3),
        bag("Loan, ask Frank", 20),
      ],
      zones: { "poor-side": 1, industry: 3.2, waterfront: 0.8, downtown: 0.3 },
      wide: [17, 21],
      deep: [18, 23],
      floor: { colour: [92, 86, 82], pattern: "plain" },
      wall: [70, 78, 66],
      light: [0.98, 0.8, 0.58],
      tones: CLOTHS,
      staff: [1, 2],
      guests: [2, 6],
    },
    [
      {
        ...place(
          "bookclub",
          "Definitely Not a Casino",
          "We read cards.",
          "BOOK CLUB",
          [60, 54, 46],
          [220, 206, 170],
        ),
        more: [["books", "wall", FEW]],
      },
      {
        ...place(
          "foldsons",
          "Fold & Sons",
          "Laundry upstairs. Laundering down.",
          "FOLD & SONS",
          [70, 90, 110],
          [240, 236, 220],
        ),
        more: [["washer", "wall", FEW]],
        // The big one.
        wide: [21, 29],
        deep: [20, 28],
        staff: [2, 3],
        guests: [6, 12],
      },
      {
        ...place(
          "fruitcellar",
          "The Fruit Cellar",
          "Fresh cherries, three in a row.",
          "FRUIT",
          [60, 100, 50],
          [255, 90, 90],
        ),
        more: [
          ["taxman", "corner", RARE],
          ["fruit", "wall", FEW],
        ],
        // The small one, narrow and deep. Any less deep and the second row of tables does not fit.
        wide: [14, 16],
        deep: [23, 27],
        back: [3, 3],
      },
    ],
  ),
  ...casino(
    {
      // One or two pits, rows of slots, a worn carpet, and no clock.
      ...CAGE,
      casino: {
        tables: ["blackjack", "blackjack", "roulette", "sicbo"],
        machine: "slot",
        also: ["ring"],
        rug: [44, 60, 104],
      },
      list: [
        ["atm", "wall", FEW],
        ["highbar", "wall", [1, 1]],
        ["robotroulette", "island", [0, 1]],
        ["horserace", "island", [0, 1]],
        ["pusher", "wall", [2, 4]],
        ["slot", "wall", 0.85],
        ["safe", "back", FEW],
      ],
      goods: [bag("Roll of quarters", 10), drink("Bad coffee, free", 0.1), snack("Toast", 2)],
      zones: { "poor-side": 1, suburbs: 0.8, waterfront: 0.6, "leisure-coast": 0.8 },
      fits: { "strip-mall": 2 },
      // Smaller than this, and there is no room for six slot machines beside a table of every game.
      wide: [18, 30],
      deep: [17.5, 28],
      floor: { colour: [92, 56, 58], pattern: "check" },
      wall: [110, 60, 90],
      light: [0.98, 0.84, 0.86],
      tones: LOUD,
      staff: [2, 3],
      guests: [8, 16],
    },
    [
      place(
        "lemons",
        "Three Sad Lemons",
        "So close. Every time.",
        "3 LEMONS",
        [40, 60, 40],
        [255, 240, 70],
      ),
      {
        ...place(
          "mattress",
          "Mattress Money",
          "It was not doing anything there anyway.",
          "MATTRESS",
          [60, 70, 130],
          [250, 250, 250],
        ),
        casino: {
          tables: ["blackjack", "poker", "roulette"],
          machine: "bandit",
          also: ["ring"],
          rug: [88, 40, 44],
        },
      },
      {
        ...place(
          "slotsdark",
          "Slot in the Dark",
          "What time is it? Exactly.",
          "SLOTS",
          [40, 10, 50],
          [255, 60, 200],
        ),
        more: [["moneywheel", "corner", [1, 1]]],
      },
    ],
  ),
  ...casino(
    {
      // Pits in the middle with a bar beside them, and slots all round.
      ...CAGE,
      casino: {
        tables: ["blackjack", "blackjack", "roulette", "craps", "sicbo"],
        machine: "slot",
        also: ["bar", "race", "poker", "ring"],
        rug: [30, 74, 62],
      },
      list: [
        ["plant", "corner", SOME],
        ["pusher", "wall", [2, 4]],
        ["slot", "wall", 0.85],
        ["safe", "back", SOME],
      ],
      goods: SEAT,
      zones: {
        downtown: 1,
        "leisure-coast": 1,
        waterfront: 1,
        "rich-side": 0.4,
        suburbs: 1,
        "poor-side": 1,
        industry: 3,
      },
      fits: { casino: 6 },
      only: true,
      wide: [32, 52],
      deep: [24, 34],
      floor: { colour: [122, 26, 36], pattern: "check" },
      wall: [150, 40, 46],
      light: [1.06, 0.94, 0.78],
      tones: CLOTHS,
      staff: [6, 10],
      guests: [18, 34],
    },
    [
      {
        ...place(
          "riggedmoon",
          "The Rigged Moon",
          "Everybody howls in the end.",
          "RIGGED MOON",
          [24, 30, 80],
          [250, 240, 170],
        ),
        more: [["moneywheel", "corner", [1, 1]]],
      },
      {
        ...place(
          "fulllouse",
          "The Full Louse",
          "Two pairs of eyes on every table.",
          "FULL LOUSE",
          [130, 20, 40],
          [255, 200, 90],
        ),
        casino: {
          tables: ["blackjack", "roulette", "craps"],
          machine: "slot",
          also: ["poker", "race", "bar", "poker"],
          rug: [40, 42, 96],
        },
      },
      {
        ...place(
          "goldencuff",
          "The Golden Handcuff",
          "You can leave whenever we like.",
          "GOLDEN",
          [40, 34, 30],
          [255, 206, 90],
        ),
        more: [["taxman", "corner", RARE]],
      },
    ],
  ),
  ...casino(
    {
      // Marble, a fountain, and more of everything.
      ...CAGE,
      casino: {
        tables: ["blackjack", "roulette", "blackjack", "craps", "sicbo"],
        machine: "slot",
        also: ["bar", "race", "salon", "poker", "ring"],
        rug: [120, 30, 48],
      },
      list: [
        ["fountain", "island", [1, 1]],
        ["moneywheel", "corner", [1, 1]],
        ["velvet", "corner", FEW],
        ["plant", "wall", SOME],
        ["pusher", "wall", [2, 5]],
        ["slot", "wall", 0.8],
        ["safe", "back", SOME],
      ],
      goods: [
        bag("Chips, a tower of them", 500),
        drink("Champagne", 60),
        snack("Something on a spoon", 25),
      ],
      zones: { downtown: 1.6, "rich-side": 3, "leisure-coast": 1 },
      fits: { casino: 6 },
      only: true,
      wide: [40, 64],
      deep: [28, 48],
      floor: { colour: [226, 212, 186], pattern: "border" },
      wall: [206, 176, 120],
      light: [1.1, 1.0, 0.84],
      tones: CLOTHS,
      staff: [10, 16],
      guests: [30, 48],
    },
    [
      place(
        "embezzagio",
        "The Embezzagio",
        "Watch the fountain. Not your wallet.",
        "EMBEZZAGIO",
        [30, 60, 110],
        [240, 220, 170],
      ),
      place(
        "venalian",
        "The Venalian",
        "Everybody has a price. Ours is per night.",
        "VENALIAN",
        [140, 70, 50],
        [250, 230, 180],
      ),
      place(
        "launderedpalm",
        "The Laundered Palm",
        "Clean rooms. Cleaner money.",
        "LAUNDERED",
        [20, 110, 90],
        [255, 240, 200],
      ),
    ],
  ),
];

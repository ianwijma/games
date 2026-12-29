/**
 * Arcades, casinos and clubs, from a black room with six cabinets to a hall with a hundred slots. Every arcade has at
 * least one machine of each game, and more of what it is known for. Which of them you can play: see `casino/seats.ts`. The
 * `Goods` of an arcade are drinks and coins. Sizes, levels and names come from research 39, where every name was looked up.
 * Everybody in a club is an adult and wears clothes.
 */
import type { CasinoFloor } from "./casino";
import type { Fixture, Goods, Rgb, Rule, ShopKind, ThingName } from "./kinds";
import { bag, drink, snack, type Variant } from "./variant";

type Zones = ShopKind["zones"];
type Count = readonly [number, number];
type Short = [ThingName, Rule, (Count | number)?];
const things = (list: readonly Short[]): Fixture[] =>
  list.map(([thing, rule, much]) => ({
    thing,
    rule,
    ...(typeof much === "number" ? { fill: much } : much ? { count: much } : {}),
    ...(rule === "rows" ? { aisle: 2 } : {}),
  }));

/** One in the city, or nearly: sometimes there, mostly not. */
const RARE: Count = [0, 1];
const FEW: Count = [1, 2];
const SOME: Count = [2, 4];

interface Place {
  id: string;
  name: string;
  slogan: string;
  sign: string;
  colours: readonly [Rgb, Rgb];
}
const place = (
  id: string,
  name: string,
  slogan: string,
  sign: string,
  board: Rgb,
  letters: Rgb,
): Place => ({
  id,
  name,
  slogan,
  sign,
  colours: [board, letters],
});

const LOUD: Rgb[] = [
  [186, 40, 60],
  [40, 90, 180],
  [120, 50, 160],
  [230, 160, 40],
  [30, 130, 110],
];
const CLOTHS: Rgb[] = [
  [30, 116, 76],
  [30, 70, 140],
  [96, 40, 120],
  [24, 128, 130],
  [176, 100, 30],
  [150, 130, 40],
];
const COINS: readonly Goods[] = [
  bag("Bucket of tokens", 10),
  drink("Blue slush", 4),
  snack("Hot dog", 5),
];

type Style = Omit<Variant, "id" | "name" | "slogan" | "sign" | "colours" | "things" | "like"> & {
  list: readonly Short[];
  zones: Zones;
};
/** Every place gets the style, and leaves out other machines than the one before it. */
const all = (
  style: Style,
  places: readonly (Place & { more?: readonly Short[] } & Partial<
      Pick<Style, "casino" | "wide" | "deep" | "back" | "staff" | "guests">
    >)[],
): Variant[] =>
  places.map(({ more = [], ...p }) => {
    const { list, ...rest } = style;
    const own = new Set(more.map(([thing]) => thing));
    return {
      like: "video",
      ...rest,
      ...p,
      things: things([...more, ...list.filter(([t]) => !own.has(t))]),
    };
  });

/**
 * The machines somebody can play at in an arcade, a line for each game: the small one that fits everywhere, and its bigger sisters.
 * Nobody has to go from door to door for the one they want (feedback 331). The widest come first, while the walls are still free.
 */
export const PLAYED: readonly (readonly [small: ThingName, ...others: ThingName[]])[] = [
  ["derby", "horserace"],
  ["bandit"],
  ["claw", "claws", "giantclaw"],
  ["pusher", "roundpusher", "pennycarousel"],
  ["arcadegame", "racer", "racers", "moto"],
  ["hammer"],
  ["lightgun", "gunbooth"],
];
/**
 * The same for a casino (feedback 332). These stand in the pits, with a dealer. In this order three and three of them make two
 * rows of eleven metres, and that is all there is in the smallest slot hall: see `fill` in `casino.ts`.
 */
const DEALT: typeof PLAYED = [
  ["craps"],
  ["poker"],
  ["blackjack"],
  ["baccarat"],
  ["roulette", "robotroulette"],
  ["sicbo"],
];
/** And these along the walls. */
const ALONE: typeof PLAYED = [
  ["moneywheel"],
  ["derby", "horserace"],
  ["pusher"],
  ["bandit", "slot", "slotring"],
];
export const BETS: typeof PLAYED = [...DEALT, ...ALONE];

/** One of each of these games, but only what is not there yet. */
const one = (games: typeof PLAYED, rule: Rule): Fixture[] =>
  games.map((game) => ({ thing: game[0], rule, count: [1, 1], same: game }));
/** One of each for every so many square metres, up to so many (row 492). */
const more = (games: typeof PLAYED, rule: Rule, per: number, most: number): Fixture[] =>
  one(games, rule).map((f) => ({ ...f, count: [1, most], per, aisle: 2 }));
/** First one of each game, while there is still room, and then what makes this place another one than the next. */
const first = (v: Variant, games: Fixture[]): Variant => {
  const own = v.things ?? [];
  // A big one that it is known for counts too, and that needs its place before all others.
  const sure = (t: Fixture) =>
    (t.rule === "island" || t.rule === "corner") && (t.count?.[0] ?? 0) > 0;
  const big = own.flatMap((t) => {
    const same = sure(t) && games.find((g) => g.same?.includes(t.thing))?.same;
    return same ? [{ ...t, same }] : [];
  });
  const known = new Set(big.map((t) => t.thing));
  return { ...v, things: [...big, ...games, ...own.filter((t) => !known.has(t.thing))] };
};
// A long table does not fit in every room. In the smallest one the walls are full before the last game, and then it stands free.
const arcade = (...args: Parameters<typeof all>): Variant[] =>
  all(...args).map((v) => {
    const own = first(v, [...one(PLAYED, "wall"), ...one(PLAYED, "island")]);
    // What it is known for comes first. In a big one there is still a lot of floor after that.
    const extra = [...more(PLAYED, "wall", 75, 4), ...more(PLAYED, "rows", 75, 4)];
    return { ...own, things: [...(own.things ?? []), ...extra] };
  });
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

const ARCADES: Variant[] = [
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

const SEAT: readonly Goods[] = [
  bag("Chips, for later", 50),
  drink("Free drink, one dollar", 1),
  snack("Club sandwich", 14),
];

/** You change your money at the back, behind bars, so you pass all the games on the way. */
const CAGE = { till: "back", staffRoom: 2, back: [3, 5] } as const;

const CASINOS: Variant[] = [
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

const CLUBS: Variant[] = [
  ...all(
    {
      // One stage in the corner, wobbly tables.
      like: "bar",
      list: [
        ["smallstage", "corner", [1, 1]],
        ["bottles", "staff", 0.6],
        ["cafe", "island", SOME],
        ["pool", "island", RARE],
        ["jukebox", "corner", [1, 1]],
        ["barrel", "corner", FEW],
      ],
      goods: [
        drink("One beer, minimum", 9),
        drink("Water, same price", 9),
        bag("T-shirt, large only", 15),
      ],
      zones: { industry: 2.6, "poor-side": 0.35, countryside: 1.4 },
      fits: { roadhouse: 2 },
      wide: [11, 18],
      deep: [12, 20],
      floor: { colour: [70, 50, 56], pattern: "planks" },
      wall: [84, 30, 50],
      light: [1.0, 0.62, 0.74],
      tones: LOUD,
      staff: [1, 2],
      guests: [2, 6],
    } as Style,
    [
      place(
        "dentedpole",
        "The Dented Pole",
        "It was like that when we got here.",
        "DENTED POLE",
        [60, 20, 34],
        [255, 90, 150],
      ),
      place(
        "toobroke",
        "Slippery When Broke",
        "One drink minimum. One tooth minimum.",
        "TOO BROKE",
        [250, 200, 40],
        [30, 26, 30],
      ),
      place(
        "dropped",
        "The Dropped Charges",
        "Nobody pressed them. Nobody pressed anything.",
        "DROPPED",
        [30, 24, 40],
        [255, 130, 60],
      ),
    ],
  ),
  ...all(
    {
      // A runway with a lit edge into the room.
      like: "bar",
      list: [
        ["stage", "island", [1, 1]],
        ["djbooth", "corner", [1, 1]],
        ["velvet", "wall", [3, 8]],
        ["bottles", "staff", 0.95],
        ["highbar", "wall", FEW],
        ["cafe", "island", SOME],
        ["mirrors", "back", SOME],
      ],
      goods: [
        drink("Cocktail with an umbrella", 18),
        drink("Bottle, sparkler included", 180),
        snack("Olive", 6),
      ],
      zones: { downtown: 0.5, "leisure-coast": 0.5, waterfront: 0.4 },
      fits: { "night-club": 4 },
      only: true,
      wide: [16, 24],
      deep: [18, 23],
      floor: { colour: [52, 30, 62], pattern: "check" },
      wall: [96, 24, 80],
      light: [0.98, 0.62, 0.92],
      tones: [
        [130, 24, 60],
        [70, 30, 110],
        [30, 50, 110],
      ],
      staff: [2, 5],
      guests: [8, 18],
    } as Style,
    [
      place(
        "tassels",
        "Tassels & Hassles",
        "Free entry. The exit costs you.",
        "TASSELS",
        [80, 10, 60],
        [255, 120, 200],
      ),
      place(
        "legalbriefs",
        "Legal Briefs",
        "Short, and hard to argue with.",
        "BRIEFS",
        [20, 24, 60],
        [255, 70, 120],
      ),
      place(
        "chezregret",
        "Chez Regret",
        "See you tomorrow. Tell nobody.",
        "REGRET",
        [110, 16, 30],
        [255, 220, 180],
      ),
    ],
  ),
  ...all(
    {
      // Hardly any neon, a lot of velvet.
      like: "bar",
      list: [
        ["stage", "island", [1, 1]],
        ["smallstage", "island", FEW],
        ["velvet", "wall", [6, 12]],
        ["velvet", "island", SOME],
        ["bottles", "staff", 0.95],
        ["djbooth", "corner", [1, 1]],
        ["plant", "corner", FEW],
        ["mirrors", "back", SOME],
      ],
      goods: [
        drink("Champagne", 240),
        snack("Caviar, one spoon", 90),
        bag("A new name for the night", 50),
      ],
      zones: { downtown: 0.3, "rich-side": 2 },
      fits: { "night-club": 4, theatre: 0.2 },
      only: true,
      wide: [22, 30],
      deep: [19, 26],
      floor: { colour: [30, 28, 40], pattern: "border" },
      wall: [70, 24, 34],
      light: [1.0, 0.76, 0.66],
      tones: [
        [110, 16, 34],
        [34, 30, 70],
      ],
      staff: [3, 6],
      guests: [14, 26],
    } as Style,
    [
      place(
        "subpoena",
        "Silk & Subpoena",
        "You have been served. Champagne.",
        "SUBPOENA",
        [30, 24, 30],
        [230, 196, 120],
      ),
      place(
        "undisclosed",
        "Undisclosed Assets",
        "Declare nothing.",
        "UNDISCLOSED",
        [20, 30, 40],
        [200, 210, 220],
      ),
    ],
  ),
  ...all(
    {
      // Where most people go: to dance.
      like: "bar",
      list: [
        ["dancefloor", "island", [1, 1]],
        ["djbooth", "corner", [1, 1]],
        ["djbooth", "wall", RARE],
        ["velvet", "wall", [2, 6]],
        ["bottles", "staff", 0.95],
        ["highbar", "wall", SOME],
        ["velvet", "island", FEW],
        ["highbar", "island", SOME],
        ["crates", "back", SOME],
      ],
      goods: [drink("Something blue", 14), drink("Water, please", 5), bag("Ear plugs", 2)],
      zones: { downtown: 2, waterfront: 2, "leisure-coast": 2 },
      fits: { "night-club": 6 },
      only: true,
      wide: [18, 28],
      deep: [16, 23],
      floor: { colour: [46, 42, 66], pattern: "tiles" },
      wall: [40, 36, 90],
      light: [0.8, 0.72, 1.1],
      tones: [
        [40, 50, 130],
        [110, 30, 120],
        [20, 110, 120],
      ],
      staff: [3, 6],
      guests: [14, 30],
    } as Style,
    [
      place(
        "bailroom",
        "The Bail Room",
        "Dress to post it.",
        "BAIL ROOM",
        [30, 20, 60],
        [120, 220, 255],
      ),
      place(
        "disturbing",
        "Disturbing the Bass",
        "The neighbours called. We could not hear.",
        "THE BASS",
        [20, 20, 24],
        [255, 60, 90],
      ),
      place(
        "resisting",
        "Resisting a Beat",
        "Hands up. No, like that. Yes.",
        "RESISTING",
        [60, 10, 70],
        [160, 255, 90],
      ),
    ],
  ),
];

export const NIGHT: Variant[] = [...ARCADES, ...CASINOS, ...CLUBS];

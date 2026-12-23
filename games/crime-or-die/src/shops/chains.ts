/**
 * The big chains: jokes on real ones, with a room that looks like you expect. Each starts from a shop of
 * `kinds.ts` and says only what is different. Never a real name, and never a real logo.
 */
import type { Fixture, Goods, Rgb, ShopKind } from "./kinds";

type Look = Partial<
  Pick<
    ShopKind,
    | "floor"
    | "wall"
    | "tones"
    | "light"
    | "things"
    | "zones"
    | "fits"
    | "only"
    | "wide"
    | "deep"
    | "till"
    | "staffRoom"
    | "staff"
    | "guests"
  >
>;
interface Chain extends Look {
  /** The shop it is made from. */
  like: string;
  id: string;
  name: string;
  slogan: string;
  sign: string;
  colours: readonly [Rgb, Rgb];
  goods: readonly Goods[];
}

const snack = (name: string, price: number): Goods => ({ name, price, does: "snack" });
const bag = (name: string, price: number): Goods => ({ name, price, does: "bag" });
const WHITE: Rgb = [250, 250, 250];
const RED: Rgb = [206, 28, 36];
const CHAINS: Chain[] = [
  // --- Food ---
  {
    like: "chicken",
    id: "crimefried",
    name: "Crime Fried Chicken",
    slogan: "Finger-printin' good.",
    sign: "C.F.C.",
    colours: [RED, WHITE],
    floor: { colour: [196, 188, 182], pattern: "tiles" },
    wall: [190, 40, 42],
    tones: [RED, [184, 36, 40], WHITE],
    goods: [snack("Bucket of evidence", 15), snack("Eleven secret herbs", 4), snack("Gravy", 2)],
  },
  {
    like: "burger",
    id: "mcfelon",
    name: "McFelon's",
    slogan: "I'm lootin' it.",
    sign: "McFELON",
    colours: [
      [172, 22, 24],
      [255, 204, 30],
    ],
    floor: { colour: [178, 160, 142], pattern: "tiles" },
    wall: [204, 48, 38],
    tones: [
      [255, 200, 40],
      [200, 44, 36],
      [244, 232, 210],
    ],
    goods: [snack("Big Mug", 7), snack("Unhappy Meal", 6), bag("Broken ice cream machine", 40)],
  },
  {
    like: "burger",
    id: "burglarking",
    name: "Burglar King",
    slogan: "Have it. Take it. Run.",
    sign: "BURGLAR",
    colours: [
      [126, 60, 26],
      [255, 150, 40],
    ],
    floor: { colour: [150, 96, 66], pattern: "check" },
    wall: [214, 122, 52],
    tones: [
      [196, 60, 34],
      [120, 74, 44],
      [246, 226, 190],
    ],
    goods: [snack("The Whopping Lie", 9), snack("Onion alibis", 4), bag("Stolen crown", 3)],
  },
  {
    like: "wraps",
    id: "tacocell",
    name: "Taco Cell",
    slogan: "Live behind bars. Eat at ours.",
    sign: "TACO CELL",
    colours: [
      [78, 30, 122],
      [255, 120, 220],
    ],
    floor: { colour: [112, 84, 140], pattern: "tiles" },
    wall: [138, 72, 178],
    tones: [
      [230, 120, 200],
      [120, 70, 170],
      [250, 200, 80],
    ],
    goods: [
      snack("Crunchwrap sheet", 6),
      snack("Five-year layer burrito", 5),
      snack("Hot sauce", 1),
    ],
  },
  {
    like: "wraps",
    id: "chipilfer",
    name: "Chipilfer",
    slogan: "Guac is extra. So is bail.",
    sign: "CHIPILFER",
    colours: [
      [84, 34, 22],
      [255, 230, 200],
    ],
    floor: { colour: [120, 110, 104], pattern: "plain" },
    wall: [158, 112, 74],
    goods: [snack("Burrito like a brick", 11), snack("Bowl, no witnesses", 11), snack("Chips", 3)],
  },
  {
    like: "wraps",
    id: "shankway",
    name: "Shankway",
    slogan: "Eat inside.",
    sign: "SHANKWAY",
    colours: [
      [14, 92, 46],
      [255, 214, 40],
    ],
    floor: { colour: [168, 160, 126], pattern: "tiles" },
    wall: [66, 142, 74],
    tones: [
      [240, 204, 60],
      [70, 140, 70],
      [226, 206, 160],
    ],
    goods: [snack("Twelve inches, ten really", 8), snack("Cookie", 1), bag("Something sharp", 12)],
  },
  {
    like: "pizza",
    id: "pizzaheist",
    name: "Pizza Heist",
    slogan: "Nobody out-crusts the crew.",
    sign: "PIZZA HEIST",
    colours: [[176, 20, 26], WHITE],
    floor: { colour: [132, 88, 66], pattern: "tiles" },
    wall: [186, 52, 44],
    tones: [
      [200, 40, 40],
      [240, 210, 130],
      [60, 60, 66],
    ],
    fits: { diner: 1.6 },
    goods: [snack("Pan pizza, inside job", 13), snack("Stuffed crust, with cash", 18)],
  },
  {
    like: "pizza",
    id: "dominoffs",
    name: "Dominoffs",
    slogan: "Thirty minutes, or somebody pays.",
    sign: "DOMINOFFS",
    colours: [
      [0, 84, 150],
      [255, 80, 70],
    ],
    floor: { colour: [176, 180, 188], pattern: "tiles" },
    wall: [58, 112, 168],
    tones: [[214, 50, 50], [40, 90, 160], WHITE],
    goods: [snack("Large with everything", 14), snack("Box, no questions", 5)],
  },
  {
    like: "coffee",
    id: "starcrooks",
    name: "Starcrooks Coffee",
    slogan: "We spell your alias wrong.",
    sign: "STARCROOKS",
    colours: [[0, 88, 62], WHITE],
    floor: { colour: [134, 104, 78], pattern: "planks" },
    wall: [52, 104, 80],
    tones: [
      [150, 112, 74],
      [44, 96, 74],
      [222, 206, 178],
    ],
    zones: { downtown: 6, "rich-side": 5, waterfront: 3, "leisure-coast": 3, suburbs: 2 },
    goods: [
      { name: "Venti getaway latte", price: 7, does: "coffee" },
      { name: "Pumpkin spite", price: 8, does: "coffee" },
      snack("Cake pop", 4),
    ],
  },
  {
    like: "bakery",
    id: "duckindonuts",
    name: "Duckin' Donuts",
    slogan: "America runs from us.",
    sign: "DUCKIN'",
    colours: [
      [236, 100, 30],
      [255, 110, 190],
    ],
    floor: { colour: [214, 200, 190], pattern: "tiles" },
    wall: [240, 150, 90],
    tones: [
      [240, 120, 180],
      [150, 90, 50],
      [250, 220, 170],
      [250, 150, 60],
    ],
    zones: { suburbs: 3, "poor-side": 3, downtown: 3, industry: 2, "leisure-coast": 1.6 },
    goods: [snack("A dozen, for the cops", 12), snack("Donut holes", 3)],
  },
  {
    like: "icecream",
    id: "baskinrobbery",
    name: "Baskin Robbery",
    slogan: "31 flavours. 31 suspects.",
    sign: "31 ROBBERY",
    colours: [
      [238, 80, 150],
      [120, 210, 255],
    ],
    wall: [246, 166, 206],
    floor: { colour: [236, 220, 230], pattern: "check" },
    goods: [snack("Rocky record", 6), snack("Mint condition", 5), snack("Cookies and scream", 6)],
  },
  {
    like: "noodles",
    id: "pandaescapes",
    name: "Panda Escapes",
    slogan: "Black, white and wanted all over.",
    sign: "PANDA",
    colours: [[190, 24, 34], WHITE],
    floor: { colour: [90, 70, 66], pattern: "tiles" },
    wall: [172, 48, 46],
    goods: [snack("Orange chicken", 9), snack("Fortune cookie, bad news", 1)],
  },
  {
    like: "diner",
    id: "wafflehouse",
    name: "Awful House",
    slogan: "Never closed. Never clean.",
    sign: "AWFUL",
    colours: [
      [250, 206, 30],
      [30, 26, 26],
    ],
    floor: { colour: [188, 170, 140], pattern: "tiles" },
    wall: [236, 196, 70],
    tones: [
      [140, 50, 40],
      [230, 200, 90],
      [60, 56, 56],
    ],
    goods: [snack("Waffle, slightly punched", 6), snack("Hash browns, scattered", 4)],
  },

  // --- Everyday ---
  {
    like: "corner",
    id: "sevenish",
    name: "7-Elevenish",
    slogan: "Open from sevenish.",
    sign: "7-ELEVENISH",
    colours: [
      [0, 110, 70],
      [255, 130, 40],
    ],
    wall: [230, 232, 226],
    zones: {
      downtown: 5,
      "poor-side": 5,
      waterfront: 3,
      "leisure-coast": 4,
      suburbs: 3,
      industry: 2,
    },
    goods: [snack("Big Gulpable", 3), snack("Hot dog, since Tuesday", 2), bag("Scratch card", 2)],
  },
  {
    like: "supermarket",
    id: "traitorjoes",
    name: "Traitor Joe's",
    slogan: "Joe told the police everything.",
    sign: "TRAITOR",
    colours: [
      [150, 24, 28],
      [250, 226, 180],
    ],
    floor: { colour: [176, 142, 108], pattern: "planks" },
    wall: [196, 154, 104],
    zones: { "rich-side": 4, suburbs: 3, waterfront: 2, downtown: 2 },
    goods: [snack("Two-buck upchuck", 2), snack("Cauliflower everything", 6), bag("Tote bag", 3)],
  },
  {
    like: "drugs",
    id: "walgreeds",
    name: "Walgreed's",
    slogan: "At the corner of sick and broke.",
    sign: "WALGREED",
    colours: [[196, 28, 40], WHITE],
    floor: { colour: [214, 216, 214], pattern: "tiles" },
    wall: [196, 214, 220],
    tones: [WHITE, [210, 50, 60], [80, 140, 200], [240, 210, 120]],
    goods: [bag("First aid kit", 60), bag("One aspirin", 14), snack("Seasonal candy", 3)],
  },
  {
    like: "gas",
    id: "shellshock",
    name: "Shell Shock",
    slogan: "Wait till you see the price.",
    sign: "SHOCK",
    colours: [
      [250, 200, 20],
      [220, 30, 30],
    ],
    wall: [246, 214, 90],
    goods: [
      { name: "Repair kit", price: 85, does: "repair" },
      { name: "Burnt coffee", price: 2, does: "coffee" },
      snack("Jerky", 6),
    ],
  },
  {
    like: "liquor",
    id: "totalwhine",
    name: "Total Whine & More",
    slogan: "Mostly more.",
    sign: "WHINE",
    colours: [
      [92, 18, 44],
      [255, 214, 150],
    ],
    wide: [9, 22],
    goods: [bag("Box of red", 11), bag("Champagne, sort of", 9), bag("Hangover", 1)],
  },

  // --- Big stores ---
  {
    like: "aimless",
    id: "easytarget",
    name: "Easy Target",
    slogan: "Expect more. Pay nothing.",
    sign: "EASY TARGET",
    colours: [[204, 0, 24], WHITE],
    wall: [206, 40, 48],
    floor: { colour: [222, 220, 218], pattern: "tiles" },
    tones: [[206, 30, 40], [236, 176, 72], WHITE, [96, 130, 170], [120, 160, 90]],
    goods: [
      bag("One thing you came for", 4),
      bag("Nine things you did not", 140),
      { name: "Red polo shirt", price: 20, does: "clothes" },
    ],
  },
  {
    like: "aimless",
    id: "haulmart",
    name: "Haulmart",
    slogan: "Save money. Leave faster.",
    sign: "HAULMART",
    colours: [
      [0, 80, 170],
      [255, 200, 40],
    ],
    wall: [70, 124, 190],
    floor: { colour: [204, 206, 208], pattern: "tiles" },
    tones: [[40, 100, 190], [250, 200, 60], WHITE, [200, 60, 50], [90, 150, 90]],
    zones: { suburbs: 3, industry: 3, "poor-side": 3 },
    goods: [bag("Getaway trolley", 60), snack("Rotisserie chicken", 5), bag("Camping chair", 12)],
  },
  {
    like: "club",
    id: "costcon",
    name: "Costcon",
    slogan: "Show your card. Anybody's card.",
    sign: "COSTCON",
    colours: [
      [214, 24, 44],
      [120, 190, 255],
    ],
    wall: [150, 156, 164],
    goods: [
      snack("The famous hot dog, $1.50 up", 2),
      bag("48 muffins", 9),
      { name: "Tyres, set of five", price: 180, does: "repair" },
      bag("Coffin, bulk", 900),
    ],
  },
  {
    like: "furniture",
    id: "idea",
    name: "IDEÅ",
    slogan: "Whose idea was this?",
    sign: "IDEÅ",
    colours: [
      [0, 74, 154],
      [255, 214, 0],
    ],
    wall: [40, 98, 170],
    floor: { colour: [176, 174, 178], pattern: "border" },
    tones: [
      [40, 96, 170],
      [250, 210, 50],
      [236, 234, 230],
      [180, 140, 100],
      [90, 130, 110],
    ],
    goods: [
      bag("BÖOKCASE, missing one side", 60),
      snack("Meatballs, 200", 12),
      bag("Bag, blue and huge", 1),
      bag("Tiny pencil", 1),
    ],
  },
  {
    like: "department",
    id: "maces",
    name: "Mace's",
    slogan: "Spray before you buy.",
    sign: "MACE'S",
    colours: [[24, 22, 26], RED],
    wall: [214, 206, 200],
    goods: [
      { name: "Dinner jacket", price: 420, does: "clothes" },
      bag("Perfume, in the eyes", 70),
      bag("Handbag", 260),
    ],
  },
  {
    like: "hardware",
    id: "homedespot",
    name: "The Home Despot",
    slogan: "You will do it. We will watch.",
    sign: "DESPOT",
    colours: [[240, 100, 20], WHITE],
    wall: [230, 122, 44],
    goods: [
      { name: "Repair kit", price: 72, does: "repair" },
      bag("Bolt cutters", 45),
      bag("Bucket, orange", 5),
      bag("Shovel, no reason", 28),
    ],
  },

  // --- Things to wear and play with ---
  {
    like: "fashion",
    id: "zarrested",
    name: "Zarrested",
    slogan: "This season: stripes.",
    sign: "ZARRESTED",
    colours: [
      [20, 20, 22],
      [250, 250, 245],
    ],
    floor: { colour: [206, 202, 198], pattern: "plain" },
    wall: [222, 220, 216],
    tones: [[30, 30, 34], WHITE, [170, 150, 126], [90, 90, 98]],
    goods: [
      { name: "Black coat", price: 90, does: "clothes" },
      { name: "Beige everything", price: 60, does: "clothes" },
    ],
  },
  {
    like: "shoes",
    id: "footlooter",
    name: "Foot Looter",
    slogan: "Run in. Run out.",
    sign: "FOOT LOOTER",
    colours: [[20, 20, 24], RED],
    wall: [60, 60, 68],
    goods: [
      { name: "Runaways", price: 110, does: "shoes" },
      { name: "Left shoe only", price: 20, does: "bag" },
    ],
  },
  {
    like: "shoes",
    id: "nickd",
    name: "Nick'd",
    slogan: "Just took it.",
    sign: "NICK'D",
    colours: [[12, 12, 14], WHITE],
    floor: { colour: [70, 70, 76], pattern: "plain" },
    wall: [34, 34, 40],
    tones: [WHITE, [250, 80, 40], [30, 30, 34], [190, 250, 70]],
    goods: [
      { name: "Air Felony 1", price: 130, does: "shoes" },
      { name: "Tracksuit", price: 80, does: "clothes" },
    ],
  },
  {
    like: "electronics",
    id: "bestbye",
    name: "Best Bye",
    slogan: "Our experts just left.",
    sign: "BEST BYE",
    colours: [
      [0, 40, 130],
      [255, 230, 0],
    ],
    wall: [40, 78, 160],
    floor: { colour: [120, 124, 134], pattern: "tiles" },
    wide: [12, 34],
    goods: [
      bag("Police scanner", 210),
      bag("Television", 380),
      bag("Warranty for the warranty", 50),
    ],
  },
  {
    like: "electronics",
    id: "crabapple",
    name: "The Crabapple Store",
    slogan: "Think differently about prices.",
    sign: "CRABAPPLE",
    colours: [[230, 230, 234], WHITE],
    floor: { colour: [206, 206, 208], pattern: "plain" },
    wall: [232, 232, 236],
    tones: [[40, 40, 46], [200, 204, 212], WHITE],
    light: [1.0, 1.02, 1.06],
    zones: { "rich-side": 3, downtown: 3 },
    things: [
      { thing: "goods", rule: "rows", aisle: 2.5, fill: 0.9, tone: 1 },
      { thing: "plant", rule: "corner", count: [1, 2] },
      { thing: "tvwall", rule: "wall", count: [1, 2] },
      { thing: "crates", rule: "back", count: [4, 8] },
    ] satisfies Fixture[],
    goods: [bag("Phone, same as last year", 999), bag("Cable", 79), bag("Cloth", 19)],
  },
  {
    like: "jeweller",
    id: "stiffany",
    name: "Stiffany & Co",
    slogan: "Breakfast? Bail first.",
    sign: "STIFFANY",
    colours: [
      [110, 206, 200],
      [16, 30, 36],
    ],
    wall: [150, 220, 214],
    floor: { colour: [186, 196, 198], pattern: "border" },
    goods: [bag("Necklace", 1800), bag("Empty blue box", 45)],
  },
  {
    like: "toys",
    id: "toyswereus",
    name: "Toys Were Us",
    slogan: "Everything must go. Again.",
    sign: "TOYS WERE",
    colours: [
      [30, 90, 200],
      [255, 210, 40],
    ],
    goods: [
      { name: "Rubber mask", price: 13, does: "hair" },
      bag("Last train set", 80),
      bag("Shelf, empty", 5),
    ],
  },
  {
    like: "video",
    id: "blockbusted",
    name: "Blockbusted",
    slogan: "Be kind. Hide the evidence.",
    sign: "BLOCKBUSTED",
    colours: [
      [16, 40, 130],
      [255, 206, 30],
    ],
    floor: { colour: [46, 66, 128], pattern: "stars" },
    wall: [40, 66, 150],
    goods: [snack("Popcorn", 3), bag("Heist film, very accurate", 6), bag("1998 late fee", 212)],
  },
  {
    like: "pets",
    id: "petsmirk",
    name: "PetSmirk",
    slogan: "They know what you did.",
    sign: "PETSMIRK",
    colours: [
      [20, 80, 170],
      [255, 90, 80],
    ],
    wall: [150, 190, 220],
    goods: [bag("Goldfish, a witness", 5), bag("Parrot that talks", 300)],
  },
  {
    like: "carparts",
    id: "autozoned",
    name: "AutoZoned Out",
    slogan: "Get in the zone. Any zone.",
    sign: "ZONED OUT",
    colours: [
      [230, 80, 20],
      [255, 240, 220],
    ],
    wall: [206, 96, 50],
    goods: [
      { name: "Repair kit", price: 68, does: "repair" },
      bag("Number plates, assorted", 40),
      bag("Pine tree smell", 3),
    ],
  },
];

/** Compared with the shops of one owner: how often a chain opens. */
const POPULAR = 1.5;

export function chainsOf(own: readonly ShopKind[]): ShopKind[] {
  return CHAINS.map(({ like, ...chain }) => {
    const base = own.find((k) => k.id === like) as ShopKind;
    const kind: ShopKind = { ...base, ...chain };
    const zones = Object.entries(kind.zones).map(([zone, w]) => [zone, w * POPULAR]);
    return { ...kind, zones: Object.fromEntries(zones) };
  });
}

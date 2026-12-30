/**
 * Who walks through the city. Each kind has zones and hours where you meet it, a pace, and what makes it
 * easy to recognise from straight above. Skin, hair and build are drawn at random for every kind. There
 * are no children (row 210). The list comes from docs/crime-or-die/research/30-people.md.
 */
import { pick, type Rgb } from "../drive/vehicles";
import { hash, unit } from "../map/num";
import type { ZoneName } from "../map/settings";

export type Head =
  | "hair"
  | "long"
  | "bun"
  | "bald"
  | "cap"
  | "sunhat"
  | "hardhat"
  | "beanie"
  | "chef"
  | "helmet"
  | "party"
  | "band"
  | "hood"
  | "drivercap"
  | "firehelmet"
  | "patrolcap"
  | "fbicap"
  | "armyhelmet"
  | "medichelmet"
  | "ghillie"
  // Only in a hospital.
  | "bandage"
  | "pan"
  | "cone";
export type Item =
  | "none"
  | "case"
  | "phone"
  | "backpack"
  | "bags"
  | "stick"
  | "wheelchair"
  | "cane"
  | "dog"
  | "dogs"
  | "pram"
  | "board"
  | "cup"
  | "plank"
  | "broom"
  | "boxes"
  | "foodbag"
  | "tray"
  | "rope"
  | "map"
  | "towel"
  | "surfboard"
  | "icecream"
  | "golfbag"
  | "guitar"
  | "suitcase"
  | "umbrella"
  | "flag"
  | "camera"
  | "skates"
  | "medkit"
  | "airtank"
  | "badge"
  | "fbi"
  | "webbing"
  | "redcross"
  // Only in a hospital: a drip on wheels, a bed with somebody in it, a trolley, a cage with laundry, flowers, balloons.
  | "drip"
  | "sickbed"
  | "trolley"
  | "cage"
  | "flowers"
  | "balloons";

export interface Kind {
  name: string;
  label: string;
  /** Metres per second. 0 stands still. */
  pace: number;
  zones: Partial<Record<ZoneName, number>>;
  /** How often in the morning, by day, in the evening and at night. */
  hours: readonly [number, number, number, number];
  tops: Rgb[];
  legs: Rgb[];
  heads: Head[];
  item: Item;
  /** How many walk together. */
  group: number;
  /** Runs, with bent arms. */
  runs?: boolean;
  /** Stops now and then: seconds, and how often per minute. */
  stops?: readonly [seconds: number, often: number];
  /** Always gets away from a car. */
  nimble?: boolean;
  /** How fast they notice a car, jump aside and run, compared with most people. */
  quick?: number;
  /** Only comes out in the rain. */
  rain?: boolean;
}

const T = {
  dark: [52, 50, 66],
  navy: [48, 58, 96],
  grey: [120, 118, 130],
  white: [226, 222, 214],
  red: [190, 62, 60],
  orange: [222, 122, 52],
  yellow: [230, 190, 76],
  green: [78, 134, 92],
  teal: [66, 148, 150],
  sky: [128, 176, 214],
  violet: [128, 88, 160],
  pink: [224, 132, 164],
  brown: [122, 86, 62],
  khaki: [164, 148, 108],
  silver: [184, 186, 196],
  denim: [78, 100, 142],
} satisfies Record<string, Rgb>;
const SUITS: Rgb[] = [T.dark, T.navy, T.grey, T.brown];
const BRIGHT: Rgb[] = [
  T.red,
  T.orange,
  T.yellow,
  T.green,
  T.teal,
  T.sky,
  T.violet,
  T.pink,
  T.white,
];
const PLAIN: Rgb[] = [T.dark, T.denim, T.khaki, T.grey, T.brown];
const ANY: Rgb[] = [...BRIGHT, ...PLAIN];

const TOWN = {
  downtown: 2,
  waterfront: 1,
  "rich-side": 1,
  "poor-side": 1,
  suburbs: 1,
  "leisure-coast": 1,
  parks: 1,
};

const kind = (
  name: string,
  label: string,
  pace: number,
  zones: Kind["zones"],
  hours: Kind["hours"],
  tops: Rgb[],
  legs: Rgb[],
  heads: Head[],
  item: Item = "none",
  more: Partial<Pick<Kind, "group" | "runs" | "stops" | "nimble" | "quick" | "rain">> = {},
): Kind => ({ name, label, pace, zones, hours, tops, legs, heads, item, group: 1, ...more });

const HAIR: Head[] = ["hair", "hair", "long", "bun", "bald", "cap"];

export const FOLK: Kind[] = [
  kind(
    "office",
    "Office worker",
    1.75,
    { downtown: 3, "rich-side": 2, airport: 2, industry: 1 },
    [3, 2, 3, 0],
    SUITS,
    SUITS,
    ["hair", "long", "bald", "bun"],
    "case",
  ),
  kind(
    "phone",
    "Phone walker",
    1.6,
    { ...TOWN, downtown: 3 },
    [2, 2, 3, 2],
    ANY,
    PLAIN,
    HAIR,
    "phone",
    { stops: [4, 1.5] },
  ),
  kind(
    "walker",
    "Passer-by",
    1.7,
    { ...TOWN, countryside: 1, industry: 1, airport: 1 },
    [2, 3, 3, 1],
    ANY,
    PLAIN,
    HAIR,
  ),
  kind(
    "tourist",
    "Tourist",
    1.5,
    { waterfront: 3, "leisure-coast": 3, downtown: 2, airport: 2 },
    [1, 3, 2, 0],
    BRIGHT,
    [T.khaki, T.white],
    ["sunhat", "cap"],
    "camera",
    { stops: [5, 2] },
  ),
  kind(
    "guide",
    "Tour guide",
    1.4,
    { downtown: 1, waterfront: 1, "leisure-coast": 1 },
    [1, 3, 0, 0],
    [T.red],
    PLAIN,
    ["cap"],
    "flag",
    { group: 4, stops: [7, 1] },
  ),
  kind(
    "shopper",
    "Shopper",
    1.55,
    { downtown: 3, "rich-side": 3, "poor-side": 2, "leisure-coast": 2 },
    [1, 3, 2, 0],
    BRIGHT,
    PLAIN,
    ["hair", "long", "bun"],
    "bags",
    { stops: [5, 2.5] },
  ),
  kind(
    "older",
    "Older person",
    1.25,
    { suburbs: 3, parks: 3, "rich-side": 2, "poor-side": 2, downtown: 1 },
    [3, 3, 1, 0],
    PLAIN,
    PLAIN,
    ["hair", "bald", "cap"],
    "stick",
    { stops: [8, 1], quick: 0.5 },
  ),
  kind("wheelchair", "Wheelchair user", 1.05, TOWN, [2, 2, 2, 1], ANY, PLAIN, HAIR, "wheelchair", {
    quick: 0.45,
  }),
  kind("cane", "White cane", 0.85, TOWN, [2, 2, 1, 0], ANY, PLAIN, HAIR, "cane", { quick: 0.35 }),
  kind(
    "dog",
    "Dog walker",
    1.5,
    { suburbs: 3, parks: 3, waterfront: 2, countryside: 2, "poor-side": 2 },
    [3, 1, 3, 1],
    ANY,
    PLAIN,
    HAIR,
    "dog",
    { stops: [3, 2] },
  ),
  kind(
    "dogs",
    "Five-dog walker",
    1.5,
    { "rich-side": 2, parks: 2, downtown: 1, suburbs: 1, "ultra-rich": 3 },
    [2, 3, 0, 0],
    BRIGHT,
    [T.denim],
    ["cap", "bun"],
    "dogs",
  ),
  kind(
    "pram",
    "Pram pusher",
    1.5,
    { suburbs: 3, parks: 3, "rich-side": 2, downtown: 1 },
    [2, 3, 1, 0],
    ANY,
    PLAIN,
    ["hair", "long", "bun"],
    "pram",
    { nimble: true },
  ),
  kind(
    "jogger",
    "Jogger",
    3.2,
    { waterfront: 3, "leisure-coast": 3, parks: 3, suburbs: 2, "ultra-rich": 2 },
    [3, 1, 3, 0],
    [T.pink, T.yellow, T.sky, T.orange],
    [T.dark],
    ["band", "bun"],
    "none",
    { runs: true },
  ),
  kind(
    "skater",
    "Skateboarder",
    4.2,
    { "leisure-coast": 3, downtown: 2, "poor-side": 2, parks: 2 },
    [0, 2, 3, 1],
    BRIGHT,
    PLAIN,
    ["beanie", "cap", "helmet"],
    "board",
  ),
  kind(
    "couple",
    "Couple",
    1.5,
    { ...TOWN, waterfront: 3, "leisure-coast": 3, "ultra-rich": 1 },
    [0, 2, 3, 2],
    ANY,
    PLAIN,
    HAIR,
    "none",
    { group: 2, stops: [5, 1] },
  ),
  kind(
    "friends",
    "Three friends",
    1.4,
    { downtown: 3, "leisure-coast": 3, "poor-side": 2, parks: 2 },
    [0, 2, 3, 3],
    BRIGHT,
    PLAIN,
    HAIR,
    "cup",
    { group: 3, stops: [4, 1] },
  ),
  kind(
    "builder",
    "Builder",
    1.5,
    { industry: 3, downtown: 2, waterfront: 1, "poor-side": 1 },
    [3, 3, 1, 0],
    [T.orange, T.yellow],
    [T.denim, T.dark],
    ["hardhat"],
    "plank",
    { quick: 0.5 },
  ),
  kind(
    "cleaner",
    "Street cleaner",
    1,
    { downtown: 2, "rich-side": 2, "leisure-coast": 2, airport: 2 },
    [3, 1, 1, 2],
    [T.green],
    [T.green],
    ["cap"],
    "broom",
    { stops: [5, 4] },
  ),
  kind(
    "courier",
    "Parcel courier",
    2.3,
    { suburbs: 3, downtown: 2, "rich-side": 2, industry: 2, "ultra-rich": 2 },
    [3, 3, 1, 0],
    [T.brown, T.teal],
    [T.dark],
    ["cap"],
    "boxes",
    { quick: 0.7 },
  ),
  kind(
    "rider",
    "Food courier",
    2.3,
    { downtown: 3, "poor-side": 2, suburbs: 2 },
    [0, 2, 3, 2],
    [T.teal, T.orange],
    [T.dark],
    ["helmet"],
    "foodbag",
  ),
  kind(
    "waiter",
    "Waiter",
    1.9,
    { downtown: 2, waterfront: 2, "rich-side": 2, "leisure-coast": 2 },
    [1, 3, 3, 1],
    [T.white],
    [T.dark],
    ["hair", "bun"],
    "tray",
    { stops: [6, 4] },
  ),
  kind(
    "chef",
    "Chef on a break",
    0,
    { downtown: 2, waterfront: 2, "poor-side": 2 },
    [0, 2, 2, 2],
    [T.white],
    [T.grey],
    ["chef"],
    "cup",
  ),
  kind("nurse", "Nurse", 1.9, TOWN, [2, 1, 2, 2], [T.sky], [T.sky], ["bun", "hair"]),
  kind(
    "mechanic",
    "Mechanic",
    1.5,
    { industry: 3, "poor-side": 2, suburbs: 1, countryside: 1 },
    [2, 3, 1, 0],
    [T.navy, T.denim],
    [T.navy],
    ["cap", "beanie"],
    "none",
    { stops: [5, 2] },
  ),
  kind(
    "docker",
    "Dock worker",
    1.5,
    { waterfront: 3, industry: 3 },
    [3, 3, 1, 1],
    [T.navy, T.orange],
    [T.denim],
    ["beanie"],
    "rope",
  ),
  kind(
    "farmer",
    "Farmer",
    1.4,
    { countryside: 4 },
    [3, 3, 1, 0],
    [T.red, T.green, T.khaki],
    [T.denim],
    ["sunhat"],
    "none",
    { stops: [8, 1] },
  ),
  kind(
    "hiker",
    "Hiker",
    1.6,
    { countryside: 3, parks: 2, "leisure-coast": 1 },
    [2, 3, 1, 0],
    [T.orange, T.teal],
    [T.khaki],
    ["cap", "sunhat"],
    "backpack",
    { stops: [6, 1] },
  ),
  kind(
    "beach",
    "Beach visitor",
    1.3,
    { "leisure-coast": 3 },
    [1, 3, 1, 0],
    [T.pink, T.yellow, T.sky, T.teal],
    [T.red, T.sky],
    ["hair", "long", "sunhat"],
    "towel",
  ),
  kind(
    "surfer",
    "Surfer",
    1.7,
    { "leisure-coast": 3, waterfront: 1 },
    [3, 2, 2, 0],
    [T.dark],
    [T.dark],
    ["long", "hair"],
    "surfboard",
  ),
  kind(
    "icecream",
    "Ice cream eater",
    1.2,
    { "leisure-coast": 3, parks: 3, waterfront: 2 },
    [0, 3, 2, 0],
    BRIGHT,
    PLAIN,
    HAIR,
    "icecream",
  ),
  kind(
    "golfer",
    "Golfer",
    1.5,
    { "rich-side": 2, suburbs: 1, countryside: 1, "ultra-rich": 4 },
    [3, 2, 1, 0],
    [T.pink, T.sky, T.white],
    [T.khaki],
    ["cap"],
    "golfbag",
  ),
  kind(
    "rich",
    "Rich shopper",
    1.3,
    { "rich-side": 3, downtown: 1, waterfront: 1, "ultra-rich": 5 },
    [0, 3, 2, 0],
    [T.violet, T.pink, T.white],
    [T.dark],
    ["sunhat"],
    "dog",
    { stops: [6, 2] },
  ),
  kind(
    "clubber",
    "Clubber",
    1.5,
    { downtown: 3, "leisure-coast": 3, waterfront: 2, "poor-side": 2 },
    [0, 0, 2, 3],
    [T.pink, T.violet, T.silver, T.yellow],
    [T.dark],
    ["bun", "long", "hair"],
    "none",
    { group: 2 },
  ),
  kind(
    "musician",
    "Street musician",
    0,
    { downtown: 2, waterfront: 2, "leisure-coast": 2 },
    [0, 3, 3, 1],
    PLAIN,
    PLAIN,
    ["beanie", "long"],
    "guitar",
  ),
  kind(
    "statue",
    "Living statue",
    0,
    { "leisure-coast": 2, downtown: 1, waterfront: 1 },
    [0, 3, 2, 0],
    [T.silver],
    [T.silver],
    ["sunhat"],
  ),
  kind(
    "traveller",
    "Traveller",
    1.9,
    { airport: 4, downtown: 1 },
    [3, 2, 3, 1],
    ANY,
    PLAIN,
    HAIR,
    "suitcase",
  ),
  kind(
    "crew",
    "Flight crew",
    1.8,
    { airport: 3 },
    [2, 2, 2, 1],
    [T.navy],
    [T.navy],
    ["cap"],
    "suitcase",
    { group: 2 },
  ),
  kind(
    "umbrella",
    "Umbrella person",
    1.7,
    { ...TOWN, countryside: 1, industry: 1, airport: 1 },
    [3, 3, 3, 1],
    ANY,
    PLAIN,
    HAIR,
    "umbrella",
    { rain: true },
  ),
  kind(
    "conga",
    "The Conga Line",
    1.5,
    { "leisure-coast": 0.6, downtown: 0.3, waterfront: 0.3 },
    [0, 0, 2, 3],
    BRIGHT,
    PLAIN,
    ["party"],
    "none",
    { group: 7 },
  ),
  // On the rich island more people work than live. At night there is nobody of them on the road.
  kind(
    "gardener",
    "Gardener",
    1.2,
    { "ultra-rich": 6 },
    [4, 3, 0, 0],
    [T.green, T.khaki],
    [T.brown, T.khaki],
    ["sunhat", "cap"],
    "broom",
    { stops: [7, 4] },
  ),
  kind(
    "butler",
    "Butler",
    1.5,
    { "ultra-rich": 3 },
    [2, 2, 3, 1],
    [T.dark],
    [T.dark],
    ["hair", "bald", "bun"],
    "tray",
  ),
];

/** Who hangs about in the alleys. They walk off when something happens, and then they are like anybody. */
export const ALLEY_FOLK = {
  dealer: kind(
    "dealer",
    "Somebody with a coat",
    1.5,
    {},
    [1, 1, 1, 1],
    [T.dark],
    [T.dark],
    ["hood"],
  ),
  smoker: kind(
    "smoker",
    "Cook on a break",
    1.5,
    {},
    [1, 1, 1, 1],
    [T.white],
    [T.grey],
    ["chef", "hair"],
    "cup",
  ),
  drunk: kind(
    "drunk",
    "Somebody who had enough",
    0.9,
    {},
    [1, 1, 1, 1],
    [T.brown, T.khaki],
    [T.denim],
    ["beanie", "long", "bald"],
    "cup",
  ),
  warmer: kind(
    "warmer",
    "Somebody at the fire",
    1.2,
    {},
    [1, 1, 1, 1],
    [T.brown, T.green, T.navy],
    [T.dark],
    ["beanie", "hood"],
  ),
} as const;

/** Those who work in the harbour and on building sites: bright vests and helmets. */
const yard = (name: string, label: string, tops: Rgb[], head: Head, item: Item = "none") =>
  kind(name, label, 1.5, {}, [1, 1, 1, 1], tops, [T.denim, T.dark, T.navy], [head], item);
export const YARD_FOLK = {
  lasher: yard("lasher", "Lasher", [T.orange], "hardhat"),
  docker: yard("docker", "Dock worker", [T.orange, T.navy], "beanie", "rope"),
  checker: yard("checker", "Checker", [T.yellow], "hardhat", "phone"),
  foreman: yard("foreman", "Foreman", [T.yellow, T.orange], "hardhat"),
  welder: yard("welder", "Welder", [T.dark, T.navy], "cap"),
  builder: yard("builder", "Builder", [T.orange, T.yellow], "hardhat", "plank"),
  sweeper: yard("sweeper", "Sweeper", [T.orange], "cap"),
  guard: yard("guard", "Night guard", [T.navy], "cap"),
} as const;

/** Those who are only there for their work. Nobody meets them just like that on the pavement. */
export const CREW = {
  medic: kind(
    "medic",
    "Medic",
    2,
    {},
    [1, 1, 1, 1],
    [[236, 96, 40]],
    [[40, 70, 60]],
    ["hair", "bun", "bald"],
    "medkit",
  ),
  driver: kind(
    "driver",
    "Bus driver",
    1.7,
    {},
    [1, 1, 1, 1],
    [[34, 58, 128]],
    [T.dark],
    ["drivercap"],
  ),
  // A new crew goes at the end: they go over the wire by their number.
  firefighter: kind(
    "firefighter",
    "Firefighter",
    2,
    {},
    [1, 1, 1, 1],
    [[196, 160, 92]],
    [[150, 118, 64]],
    ["firehelmet"],
    "airtank",
  ),
  officer: kind(
    "officer",
    "Patrol officer",
    2,
    {},
    [1, 1, 1, 1],
    [[34, 42, 78]],
    [[22, 24, 38]],
    ["patrolcap"],
    "badge",
  ),
  // Whoever rides along in a cash van: see `play/guards.ts`.
  courier: kind(
    "courier",
    "Cash guard",
    2,
    {},
    [1, 1, 1, 1],
    [[92, 74, 44]],
    [[44, 38, 34]],
    ["drivercap"],
    "badge",
  ),
  // Whoever comes from heat 4 on. All in black, with yellow on their cap and their back.
  agent: kind(
    "agent",
    "FBI agent",
    2,
    {},
    [1, 1, 1, 1],
    [[26, 27, 33]],
    [[38, 38, 46]],
    ["fbicap"],
    "fbi",
  ),
  // The army at heat 6: see `play/army.ts`. All in green, and nobody mixes them up with the police.
  soldier: kind(
    "soldier",
    "Soldier",
    2,
    {},
    [1, 1, 1, 1],
    [[92, 104, 62]],
    [[74, 84, 52]],
    ["armyhelmet"],
    "webbing",
  ),
  sharpshooter: kind(
    "sharpshooter",
    "Sharpshooter",
    2,
    {},
    [1, 1, 1, 1],
    [[116, 112, 66]],
    [[74, 84, 52]],
    ["ghillie"],
    "webbing",
  ),
  warmedic: kind(
    "warmedic",
    "Army medic",
    2,
    {},
    [1, 1, 1, 1],
    [[92, 104, 62]],
    [[74, 84, 52]],
    ["medichelmet"],
    "redcross",
  ),
  // With a rocket launcher, for who sits in a tank.
  rocketeer: kind(
    "rocketeer",
    "Rocket soldier",
    2,
    {},
    [1, 1, 1, 1],
    [[82, 90, 58]],
    [[74, 84, 52]],
    ["armyhelmet"],
    "webbing",
  ),
  // On a container ship: see `play/crew.ts`. In white is who has no gun, and in dark blue who has one.
  sailor: kind(
    "sailor",
    "Sailor",
    1.4,
    {},
    [1, 1, 1, 1],
    [[230, 234, 240]],
    [[48, 58, 96]],
    ["beanie", "bald", "cap"],
  ),
  deckguard: kind(
    "deckguard",
    "Armed sailor",
    2,
    {},
    [1, 1, 1, 1],
    [[38, 50, 92]],
    [[28, 30, 44]],
    ["beanie"],
    "webbing",
  ),
} as const;

const SKINS: Rgb[] = [
  [244, 208, 178],
  [228, 184, 148],
  [208, 158, 118],
  [178, 126, 88],
  [146, 98, 66],
  [112, 74, 52],
  [84, 56, 44],
];
const HAIRS: Rgb[] = [
  [40, 30, 30],
  [66, 44, 34],
  [104, 68, 44],
  [170, 120, 62],
  [214, 178, 106],
  [160, 72, 44],
  [150, 148, 152],
  [70, 90, 160],
];

/** One person's looks. */
export interface Look {
  kind: Kind;
  skin: Rgb;
  hair: Rgb;
  top: Rgb;
  legs: Rgb;
  head: Head;
  item: Item;
  /** Colour of what they carry. */
  thing: Rgb;
  /** 0.88 to 1.12. */
  size: number;
  dice: number;
}

const one = <V>(list: readonly V[], roll: number): V =>
  list[Math.min(list.length - 1, Math.floor(roll * list.length))] as V;
const partOf = (hour: number) => (hour < 5 ? 3 : hour < 11 ? 0 : hour < 17 ? 1 : hour < 22 ? 2 : 3);

/** Who walks here, always the same for the same number. `wet`: it rains, from 0 to 1. */
export function kindFor(zone: ZoneName, hour: number, wet: number, seed: number): Kind | null {
  const part = partOf(hour);
  // In the rain most people have an umbrella, and few come only for fun.
  if (wet > 0.3 && unit(hash(seed, 7, 0, 0)) < 0.62) {
    return FOLK.find((k) => k.rain && zone in k.zones) ?? null;
  }
  const often = (k: Kind) => (k.rain ? 0 : (k.zones[zone] ?? 0) * (k.hours[part] as number));
  return pick(FOLK, often, unit(hash(seed, 1, 0, 0))) ?? null;
}

export function lookOf(kind: Kind, seed: number): Look {
  const roll = (k: number) => unit(hash(seed, k, 11, 0));
  const statue = kind.name === "statue";
  const silver: Rgb = [184, 186, 196];
  return {
    kind,
    skin: statue ? silver : one(SKINS, roll(1)),
    hair: statue ? silver : kind.name === "older" ? (HAIRS[6] as Rgb) : one(HAIRS, roll(2) ** 1.4),
    top: one(kind.tops, roll(3)),
    legs: one(kind.legs, roll(4)),
    head: one(kind.heads, roll(5)),
    item: kind.item,
    thing: one(BRIGHT, roll(6)),
    size: 0.9 + roll(7) * 0.22,
    dice: roll(8),
  };
}
